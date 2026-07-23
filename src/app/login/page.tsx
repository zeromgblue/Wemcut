"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { Scissors, Captions, Sparkles } from "lucide-react";
import { createClient } from "@/lib/supabase";

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" aria-hidden>
      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" fill="#FBBC05" />
      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
    </svg>
  );
}

const highlights = [
  { Icon: Scissors, label: "AI ตัดคลิปให้เอง ไม่ต้องลากไทม์ไลน์" },
  { Icon: Captions, label: "ซับไตเติ้ลอัตโนมัติ แม่นยำพร้อมใช้" },
  { Icon: Sparkles, label: "รับคลิปพร้อมโพสต์ได้เลยทันที" },
];

function LoginContent() {
  const searchParams = useSearchParams();
  const error = searchParams.get("error");

  async function signInWithGoogle() {
    const supabase = createClient();
    await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
  }

  return (
    <div className="flex min-h-screen bg-[#090909] text-white">

      {/* ── Left panel (desktop only) ── */}
      <div className="relative hidden w-[460px] shrink-0 flex-col overflow-hidden border-r border-white/[0.06] bg-[#050505] lg:flex">
        <div className="landing-grid absolute inset-0 opacity-50" />
        <div className="pointer-events-none absolute right-0 top-0 h-[400px] w-[400px] -translate-y-1/4 translate-x-1/4 rounded-full bg-[#ff624d]/[0.07] blur-[100px]" />
        <div className="pointer-events-none absolute bottom-0 left-0 h-56 w-56 -translate-x-1/3 translate-y-1/3 rounded-full bg-white/[0.02] blur-[80px]" />

        <div className="relative z-10 flex flex-1 flex-col justify-between p-12">
          <Link href="/">
            <span className="brand text-xl text-white">WemCut</span>
          </Link>

          <div>
            <p className="mb-3 text-[10px] font-semibold uppercase tracking-[0.22em] text-[#ff624d]/50">
              AI-Powered Video Tool
            </p>
            <h1 className="text-[2.4rem] font-semibold leading-[1.1] tracking-[-0.02em]">
              แค่อัปโหลด
              <br />
              <span className="text-white/25">AI ทำที่เหลือทั้งหมด</span>
            </h1>
            <p className="mt-5 max-w-[260px] text-sm leading-relaxed text-white/30">
              ไม่ต้องแตะไทม์ไลน์ ไม่ต้องพิมพ์ซับเอง อัปโหลดวิดีโอแล้วรับคลิปพร้อมใช้งาน
            </p>

            <div className="mt-10 space-y-5">
              {highlights.map(({ Icon, label }) => (
                <div key={label} className="flex items-center gap-3.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center border border-white/8 text-white/25">
                    <Icon className="h-[15px] w-[15px]" strokeWidth={1.5} />
                  </div>
                  <span className="text-sm text-white/35">{label}</span>
                </div>
              ))}
            </div>
          </div>

          <p className="text-xs text-white/15">© {new Date().getFullYear()} WemCut</p>
        </div>
      </div>

      {/* ── Right panel ── */}
      <div className="relative flex flex-1 flex-col items-center justify-center px-6 py-16">
        <div className="pointer-events-none absolute left-1/2 top-0 h-72 w-72 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/[0.015] blur-[80px]" />

        <div className="fade-up relative w-full max-w-[340px]">
          {/* Mobile logo */}
          <Link href="/" className="mb-10 flex items-center justify-center lg:hidden">
            <span className="brand text-2xl text-white">WemCut</span>
          </Link>

          <h2 className="text-2xl font-semibold tracking-tight">ยินดีต้อนรับ</h2>
          <p className="mt-2 text-sm leading-relaxed text-white/35">
            เข้าสู่ระบบเพื่อเริ่มใช้ AI ตัดคลิปและซับไตเติ้ลอัตโนมัติ
          </p>

          {error && (
            <div className="mt-5 rounded-xl border border-red-900/40 bg-red-950/20 px-4 py-3 text-sm text-red-400">
              เข้าสู่ระบบไม่สำเร็จ กรุณาลองอีกครั้ง
            </div>
          )}

          <div className="my-7 h-px bg-white/[0.06]" />

          <button
            onClick={signInWithGoogle}
            className="flex w-full items-center justify-center gap-3 rounded-xl bg-white px-5 py-4 text-sm font-semibold text-black shadow-lg shadow-black/30 transition-all hover:bg-white/95 hover:shadow-black/40 active:scale-[0.99]"
          >
            <GoogleIcon />
            เข้าสู่ระบบด้วย Google
          </button>

          <p className="mt-6 text-center text-xs leading-relaxed text-white/20">
            การเข้าสู่ระบบถือว่าคุณยินยอมให้จัดเก็บ<br />
            ข้อมูลวิดีโอของคุณบนคลาวด์ที่ปลอดภัย
          </p>
        </div>
      </div>

    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginContent />
    </Suspense>
  );
}
