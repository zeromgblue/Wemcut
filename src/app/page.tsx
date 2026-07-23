import Link from "next/link";
import { ArrowRight, Sparkles, Captions, Scissors } from "lucide-react";
import { IntroAnimation } from "@/components/IntroAnimation";
import { HoverEffects } from "@/components/HoverEffects";

const features = [
  {
    icon: Scissors,
    no: "01",
    title: "AI ตัดคลิปให้เอง",
    desc: "อัปโหลดวิดีโอยาว AI จะวิเคราะห์และตัดช่วงที่น่าสนใจออกมาให้ ไม่ต้องลากไทม์ไลน์เอง",
  },
  {
    icon: Captions,
    no: "02",
    title: "ซับไตเติ้ลอัตโนมัติ",
    desc: "AI แปลงเสียงพูดเป็นข้อความและซิงก์ซับไตเติ้ลให้แม่นยำ ไม่ต้องพิมพ์หรือจับเวลาเอง",
  },
  {
    icon: Sparkles,
    no: "03",
    title: "รับคลิปพร้อมใช้",
    desc: "ดาวน์โหลดคลิปพร้อมซับไตเติ้ล นำไปโพสต์บน YouTube, TikTok หรือ Instagram ได้ทันที",
  },
];

const steps = [
  {
    no: "01",
    title: "อัปโหลดวิดีโอ",
    desc: "ลากไฟล์วิดีโอมาวาง หรือเลือกจากเครื่อง — รองรับทุกรูปแบบ ทำได้ในไม่กี่วินาที",
  },
  {
    no: "02",
    title: "AI ประมวลผล",
    desc: "ระบบจะตัดคลิปและใส่ซับไตเติ้ลให้อัตโนมัติ คุณไม่ต้องทำอะไรเพิ่มเลย",
  },
  {
    no: "03",
    title: "รับคลิปพร้อมแชร์",
    desc: "ดาวน์โหลดผลลัพธ์ที่ได้ แล้วนำไปใช้งานในทุกแพลตฟอร์มได้เลยทันที",
  },
];

