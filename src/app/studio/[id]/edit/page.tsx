"use client";

import { use, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Scissors,
  Download,
  Sparkles,
  Loader2,
  ChevronLeft,
  Check,
  Square,
  Volume2,
  VolumeX,
  Captions,
  CaptionsOff,
  FilePlus,
  Film,
  Music,
  Image as ImageIcon,
  Trash2,
} from "lucide-react";
import { createClient } from "@/lib/supabase";

// ── Types ─────────────────────────────────────────────────────────────────

type Word = { text: string; start: number; end: number };

type SubLine = { text: string; start: number; end: number };

type VideoRecord = {
  id: string;
  title: string;
  source_type: "upload";
  source_ref: string;
  status: string;
  assembly_id: string | null;
  subtitle_words: Word[] | null;
  aspect_ratio: string | null;
};

type MediaItem = {
  id: string;
  project_id: string;
  name: string;
  type: "video" | "audio" | "image";
  source_ref: string;
  file_size: number | null;
  duration_ms: number | null;
  track_index: number;
  start_ms: number;
  end_ms: number;
  canvas_x: number;
  canvas_y: number;
  canvas_w: number;
  canvas_h: number;
};

type Clip = {
  id: string;
  title: string | null;
  start_ms: number;
  end_ms: number;
  transcript: string | null;
  rank: number | null;
};

type Mode = "normal" | "ai" | "sub";
type TimelineSelection = { kind: "sub" | "clip"; idx: number } | null;

type SubPreset = "classic" | "bold" | "neon" | "minimal" | "cinematic" | "marker";
type SubAnim   = "none" | "fade" | "slide-up" | "pop" | "bounce";
type SubVert   = "top" | "center" | "bottom";
type SubHoriz  = "left" | "center" | "right";
type SubDMode  = "line" | "word";
type SubSize   = "sm" | "md" | "lg" | "xl";

type SubStyle = {
  preset: SubPreset;
  animation: SubAnim;
  vertical: SubVert;
  horizontal: SubHoriz;
  displayMode: SubDMode;
  fontSize: SubSize;
};

const DEFAULT_SUB_STYLE: SubStyle = {
  preset: "classic",
  animation: "slide-up",
  vertical: "bottom",
  horizontal: "center",
  displayMode: "line",
  fontSize: "md",
};

const PRESET_CSS: Record<SubPreset, { text: string; wrap: string; shadow: string }> = {
  classic:   { text: "text-white font-semibold",      wrap: "bg-black/75 px-3 py-1.5 rounded-md backdrop-blur-sm", shadow: "0 1px 4px rgba(0,0,0,.8)" },
  bold:      { text: "text-white font-black",          wrap: "",                                                      shadow: "0 0 18px rgba(0,0,0,1),0 2px 8px rgba(0,0,0,.9)" },
  neon:      { text: "text-cyan-300 font-bold sub-neon-glow", wrap: "bg-black/50 px-3 py-1.5 rounded-lg border border-cyan-400/25", shadow: "none" },
  minimal:   { text: "text-white/95 font-medium",      wrap: "",                                                      shadow: "0 1px 3px rgba(0,0,0,.8)" },
  cinematic: { text: "text-white/90 italic font-medium tracking-wide", wrap: "bg-black/55 px-8 py-2",               shadow: "none" },
  marker:    { text: "text-black font-bold",            wrap: "bg-yellow-400/90 px-3 py-1 rounded",                  shadow: "none" },
};

const ANIM_CLASS: Record<SubAnim, string> = {
  "none":     "",
  "fade":     "animate-sub-fade",
  "slide-up": "animate-sub-in",
  "pop":      "animate-sub-pop",
  "bounce":   "animate-sub-bounce",
};

const FONT_SIZE: Record<SubSize, string> = {
  sm: "text-xs",
  md: "text-sm",
  lg: "text-base",
  xl: "text-xl",
};

const FONT_SIZE_PX: Record<SubSize, number> = {
  sm: 14, md: 17, lg: 20, xl: 28,
};

const AR_MAP: Record<string, number> = { "16:9": 16/9, "9:16": 9/16, "1:1": 1, "4:3": 4/3 };

function detectMediaType(file: File): "video" | "audio" | "image" {
  if (file.type.startsWith("video/")) return "video";
  if (file.type.startsWith("audio/")) return "audio";
  if (file.type.startsWith("image/")) return "image";
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (["mp4","mov","webm","avi","mkv"].includes(ext)) return "video";
  if (["mp3","wav","aac","m4a","ogg","flac"].includes(ext)) return "audio";
  return "image";
}

// ── Helpers ───────────────────────────────────────────────────────────────

function fmtTime(sec: number) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function msToSec(ms: number) {
  return ms / 1000;
}

