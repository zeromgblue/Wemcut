import Groq from "groq-sdk";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { NextRequest } from "next/server";

export const maxDuration = 300;

const THAI_RE = /[฀-๿]/;

// Join transcript chunks without inserting spaces between Thai text
function joinThai(parts: string[]): string {
  let out = "";
  for (const p of parts) {
    const t = p.trim();
    if (!t) continue;
    if (!out) { out = t; continue; }
    out += THAI_RE.test(out[out.length - 1]) && THAI_RE.test(t[0]) ? t : ` ${t}`;
  }
  return out;
}

// LLM pass to fix garbled/misspelled Thai from Whisper. Returns the input
// unchanged on any failure or length mismatch, so it can never break output.
async function fixThaiList(
  groq: Groq,
  texts: string[],
  kind: "segment" | "word",
  context?: string
): Promise<string[]> {
  if (texts.length === 0 || !texts.some((t) => THAI_RE.test(t))) return texts;
  const sys =
    kind === "word"
      ? "คุณคือผู้ตรวจแก้คำผิดภาษาไทยจากระบบถอดเสียงอัตโนมัติ รายการที่ได้รับคือคำย่อยเรียงตามลำดับจากบทพูดเดียวกัน แก้เฉพาะคำที่สะกดผิดหรือเพี้ยนให้ถูกต้องตามบริบท ห้ามเปลี่ยนความหมาย ห้ามรวมคำ ห้ามเพิ่มหรือลบรายการ ตอบเป็น JSON เท่านั้นในรูปแบบ {\"texts\": [...]} โดยมีจำนวนรายการเท่าเดิมและลำดับเดิม"
      : "คุณคือผู้ตรวจแก้คำผิดภาษาไทยจากระบบถอดเสียงอัตโนมัติ แก้เฉพาะคำที่สะกดผิดหรือเพี้ยนให้ถูกต้องตามบริบท ห้ามเปลี่ยนความหมายหรือเรียบเรียงใหม่ ห้ามเพิ่มหรือลบรายการ ตอบเป็น JSON เท่านั้นในรูปแบบ {\"texts\": [...]} โดยมีจำนวนรายการเท่าเดิมและลำดับเดิม";
  try {
    const res = await groq.chat.completions.create({
      model: "llama-3.3-70b-versatile",
      temperature: 0,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: sys },
        {
          role: "user",
          content: JSON.stringify(
            context ? { transcript_context: context, texts } : { texts }
          ),
        },
      ],
    });
    const parsed = JSON.parse(res.choices[0]?.message?.content ?? "");
    if (Array.isArray(parsed.texts) && parsed.texts.length === texts.length) {
      return parsed.texts.map((t: unknown, i: number) => {
        const s = String(t ?? "").trim();
        return s || texts[i];
      });
    }
  } catch (e) {
    console.error("fixThaiList failed, using original:", e);
  }
  return texts;
}

// ── Energy-based alignment ────────────────────────────────────────────────
// The client sends the actual audio as 16-bit mono WAV — measure per-frame
// energy to know exactly where speech is, then snap word timings to it.

function decodeWavMono(buf: ArrayBuffer): { samples: Float32Array; sampleRate: number } | null {
  const v = new DataView(buf);
  if (v.byteLength < 44 || v.getUint32(0, false) !== 0x52494646) return null; // "RIFF"
  let off = 12;
  let sampleRate = 16000; let bits = 16; let channels = 1;
  let dataOff = -1; let dataLen = 0;
  while (off + 8 <= v.byteLength) {
    const id = String.fromCharCode(v.getUint8(off), v.getUint8(off + 1), v.getUint8(off + 2), v.getUint8(off + 3));
    const size = v.getUint32(off + 4, true);
    if (id === "fmt ") {
      channels = v.getUint16(off + 10, true);
      sampleRate = v.getUint32(off + 12, true);
      bits = v.getUint16(off + 22, true);
    } else if (id === "data") {
      dataOff = off + 8;
      dataLen = Math.min(size, v.byteLength - dataOff);
    }
    off += 8 + size + (size % 2);
  }
  if (dataOff < 0 || bits !== 16 || channels !== 1) return null;
  const n = Math.floor(dataLen / 2);
  const samples = new Float32Array(n);
  for (let i = 0; i < n; i++) samples[i] = v.getInt16(dataOff + i * 2, true) / 32768;
  return { samples, sampleRate };
}