export default function Landing() {
  return (
    <main className="min-h-screen bg-[#090909] text-white">
      <IntroAnimation />
      <HoverEffects />

      {/* ── Nav ── */}
      <nav className="sticky top-0 z-50 border-b border-white/[0.06] bg-[#090909]/40 backdrop-blur-2xl">
        <div className="mx-auto grid w-full max-w-6xl grid-cols-3 items-center px-6 py-4">
          {/* Left: Brand */}
          <Link href="/" className="flex items-center">
            <span className="brand text-xl text-white">WemCut</span>
          </Link>

          {/* Center: Nav links */}
          <div className="hidden items-center justify-center gap-8 sm:flex">
            <Link href="#features" className="nav-link text-sm text-white/40 transition-colors hover:text-white">
              ฟีเจอร์
            </Link>
            <Link href="#workflow" className="nav-link text-sm text-white/40 transition-colors hover:text-white">
              วิธีใช้งาน
            </Link>
          </div>

          {/* Right: Login */}
          <div className="flex justify-end">
            <Link
              href="/login"
              className="rounded-lg border border-white/10 bg-white/[0.06] px-4 py-2 text-sm font-medium text-white/80 backdrop-blur transition-all hover:border-white/20 hover:bg-white/10 hover:text-white active:scale-[0.98]"
            >
              เข้าสู่ระบบ
            </Link>
          </div>
        </div>
      </nav>

      {/* ── Hero ── */}
      <section id="hero-section" className="relative isolate overflow-hidden border-b border-white/8">
        <div className="landing-grid pointer-events-none absolute inset-0 -z-10" />
        {/* Glow A — red/orange, follows mouse */}
        <div id="glow-a" className="pointer-events-none absolute -z-10 h-[800px] w-[800px] -translate-x-1/2 -translate-y-1/2 rounded-full blur-[140px] opacity-0 transition-opacity duration-[2000ms]" style={{ background: "radial-gradient(circle, rgba(255,75,45,0.22) 0%, rgba(255,40,10,0.08) 50%, transparent 70%)" }} />
        {/* Glow B — amber/yellow, drifts on its own */}
        <div id="glow-b" className="pointer-events-none absolute -z-10 h-[600px] w-[600px] -translate-x-1/2 -translate-y-1/2 rounded-full blur-[120px] opacity-0 transition-opacity duration-[2500ms]" style={{ background: "radial-gradient(circle, rgba(255,160,50,0.14) 0%, transparent 65%)" }} />
        {/* Glow C — deep rose/pink, slow drift */}
        <div id="glow-c" className="pointer-events-none absolute -z-10 h-[700px] w-[700px] -translate-x-1/2 -translate-y-1/2 rounded-full blur-[150px] opacity-0 transition-opacity duration-[3000ms]" style={{ background: "radial-gradient(circle, rgba(220,50,100,0.13) 0%, transparent 65%)" }} />
        {/* Core — bright hot centre */}
        <div id="glow-core" className="pointer-events-none absolute -z-10 h-[220px] w-[220px] -translate-x-1/2 -translate-y-1/2 rounded-full blur-[50px] opacity-0 transition-opacity duration-[2000ms]" style={{ background: "radial-gradient(circle, rgba(255,120,70,0.35) 0%, transparent 70%)" }} />

        <div className="mx-auto flex w-full max-w-6xl flex-col items-center px-6 pb-28 pt-24 text-center sm:pb-36 sm:pt-32">

          <div className="fade-up mb-8 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-4 py-1.5 text-xs font-medium text-white/50">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#ff624d]" />
            AI-Powered Video Tool
          </div>

          <h1 className="fade-up delay-1 max-w-3xl text-[2.8rem] font-semibold leading-[1.1] tracking-[-0.02em] sm:text-6xl lg:text-[5rem]">
            แค่อัปโหลด
            <br />
            <span className="text-white/30">AI ทำที่เหลือให้ทั้งหมด</span>
          </h1>

          <p className="fade-up delay-2 mx-auto mt-7 max-w-[480px] text-base leading-[1.8] text-white/40 sm:text-lg">
            WemCut ใช้ AI ตัดคลิปและใส่ซับไตเติ้ลให้อัตโนมัติ
            ไม่ต้องแตะไทม์ไลน์ ไม่ต้องพิมพ์ซับเอง
            อัปโหลดปุ๊บ รับคลิปพร้อมใช้ปั๊บ
          </p>

          <div className="fade-up delay-3 mt-10 flex justify-center">
            <Link
              href="/studio"
              className="btn-shine btn-magnetic group flex items-center gap-2 rounded-xl bg-white px-8 py-3.5 text-sm font-semibold text-black shadow-lg shadow-black/30 transition-all hover:bg-white/90 hover:shadow-black/40 active:scale-[0.98]"
            >
              เริ่มต้นใช้งาน
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
          </div>

          <div className="fade-up delay-4 mt-14 flex flex-wrap items-center justify-center gap-8 text-xs text-white/20">
            <span>ไม่ต้องตัดวิดีโอเอง</span>
            <span className="h-3 w-px bg-white/10" />
            <span>ไม่ต้องพิมพ์ซับไตเติ้ลเอง</span>
            <span className="h-3 w-px bg-white/10" />
            <span>เข้าสู่ระบบด้วย Google</span>
          </div>
        </div>
      </section>

      {/* ── Features ── */}
      <section id="features" className="border-b border-white/8 bg-[#0c0c0c]">
        <div className="mx-auto w-full max-w-6xl px-6 py-24">
          <div className="mb-16 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#ff624d]/60">
                AI ทำให้ทั้งหมด
              </p>
              <h2 className="text-4xl font-semibold leading-[1.1] tracking-tight sm:text-5xl">
                คุณแค่อัปโหลด
                <span className="text-white/25"> ที่เหลือไม่ต้องทำ</span>
              </h2>
            </div>
            <p className="max-w-xs text-sm leading-relaxed text-white/30">
              ระบบ AI วิเคราะห์วิดีโอของคุณ แล้วตัดและใส่ซับให้พร้อมกันเลย
            </p>
          </div>

          <div className="grid grid-cols-1 gap-px border border-white/8 bg-white/8 sm:grid-cols-3">
            {features.map(({ icon: Icon, no, title, desc }) => (
              <div
                key={no}
                className="spotlight-card group relative flex flex-col gap-5 bg-[#0c0c0c] p-8 transition-colors duration-300 hover:bg-[#111] sm:p-10"
              >
                <div className="spotlight-inner" />
                <div className="flex items-start justify-between">
                  <div className="flex h-10 w-10 items-center justify-center border border-white/8 text-white/30 transition-all duration-300 group-hover:border-[#ff624d]/30 group-hover:text-[#ff624d]">
                    <Icon className="h-[18px] w-[18px]" strokeWidth={1.5} />
                  </div>
                  <span className="font-mono text-[11px] text-white/15">{no}</span>
                </div>
                <div>
                  <h3 className="mb-2.5 text-lg font-semibold leading-snug">{title}</h3>
                  <p className="text-sm leading-relaxed text-white/35">{desc}</p>
                </div>
                <div className="absolute bottom-0 left-0 h-px w-0 bg-[#ff624d]/50 transition-all duration-500 group-hover:w-full" />
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Workflow ── */}
      <section id="workflow" className="border-b border-white/8">
        <div className="mx-auto w-full max-w-6xl px-6 py-24">
          <div className="mb-16">
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#ff624d]/60">
              ง่ายแค่ 3 ขั้นตอน
            </p>
            <h2 className="text-4xl font-semibold leading-[1.1] tracking-tight sm:text-5xl">
              จากวิดีโอดิบ
              <span className="text-white/25"> สู่คลิปพร้อมแชร์</span>
            </h2>
          </div>

          <div className="space-y-0">
            {steps.map(({ no, title, desc }) => (
              <div
                key={no}
                className="group grid grid-cols-[4rem_1fr] items-start gap-6 border-t border-white/8 py-9 last:border-b sm:grid-cols-[7rem_1fr] sm:gap-12"
              >
                <span className="pt-1 font-mono text-xs font-medium text-white/15 transition-colors group-hover:text-[#ff624d]/50">
                  {no}
                </span>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:gap-16">
                  <h3 className="min-w-[180px] text-xl font-semibold">{title}</h3>
                  <p className="max-w-md text-sm leading-relaxed text-white/35">{desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── CTA ── */}
      <section className="relative overflow-hidden border-t border-white/8 bg-gradient-to-br from-[#1a0d08] via-[#110806] to-[#090909]">
        {/* Soft glow */}
        <div className="pointer-events-none absolute -top-16 left-1/2 h-64 w-[600px] -translate-x-1/2 rounded-full bg-[#ff624d]/10 blur-[80px]" />
        <div className="pointer-events-none absolute bottom-0 right-0 h-48 w-96 bg-[#ff3d1f]/6 blur-[60px]" />

        <div className="relative mx-auto flex w-full max-w-6xl flex-col items-start justify-between gap-10 px-6 py-20 sm:flex-row sm:items-end">
          <div>
            <p className="mb-4 text-sm font-medium text-white/35">
              ไม่ต้องตัดวิดีโออีกต่อไป
            </p>
            <h2 className="max-w-md text-4xl font-semibold leading-[1.1] tracking-tight sm:text-5xl">
              ให้ AI ทำงาน
              <br />
              <span className="text-white/50">แทนคุณตั้งแต่วันนี้</span>
            </h2>
          </div>
          <Link
            href="/studio"
            className="btn-shine btn-magnetic group flex shrink-0 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.06] px-7 py-4 text-sm font-semibold text-white/80 backdrop-blur transition-all hover:border-white/20 hover:bg-white/10 hover:text-white active:scale-[0.98]"
          >
            เริ่มต้นใช้งาน
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>
      </section>

      {/* ── Footer ── */}
      <footer className="border-t border-white/5 px-6 py-7">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between">
          <Link href="/" className="flex items-center">
            <span className="brand text-base text-white/60">WemCut</span>
          </Link>
          <span className="text-xs text-white/20">© {new Date().getFullYear()} WemCut</span>
        </div>
      </footer>

    </main>
  );
}