// Encode AudioBuffer → 16-bit PCM WAV (no external library needed)
function audioBufferToWav(buf: AudioBuffer): ArrayBuffer {
  const ch = buf.getChannelData(0);
  const wav = new ArrayBuffer(44 + ch.length * 2);
  const v = new DataView(wav);
  const str = (off: number, s: string) =>
    [...s].forEach((c, i) => v.setUint8(off + i, c.charCodeAt(0)));
  str(0, "RIFF");
  v.setUint32(4, 36 + ch.length * 2, true);
  str(8, "WAVE");
  str(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, buf.sampleRate, true);
  v.setUint32(28, buf.sampleRate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str(36, "data");
  v.setUint32(40, ch.length * 2, true);
  let off = 44;
  for (let i = 0; i < ch.length; i++) {
    const s = Math.max(-1, Math.min(1, ch[i]));
    v.setInt16(off, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    off += 2;
  }
  return wav;
}

const THAI_RE = /[฀-๿]/;

// Thai has no spaces between words — joining Whisper word chunks with " "
// scatters spaces mid-sentence. Join Thai-to-Thai without a separator.
function joinWords(words: string[]): string {
  let out = "";
  for (const w of words) {
    const t = w.trim();
    if (!t) continue;
    if (!out) { out = t; continue; }
    const prevLast = out[out.length - 1];
    out += THAI_RE.test(prevLast) && THAI_RE.test(t[0]) ? t : ` ${t}`;
  }
  return out;
}

function groupWordsToLines(words: Word[]): SubLine[] {
  const lines: SubLine[] = [];
  let group: Word[] = [];

  for (let i = 0; i < words.length; i++) {
    group.push(words[i]);
    const next = words[i + 1];
    const gap = next ? next.start - words[i].end : Infinity;
    if (group.length >= 7 || gap > 700 || !next) {
      lines.push({
        text: joinWords(group.map((w) => w.text)),
        start: group[0].start,
        end: group[group.length - 1].end + 250,
      });
      group = [];
    }
  }
  return lines;
}

// ── Main Component ────────────────────────────────────────────────────────

export default function EditPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const supabase = createClient();

  // Video info
  const [video, setVideo] = useState<VideoRecord | null>(null);
  const [videoUrl, setVideoUrl] = useState<string>("");
  const [loadingVideo, setLoadingVideo] = useState(true);

  // Playback
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [muted, setMuted] = useState(false);

  // Inner wrapper ref — used for subtitle drag px→% calculations
  const videoWrapRef = useRef<HTMLDivElement>(null);

  // Canvas sizing from project aspect ratio
  const canvasContainerRef = useRef<HTMLDivElement>(null);
  const [containerSize, setContainerSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = canvasContainerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      if (entry) setContainerSize({ w: entry.contentRect.width, h: entry.contentRect.height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const projectAR = AR_MAP[video?.aspect_ratio ?? "16:9"] ?? (16/9);
  const canvasSize = (() => {
    if (!containerSize.w || !containerSize.h) return null;
    const byH = { w: Math.round(containerSize.h * projectAR), h: containerSize.h };
    const byW = { w: containerSize.w, h: Math.round(containerSize.w / projectAR) };
    return byH.w <= containerSize.w ? byH : byW;
  })();

  // Media items (files added to this project)
  const [mediaItems, setMediaItems] = useState<MediaItem[]>([]);
  const [mediaUploading, setMediaUploading] = useState(false);
  const addMediaRef = useRef<HTMLInputElement>(null);

  // Primary video URL: first video media item wins, else legacy source_ref
  const firstVideoItem = mediaItems.find(m => m.type === "video") ?? null;
  const primaryVideoUrl = firstVideoItem
    ? supabase.storage.from("media").getPublicUrl(firstVideoItem.source_ref).data.publicUrl
    : videoUrl;
  // Selected media item on canvas (for drag/resize)
  const [selectedMedia, setSelectedMedia] = useState<string | null>(null);

  const loadMediaItems = useCallback(async () => {
    const { data } = await supabase.from("media_items").select("*").eq("project_id", id).order("created_at");
    if (data) setMediaItems(data as MediaItem[]);
  }, [id]);

  async function handleAddMedia(file: File, startMs = 0) {
    setMediaUploading(true);
    try {
      const type = detectMediaType(file);
      const ext = file.name.split(".").pop() ?? "bin";
      const path = `${id}/${crypto.randomUUID()}.${ext}`;
      const { error: upErr } = await supabase.storage.from("media").upload(path, file, { contentType: file.type });
      if (upErr) throw upErr;

      // Get duration for video/audio via element
      let duration_ms: number | null = null;
      if (type === "video" || type === "audio") {
        duration_ms = await new Promise<number | null>(resolve => {
          const el = type === "video" ? document.createElement("video") : document.createElement("audio");
          const url = URL.createObjectURL(file);
          el.src = url;
          el.onloadedmetadata = () => { resolve(Math.round(el.duration * 1000)); URL.revokeObjectURL(url); };
          el.onerror = () => { resolve(null); URL.revokeObjectURL(url); };
        });
      }

      const { data, error: insErr } = await supabase.from("media_items").insert({
        project_id: id,
        name: file.name,
        type,
        source_ref: path,
        file_size: file.size,
        duration_ms,
        track_index: type === "audio" ? 1 : type === "image" ? 2 : 0,
        start_ms: Math.round(startMs),
        end_ms: Math.round(startMs) + (duration_ms ?? 5000),
        canvas_x: type === "image" ? 10 : 0,
        canvas_y: type === "image" ? 10 : 0,
        canvas_w: type === "image" ? 50 : 100,
        canvas_h: type === "image" ? 50 : 100,
      }).select().single();
      if (insErr) throw insErr;
      if (data) setMediaItems(prev => [...prev, data as MediaItem]);
    } catch (e) {
      alert(`เพิ่มไฟล์ไม่สำเร็จ: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setMediaUploading(false);
      if (addMediaRef.current) addMediaRef.current.value = "";
    }
  }

  async function handleAddMediaFiles(files: FileList | File[], startMs = 0) {
    for (const f of Array.from(files)) {
      await handleAddMedia(f, startMs);
    }
  }

  async function deleteMediaItem(item: MediaItem) {
    // Split/duplicated items share one storage file — only remove it when this is the last reference
    const refCount = stateRef.current.mediaItems.filter(m => m.source_ref === item.source_ref).length;
    if (refCount <= 1) await supabase.storage.from("media").remove([item.source_ref]);
    await supabase.from("media_items").delete().eq("id", item.id);
    setMediaItems(prev => prev.filter(m => m.id !== item.id));
    if (selectedMedia === item.id) setSelectedMedia(null);
  }

  type MediaPatch = Partial<Pick<MediaItem, "canvas_x"|"canvas_y"|"canvas_w"|"canvas_h"|"start_ms"|"end_ms"|"track_index">>;

  // Local-only update — called on every mousemove so dragging stays smooth
  function updateMediaLocal(id: string, patch: MediaPatch) {
    setMediaItems(prev => prev.map(m => m.id === id ? { ...m, ...patch } : m));
  }

  // Persist to DB — called once on mouseup
  async function persistMedia(id: string, patch: MediaPatch) {
    await supabase.from("media_items").update(patch).eq("id", id);
  }

  // ── Drag & drop onto the timeline (from media panel or OS files) ─────────
  const [tlDrag, setTlDrag] = useState<{ pct: number; ms: number } | null>(null);

  function tlDropPoint(e: React.DragEvent): { pct: number; ms: number } {
    const rect = tlContentRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return { pct: 0, ms: 0 };
    const total = Math.max(duration * 1000, ...mediaItems.map(m => m.end_ms), 1000);
    const pct = Math.min(100, Math.max(0, ((e.clientX - rect.left) / rect.width) * 100));
    return { pct, ms: Math.round((pct / 100) * total) };
  }

  function handleTlDragOver(e: React.DragEvent) {
    const t = e.dataTransfer.types;
    if (!t.includes("application/x-wemcut-media") && !t.includes("Files")) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = t.includes("Files") ? "copy" : "move";
    setTlDrag(tlDropPoint(e));
  }

  function handleTlDragLeave(e: React.DragEvent) {
    // Ignore leave events fired when moving between child elements
    if (e.currentTarget.contains(e.relatedTarget as Node)) return;
    setTlDrag(null);
  }

  async function handleTlDrop(e: React.DragEvent) {
    e.preventDefault();
    const { ms } = tlDropPoint(e);
    setTlDrag(null);

    // Existing media item dragged down from the panel → move it to the drop time
    const mediaId = e.dataTransfer.getData("application/x-wemcut-media");
    if (mediaId) {
      const item = mediaItems.find(m => m.id === mediaId);
      if (item) {
        pushHistory();
        const len = item.end_ms - item.start_ms;
        const patch = { start_ms: ms, end_ms: ms + len };
        updateMediaLocal(item.id, patch);
        persistMedia(item.id, patch);
      }
      return;
    }

    // OS files dropped straight onto the timeline → upload at the drop time
    if (e.dataTransfer.files?.length) {
      await handleAddMediaFiles(e.dataTransfer.files, ms);
    }
  }

  // Timeline interaction (ref used in drag handlers)

  // Mode
  const [mode, setMode] = useState<Mode>("normal");

  // Normal mode — trim
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(0);

  // AI mode
  const [aiStatus, setAiStatus] = useState<
    "idle" | "processing" | "completed" | "error"
  >("idle");
  const [clips, setClips] = useState<Clip[]>([]);
  const [selectedClips, setSelectedClips] = useState<Set<string>>(new Set());
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiProgress, setAiProgress] = useState("");

  // Export
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState("");

  // Subtitles
  const [subLines, setSubLines] = useState<SubLine[]>([]);
  const [subWords, setSubWords] = useState<Word[]>([]);
  const [subStyle, setSubStyle] = useState<SubStyle>(DEFAULT_SUB_STYLE);
  const [showSubs, setShowSubs] = useState(true);
  // Manual sync nudge (ms): + shows subs earlier, − later
  const [subSyncMs, setSubSyncMs] = useState(0);

  // Free-drag position (% of video wrapper, 0-100) — overrides preset when set
  const [subFreePos, setSubFreePos] = useState<{ x: number; y: number } | null>(null);
  // Free font size in px — overrides preset when set
  const [subFreePx, setSubFreePx] = useState<number | null>(null);
  // Whether subtitle overlay is selected (shows handles)
  const [subOverlaySelected, setSubOverlaySelected] = useState(false);

  const nowMs = currentTime * 1000;
  const activeSub = subLines.find(l => nowMs + subSyncMs >= l.start && nowMs + subSyncMs <= l.end) ?? null;

  // If no Groq word timestamps, synthesize from subLines (evenly distributed)
  const wordsForDisplay: Word[] = (() => {
    if (subWords.length > 0) return subWords;
    const out: Word[] = [];
    for (const line of subLines) {
      const parts = line.text.trim().split(/\s+/).filter(Boolean);
      if (!parts.length) continue;
      const perWord = (line.end - line.start) / parts.length;
      parts.forEach((text, i) => {
        out.push({ text, start: Math.round(line.start + i * perWord), end: Math.round(line.start + (i + 1) * perWord) });
      });
    }
    return out;
  })();

  // Gap-filling: hold each word through tiny gaps only — during a real pause
  // (>300ms) the word disappears on time instead of lingering out of sync.
  // Words render ~80ms early: perceived sync beats literal timestamps once
  // decode + render latency is accounted for.
  const SUB_LEAD_MS = 80;
  const activeWord: Word | null = (() => {
    if (!wordsForDisplay.length) return null;
    const t = nowMs + SUB_LEAD_MS + subSyncMs;
    for (let i = 0; i < wordsForDisplay.length; i++) {
      const w = wordsForDisplay[i];
      const next = wordsForDisplay[i + 1];
      const displayEnd = next
        ? (next.start - w.end <= 300 ? next.start : w.end + 200)
        : w.end + 400;
      if (t >= w.start && t < displayEnd) return w;
    }
    return null;
  })();

  // Silence gate for line mode: hide the line while the playhead sits in a
  // real pause between words (>400ms) — subs show only while someone speaks
  const inSilentGap = (() => {
    if (wordsForDisplay.length < 2) return false;
    const t = nowMs + SUB_LEAD_MS + subSyncMs;
    for (let i = 0; i < wordsForDisplay.length - 1; i++) {
      const cur = wordsForDisplay[i];
      const nxt = wordsForDisplay[i + 1];
      if (nxt.start - cur.end > 400 && t >= cur.end + 200 && t < nxt.start - 50) return true;
    }
    return false;
  })();

  // Timeline content ref (used for px→time conversion in drag handlers)
  const tlContentRef = useRef<HTMLDivElement>(null);
  const tlScrollRef  = useRef<HTMLDivElement>(null);

  // Timeline selection + zoom + height
  const [tlSelection, setTlSelection] = useState<TimelineSelection>(null);
  const [zoomLevel,   setZoomLevel]   = useState(1);
  const [tlHeight,    setTlHeight]    = useState(280);

  // Always-current ref used in [] deps effects to avoid stale closures
  const stateRef = useRef({ currentTime: 0, duration: 0, trimStart: 0, trimEnd: 0, tlSelection: null as TimelineSelection, subLines: [] as SubLine[], clips: [] as Clip[], mediaItems: [] as MediaItem[], selectedMedia: null as string | null });
  stateRef.current = { currentTime, duration, trimStart, trimEnd, tlSelection, subLines, clips, mediaItems, selectedMedia };

  // Stable function refs updated each render
  const splitSubRef = useRef<() => void>(() => {});
  const deleteSelRef = useRef<() => void>(() => {});
  const cutRef = useRef<() => void>(() => {});
  const dupRef = useRef<() => void>(() => {});

  // ── Undo / Redo ────────────────────────────────────────────────────────

  type HistoryEntry = { subLines: SubLine[]; clips: Clip[]; mediaItems: MediaItem[] };
  // Two-stack model: pushHistory() is called right BEFORE a mutation, so
  // undo pops the pre-change snapshot while saving the current state for redo.
  const pastStack   = useRef<HistoryEntry[]>([]);
  const futureStack = useRef<HistoryEntry[]>([]);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);

  function snapshot(): HistoryEntry {
    const { subLines: sl, clips: cl, mediaItems: mi } = stateRef.current;
    return {
      subLines:   sl.map(x => ({ ...x })),
      clips:      cl.map(x => ({ ...x })),
      mediaItems: mi.map(x => ({ ...x })),
    };
  }

  function pushHistory() {
    pastStack.current.push(snapshot());
    if (pastStack.current.length > 60) pastStack.current.shift();
    futureStack.current = [];
    setCanUndo(true);
    setCanRedo(false);
  }

  function applyEntry(entry: HistoryEntry) {
    const prevMedia = stateRef.current.mediaItems;
    setSubLines(entry.subLines);
    setClips(entry.clips);
    setMediaItems(entry.mediaItems);
    // Sync restored media positions back to the DB so a reload matches what's on screen
    for (const m of entry.mediaItems) {
      const cur = prevMedia.find(x => x.id === m.id);
      if (cur && (
        cur.start_ms !== m.start_ms || cur.end_ms !== m.end_ms || cur.track_index !== m.track_index ||
        cur.canvas_x !== m.canvas_x || cur.canvas_y !== m.canvas_y || cur.canvas_w !== m.canvas_w || cur.canvas_h !== m.canvas_h
      )) {
        persistMedia(m.id, {
          start_ms: m.start_ms, end_ms: m.end_ms, track_index: m.track_index,
          canvas_x: m.canvas_x, canvas_y: m.canvas_y, canvas_w: m.canvas_w, canvas_h: m.canvas_h,
        });
      }
    }
  }

  function undo() {
    const entry = pastStack.current.pop();
    if (!entry) return;
    futureStack.current.push(snapshot());
    applyEntry(entry);
    setCanUndo(pastStack.current.length > 0);
    setCanRedo(true);
  }

  function redo() {
    const entry = futureStack.current.pop();
    if (!entry) return;
    pastStack.current.push(snapshot());
    applyEntry(entry);
    setCanUndo(true);
    setCanRedo(futureStack.current.length > 0);
  }

  const undoRef = useRef(undo);
  const redoRef = useRef(redo);
  undoRef.current = undo;
  redoRef.current = redo;

  // ── Load video ─────────────────────────────────────────────────────────

  useEffect(() => {
    async function load() {
      const { data, error } = await supabase
        .from("videos")
        .select("*")
        .eq("id", id)
        .single();

      if (error || !data) {
        setLoadingVideo(false);
        return;
      }

      setVideo(data);

      if (data.source_type === "upload") {
        const {
          data: { publicUrl },
        } = supabase.storage.from("videos").getPublicUrl(data.source_ref);
        setVideoUrl(publicUrl);
      }

      // If stuck in processing (e.g. server crash), reset to idle
      if (data.status === "processing") {
        setAiStatus("idle");
      }

      // Load any existing clips
      const { data: existingClips } = await supabase
        .from("clips")
        .select("*")
        .eq("video_id", id)
        .order("rank");

      if (existingClips && existingClips.length > 0) {
        setClips(existingClips);
        setAiStatus("completed");
        setSelectedClips(new Set(existingClips.map((c: Clip) => c.id)));
      }

      // Load subtitle words if available
      if (data.subtitle_words && data.subtitle_words.length > 0) {
        setSubWords(data.subtitle_words);
        setSubLines(groupWordsToLines(data.subtitle_words));
      }

      setLoadingVideo(false);
    }

    load();
    loadMediaItems();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // ── Keyboard shortcuts ────────────────────────────────────────────────

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select") return;
      const { currentTime, duration } = stateRef.current;
      switch (e.key) {
        case " ":
          e.preventDefault();
          if (videoRef.current?.paused) videoRef.current.play();
          else videoRef.current?.pause();
          break;
        case "ArrowLeft":
          e.preventDefault();
          { const v = videoRef.current; if (v) v.currentTime = Math.max(0, currentTime - (e.shiftKey ? 5 : 1)); }
          break;
        case "ArrowRight":
          e.preventDefault();
          { const v = videoRef.current; if (v) v.currentTime = Math.min(duration, currentTime + (e.shiftKey ? 5 : 1)); }
          break;
        case "z": case "Z":
          if (e.ctrlKey || e.metaKey) {
            e.preventDefault();
            if (e.shiftKey) redoRef.current(); else undoRef.current();
          }
          break;
        case "y": case "Y":
          if (e.ctrlKey || e.metaKey) { e.preventDefault(); redoRef.current(); }
          break;
        case "s": case "S":
          if (!e.ctrlKey && !e.metaKey) { e.preventDefault(); cutRef.current(); }
          break;
        case "x": case "X":
          if (e.ctrlKey || e.metaKey) { e.preventDefault(); cutRef.current(); }
          break;
        case "d": case "D":
          if (e.ctrlKey || e.metaKey) { e.preventDefault(); dupRef.current(); }
          break;
        case "Delete": case "Backspace":
          if (stateRef.current.tlSelection || stateRef.current.selectedMedia || multiSelRef.current) { e.preventDefault(); deleteSelRef.current(); }
          break;
        case "=": case "+":
          e.preventDefault(); setZoomLevel(z => Math.min(z * 1.5, 20)); break;
        case "-":
          e.preventDefault(); setZoomLevel(z => Math.max(z / 1.5, 1)); break;
        case "0":
          if (e.ctrlKey || e.metaKey) { e.preventDefault(); setZoomLevel(1); }
          break;
        case "Escape":
          setTlSelection(null); setMultiSel(null); break;
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []); // empty deps — uses refs

  // ── Smooth playhead — video timeupdate only fires ~4 Hz, far too coarse
  // for word-by-word subtitles; poll currentTime every frame while playing
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    const tick = () => {
      const v = videoRef.current;
      if (v) {
        // Honor timeline cuts: when the playhead enters a range with no video
        // segment (a deleted piece), jump to the next segment — or stop at the end
        const segs = stateRef.current.mediaItems
          .filter(m => m.type === "video")
          .sort((a, b) => a.start_ms - b.start_ms);
        if (segs.length && !v.paused) {
          const t = v.currentTime * 1000;
          const inSeg = segs.some(s => t >= s.start_ms - 40 && t < s.end_ms);
          if (!inSeg) {
            const next = segs.find(s => s.start_ms > t);
            if (next) v.currentTime = next.start_ms / 1000;
            else v.pause();
          }
        }
        setCurrentTime(v.currentTime);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing]);

  // ── Timeline: wheel zoom + auto-scroll playhead ────────────────────────

  function handleTlWheel(e: React.WheelEvent) {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.2 : 1 / 1.2;
      setZoomLevel(z => Math.max(1, Math.min(20, z * factor)));
    }
  }

  function handleTimelineResize(e: React.MouseEvent) {
    e.preventDefault();
    const startY = e.clientY;
    const startH = tlHeight;
    function onMove(me: MouseEvent) {
      setTlHeight(Math.max(140, Math.min(540, startH - (me.clientY - startY))));
    }
    function onUp() {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    }
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  }

  // ── Playback controls ──────────────────────────────────────────────────

  function togglePlay() {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      v.play();
    } else {
      v.pause();
    }
  }

  function seek(sec: number) {
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = Math.max(0, Math.min(sec, duration));
  }

  function skip(delta: number) {
    seek(currentTime + delta);
  }

  // ── Timeline click (seek) ──────────────────────────────────────────────

  function handleTimelineClick(e: React.MouseEvent<HTMLDivElement>) {
    if (suppressTlClickRef.current) { suppressTlClickRef.current = false; return; }
    setMultiSel(null);
    const rect = tlContentRef.current?.getBoundingClientRect();
    if (!rect || !duration) return;
    const ratio = (e.clientX - rect.left) / rect.width;
    seek(ratio * duration);
  }

  // ── Marquee multi-select — drag a box over the timeline ────────────────

  const [marquee, setMarquee] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [multiSel, setMultiSel] = useState<{ subs: number[]; media: string[]; clips: number[] } | null>(null);
  const multiSelRef = useRef(multiSel);
  multiSelRef.current = multiSel;
  const suppressTlClickRef = useRef(false);

  function computeMultiSel(box: { x: number; y: number; w: number; h: number }) {
    const cont = tlContentRef.current;
    if (!cont) return null;
    const W = cont.getBoundingClientRect().width;
    const { subLines, clips, mediaItems: mi, duration } = stateRef.current;
    const x2 = box.x + box.w; const y2 = box.y + box.h;
    const hit = (l: number, r: number, t: number, b: number) => l < x2 && r > box.x && t < y2 && b > box.y;

    // Same vertical layout as the track render below (44px rows + 6px gaps)
    const textTop   = 6 + 44 + 6;
    const clipsTop  = 6 + 44 + (subLines.length > 0 ? 50 : 0) + 6;
    const mediaBase = 6 + 44 + (subLines.length > 0 ? 50 : 0) + (clips.length > 0 ? 50 : 0) + 6;
    const durMs = duration * 1000;
    const totalDur = Math.max(durMs, ...mi.map(m => m.end_ms), 1);

    const subs = durMs > 0
      ? subLines.map((_, i) => i).filter(i => hit((subLines[i].start / durMs) * W, (subLines[i].end / durMs) * W, textTop, textTop + 44))
      : [];
    const clipsSel = durMs > 0
      ? clips.map((_, i) => i).filter(i => hit((clips[i].start_ms / durMs) * W, (clips[i].end_ms / durMs) * W, clipsTop, clipsTop + 44))
      : [];
    const media = mi
      .filter(m => {
        const t = mediaBase + m.track_index * 50;
        return hit((m.start_ms / totalDur) * W, (m.end_ms / totalDur) * W, t, t + 44);
      })
      .map(m => m.id);
    return { subs, media, clips: clipsSel };
  }

  function startMarquee(e: React.MouseEvent) {
    if (e.button !== 0 || e.defaultPrevented) return;
    const cont = tlContentRef.current;
    if (!cont) return;
    const rect = cont.getBoundingClientRect();
    const sx = e.clientX - rect.left; const sy = e.clientY - rect.top;
    let active = false;
    function onMove(me: MouseEvent) {
      const cx = me.clientX - rect.left; const cy = me.clientY - rect.top;
      if (!active && Math.abs(cx - sx) < 5 && Math.abs(cy - sy) < 5) return;
      active = true;
      const box = { x: Math.min(sx, cx), y: Math.min(sy, cy), w: Math.abs(cx - sx), h: Math.abs(cy - sy) };
      setMarquee(box);
      setMultiSel(computeMultiSel(box));
    }
    function onUp() {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      setMarquee(null);
      // A real drag keeps the selection and swallows the click-to-seek that follows
      if (active) suppressTlClickRef.current = true;
    }
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  }

  // Delete everything inside the marquee selection in one shot
  function deleteMultiSelected(): boolean {
    const ms = multiSelRef.current;
    if (!ms || ms.subs.length + ms.media.length + ms.clips.length === 0) return false;
    pushHistory();
    const { subLines, clips, mediaItems: mi } = stateRef.current;

    if (ms.subs.length) setSubLines(subLines.filter((_, i) => !ms.subs.includes(i)));

    if (ms.clips.length) {
      const ids = ms.clips.map(i => clips[i]?.id).filter(Boolean) as string[];
      setClips(prev => prev.filter(c => !ids.includes(c.id)));
      setSelectedClips(prev => { const s = new Set(prev); ids.forEach(x => s.delete(x)); return s; });
      if (ids.length) supabase.from("clips").delete().in("id", ids).then();
    }

    if (ms.media.length) {
      const doomed = mi.filter(m => ms.media.includes(m.id));
      const remaining = mi.filter(m => !ms.media.includes(m.id));
      // Only remove storage files no remaining item still references
      const refs = [...new Set(doomed.map(m => m.source_ref))].filter(r => !remaining.some(m => m.source_ref === r));
      if (refs.length) supabase.storage.from("media").remove(refs).then();
      supabase.from("media_items").delete().in("id", doomed.map(m => m.id)).then();
      setMediaItems(remaining);
      setSelectedMedia(null);
    }

    setMultiSel(null);
    setTlSelection(null);
    return true;
  }

  // ── Trim handles ────────────────────────────────────────────────────────

  function handleTrimDrag(
    handle: "start" | "end",
    e: React.MouseEvent<HTMLDivElement>
  ) {
    e.preventDefault();
    e.stopPropagation();
    const rect = tlContentRef.current?.getBoundingClientRect();
    if (!rect || !duration) return;

    function onMove(me: MouseEvent) {
      const ratio = Math.max(0, Math.min(1, (me.clientX - rect!.left) / rect!.width));
      const t = ratio * duration;
      if (handle === "start") setTrimStart(Math.min(t, trimEnd - 0.5));
      else setTrimEnd(Math.max(t, trimStart + 0.5));
    }

    function onUp() {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    }

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  }

  // ── Subtitle segment drag (move / resize) ──────────────────────────────

  function startSubDrag(
    kind: "sub-move" | "sub-left" | "sub-right",
    idx: number,
    e: React.MouseEvent
  ) {
    e.preventDefault();
    e.stopPropagation();
    const rect = tlContentRef.current?.getBoundingClientRect();
    if (!rect || !duration) return;
    pushHistory();

    const line = subLines[idx];
    const origStart = line.start;
    const origEnd   = line.end;
    const startX    = e.clientX;

    function onMove(me: MouseEvent) {
      const dMs = ((me.clientX - startX) / rect!.width) * duration * 1000;
      setSubLines(prev => prev.map((l, i) => {
        if (i !== idx) return l;
        if (kind === "sub-move") {
          const len = origEnd - origStart;
          const ns  = Math.max(0, Math.min(origStart + dMs, duration * 1000 - len));
          return { ...l, start: ns, end: ns + len };
        } else if (kind === "sub-left") {
          return { ...l, start: Math.max(0, Math.min(origStart + dMs, origEnd - 200)) };
        } else {
          return { ...l, end: Math.max(origStart + 200, Math.min(origEnd + dMs, duration * 1000)) };
        }
      }));
    }

    function onUp() {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    }

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  }

  // ── Split subtitle at playhead ─────────────────────────────────────────

  function splitSubAtPlayhead(): boolean {
    const { currentTime, subLines } = stateRef.current;
    const tMs = currentTime * 1000;
    const idx = subLines.findIndex(l => l.start < tMs && l.end > tMs);
    if (idx === -1) return false;
    pushHistory();
    const line = subLines[idx];
    const words = line.text.split(" ");
    let textA: string; let textB: string;
    if (words.length > 1) {
      const mid = Math.max(1, Math.ceil(words.length / 2));
      textA = words.slice(0, mid).join(" ");
      textB = words.slice(mid).join(" ") || "…";
    } else {
      // Thai text has no spaces — split characters proportionally to the cut time
      const ratio = (tMs - line.start) / (line.end - line.start);
      const at = Math.min(line.text.length - 1, Math.max(1, Math.round(line.text.length * ratio)));
      textA = line.text.slice(0, at);
      textB = line.text.slice(at) || "…";
    }
    const newLines = [...subLines];
    newLines.splice(idx, 1,
      { ...line, text: textA, start: line.start, end: tMs },
      { ...line, text: textB, start: tMs, end: line.end }
    );
    setSubLines(newLines);
    setTlSelection({ kind: "sub", idx });
    return true;
  }

  // ── Split media item at playhead (shares the same storage file) ────────

  async function splitMediaItem(item: MediaItem, tMs: number): Promise<boolean> {
    if (tMs <= item.start_ms || tMs >= item.end_ms) return false;
    pushHistory();
    const cut = Math.round(tMs);
    const origEnd = item.end_ms;
    updateMediaLocal(item.id, { end_ms: cut });
    persistMedia(item.id, { end_ms: cut });
    const { data } = await supabase.from("media_items").insert({
      project_id: id,
      name: item.name,
      type: item.type,
      source_ref: item.source_ref,
      file_size: item.file_size,
      duration_ms: item.duration_ms,
      track_index: item.track_index,
      start_ms: cut,
      end_ms: origEnd,
      canvas_x: item.canvas_x, canvas_y: item.canvas_y,
      canvas_w: item.canvas_w, canvas_h: item.canvas_h,
    }).select().single();
    if (data) setMediaItems(prev => [...prev, data as MediaItem]);
    return true;
  }

  // ── Split AI clip at playhead ──────────────────────────────────────────

  async function splitClip(idx: number, tMs: number): Promise<boolean> {
    const clip = stateRef.current.clips[idx];
    if (!clip || tMs <= clip.start_ms || tMs >= clip.end_ms) return false;
    pushHistory();
    const cut = Math.round(tMs);
    const origEnd = clip.end_ms;
    setClips(prev => prev.map((c, i) => i === idx ? { ...c, end_ms: cut } : c));
    await supabase.from("clips").update({ end_ms: cut }).eq("id", clip.id);
    const { data } = await supabase.from("clips").insert({
      video_id: id,
      title: clip.title,
      start_ms: cut,
      end_ms: origEnd,
      transcript: clip.transcript,
      rank: (clip.rank ?? idx) + 1,
    }).select().single();
    if (data) setClips(prev => {
      const arr = [...prev];
      arr.splice(idx + 1, 0, data as Clip);
      return arr;
    });
    return true;
  }

  // ── Universal cut (Ctrl+X / ตัด button / S) ────────────────────────────
  // Cuts the selected item at the playhead; with nothing selected, cuts
  // whatever sits under the playhead (subtitle → media → clip).

  async function cutAtPlayhead() {
    const { currentTime, tlSelection, mediaItems: mi, selectedMedia: selMedia } = stateRef.current;
    const tMs = Math.round(currentTime * 1000);

    if (selMedia) {
      const item = mi.find(m => m.id === selMedia);
      if (item && await splitMediaItem(item, tMs)) return;
    }
    if (tlSelection?.kind === "sub" && splitSubAtPlayhead()) return;
    if (tlSelection?.kind === "clip" && await splitClip(tlSelection.idx, tMs)) return;

    // Nothing selected (or selection not under playhead) — cut whatever is there
    if (splitSubAtPlayhead()) return;
    const under = mi.find(m => m.start_ms < tMs && m.end_ms > tMs);
    if (under && await splitMediaItem(under, tMs)) return;
    const clipIdx = stateRef.current.clips.findIndex(c => c.start_ms < tMs && c.end_ms > tMs);
    if (clipIdx !== -1) await splitClip(clipIdx, tMs);
  }

  // ── Duplicate selected item (Ctrl+D) ───────────────────────────────────

  async function duplicateSelected() {
    const { tlSelection, subLines, clips, mediaItems: mi, selectedMedia: selMedia } = stateRef.current;

    if (selMedia) {
      const item = mi.find(m => m.id === selMedia);
      if (!item) return;
      pushHistory();
      const len = item.end_ms - item.start_ms;
      const { data } = await supabase.from("media_items").insert({
        project_id: id,
        name: item.name,
        type: item.type,
        source_ref: item.source_ref,
        file_size: item.file_size,
        duration_ms: item.duration_ms,
        track_index: item.track_index,
        start_ms: item.end_ms,
        end_ms: item.end_ms + len,
        canvas_x: item.canvas_x, canvas_y: item.canvas_y,
        canvas_w: item.canvas_w, canvas_h: item.canvas_h,
      }).select().single();
      if (data) {
        setMediaItems(prev => [...prev, data as MediaItem]);
        setSelectedMedia((data as MediaItem).id);
      }
      return;
    }

    if (tlSelection?.kind === "sub") {
      const line = subLines[tlSelection.idx];
      if (!line) return;
      pushHistory();
      const len = line.end - line.start;
      const copy: SubLine = { ...line, start: line.end, end: line.end + len };
      const arr = [...subLines, copy].sort((a, b) => a.start - b.start);
      setSubLines(arr);
      setTlSelection({ kind: "sub", idx: arr.indexOf(copy) });
      return;
    }

    if (tlSelection?.kind === "clip") {
      const clip = clips[tlSelection.idx];
      if (!clip) return;
      pushHistory();
      const { data } = await supabase.from("clips").insert({
        video_id: id,
        title: clip.title,
        start_ms: clip.start_ms,
        end_ms: clip.end_ms,
        transcript: clip.transcript,
        rank: (clip.rank ?? tlSelection.idx) + 1,
      }).select().single();
      if (data) setClips(prev => {
        const arr = [...prev];
        arr.splice(tlSelection.idx + 1, 0, data as Clip);
        return arr;
      });
    }
  }

  // ── Add new text at playhead ───────────────────────────────────────────

  function addTextAtPlayhead() {
    pushHistory();
    const t = Math.round(stateRef.current.currentTime * 1000);
    const newLine: SubLine = { text: "ข้อความใหม่", start: t, end: t + 2000 };
    const arr = [...stateRef.current.subLines, newLine].sort((a, b) => a.start - b.start);
    setSubLines(arr);
    setTlSelection({ kind: "sub", idx: arr.indexOf(newLine) });
  }

  // ── Edit selected subtitle text ────────────────────────────────────────

  function editSelectedSubText(text: string) {
    const sel = stateRef.current.tlSelection;
    if (!sel || sel.kind !== "sub") return;
    setSubLines(prev => prev.map((l, i) => i === sel.idx ? { ...l, text } : l));
  }

  // ── Delete selected timeline item ──────────────────────────────────────

  function deleteSelected() {
    // Marquee multi-selection takes priority — delete the whole box at once
    if (deleteMultiSelected()) return;
    const { tlSelection, clips, mediaItems: mi, selectedMedia: selMedia } = stateRef.current;
    // Media item selected → delete it (storage + DB + state)
    if (selMedia) {
      const item = mi.find(m => m.id === selMedia);
      if (item) { pushHistory(); deleteMediaItem(item); }
      return;
    }
    if (!tlSelection) return;
    pushHistory();
    if (tlSelection.kind === "sub") {
      setSubLines(prev => prev.filter((_, i) => i !== tlSelection.idx));
    } else {
      const clip = clips[tlSelection.idx];
      if (clip) {
        setClips(prev => prev.filter((_, i) => i !== tlSelection.idx));
        setSelectedClips(prev => { const s = new Set(prev); s.delete(clip.id); return s; });
        supabase.from("clips").delete().eq("id", clip.id).then();
      }
    }
    setTlSelection(null);
  }

  // Keep function refs current each render
  splitSubRef.current = splitSubAtPlayhead;
  deleteSelRef.current = deleteSelected;
  cutRef.current = cutAtPlayhead;
  dupRef.current = duplicateSelected;

  // ── AI processing (Web Audio API → WAV → Groq Whisper) ────────────────
  // No FFmpeg download needed — browser decodes audio natively (fast!)

  async function handleStartAI() {
    if (!primaryVideoUrl) {
      setAiError("ยังไม่มีไฟล์วิดีโอ — กด \"เพิ่มไฟล์\" เพื่อเพิ่มวิดีโอก่อน");
      setAiStatus("error");
      return;
    }
    setAiLoading(true);
    setAiStatus("processing");
    setAiError(null);

    try {
      // ── Step 1: decode video audio in-browser ─────────────────────────
      setAiProgress("กำลังดาวน์โหลดวิดีโอ…");
      const res0 = await fetch(primaryVideoUrl);
      if (!res0.ok) throw new Error("โหลดวิดีโอไม่สำเร็จ");
      const arrayBuffer = await res0.arrayBuffer();

      setAiProgress("กำลังแยกไฟล์เสียง…");
      // Pick sample rate based on duration to stay under 25 MB
      // WAV mono 16-bit: sampleRate * 2 bytes/sec
      // 16 kHz → ~1.92 MB/min  →  max ~13 min
      // 8 kHz  → ~0.96 MB/min  →  max ~26 min
      const tempCtx = new AudioContext();
      const decoded = await tempCtx.decodeAudioData(arrayBuffer.slice(0));
      await tempCtx.close();

      const sampleRate = decoded.duration > 13 * 60 ? 8000 : 16000;
      const numSamples = Math.ceil(decoded.duration * sampleRate);

      const offline = new OfflineAudioContext(1, numSamples, sampleRate);
      const src = offline.createBufferSource();
      src.buffer = decoded;
      src.connect(offline.destination);
      src.start();
      const rendered = await offline.startRendering();

      const wavBuffer = audioBufferToWav(rendered);
      const audioFile = new File([wavBuffer], "audio.wav", { type: "audio/wav" });

      // ── Step 2: transcribe via Groq ───────────────────────────────────
      setAiProgress("กำลังถอดเสียง (Groq Whisper)…");
      const form = new FormData();
      form.append("audio", audioFile);

      const res = await fetch(`/api/videos/${id}/process`, {
        method: "POST",
        body: form,
      });
      const data = await res.json();

      if (!res.ok) {
        setAiError(data.error ?? "เริ่มประมวลผลไม่สำเร็จ");
        setAiStatus("error");
        return;
      }

      const newClips: Clip[] = data.clips ?? [];
      setClips(newClips);
      setSelectedClips(new Set(newClips.map((c) => c.id)));
      if (data.subtitle_words?.length) {
        setSubWords(data.subtitle_words);
        setSubLines(groupWordsToLines(data.subtitle_words));
      }
      setAiStatus("completed");
    } catch (e) {
      setAiError(e instanceof Error ? e.message : "เกิดข้อผิดพลาด");
      setAiStatus("error");
    } finally {
      setAiLoading(false);
      setAiProgress("");
    }
  }

  function toggleClip(clipId: string) {
    setSelectedClips((prev) => {
      const next = new Set(prev);
      if (next.has(clipId)) {
        next.delete(clipId);
      } else {
        next.add(clipId);
      }
      return next;
    });
  }

  // ── Export (FFmpeg.wasm) ───────────────────────────────────────────────

  async function handleExport() {
    if (!videoUrl || exporting) return;

    setExporting(true);

    try {
      // Lazy-load FFmpeg to avoid loading it on initial render
      const { FFmpeg } = await import("@ffmpeg/ffmpeg");
      const { fetchFile, toBlobURL } = await import("@ffmpeg/util");

      setExportProgress("กำลังโหลด FFmpeg…");
      const ffmpeg = new FFmpeg();
      ffmpeg.on("progress", ({ progress }) => {
        setExportProgress(
          `กำลังตัด… ${Math.round(progress * 100)}%`
        );
      });

      const baseURL =
        "https://unpkg.com/@ffmpeg/core@0.12.6/dist/esm";
      await ffmpeg.load({
        coreURL: await toBlobURL(
          `${baseURL}/ffmpeg-core.js`,
          "text/javascript"
        ),
        wasmURL: await toBlobURL(
          `${baseURL}/ffmpeg-core.wasm`,
          "application/wasm"
        ),
      });

      setExportProgress("กำลังดาวน์โหลดวิดีโอ…");
      await ffmpeg.writeFile("input.mp4", await fetchFile(videoUrl));

      if (mode === "normal") {
        // Single trim cut
        setExportProgress("กำลังตัดวิดีโอ…");
        await ffmpeg.exec([
          "-i", "input.mp4",
          "-ss", trimStart.toString(),
          "-to", trimEnd.toString(),
          "-c", "copy",
          "output.mp4",
        ]);

        const data = await ffmpeg.readFile("output.mp4");
        download(new Uint8Array(data as unknown as ArrayBuffer), "wemcut-trim.mp4");
      } else {
        // Stitch selected clips
        const toExport = clips.filter((c) => selectedClips.has(c.id));
        if (toExport.length === 0) {
          alert("เลือกคลิปอย่างน้อย 1 คลิปก่อนส่งออก");
          return;
        }

        if (toExport.length === 1) {
          const c = toExport[0];
          setExportProgress("กำลังตัดคลิป…");
          await ffmpeg.exec([
            "-i", "input.mp4",
            "-ss", msToSec(c.start_ms).toString(),
            "-to", msToSec(c.end_ms).toString(),
            "-c", "copy",
            "output.mp4",
          ]);
          const data = await ffmpeg.readFile("output.mp4");
          download(
            new Uint8Array(data as unknown as ArrayBuffer),
            `wemcut-${c.title ?? "clip"}.mp4`
          );
        } else {
          // Cut each clip then concat
          const listLines: string[] = [];
          for (let i = 0; i < toExport.length; i++) {
            const c = toExport[i];
            setExportProgress(
              `กำลังตัดคลิป ${i + 1}/${toExport.length}…`
            );
            await ffmpeg.exec([
              "-i", "input.mp4",
              "-ss", msToSec(c.start_ms).toString(),
              "-to", msToSec(c.end_ms).toString(),
              "-c", "copy",
              `seg${i}.mp4`,
            ]);
            listLines.push(`file 'seg${i}.mp4'`);
          }

          const encoder = new TextEncoder();
          await ffmpeg.writeFile(
            "list.txt",
            encoder.encode(listLines.join("\n"))
          );

          setExportProgress("กำลังรวมคลิป…");
          await ffmpeg.exec([
            "-f", "concat",
            "-safe", "0",
            "-i", "list.txt",
            "-c", "copy",
            "output.mp4",
          ]);
          const data = await ffmpeg.readFile("output.mp4");
          download(new Uint8Array(data as unknown as ArrayBuffer), "wemcut-export.mp4");
        }
      }
    } catch (e) {
      console.error(e);
      alert(`ส่งออกไม่สำเร็จ: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setExporting(false);
      setExportProgress("");
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  function download(bytes: any, name: string) {
    const blob = new Blob([bytes], { type: "video/mp4" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
  }

  // ── Derived ────────────────────────────────────────────────────────────

  const trimStartPct = duration ? (trimStart / duration) * 100 : 0;
  const trimEndPct = duration ? (trimEnd / duration) * 100 : 100;
  const playheadPct = duration ? (currentTime / duration) * 100 : 0;

  // ── Loading state ──────────────────────────────────────────────────────

  if (loadingVideo) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-[#4a4a4a]" />
      </div>
    );
  }

  if (!video) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4">
        <p className="text-sm text-[#6b6b6b]">ไม่พบวิดีโอ</p>
        <Link
          href="/studio"
          className="text-sm text-white/40 underline hover:text-white/70"
        >
          กลับไปคลัง
        </Link>
      </div>
    );
  }

  // ── Render ─────────────────────────────────────────────────────────────

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[#080808] text-white">

      {/* ── Top bar ── */}
      <nav className="flex h-12 shrink-0 items-center justify-between border-b border-white/[0.05] bg-[#0c0c0c] px-4">
        <div className="flex items-center gap-3">
          <Link
            href="/studio"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#2a2a2a] text-[#6b6b6b] transition-colors hover:border-[#3a3a3a] hover:text-white"
          >
            <ChevronLeft className="h-5 w-5" />
          </Link>
          <span className="brand text-lg text-white">WemCut</span>
          <span className="max-w-[240px] truncate text-sm font-medium text-white/70">
            {video.title}
          </span>
        </div>

        {/* Mode toggle */}
        <div className="flex items-center gap-1 rounded-lg border border-[#2a2a2a] bg-[#0e0e0e] p-1">
          <button
            onClick={() => setMode("normal")}
            className={`flex items-center gap-2 rounded-md px-4 py-1.5 text-sm font-medium transition-colors ${
              mode === "normal" ? "bg-[#1f1f1f] text-white" : "text-[#6b6b6b] hover:text-white"
            }`}
          >
            <Scissors className="h-4 w-4" />
            ตัดต่อ
          </button>
          <button
            onClick={() => setMode("ai")}
            className={`flex items-center gap-2 rounded-md px-4 py-1.5 text-sm font-medium transition-colors ${
              mode === "ai" ? "bg-[#1f1f1f] text-white" : "text-[#6b6b6b] hover:text-white"
            }`}
          >
            <Sparkles className="h-4 w-4" />
            AI Edit
          </button>
          {subLines.length > 0 && (
            <button
              onClick={() => setMode("sub")}
              className={`flex items-center gap-2 rounded-md px-4 py-1.5 text-sm font-medium transition-colors ${
                mode === "sub" ? "bg-[#1f1f1f] text-white" : "text-[#6b6b6b] hover:text-white"
              }`}
            >
              <Captions className="h-4 w-4" />
              ซับไตเติ้ล
            </button>
          )}
        </div>

        {/* Export */}
        <button
          onClick={handleExport}
          disabled={exporting}
          className="flex items-center gap-2 rounded-lg bg-white px-5 py-2 text-sm font-semibold text-black transition-all hover:bg-white/90 disabled:opacity-40"
        >
          {exporting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              {exportProgress}
            </>
          ) : (
            <>
              <Download className="h-4 w-4" />
              ส่งออก
            </>
          )}
        </button>
      </nav>

      {/* ── Body: 3 columns ── */}
      <div className="flex flex-1 min-h-0 overflow-hidden">

        {/* LEFT: Media panel (or AI panel when mode=ai) */}
        <div className="flex w-56 shrink-0 flex-col border-r border-white/[0.05] bg-[#0c0c0c]">
          <input
            ref={addMediaRef}
            type="file"
            accept="video/*,audio/*,image/*"
            multiple
            className="hidden"
            onChange={e => { if (e.target.files?.length) handleAddMediaFiles(e.target.files); }}
          />

          {/* ── AI Edit panel (mode = ai) ── */}
          {mode === "ai" ? (
            <AIPanel
              aiStatus={aiStatus}
              aiLoading={aiLoading}
              aiError={aiError}
              aiProgress={aiProgress}
              clips={clips}
              selectedClips={selectedClips}
              toggleClip={toggleClip}
              onStartAI={handleStartAI}
              onClipClick={(c) => seek(msToSec(c.start_ms))}
            />
          ) : (/* ── Media panel (normal/sub mode) ── */
          <>
          {/* Panel header */}
          <div className="flex items-center justify-between border-b border-white/[0.04] px-3 py-2.5">
            <span className="text-[11px] font-semibold uppercase tracking-widest text-[#3a3a3a]">สื่อ</span>
            <button
              onClick={() => addMediaRef.current?.click()}
              disabled={mediaUploading}
              className="flex items-center gap-1 rounded-md border border-[#1f1f1f] px-2 py-1 text-[11px] text-[#555] transition-colors hover:border-[#2a2a2a] hover:text-white disabled:opacity-40"
            >
              {mediaUploading ? <Loader2 className="h-3 w-3 animate-spin" /> : <FilePlus className="h-3 w-3" />}
              เพิ่มไฟล์
            </button>
          </div>

          {/* Media list */}
          <div className="flex-1 overflow-y-auto">
            {mediaItems.length === 0 ? (
              <div
                className="flex flex-col items-center justify-center gap-2 py-10 text-center"
                onClick={() => addMediaRef.current?.click()}
              >
                <FilePlus className="h-7 w-7 text-[#2a2a2a]" strokeWidth={1} />
                <p className="text-[11px] text-[#333]">กด "เพิ่มไฟล์" เพื่อ<br/>เพิ่มวิดีโอ เสียง หรือรูป</p>
              </div>
            ) : (
              <div className="p-2 space-y-1">
                {(["video","audio","image"] as const).map(cat => {
                  const items = mediaItems.filter(m => m.type === cat);
                  if (!items.length) return null;
                  const Icon = cat === "video" ? Film : cat === "audio" ? Music : ImageIcon;
                  const label = cat === "video" ? "วิดีโอ" : cat === "audio" ? "เสียง" : "รูปภาพ";
                  return (
                    <div key={cat}>
                      <p className="mb-1 mt-2 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[#333]">
                        <Icon className="h-2.5 w-2.5" /> {label}
                      </p>
                      {items.map(m => {
                        const pub = supabase.storage.from("media").getPublicUrl(m.source_ref).data.publicUrl;
                        return (
                          <div
                            key={m.id}
                            draggable
                            onDragStart={e => {
                              e.dataTransfer.setData("application/x-wemcut-media", m.id);
                              e.dataTransfer.effectAllowed = "move";
                            }}
                            className="group flex cursor-grab items-center gap-2 rounded-lg p-1.5 hover:bg-[#141414] active:cursor-grabbing"
                          >
                            {cat === "image" ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={pub} alt="" className="h-8 w-10 shrink-0 rounded object-cover bg-[#1a1a1a]" />
                            ) : (
                              <div className="flex h-8 w-10 shrink-0 items-center justify-center rounded bg-[#1a1a1a]">
                                <Icon className="h-4 w-4 text-[#3a3a3a]" />
                              </div>
                            )}
                            <div className="flex-1 min-w-0">
                              <p className="truncate text-[11px] text-[#aaa]">{m.name}</p>
                              {m.duration_ms && <p className="text-[10px] text-[#3a3a3a]">{Math.round(m.duration_ms/1000)}s</p>}
                            </div>
                            <button
                              onClick={() => deleteMediaItem(m)}
                              className="hidden h-5 w-5 items-center justify-center rounded text-[#333] hover:text-red-400 group-hover:flex"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* AI clips hint (shown in media panel when clips exist) */}
          {clips.length > 0 && (
            <div className="border-t border-white/[0.04] p-2">
              <button
                onClick={() => setMode("ai")}
                className="w-full rounded-lg border border-[#1f1f1f] py-1.5 text-[11px] text-[#444] hover:text-white transition-colors"
              >
                <Sparkles className="mr-1 inline h-3 w-3" />
                ดู AI คลิป ({clips.length})
              </button>
            </div>
          )}
          </>)}
        </div>

        {/* CENTER: Video + Controls */}
        <div className="flex flex-1 flex-col min-w-0 min-h-0">

          {/* Video preview — fills available space */}
          <div className="flex-1 min-h-0 overflow-hidden bg-[#111]">
            {/* Outer: full space, centres the canvas */}
            <div
                ref={canvasContainerRef}
                className="flex h-full w-full items-center justify-center overflow-hidden p-4 bg-[#0d0d0d]"
                onClick={() => { setSubOverlaySelected(false); setSelectedMedia(null); }}
              >
                {/* Canvas: pixel-perfect size from project aspect ratio */}
                <div
                  ref={videoWrapRef}
                  className="relative overflow-hidden rounded bg-black shadow-2xl ring-1 ring-white/5"
                  style={canvasSize
                    ? { width: canvasSize.w, height: canvasSize.h, flexShrink: 0 }
                    : { width: "100%", height: "100%", maxWidth: "100%", maxHeight: "100%" }
                  }
                >
                  {/* Primary video: first video media item, else legacy videoUrl */}
                  <video
                    ref={videoRef}
                    src={primaryVideoUrl}
                    crossOrigin="anonymous"
                    className="absolute inset-0 h-full w-full"
                    style={{ objectFit: "contain" }}
                    onTimeUpdate={e => setCurrentTime(e.currentTarget.currentTime)}
                    onLoadedMetadata={e => {
                      const v = e.currentTarget;
                      setDuration(v.duration);
                      setTrimEnd(v.duration);
                    }}
                    onPlay={() => setPlaying(true)}
                    onPause={() => setPlaying(false)}
                    muted={muted}
                  />

                  {/* ── Media items overlay (images / secondary videos) ── */}
                  {/* Show all non-primary media as overlays; filter by time only when playing */}
                  {mediaItems.filter(m => (m.type === "image") && (!playing || (nowMs >= m.start_ms && nowMs <= m.end_ms))).map(m => {
                    const publicUrl = supabase.storage.from("media").getPublicUrl(m.source_ref).data.publicUrl;
                    const isSelected = selectedMedia === m.id;
                    function startMediaDrag(e: React.MouseEvent) {
                      e.preventDefault(); e.stopPropagation();
                      const wrap = videoWrapRef.current; if (!wrap) return;
                      pushHistory();
                      const rect = wrap.getBoundingClientRect();
                      const sx = e.clientX; const sy = e.clientY;
                      const ox = m.canvas_x; const oy = m.canvas_y;
                      let last: MediaPatch = {};
                      function onMove(me: MouseEvent) {
                        const dx = ((me.clientX - sx) / rect.width) * 100;
                        const dy = ((me.clientY - sy) / rect.height) * 100;
                        last = { canvas_x: Math.max(0, Math.min(100 - m.canvas_w, ox + dx)), canvas_y: Math.max(0, Math.min(100 - m.canvas_h, oy + dy)) };
                        updateMediaLocal(m.id, last);
                      }
                      function onUp() {
                        window.removeEventListener("mousemove", onMove); window.removeEventListener("mouseup", onUp);
                        if (Object.keys(last).length) persistMedia(m.id, last);
                      }
                      window.addEventListener("mousemove", onMove); window.addEventListener("mouseup", onUp);
                    }
                    function startMediaResize(e: React.MouseEvent) {
                      e.preventDefault(); e.stopPropagation();
                      const wrap = videoWrapRef.current; if (!wrap) return;
                      pushHistory();
                      const rect = wrap.getBoundingClientRect();
                      const sx = e.clientX; const sy = e.clientY;
                      const ow = m.canvas_w; const oh = m.canvas_h;
                      let last: MediaPatch = {};
                      function onMove(me: MouseEvent) {
                        const dw = ((me.clientX - sx) / rect.width) * 100;
                        const dh = ((me.clientY - sy) / rect.height) * 100;
                        last = { canvas_w: Math.max(5, ow + dw), canvas_h: Math.max(5, oh + dh) };
                        updateMediaLocal(m.id, last);
                      }
                      function onUp() {
                        window.removeEventListener("mousemove", onMove); window.removeEventListener("mouseup", onUp);
                        if (Object.keys(last).length) persistMedia(m.id, last);
                      }
                      window.addEventListener("mousemove", onMove); window.addEventListener("mouseup", onUp);
                    }
                    return (
                      <div
                        key={m.id}
                        className={`absolute select-none ${isSelected ? "ring-2 ring-white/60" : ""}`}
                        style={{ left: `${m.canvas_x}%`, top: `${m.canvas_y}%`, width: `${m.canvas_w}%`, height: `${m.canvas_h}%`, cursor: isSelected ? "grab" : "pointer", zIndex: 5 }}
                        onClick={e => { e.stopPropagation(); setSelectedMedia(m.id); }}
                        onMouseDown={isSelected ? startMediaDrag : undefined}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={publicUrl} alt={m.name} className="h-full w-full object-contain" draggable={false} />
                        {isSelected && (
                          <div
                            className="absolute bottom-0 right-0 h-4 w-4 cursor-se-resize rounded-tl bg-white/30"
                            onMouseDown={e => { e.stopPropagation(); startMediaResize(e); }}
                          />
                        )}
                      </div>
                    );
                  })}

                  {/* ── Subtitle overlay — draggable, resizable ── */}
                  {showSubs && (() => {
                    const isWM = subStyle.displayMode === "word";
                    const content = isWM ? activeWord?.text : (inSilentGap ? null : activeSub?.text);
                    const key = isWM ? (activeWord?.start ?? -1) : (activeSub?.start ?? -1);
                    if (!content) return null;

                    const pc = PRESET_CSS[subStyle.preset];
                    // Position: free-drag overrides preset
                    const posX = subFreePos?.x ?? { left: 5, center: 50, right: 95 }[subStyle.horizontal];
                    const posY = subFreePos?.y ?? { top: 8, center: 50, bottom: 88 }[subStyle.vertical];
                    const fontSize = subFreePx ?? FONT_SIZE_PX[subStyle.fontSize];
                    const tx = posY > 40 && posY < 60 ? "translate(-50%,-50%)" : "translateX(-50%)";
                    const ta = { left: "left", center: "center", right: "right" }[subStyle.horizontal] as React.CSSProperties["textAlign"];

                    function startSubDrag(e: React.MouseEvent) {
                      e.preventDefault();
                      e.stopPropagation();
                      const wrap = videoWrapRef.current;
                      if (!wrap) return;
                      const rect = wrap.getBoundingClientRect();
                      const sx = e.clientX; const sy = e.clientY;
                      const spx = posX; const spy = posY;
                      function onMove(me: MouseEvent) {
                        const dx = ((me.clientX - sx) / rect.width)  * 100;
                        const dy = ((me.clientY - sy) / rect.height) * 100;
                        setSubFreePos({
                          x: Math.max(2, Math.min(98, spx + dx)),
                          y: Math.max(2, Math.min(98, spy + dy)),
                        });
                      }
                      function onUp() {
                        window.removeEventListener("mousemove", onMove);
                        window.removeEventListener("mouseup", onUp);
                      }
                      window.addEventListener("mousemove", onMove);
                      window.addEventListener("mouseup", onUp);
                    }

                    function onSubWheel(e: React.WheelEvent) {
                      e.preventDefault();
                      e.stopPropagation();
                      setSubFreePx(px => Math.max(10, Math.min(96, (px ?? fontSize) - e.deltaY * 0.08)));
                    }

                    return (
                      <div
                        className="absolute select-none"
                        style={{
                          top: `${posY}%`,
                          left: `${posX}%`,
                          transform: tx,
                          zIndex: 10,
                          textAlign: ta,
                          maxWidth: "90%",
                          cursor: subOverlaySelected ? "grab" : "pointer",
                        }}
                        onClick={e => { e.stopPropagation(); setSubOverlaySelected(true); }}
                        onMouseDown={subOverlaySelected ? startSubDrag : undefined}
                        onWheel={subOverlaySelected ? onSubWheel : undefined}
                      >
                        {/* Selection ring */}
                        {subOverlaySelected && (
                          <div className="pointer-events-none absolute -inset-2 rounded border border-dashed border-white/60 ring-1 ring-white/20" />
                        )}
                        <span
                          key={key}
                          className={`inline-block max-w-full break-words ${pc.wrap} ${pc.text} ${ANIM_CLASS[subStyle.animation]} leading-snug`}
                          style={{
                            fontSize,
                            ...(pc.shadow !== "none" ? { textShadow: pc.shadow } : {}),
                          }}
                        >
                          {content}
                        </span>
                        {/* Resize hint when selected */}
                        {subOverlaySelected && (
                          <div className="pointer-events-none mt-1 flex items-center justify-center gap-1 opacity-60">
                            <span className="rounded bg-black/70 px-1.5 py-0.5 text-[9px] text-white/80">เลื่อน scroll เพื่อปรับขนาด</span>
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
              </div>
          </div>

          {/* Playback controls */}
          <div className="flex h-14 shrink-0 items-center gap-2 border-t border-white/[0.05] bg-[#0c0c0c] px-5">
            <button onClick={() => skip(-5)} className="flex h-9 w-9 items-center justify-center rounded text-[#444] hover:text-white transition-colors"><SkipBack className="h-5 w-5" /></button>
            <button onClick={togglePlay} className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 text-white hover:border-white/30 transition-colors">
              {playing ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5 translate-x-[1px]" />}
            </button>
            <button onClick={() => skip(5)} className="flex h-9 w-9 items-center justify-center rounded text-[#444] hover:text-white transition-colors"><SkipForward className="h-5 w-5" /></button>
            <span className="ml-2 font-mono text-sm font-semibold text-[#666]">
              {fmtTime(currentTime)}<span className="text-[#333] mx-1">/</span>{fmtTime(duration)}
            </span>
            <div className="ml-auto flex items-center gap-1">
              {subLines.length > 0 && (
                <button onClick={() => setShowSubs(s => !s)} className={`flex h-9 w-9 items-center justify-center rounded transition-colors ${showSubs ? "text-white" : "text-[#333]"}`}>
                  {showSubs ? <Captions className="h-4 w-4" /> : <CaptionsOff className="h-4 w-4" />}
                </button>
              )}
              <button onClick={() => setMuted(m => !m)} className="flex h-9 w-9 items-center justify-center rounded text-[#444] hover:text-white transition-colors">
                {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
              <span className="ml-3 hidden text-[10px] text-[#252525] lg:block">Space · ←→ · S=Split · Del</span>
            </div>
          </div>
        </div>

        {/* RIGHT: Properties panel */}
        <div className="w-72 shrink-0 overflow-y-auto border-l border-white/[0.05] bg-[#0c0c0c]">
          {mode === "sub" ? (
            <SubtitlePanel subStyle={subStyle} setSubStyle={setSubStyle} subLines={subLines} currentTime={currentTime} onSplit={splitSubAtPlayhead} showSubs={showSubs} onToggleSubs={() => setShowSubs(s => !s)} onResetPos={() => { setSubFreePos(null); setSubFreePx(null); }} subFreePos={subFreePos} subFreePx={subFreePx} subSyncMs={subSyncMs} setSubSyncMs={setSubSyncMs} />
          ) : (
            <NormalPanel trimStart={trimStart} trimEnd={trimEnd} duration={duration} setTrimStart={setTrimStart} setTrimEnd={setTrimEnd} seek={seek} />
          )}
        </div>
      </div>

      {/* ── Bottom Timeline ── */}
      <div className="relative shrink-0 border-t border-white/[0.05] bg-[#0b0b0b]" style={{ height: tlHeight }}>

          {/* Floating text editor — shown when a subtitle segment is selected */}
          {tlSelection?.kind === "sub" && subLines[tlSelection.idx] && (
            <div className="absolute -top-14 left-1/2 z-30 flex w-[min(560px,90%)] -translate-x-1/2 items-center gap-2 rounded-xl border border-[#333] bg-[#181818] px-3 py-2 shadow-2xl">
              <Captions className="h-4 w-4 shrink-0 text-[#666]" />
              <input
                value={subLines[tlSelection.idx].text}
                onFocus={pushHistory}
                onChange={e => editSelectedSubText(e.target.value)}
                onKeyDown={e => { if (e.key === "Enter" || e.key === "Escape") setTlSelection(null); e.stopPropagation(); }}
                placeholder="พิมพ์ข้อความ…"
                className="flex-1 bg-transparent text-sm text-white placeholder-[#444] outline-none"
              />
              <span className="shrink-0 font-mono text-[10px] text-[#444]">
                {fmtTime(subLines[tlSelection.idx].start / 1000)}–{fmtTime(subLines[tlSelection.idx].end / 1000)}
              </span>
              <button
                onClick={() => setTlSelection(null)}
                className="shrink-0 rounded-md bg-white px-2.5 py-1 text-[11px] font-semibold text-black hover:opacity-90"
              >
                เสร็จ
              </button>
            </div>
          )}

          {/* Resize handle */}
          <div onMouseDown={handleTimelineResize} className="flex h-2 cursor-ns-resize items-center justify-center group">
            <div className="h-0.5 w-14 rounded-full bg-white/5 group-hover:bg-white/15 transition-colors" />
          </div>

          {/* Toolbar — main actions centred, zoom on the right */}
          <div className="relative flex h-11 shrink-0 items-center border-b border-white/[0.06] px-3">

            {/* Hint (left) */}
            <div className="hidden font-mono text-[9px] text-[#2a2a2a] lg:block">
              Ctrl+X=ตัด · Ctrl+D=ก็อป · Del=ลบ · Ctrl+Z=ย้อน · ลากกรอบ=เลือกหลายอัน
            </div>

            {/* CENTER: Undo / Redo / Cut / Delete */}
            <div className="absolute left-1/2 flex -translate-x-1/2 items-center gap-2">
              <button
                onClick={() => undoRef.current()}
                disabled={!canUndo}
                title="ย้อนกลับ (Ctrl+Z)"
                className="flex h-8 items-center gap-1.5 rounded-lg border border-[#2e2e2e] bg-[#161616] px-3 text-xs font-semibold text-[#bbb] transition-colors hover:border-[#444] hover:bg-[#1f1f1f] hover:text-white disabled:cursor-not-allowed disabled:opacity-35"
              >
                <svg className="h-4 w-4" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M2 6h7a4 4 0 0 1 0 8H5" /><path d="M2 6l3-3M2 6l3 3" />
                </svg>
                ย้อนกลับ
              </button>
              <button
                onClick={() => redoRef.current()}
                disabled={!canRedo}
                title="ย้อนไปข้างหน้า (Ctrl+Y)"
                className="flex h-8 items-center gap-1.5 rounded-lg border border-[#2e2e2e] bg-[#161616] px-3 text-xs font-semibold text-[#bbb] transition-colors hover:border-[#444] hover:bg-[#1f1f1f] hover:text-white disabled:cursor-not-allowed disabled:opacity-35"
              >
                <svg className="h-4 w-4" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M14 6H7a4 4 0 0 0 0 8h4" /><path d="M14 6l-3-3M14 6l-3 3" />
                </svg>
                ไปข้างหน้า
              </button>

              <div className="mx-1 h-5 w-px bg-white/10" />

              <button
                onClick={() => cutRef.current()}
                title="ตัด / แบ่ง ตรงตำแหน่ง Playhead (Ctrl+X หรือ S)"
                className="flex h-8 items-center gap-1.5 rounded-lg border border-[#2e2e2e] bg-[#161616] px-3 text-xs font-semibold text-[#bbb] transition-colors hover:border-[#444] hover:bg-[#1f1f1f] hover:text-white"
              >
                <Scissors className="h-4 w-4" /> ตัด
              </button>
              <button
                onClick={addTextAtPlayhead}
                title="เพิ่มข้อความใหม่ตรงตำแหน่ง Playhead"
                className="flex h-8 items-center gap-1.5 rounded-lg border border-[#2e2e2e] bg-[#161616] px-3 text-xs font-semibold text-[#bbb] transition-colors hover:border-[#444] hover:bg-[#1f1f1f] hover:text-white"
              >
                <Captions className="h-4 w-4" /> + ข้อความ
              </button>
              <button
                onClick={() => deleteSelRef.current()}
                disabled={!tlSelection && !selectedMedia && !multiSel}
                title="ลบรายการที่เลือก (Delete)"
                className="flex h-8 items-center gap-1.5 rounded-lg border border-red-900/40 bg-[#1a1010] px-3 text-xs font-semibold text-red-400 transition-colors hover:border-red-700/60 hover:bg-red-950/40 hover:text-red-300 disabled:cursor-not-allowed disabled:opacity-35"
              >
                <Trash2 className="h-4 w-4" /> ลบ
              </button>
            </div>

            {/* RIGHT: Zoom */}
            <div className="ml-auto flex items-center gap-1">
              <button onClick={() => setZoomLevel(z => Math.max(1, z / 1.35))} className="flex h-7 w-7 items-center justify-center rounded text-base font-bold text-[#555] hover:text-white transition-colors">−</button>
              <span className="w-10 text-center font-mono text-[10px] text-[#555]">{zoomLevel.toFixed(1)}×</span>
              <button onClick={() => setZoomLevel(z => Math.min(20, z * 1.35))} className="flex h-7 w-7 items-center justify-center rounded text-base font-bold text-[#555] hover:text-white transition-colors">+</button>
              <button onClick={() => setZoomLevel(1)} className="rounded px-1.5 py-1 text-[9px] font-semibold uppercase tracking-widest text-[#454545] hover:text-white transition-colors">FIT</button>
            </div>
          </div>

          {/* Tracks */}
          <div className="flex overflow-hidden" style={{ height: `calc(${tlHeight}px - 54px)` }}>

            {/* Track labels */}
            <div className="flex w-16 shrink-0 flex-col gap-1.5 py-4 pl-4">
              <div className="flex h-11 items-center"><span className="text-[9px] font-bold uppercase tracking-widest text-[#282828]">VIDEO</span></div>
              {subLines.length > 0 && <div className="flex h-11 items-center"><span className="text-[9px] font-bold uppercase tracking-widest text-[#282828]">TEXT</span></div>}
              {clips.length > 0 && <div className="flex h-11 items-center"><span className="text-[9px] font-bold uppercase tracking-widest text-[#282828]">CLIPS</span></div>}
            </div>

            {/* Scrollable zoomed content */}
            <div
              ref={tlScrollRef}
              className={`flex-1 overflow-x-auto overflow-y-hidden py-4 pr-4 transition-colors ${tlDrag ? "rounded-lg bg-cyan-400/[0.05] ring-2 ring-inset ring-cyan-400/50" : ""}`}
              onWheel={handleTlWheel}
              onDragOver={handleTlDragOver}
              onDragLeave={handleTlDragLeave}
              onDrop={handleTlDrop}
            >
              <div
                ref={tlContentRef}
                className="relative h-full select-none"
                style={{ width: `${zoomLevel * 100}%`, minWidth: "100%" }}
                onClick={handleTimelineClick}
                onMouseDown={startMarquee}
              >
                {/* Marquee selection box */}
                {marquee && (
                  <div
                    className="pointer-events-none absolute z-50 rounded border border-cyan-400 bg-cyan-400/10 shadow-[0_0_10px_rgba(34,211,238,0.35)]"
                    style={{ left: marquee.x, top: marquee.y, width: marquee.w, height: marquee.h }}
                  />
                )}
                {/* Ruler ticks */}
                {duration > 0 && (() => {
                  const iv = zoomLevel >= 8 ? 1 : zoomLevel >= 3 ? 2 : duration <= 60 ? 5 : duration <= 180 ? 10 : duration <= 600 ? 30 : 60;
                  const ts: number[] = [];
                  for (let t = 0; t <= duration; t += iv) ts.push(t);
                  return ts.map(t => (
                    <div key={t} className="pointer-events-none absolute top-0" style={{ left: `${(t / duration) * 100}%` }}>
                      <div className="h-2 w-px bg-[#1e1e1e]" />
                      <span className="absolute top-2 -translate-x-1/2 text-[8px] leading-none text-[#282828]">{fmtTime(t)}</span>
                    </div>
                  ));
                })()}

                {/* Drop indicator — glowing line at the drop position */}
                {tlDrag && (
                  <div
                    className="pointer-events-none absolute inset-y-0 z-40 w-0.5 -translate-x-1/2 bg-cyan-400 shadow-[0_0_12px_2px_rgba(34,211,238,0.8)]"
                    style={{ left: `${tlDrag.pct}%` }}
                  >
                    <div className="absolute -top-1 left-1/2 h-2.5 w-2.5 -translate-x-1/2 rotate-45 bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.9)]" />
                    <div className="absolute left-2 top-3 whitespace-nowrap rounded bg-cyan-400 px-1.5 py-0.5 text-[9px] font-bold text-black shadow-lg">
                      {fmtTime(tlDrag.ms / 1000)}
                    </div>
                  </div>
                )}

                {/* Playhead */}
                {duration > 0 && (
                  <div className="pointer-events-none absolute inset-y-0 z-30 w-px bg-red-500" style={{ left: `${playheadPct}%` }}>
                    <div className="absolute -left-[3.5px] -top-0.5 h-2 w-2 rounded-full bg-red-500" />
                  </div>
                )}

                {/* VIDEO track */}
                <div className="absolute left-0 right-0 top-6 h-11">
                  <div className="relative h-full rounded-md bg-[#141414]" onClick={e => { e.stopPropagation(); setTlSelection(null); }}>
                    <div className="absolute inset-y-1.5 left-0 right-0 rounded bg-[#1c2230]/80 ring-1 ring-inset ring-blue-500/10" />
                    <div
                      className="absolute inset-y-1.5 rounded bg-blue-500/25 ring-1 ring-inset ring-blue-400/30"
                      style={{ left: `${trimStartPct}%`, right: `${100 - trimEndPct}%` }}
                    />
                    <div className="absolute inset-y-0 z-10 flex w-3 cursor-ew-resize items-center justify-center" style={{ left: `calc(${trimStartPct}% - 6px)` }} onMouseDown={e => handleTrimDrag("start", e)}>
                      <div className="h-7 w-0.5 rounded-full bg-blue-400/70" />
                    </div>
                    <div className="absolute inset-y-0 z-10 flex w-3 cursor-ew-resize items-center justify-center" style={{ left: `calc(${trimEndPct}% - 6px)` }} onMouseDown={e => handleTrimDrag("end", e)}>
                      <div className="h-7 w-0.5 rounded-full bg-blue-400/70" />
                    </div>
                  </div>
                </div>

                {/* TEXT track */}
                {subLines.length > 0 && (
                  <div className="absolute left-0 right-0 h-11" style={{ top: 6 + 44 + 6 }}>
                    <div className="relative h-full rounded-md bg-[#141414]">
                      {subLines.map((line, i) => {
                        const left  = duration ? (line.start / 1000 / duration) * 100 : 0;
                        const width = duration ? Math.max(0.3, ((line.end - line.start) / 1000 / duration) * 100) : 0;
                        const isSel = tlSelection?.kind === "sub" && tlSelection.idx === i;
                        const inBox = multiSel?.subs.includes(i);
                        return (
                          <div
                            key={i}
                            className={`absolute inset-y-1.5 cursor-grab rounded ${inBox ? "bg-cyan-500/40 ring-2 ring-cyan-300 shadow-[0_0_8px_rgba(34,211,238,0.4)]" : isSel ? "bg-amber-500/40 ring-2 ring-white shadow-[0_0_8px_rgba(255,255,255,0.3)]" : "bg-amber-500/20 ring-1 ring-amber-500/15 hover:bg-amber-500/30"}`}
                            style={{ left: `${left}%`, width: `${width}%` }}
                            onClick={e => { e.stopPropagation(); setTlSelection({ kind: "sub", idx: i }); }}
                          >
                            <div className="absolute inset-y-0 left-0 w-2 cursor-ew-resize rounded-l" onMouseDown={e => startSubDrag("sub-left", i, e)} />
                            <div className="absolute inset-y-0 left-2 right-2 cursor-grab overflow-hidden active:cursor-grabbing" onMouseDown={e => startSubDrag("sub-move", i, e)}>
                              <span className="block truncate px-1 pt-1.5 text-[8px] leading-none text-amber-200/50">{line.text.slice(0, 14)}</span>
                            </div>
                            <div className="absolute inset-y-0 right-0 w-2 cursor-ew-resize rounded-r" onMouseDown={e => startSubDrag("sub-right", i, e)} />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* CLIPS track */}
                {clips.length > 0 && (
                  <div className="absolute left-0 right-0 h-11" style={{ top: 6 + 44 + (subLines.length > 0 ? 44 + 6 : 0) + 6 }}>
                    <div className="relative h-full rounded-md bg-[#141414]">
                      {clips.map((clip, i) => {
                        const CL = ["bg-blue-500/25 ring-blue-500/20","bg-purple-500/25 ring-purple-500/20","bg-emerald-500/25 ring-emerald-500/20","bg-rose-500/25 ring-rose-500/20","bg-orange-500/25 ring-orange-500/20"];
                        const left  = duration ? (msToSec(clip.start_ms) / duration) * 100 : 0;
                        const width = duration ? Math.max(0.3, ((msToSec(clip.end_ms) - msToSec(clip.start_ms)) / duration) * 100) : 0;
                        const isSel = tlSelection?.kind === "clip" && tlSelection.idx === i;
                        const inBox = multiSel?.clips.includes(i);
                        return (
                          <div
                            key={clip.id}
                            className={`absolute inset-y-1.5 cursor-pointer rounded transition-all ${CL[i % CL.length]} ${selectedClips.has(clip.id) ? "opacity-100" : "opacity-25"} ${inBox ? "ring-2 ring-cyan-300 opacity-100 shadow-[0_0_8px_rgba(34,211,238,0.4)]" : isSel ? "ring-2 ring-white shadow-[0_0_8px_rgba(255,255,255,0.3)]" : "ring-1"}`}
                            style={{ left: `${left}%`, width: `${width}%` }}
                            onClick={e => { e.stopPropagation(); setTlSelection({ kind: "clip", idx: i }); toggleClip(clip.id); }}
                          >
                            <span className="block truncate px-1 pt-1.5 text-[8px] leading-none text-white/35">{clip.title?.slice(0, 10) ?? `C${i+1}`}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* MEDIA tracks — rows by track_index; drag items left/right for time, up/down to change row */}
                {mediaItems.length > 0 && (() => {
                  const ROW = 44 + 6;
                  const trackCount = Math.max(...mediaItems.map(m => m.track_index)) + 1;
                  const baseOffset = 6 + 44 +
                    (subLines.length > 0 ? 44 + 6 : 0) +
                    (clips.length > 0 ? 44 + 6 : 0) + 6;
                  const totalDur = Math.max(duration * 1000, ...mediaItems.map(m => m.end_ms));
                  const itemColor = (t: MediaItem["type"]) =>
                    t === "video" ? "bg-sky-500/20 ring-sky-400/20" : t === "audio" ? "bg-green-500/20 ring-green-400/20" : "bg-amber-500/20 ring-amber-400/20";
                  return Array.from({ length: trackCount }, (_, ti) => {
                    const items = mediaItems.filter(m => m.track_index === ti);
                    return (
                      <div key={ti} className="absolute left-0 right-0 h-11" style={{ top: baseOffset + ti * ROW }}>
                        <div className="relative h-full rounded-md bg-[#101014]">
                          {items.map(m => {
                            const left  = totalDur ? (m.start_ms / totalDur) * 100 : 0;
                            const width = totalDur ? Math.max(0.5, ((m.end_ms - m.start_ms) / totalDur) * 100) : 0;
                            function startItemDrag(e: React.MouseEvent) {
                              e.preventDefault(); e.stopPropagation();
                              const cont = tlContentRef.current; if (!cont || !totalDur) return;
                              pushHistory();
                              const rect = cont.getBoundingClientRect();
                              const sx = e.clientX; const sy = e.clientY;
                              const origStart = m.start_ms; const len = m.end_ms - m.start_ms;
                              const origTrack = m.track_index;
                              let last: MediaPatch = {};
                              function onMove(me: MouseEvent) {
                                const dx = ((me.clientX - sx) / rect.width) * totalDur;
                                const ns = Math.max(0, origStart + dx);
                                // Vertical: one row per ROW px — move to another track, or one new row below
                                const rowDelta = Math.round((me.clientY - sy) / ROW);
                                const nt = Math.min(trackCount, Math.max(0, origTrack + rowDelta));
                                last = { start_ms: Math.round(ns), end_ms: Math.round(ns + len), track_index: nt };
                                updateMediaLocal(m.id, last);
                              }
                              function onUp() {
                                window.removeEventListener("mousemove", onMove); window.removeEventListener("mouseup", onUp);
                                if (Object.keys(last).length) persistMedia(m.id, last);
                              }
                              window.addEventListener("mousemove", onMove); window.addEventListener("mouseup", onUp);
                            }
                            const isSelMedia = selectedMedia === m.id;
                            const inBox = multiSel?.media.includes(m.id);
                            return (
                              <div
                                key={m.id}
                                className={`absolute inset-y-1 cursor-grab rounded transition-shadow active:cursor-grabbing ${itemColor(m.type)} ${inBox ? "ring-2 ring-cyan-300 shadow-[0_0_8px_rgba(34,211,238,0.4)]" : isSelMedia ? "ring-2 ring-white shadow-[0_0_8px_rgba(255,255,255,0.3)]" : "ring-1"}`}
                                style={{ left: `${left}%`, width: `${width}%` }}
                                onMouseDown={startItemDrag}
                                onClick={e => { e.stopPropagation(); setSelectedMedia(m.id); }}
                              >
                                <span className="block truncate px-1 pt-1 text-[9px] leading-none text-white/50">{m.name.slice(0, 12)}</span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  });
                })()}
              </div>
            </div>
          </div>
        </div>
    </div>
  );
}

// ── Normal Panel ──────────────────────────────────────────────────────────

function NormalPanel({
  trimStart,
  trimEnd,
  duration,
  setTrimStart,
  setTrimEnd,
  seek,
}: {
  trimStart: number;
  trimEnd: number;
  duration: number;
  setTrimStart: (v: number) => void;
  setTrimEnd: (v: number) => void;
  seek: (v: number) => void;
}) {
  return (
    <div className="space-y-6 p-5">
      <p className="text-[11px] font-bold uppercase tracking-widest text-[#383838]">ตัดต่อ</p>

      {/* Duration display */}
      <div className="rounded-xl border border-[#1a1a1a] bg-[#111] p-4">
        <p className="text-xs font-medium text-[#383838]">ความยาวที่เลือก</p>
        <p className="mt-1 font-mono text-2xl font-bold text-white">{fmtTime(trimEnd - trimStart)}</p>
      </div>

      {/* Trim sliders */}
      <div className="space-y-5">
        <div>
          <div className="mb-2 flex items-center justify-between">
            <label className="text-sm font-semibold text-[#555]">เริ่มต้น</label>
            <span className="font-mono text-sm font-bold text-white">{fmtTime(trimStart)}</span>
          </div>
          <input type="range" min={0} max={duration} step={0.1} value={trimStart}
            onChange={e => setTrimStart(Math.min(parseFloat(e.target.value), trimEnd - 0.5))}
            className="w-full accent-white"
          />
        </div>
        <div>
          <div className="mb-2 flex items-center justify-between">
            <label className="text-sm font-semibold text-[#555]">สิ้นสุด</label>
            <span className="font-mono text-sm font-bold text-white">{fmtTime(trimEnd)}</span>
          </div>
          <input type="range" min={0} max={duration} step={0.1} value={trimEnd}
            onChange={e => setTrimEnd(Math.max(parseFloat(e.target.value), trimStart + 0.5))}
            className="w-full accent-white"
          />
        </div>
      </div>

      {/* Jump buttons */}
      <div className="space-y-2">
        <button onClick={() => seek(trimStart)} className="w-full rounded-xl border border-[#1a1a1a] py-3 text-sm font-semibold text-[#444] transition-colors hover:border-[#2a2a2a] hover:text-white">
          ไปจุดเริ่ม ↖
        </button>
        <button onClick={() => seek(trimEnd)} className="w-full rounded-xl border border-[#1a1a1a] py-3 text-sm font-semibold text-[#444] transition-colors hover:border-[#2a2a2a] hover:text-white">
          ไปจุดสิ้นสุด ↗
        </button>
      </div>

      <p className="text-[11px] leading-relaxed text-[#252525]">
        ลากแถบสีน้ำเงินบน Timeline หรือปรับ Slider เพื่อเลือกช่วง แล้วกด "ส่งออก"
      </p>
    </div>
  );
}

// ── AI Panel ──────────────────────────────────────────────────────────────

function AIPanel({
  aiStatus,
  aiLoading,
  aiError,
  aiProgress,
  clips,
  selectedClips,
  toggleClip,
  onStartAI,
  onClipClick,
}: {
  aiStatus: "idle" | "processing" | "completed" | "error";
  aiLoading: boolean;
  aiError: string | null;
  aiProgress: string;
  clips: Clip[];
  selectedClips: Set<string>;
  toggleClip: (id: string) => void;
  onStartAI: () => void;
  onClipClick: (c: Clip) => void;
}) {
  return (
    <div className="p-5 space-y-5">
      <p className="text-[11px] font-semibold uppercase tracking-widest text-[#4a4a4a]">
        AI Edit
      </p>

      {aiStatus === "idle" && (
        <>
          <p className="text-sm leading-relaxed text-[#6b6b6b]">
            AI จะวิเคราะห์เนื้อหาวิดีโอและแบ่งเป็นคลิปโดยอัตโนมัติ
          </p>
          <button
            onClick={onStartAI}
            disabled={aiLoading}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#2a2a2a] bg-[#1a1a1a] py-3.5 text-sm font-medium text-white transition-colors hover:bg-[#242424] disabled:opacity-40"
          >
            {aiLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            เริ่มประมวลผล AI
          </button>
        </>
      )}

      {aiStatus === "processing" && (
        <div className="flex flex-col items-center gap-4 py-8">
          <Loader2 className="h-9 w-9 animate-spin text-[#6b6b6b]" />
          <p className="text-center text-sm text-[#6b6b6b]">
            {aiProgress || "กำลังประมวลผล…"}
          </p>
          <p className="text-center text-xs text-[#3a3a3a]">
            รอสักครู่ อาจใช้เวลา 1-2 นาที
          </p>
        </div>
      )}

      {aiStatus === "error" && (
        <div className="rounded-lg border border-red-900/40 bg-red-950/20 p-4">
          <p className="whitespace-pre-line text-sm text-red-400">
            {aiError ?? "ประมวลผลไม่สำเร็จ"}
          </p>
          <button
            onClick={onStartAI}
            className="mt-3 text-sm text-red-400 underline"
          >
            ลองใหม่
          </button>
        </div>
      )}

      {aiStatus === "completed" && clips.length === 0 && (
        <p className="text-sm text-[#4a4a4a]">
          AI ไม่พบบทในวิดีโอนี้ ลองโหมดธรรมดาแทน
        </p>
      )}

      {aiStatus === "completed" && (
        <button
          onClick={onStartAI}
          disabled={aiLoading}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#2a2a2a] bg-[#1a1a1a] py-2.5 text-xs font-medium text-[#aaa] transition-colors hover:bg-[#242424] hover:text-white disabled:opacity-40"
        >
          {aiLoading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Sparkles className="h-3.5 w-3.5" />
          )}
          ประมวลผล AI ใหม่
        </button>
      )}

      {aiStatus === "completed" && clips.length > 0 && (
        <div className="space-y-2.5">
          <p className="text-xs text-[#4a4a4a]">
            พบ {clips.length} คลิป · เลือก{" "}
            {
              clips.filter((c) => selectedClips.has(c.id)).length
            }{" "}
            คลิปเพื่อส่งออก
          </p>

          {clips.map((clip, i) => {
            const selected = selectedClips.has(clip.id);
            const durationSec =
              (clip.end_ms - clip.start_ms) / 1000;
            return (
              <div
                key={clip.id}
                className={`rounded-lg border p-3.5 transition-colors ${
                  selected
                    ? "border-white/15 bg-[#1a1a1a]"
                    : "border-[#1a1a1a] bg-[#0e0e0e]"
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <button
                    onClick={() => toggleClip(clip.id)}
                    className="mt-0.5 shrink-0 text-[#6b6b6b] hover:text-white"
                  >
                    {selected ? (
                      <Check className="h-4 w-4 text-white" />
                    ) : (
                      <Square className="h-4 w-4" />
                    )}
                  </button>
                  <div className="min-w-0 flex-1">
                    <button
                      onClick={() => onClipClick(clip)}
                      className="text-left"
                    >
                      <p className="text-sm font-medium text-[#e8e8e8] hover:text-white">
                        {clip.title ?? `คลิป ${i + 1}`}
                      </p>
                    </button>
                    <p className="mt-1 font-mono text-xs text-[#4a4a4a]">
                      {fmtTime(msToSec(clip.start_ms))} →{" "}
                      {fmtTime(msToSec(clip.end_ms))} ·{" "}
                      {fmtTime(durationSec)}
                    </p>
                    {clip.transcript && (
                      <p className="mt-1.5 text-xs leading-relaxed text-[#4a4a4a] line-clamp-2">
                        {clip.transcript}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ── Subtitle Panel ────────────────────────────────────────────────────────

function SubtitlePanel({
  subStyle,
  setSubStyle,
  subLines,
  currentTime,
  onSplit,
  showSubs,
  onToggleSubs,
  onResetPos,
  subFreePos,
  subFreePx,
  subSyncMs,
  setSubSyncMs,
}: {
  subStyle: SubStyle;
  setSubStyle: React.Dispatch<React.SetStateAction<SubStyle>>;
  subLines: SubLine[];
  currentTime: number;
  onSplit: () => void;
  showSubs: boolean;
  onToggleSubs: () => void;
  onResetPos: () => void;
  subFreePos: { x: number; y: number } | null;
  subFreePx: number | null;
  subSyncMs: number;
  setSubSyncMs: React.Dispatch<React.SetStateAction<number>>;
}) {
  const PRESETS: { id: SubPreset; label: string; preview: string }[] = [
    { id: "classic",   label: "Classic",   preview: "bg-black/80 text-white text-[10px] font-semibold px-2 py-0.5 rounded" },
    { id: "bold",      label: "Bold",      preview: "text-white text-xs font-black drop-shadow-[0_1px_4px_rgba(0,0,0,1)]" },
    { id: "neon",      label: "Neon",      preview: "text-cyan-300 text-[10px] font-bold sub-neon-glow" },
    { id: "minimal",   label: "Minimal",   preview: "text-white/90 text-[10px]" },
    { id: "cinematic", label: "Cinematic", preview: "text-white/90 italic text-[10px] bg-black/50 px-2 py-0.5" },
    { id: "marker",    label: "Marker",    preview: "bg-yellow-400 text-black text-[10px] font-bold px-1.5 py-0.5 rounded" },
  ];

  const ANIMS: { id: SubAnim; label: string }[] = [
    { id: "none",     label: "ปิด" },
    { id: "fade",     label: "Fade" },
    { id: "slide-up", label: "Slide Up" },
    { id: "pop",      label: "Pop" },
    { id: "bounce",   label: "Bounce" },
  ];

  const SIZES: { id: SubSize; label: string }[] = [
    { id: "sm", label: "S" },
    { id: "md", label: "M" },
    { id: "lg", label: "L" },
    { id: "xl", label: "XL" },
  ];

  const VERTS:  { id: SubVert;  sym: string }[] = [{ id: "top", sym: "↑" }, { id: "center", sym: "·" }, { id: "bottom", sym: "↓" }];
  const HORIZS: { id: SubHoriz; sym: string }[] = [{ id: "left", sym: "←" }, { id: "center", sym: "·" }, { id: "right", sym: "→" }];

  const set = <K extends keyof SubStyle>(k: K, v: SubStyle[K]) =>
    setSubStyle(s => ({ ...s, [k]: v }));

  const activeOnPlayhead = subLines.some(l => currentTime * 1000 >= l.start && currentTime * 1000 <= l.end);

  return (
    <div className="space-y-5 p-5">
      <div className="flex items-center justify-between">
        <p className="text-[11px] font-semibold uppercase tracking-widest text-[#4a4a4a]">Subtitle Style</p>
        <button
          onClick={onToggleSubs}
          className={`text-xs transition-colors ${showSubs ? "text-white" : "text-[#3a3a3a]"}`}
          title={showSubs ? "ซ่อนซับ" : "แสดงซับ"}
        >
          {showSubs ? <Captions className="h-4 w-4" /> : <CaptionsOff className="h-4 w-4" />}
        </button>
      </div>

      {/* Preset cards */}
      <div className="space-y-2">
        <p className="text-xs text-[#4a4a4a]">รูปแบบ</p>
        <div className="grid grid-cols-2 gap-2">
          {PRESETS.map(p => (
            <button
              key={p.id}
              onClick={() => set("preset", p.id)}
              className={`flex h-12 items-center justify-center rounded-lg border transition-colors ${
                subStyle.preset === p.id
                  ? "border-white/20 bg-[#1f1f1f]"
                  : "border-[#181818] bg-[#0e0e0e] hover:border-[#282828]"
              }`}
            >
              <span className={p.preview}>{p.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Sync nudge */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <p className="text-xs text-[#4a4a4a]">ปรับจังหวะซับ</p>
          <button
            onClick={() => setSubSyncMs(0)}
            className={`text-[10px] transition-colors ${subSyncMs !== 0 ? "text-[#888] hover:text-white" : "text-[#2a2a2a]"}`}
          >
            รีเซ็ต
          </button>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setSubSyncMs(v => Math.max(-1000, v - 50))}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[#1f1f1f] text-xs text-[#888] hover:border-[#333] hover:text-white"
            title="ซับขึ้นช้าลง 50ms"
          >
            −
          </button>
          <input
            type="range"
            min={-1000}
            max={1000}
            step={50}
            value={subSyncMs}
            onChange={e => setSubSyncMs(Number(e.target.value))}
            className="w-full accent-white"
          />
          <button
            onClick={() => setSubSyncMs(v => Math.min(1000, v + 50))}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[#1f1f1f] text-xs text-[#888] hover:border-[#333] hover:text-white"
            title="ซับขึ้นเร็วขึ้น 50ms"
          >
            +
          </button>
        </div>
        <p className="text-center text-[10px] text-[#4a4a4a]">
          {subSyncMs === 0 ? "ตรงตามที่ AI จับ" : subSyncMs > 0 ? `ซับขึ้นเร็วขึ้น ${subSyncMs}ms` : `ซับขึ้นช้าลง ${-subSyncMs}ms`}
        </p>
      </div>

      {/* Display mode */}
      <div className="space-y-2">
        <p className="text-xs text-[#4a4a4a]">โหมด</p>
        <div className="flex overflow-hidden rounded-lg border border-[#1a1a1a]">
          <button
            onClick={() => set("displayMode", "line")}
            className={`flex-1 py-2 text-xs transition-colors ${subStyle.displayMode === "line" ? "bg-[#1f1f1f] text-white" : "text-[#3a3a3a] hover:text-[#6b6b6b]"}`}
          >
            ทั้งบรรทัด
          </button>
          <button
            onClick={() => set("displayMode", "word")}
            className={`flex-1 py-2 text-xs transition-colors ${subStyle.displayMode === "word" ? "bg-[#1f1f1f] text-white" : "text-[#3a3a3a] hover:text-[#6b6b6b]"}`}
          >
            ทีละคำ ✨
          </button>
        </div>
      </div>

      {/* Position — free drag status + preset reset */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <p className="text-xs text-[#4a4a4a]">ตำแหน่ง</p>
          {(subFreePos || subFreePx) && (
            <button
              onClick={onResetPos}
              className="text-[10px] text-[#555] hover:text-white transition-colors"
            >
              รีเซ็ต
            </button>
          )}
        </div>
        {subFreePos ? (
          <p className="rounded bg-[#181818] px-2 py-1.5 text-[10px] text-[#555]">
            คลิกซับในวิดีโอแล้วลาก · Scroll เพื่อปรับขนาด
          </p>
        ) : (
          <p className="rounded bg-[#181818] px-2 py-1.5 text-[10px] text-[#555]">
            คลิกซับในวิดีโอเพื่อเปิดโหมดลาก
          </p>
        )}
        {/* Vertical preset */}
        <div className="flex gap-1.5">
          {VERTS.map(v => (
            <button
              key={v.id}
              onClick={() => { set("vertical", v.id); onResetPos(); }}
              className={`flex flex-1 items-center justify-center gap-1 rounded-lg border py-2 text-xs transition-colors ${
                !subFreePos && subStyle.vertical === v.id
                  ? "border-white/20 bg-[#1f1f1f] text-white"
                  : "border-[#181818] text-[#3a3a3a] hover:border-[#282828] hover:text-[#6b6b6b]"
              }`}
            >
              <span>{v.sym}</span>
              <span className="text-[10px]">{v.id === "top" ? "บน" : v.id === "center" ? "กลาง" : "ล่าง"}</span>
            </button>
          ))}
        </div>
        {/* Horizontal preset */}
        <div className="flex gap-1.5">
          {HORIZS.map(h => (
            <button
              key={h.id}
              onClick={() => { set("horizontal", h.id); onResetPos(); }}
              className={`flex flex-1 items-center justify-center gap-1 rounded-lg border py-2 text-xs transition-colors ${
                !subFreePos && subStyle.horizontal === h.id
                  ? "border-white/20 bg-[#1f1f1f] text-white"
                  : "border-[#181818] text-[#3a3a3a] hover:border-[#282828] hover:text-[#6b6b6b]"
              }`}
            >
              <span>{h.sym}</span>
              <span className="text-[10px]">{h.id === "left" ? "ซ้าย" : h.id === "center" ? "กลาง" : "ขวา"}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Font size */}
      <div className="space-y-2">
        <p className="text-xs text-[#4a4a4a]">ขนาด{subFreePx ? ` (${Math.round(subFreePx)}px)` : ""}</p>
        <div className="flex gap-1">
          {SIZES.map(sz => (
            <button
              key={sz.id}
              onClick={() => { set("fontSize", sz.id); onResetPos(); }}
              className={`flex-1 rounded border py-2 text-xs transition-colors ${
                subStyle.fontSize === sz.id
                  ? "border-white/20 bg-[#1f1f1f] text-white"
                  : "border-[#181818] text-[#3a3a3a] hover:border-[#282828]"
              }`}
            >
              {sz.label}
            </button>
          ))}
        </div>
      </div>

      {/* Animation */}
      <div className="space-y-2">
        <p className="text-xs text-[#4a4a4a]">แอนิเมชั่น</p>
        <div className="flex flex-wrap gap-1.5">
          {ANIMS.map(a => (
            <button
              key={a.id}
              onClick={() => set("animation", a.id)}
              className={`rounded-full border px-3 py-1 text-xs transition-colors ${
                subStyle.animation === a.id
                  ? "border-white/20 bg-[#1f1f1f] text-white"
                  : "border-[#181818] text-[#3a3a3a] hover:border-[#282828] hover:text-[#6b6b6b]"
              }`}
            >
              {a.label}
            </button>
          ))}
        </div>
      </div>

      {/* Split segment */}
      {subLines.length > 0 && (
        <div className="space-y-2 border-t border-[#141414] pt-4">
          <p className="text-xs text-[#4a4a4a]">แบ่งข้อความ</p>
          <button
            onClick={onSplit}
            disabled={!activeOnPlayhead}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#1f1f1f] py-2.5 text-xs text-[#4a4a4a] transition-colors hover:border-[#2a2a2a] hover:text-white disabled:cursor-not-allowed disabled:opacity-30"
          >
            <Scissors className="h-3.5 w-3.5" />
            แบ่งตรงตำแหน่ง {fmtTime(currentTime)}
          </button>
          <p className="text-[10px] text-[#242424]">เลื่อน Playhead ไปยังซับไตเติ้ลที่ต้องการ แล้วกดแบ่ง</p>
        </div>
      )}
    </div>
  );
}