function buildSpeechMask(samples: Float32Array, sampleRate: number, frameMs: number): boolean[] | null {
  const fl = Math.round((sampleRate * frameMs) / 1000);
  const n = Math.floor(samples.length / fl);
  if (n < 10) return null;
  const energy = new Array<number>(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    const o = i * fl;
    for (let j = 0; j < fl; j++) { const x = samples[o + j]; s += x * x; }
    energy[i] = Math.sqrt(s / fl);
  }
  const sorted = [...energy].sort((a, b) => a - b);
  const noise = sorted[Math.floor(n * 0.2)];
  const peak = sorted[Math.floor(n * 0.95)];
  // Constant loudness (heavy music / noise) → energy can't separate speech
  if (peak < noise * 2 || peak < 1e-4) return null;
  const thr = noise + (peak - noise) * 0.15;
  const mask = energy.map((e) => e > thr);
  // Fill sub-100ms dips inside speech, then drop sub-60ms blips of "speech"
  const smooth = (val: boolean, maxLen: number) => {
    let i = 0;
    while (i < n) {
      if (mask[i] === val) { i++; continue; }
      let j = i;
      while (j < n && mask[j] !== val) j++;
      if (i > 0 && j < n && j - i <= maxLen) for (let k = i; k < j; k++) mask[k] = val;
      i = j;
    }
  };
  smooth(true, Math.round(100 / frameMs));
  smooth(false, Math.round(60 / frameMs));
  return mask;
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  const cookieStore = await cookies();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (toSet) =>
          toSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          ),
      },
    }
  );

  const { data: video, error } = await supabase
    .from("videos")
    .select("*")
    .eq("id", id)
    .single();

  if (error || !video) {
    return Response.json({ error: "ไม่พบวิดีโอ" }, { status: 404 });
  }
  if (video.source_type !== "upload") {
    return Response.json({ error: "รองรับเฉพาะไฟล์อัปโหลด" }, { status: 400 });
  }
  if (!process.env.GROQ_API_KEY) {
    return Response.json({ error: "ยังไม่ได้ตั้งค่า GROQ_API_KEY" }, { status: 503 });
  }

  await supabase.from("videos").update({ status: "processing" }).eq("id", id);

  // ── Receive audio file from client ──────────────────────────────────────
  let groqFile: File;
  const contentType = request.headers.get("content-type") ?? "";

  if (contentType.includes("multipart/form-data")) {
    const formData = await request.formData();
    const uploaded = formData.get("audio");
    if (!(uploaded instanceof File) || uploaded.size === 0) {
      await supabase.from("videos").update({ status: "ready" }).eq("id", id);
      return Response.json({ error: "ไม่พบไฟล์เสียงในคำขอ" }, { status: 400 });
    }
    if (uploaded.size > 25 * 1024 * 1024) {
      await supabase.from("videos").update({ status: "ready" }).eq("id", id);
      return Response.json(
        { error: `ไฟล์เสียงใหญ่เกิน 25 MB (${(uploaded.size / 1024 / 1024).toFixed(1)} MB)` },
        { status: 400 }
      );
    }
    groqFile = uploaded;
  } else {
    // Fallback: download from Supabase (small files only)
    const { data: { publicUrl } } = supabase.storage.from("videos").getPublicUrl(video.source_ref);
    let buf: ArrayBuffer;
    try {
      const r = await fetch(publicUrl);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      buf = await r.arrayBuffer();
    } catch (e) {
      await supabase.from("videos").update({ status: "ready" }).eq("id", id);
      return Response.json({ error: `ดาวน์โหลดวิดีโอไม่สำเร็จ: ${String(e)}` }, { status: 500 });
    }
    if (buf.byteLength > 25 * 1024 * 1024) {
      await supabase.from("videos").update({ status: "ready" }).eq("id", id);
      return Response.json(
        { error: `ไฟล์ใหญ่เกิน 25 MB (${(buf.byteLength / 1024 / 1024).toFixed(1)} MB) — กรุณาใช้ระบบ AI จากหน้าตัดต่อ` },
        { status: 400 }
      );
    }
    groqFile = new File([buf], "audio.mp4", { type: "video/mp4" });
  }

  // ── Transcribe ──────────────────────────────────────────────────────────
  const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let result: any;
  try {
    // verbose_json gives segments; timestamp_granularities adds word-level timestamps for word-by-word mode
    // language: "th" — forcing Thai stops Whisper from auto-detecting the wrong
    // language and producing garbled transcripts; temperature 0 keeps it deterministic
    result = await groq.audio.transcriptions.create({
      file: groqFile,
      model: "whisper-large-v3",
      response_format: "verbose_json",
      timestamp_granularities: ["word"],
      language: "th",
      temperature: 0,
      // Bias the decoder toward correctly-spelled Thai
      prompt: "ถอดเสียงภาษาไทยด้วยตัวสะกดที่ถูกต้องตามพจนานุกรม",
    });
  } catch (e) {
    await supabase.from("videos").update({ status: "error" }).eq("id", id);
    return Response.json(
      { error: `ถอดเสียงไม่สำเร็จ: ${e instanceof Error ? e.message : String(e)}` },
      { status: 500 }
    );
  }

  // ── Build clips ─────────────────────────────────────────────────────────
  await supabase.from("clips").delete().eq("video_id", id);

  type RawSeg = { start: number; end: number; text: string; no_speech_prob?: number; avg_logprob?: number };
  const allSegments: RawSeg[] = Array.isArray(result.segments) ? result.segments : [];
  // Drop hallucinated segments: Whisper invents text over silence, but flags it
  // with high no_speech_prob + low avg_logprob (same rule as Whisper's own default)
  const rawSegments = allSegments.filter(
    (s) => !((s.no_speech_prob ?? 0) > 0.6 && (s.avg_logprob ?? 0) < -1.0)
  );
  const totalDurationSec: number = result.duration ?? 0;

  // Merge Whisper segments into ~20-second clips
  const MIN_MS = 20_000;
  const merged: { start: number; end: number; texts: string[] }[] = [];
  let cur: { start: number; end: number; texts: string[] } | null = null;

  for (const seg of rawSegments) {
    if (!cur) {
      cur = { start: seg.start, end: seg.end, texts: [seg.text.trim()] };
    } else {
      cur.end = seg.end;
      cur.texts.push(seg.text.trim());
    }
    if ((cur.end - cur.start) * 1000 >= MIN_MS) {
      merged.push(cur);
      cur = null;
    }
  }
  if (cur) merged.push(cur); // last partial group

  // Fallback A: no segments → split by 30-second intervals using total duration
  if (merged.length === 0 && totalDurationSec > 0) {
    const CHUNK = 30;
    for (let s = 0; s < totalDurationSec; s += CHUNK) {
      merged.push({
        start: s,
        end: Math.min(s + CHUNK, totalDurationSec),
        texts: [`ช่วงที่ ${merged.length + 1}`],
      });
    }
  }

  // Fallback B: still nothing → one clip for the whole video
  if (merged.length === 0) {
    merged.push({
      start: 0,
      end: totalDurationSec || 0,
      texts: [result.text?.trim() ?? "คลิปทั้งหมด"],
    });
  }

  // LLM pass: fix garbled Thai in each clip's transcript
  const joinedTexts = merged.map((g) => joinThai(g.texts));
  const fixedTexts = await fixThaiList(groq, joinedTexts, "segment");

  const clipRows = merged.map((g, i) => ({
    video_id: id,
    title: fixedTexts[i].slice(0, 80) || `ช่วงที่ ${i + 1}`,
    start_ms: Math.round(g.start * 1000),
    end_ms: Math.round(g.end * 1000),
    transcript: fixedTexts[i],
    rank: i,
  }));

  const { error: insertErr } = await supabase.from("clips").insert(clipRows);
  if (insertErr) {
    console.error("clips insert error:", insertErr);
    await supabase.from("videos").update({ status: "error" }).eq("id", id);
    return Response.json(
      { error: `บันทึกคลิปไม่สำเร็จ: ${insertErr.message}` },
      { status: 500 }
    );
  }

  // ── Subtitle words ──────────────────────────────────────────────────────
  // verbose_json may include words; if not, build word-like entries from segments
  type RawWord = { word?: string; text?: string; start: number; end: number };
  const allWords: RawWord[] = Array.isArray(result.words) ? result.words : [];
  // Keep only words inside speech segments — hallucinated words over silent
  // parts fall outside the filtered segments and get dropped with them
  const rawWords =
    allSegments.length > 0
      ? allWords.filter((w) =>
          rawSegments.some((s) => w.start >= s.start - 0.3 && w.end <= s.end + 0.3)
        )
      : allWords;

  // Whisper's "words" for Thai are actually model tokens — sub-word fragments
  // like "อย/าก/ร/ู้" with junk timings. Rebuild real words: spread each
  // fragment's time across its characters, then re-segment the full text with
  // ICU Thai word segmentation and take each word's time from its characters.
  function rebuildThaiWords(frags: RawWord[]): { text: string; start: number; end: number }[] {
    const chars: { ch: string; start: number; end: number }[] = [];
    for (const f of frags) {
      const text = f.word ?? f.text ?? "";
      const cps = [...text];
      if (!cps.length) continue;
      const s = f.start * 1000;
      const per = (f.end * 1000 - s) / cps.length;
      cps.forEach((ch, i) =>
        chars.push({ ch, start: s + i * per, end: s + (i + 1) * per })
      );
    }
    const fullText = chars.map((c) => c.ch).join("");
    const out: { text: string; start: number; end: number }[] = [];
    try {
      const segmenter = new Intl.Segmenter("th", { granularity: "word" });
      let idx = 0;
      for (const seg of segmenter.segment(fullText)) {
        const cps = [...seg.segment];
        const startIdx = idx;
        idx += cps.length;
        const text = seg.segment.trim();
        if (!text) continue;
        out.push({
          text,
          start: Math.round(chars[startIdx].start),
          end: Math.round(chars[Math.min(idx - 1, chars.length - 1)].end),
        });
      }
    } catch {
      // No ICU segmenter — fall back to the raw fragments
      return frags
        .map((w) => ({
          text: (w.word ?? w.text ?? "").trim(),
          start: Math.round(w.start * 1000),
          end: Math.round(w.end * 1000),
        }))
        .filter((w) => w.text);
    }
    return out;
  }

  const subtitleWords = rawWords.length > 0
    ? rebuildThaiWords(rawWords)
    : rawSegments.map((s) => ({
        // Fallback: treat each segment as one subtitle line
        text: s.text.trim(),
        start: Math.round(s.start * 1000),
        end: Math.round(s.end * 1000),
      }));

  // Sanitize word timings — Whisper sometimes emits overlapping, reversed, or
  // zero-length words, which makes the on-screen rhythm jitter and drift
  subtitleWords.sort((a, b) => a.start - b.start);
  const cpsOf = (t: string) => [...t].length;

  // 0a) Re-anchor words to their Whisper segment. Token-level times drift
  // within a 30s decode window (sync comes and goes by section); segment
  // boundaries come from a different, far more reliable mechanism. Linearly
  // rescale each segment's words to fit its span when they've drifted.
  for (const seg of rawSegments) {
    const segStart = seg.start * 1000;
    const segEnd = seg.end * 1000;
    if (segEnd - segStart < 200) continue;
    const ws = subtitleWords.filter((w) => {
      const mid = (w.start + w.end) / 2;
      return mid >= segStart - 250 && mid < segEnd + 250;
    });
    if (ws.length < 2) continue;
    const curStart = Math.min(...ws.map((w) => w.start));
    const curEnd = Math.max(...ws.map((w) => w.end));
    if (curEnd - curStart < 100) continue;
    // Leave well-aligned segments alone; only correct real drift
    if (Math.abs(curStart - segStart) < 200 && Math.abs(curEnd - segEnd) < 200) continue;
    const scale = (segEnd - segStart) / (curEnd - curStart);
    for (const w of ws) {
      w.start = Math.round(segStart + (w.start - curStart) * scale);
      w.end = Math.round(segStart + (w.end - curStart) * scale);
    }
  }

  // 0) Snap word boundaries to measured speech energy in the real audio —
  // a word must not start in silence nor keep running after speech stopped
  try {
    const FRAME_MS = 20;
    const wav = decodeWavMono(await groqFile.arrayBuffer());
    const mask = wav ? buildSpeechMask(wav.samples, wav.sampleRate, FRAME_MS) : null;
    if (mask) {
      const isSpeech = (ms: number) => {
        const f = Math.floor(ms / FRAME_MS);
        return f >= 0 && f < mask.length ? mask[f] : true;
      };
      const spoken: typeof subtitleWords = [];
      for (const w of subtitleWords) {
        // Clamp the word to the speech actually inside its span
        let s = w.start;
        while (s < w.end && !isSpeech(s)) s += FRAME_MS;
        if (s >= w.end) continue; // span is pure silence → hallucinated word, drop it
        let e = w.end;
        while (e > s + 80 && !isSpeech(e - FRAME_MS)) e -= FRAME_MS;
        w.start = s;
        w.end = Math.max(e, s + 80);
        spoken.push(w);
      }
      subtitleWords.length = 0;
      subtitleWords.push(...spoken);
    }
  } catch { /* energy alignment is best-effort */ }

  // 1) (removed) A char-count duration cap chopped sustained words — singing
  // holds syllables far longer than speech. Silence-trimming is now done only
  // by the measured energy mask above, never by guessing from text length.

  // 2) Within each continuous speech run, token alignment is noisy (80ms
  // chains beside 600ms words). Nudge toward a characters-per-second prior,
  // but keep Whisper dominant (75/25) — syllable rate is steady in speech
  // yet wildly uneven in singing.
  const runs: number[][] = [];
  let run: number[] = [];
  for (let i = 0; i < subtitleWords.length; i++) {
    run.push(i);
    const next = subtitleWords[i + 1];
    if (!next || next.start - subtitleWords[i].end >= 150) {
      runs.push(run);
      run = [];
    }
  }
  for (const r of runs) {
    if (r.length < 3) continue;
    const runStart = subtitleWords[r[0]].start;
    const total = subtitleWords[r[r.length - 1]].end - runStart;
    const totalCps = r.reduce((s, i) => s + cpsOf(subtitleWords[i].text), 0);
    if (total <= 0 || !totalCps) continue;
    let acc = 0;
    for (const i of r) {
      const w = subtitleWords[i];
      const propStart = runStart + (acc / totalCps) * total;
      acc += cpsOf(w.text);
      const propEnd = runStart + (acc / totalCps) * total;
      w.start = Math.round(0.75 * w.start + 0.25 * propStart);
      w.end = Math.round(0.75 * w.end + 0.25 * propEnd);
    }
  }

  // 3) Final pass: monotonic order + minimum visible duration
  let prevEnd = 0;
  for (const w of subtitleWords) {
    if (w.start < prevEnd) w.start = prevEnd;
    if (w.end < w.start + 80) w.end = w.start + 80;
    prevEnd = w.end;
  }

  // LLM pass: fix garbled Thai in word-level subtitles (chunked; timestamps untouched)
  if (subtitleWords.length > 0) {
    const fullContext = fixedTexts.join(" ").slice(0, 4000);
    const CHUNK = 150;
    for (let i = 0; i < subtitleWords.length; i += CHUNK) {
      const chunk = subtitleWords.slice(i, i + CHUNK);
      const fixedWords = await fixThaiList(
        groq,
        chunk.map((w) => w.text),
        "word",
        fullContext
      );
      fixedWords.forEach((t, j) => { chunk[j].text = t; });
    }
  }

  await supabase
    .from("videos")
    .update({
      status: "ready",
      assembly_id: null,
      subtitle_words: subtitleWords.length > 0 ? subtitleWords : null,
    })
    .eq("id", id);

  const { data: savedClips } = await supabase
    .from("clips")
    .select("*")
    .eq("video_id", id)
    .order("rank");

  return Response.json({
    clips: savedClips ?? clipRows, // return local data as backup if select fails
    subtitle_words: subtitleWords,
  });
}
