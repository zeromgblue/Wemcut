"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { LogOut, Plus, Loader2, Trash2, Scissors, Film, Monitor, Smartphone, Square } from "lucide-react";
import { createClient } from "@/lib/supabase";
import type { User } from "@supabase/supabase-js";

type Project = {
  id: string;
  title: string;
  aspect_ratio: string;
  status: string;
  created_at: string;
};

type AR = { id: string; label: string; sub: string; w: number; h: number; icon: React.ReactNode };

const ASPECT_RATIOS: AR[] = [
  { id: "16:9",  label: "16:9",  sub: "YouTube · Landscape",  w: 16, h: 9,  icon: <Monitor  className="h-5 w-5" /> },
  { id: "9:16",  label: "9:16",  sub: "TikTok · Reels",        w: 9,  h: 16, icon: <Smartphone className="h-5 w-5" /> },
  { id: "1:1",   label: "1:1",   sub: "Instagram · Square",    w: 1,  h: 1,  icon: <Square   className="h-5 w-5" /> },
  { id: "4:3",   label: "4:3",   sub: "Classic",               w: 4,  h: 3,  icon: <Film     className="h-5 w-5" /> },
];

function ARPreview({ ar, selected }: { ar: AR; selected: boolean }) {
  const MAX = 48;
  const scale = MAX / Math.max(ar.w, ar.h);
  const w = Math.round(ar.w * scale);
  const h = Math.round(ar.h * scale);
  return (
    <div
      className="mx-auto mb-3 rounded"
      style={{
        width: w, height: h,
        background: selected ? "#2a2a2a" : "#1a1a1a",
        border: selected ? "1.5px solid rgba(255,255,255,0.25)" : "1.5px solid #252525",
        transition: "all 0.15s",
      }}
    />
  );
}

function NewProjectModal({ onClose, onCreate }: {
  onClose: () => void;
  onCreate: (name: string, ar: string) => Promise<void>;
}) {
  const [selectedAR, setSelectedAR] = useState("16:9");
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit() {
    setLoading(true);
    try {
      await onCreate(name.trim() || "โปรเจ็กต์ใหม่", selectedAR);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm" onClick={onClose}>
      <div
        className="relative w-full max-w-md rounded-2xl border border-[#2a2a2a] bg-[#0e0e0e] p-6 shadow-2xl"
        onClick={e => e.stopPropagation()}
      >
        <h2 className="mb-5 text-lg font-semibold text-white">สร้างโปรเจ็กต์ใหม่</h2>

        {/* Project name */}
        <div className="mb-5">
          <label className="mb-1.5 block text-xs text-[#6b6b6b]">ชื่อโปรเจ็กต์</label>
          <input
            autoFocus
            value={name}
            onChange={e => setName(e.target.value)}
            onKeyDown={e => { if (e.key === "Enter") submit(); }}
            placeholder="โปรเจ็กต์ใหม่"
            className="w-full rounded-xl border border-[#242424] bg-[#141414] px-4 py-2.5 text-sm text-white placeholder-[#3a3a3a] outline-none focus:border-[#333]"
          />
        </div>

        {/* Aspect ratio */}
        <div className="mb-6">
          <label className="mb-2 block text-xs text-[#6b6b6b]">สัดส่วนวิดีโอ</label>
          <div className="grid grid-cols-4 gap-2">
            {ASPECT_RATIOS.map(ar => (
              <button
                key={ar.id}
                onClick={() => setSelectedAR(ar.id)}
                className={`flex flex-col items-center rounded-xl border p-3 transition-all ${
                  selectedAR === ar.id
                    ? "border-white/20 bg-[#1a1a1a]"
                    : "border-[#1e1e1e] bg-[#0c0c0c] hover:border-[#2a2a2a]"
                }`}
              >
                <ARPreview ar={ar} selected={selectedAR === ar.id} />
                <span className={`text-xs font-semibold ${selectedAR === ar.id ? "text-white" : "text-[#4a4a4a]"}`}>{ar.label}</span>
                <span className="mt-0.5 text-center text-[9px] leading-tight text-[#333]">{ar.sub}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="flex gap-2">
          <button
            onClick={onClose}
            className="flex-1 rounded-xl border border-[#232323] py-2.5 text-sm text-[#555] hover:text-white transition-colors"
          >
            ยกเลิก
          </button>
          <button
            onClick={submit}
            disabled={loading}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-white py-2.5 text-sm font-semibold text-black transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            สร้าง
          </button>
        </div>
      </div>
    </div>
  );
}

function ARBadge({ ar }: { ar: string }) {
  const colors: Record<string, string> = {
    "16:9": "bg-blue-950/60 text-blue-400",
    "9:16": "bg-purple-950/60 text-purple-400",
    "1:1":  "bg-green-950/60 text-green-400",
    "4:3":  "bg-amber-950/60 text-amber-400",
  };
  return (
    <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${colors[ar] ?? "bg-[#1a1a1a] text-[#555]"}`}>
      {ar}
    </span>
  );
}

export default function Studio() {
  const supabase = createClient();
  const [projects, setProjects] = useState<Project[]>([]);
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const router = useRef<{ push: (url: string) => void } | null>(null);

  // Use window.location for navigation (avoids Next.js router import complexity)
  function navigate(url: string) { window.location.href = url; }

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setUser(data.user));
  }, []);

  const loadProjects = useCallback(async () => {
    const { data, error } = await supabase
      .from("videos")
      .select("id, title, aspect_ratio, status, created_at")
      .order("created_at", { ascending: false });
    if (error) setError(`โหลดไม่สำเร็จ: ${error.message}`);
    else setProjects(data ?? []);
    setLoading(false);
  }, []);

  useEffect(() => { loadProjects(); }, [loadProjects]);

  async function handleCreate(name: string, ar: string) {
    setError(null);
    const { data: { user: u } } = await supabase.auth.getUser();
    const { data, error } = await supabase
      .from("videos")
      .insert({ title: name, source_type: "upload", source_ref: "", aspect_ratio: ar, user_id: u?.id })
      .select("id")
      .single();
    if (error || !data) { setError(`สร้างโปรเจ็กต์ไม่สำเร็จ: ${error?.message}`); return; }
    setShowModal(false);
    navigate(`/studio/${data.id}/edit`);
  }

  async function deleteProject(p: Project) {
    if (!confirm(`ลบ "${p.title}" ?\nไม่สามารถกู้คืนได้`)) return;
    setDeleting(p.id);
    setError(null);
    try {
      await supabase.from("videos").delete().eq("id", p.id);
      setProjects(prev => prev.filter(x => x.id !== p.id));
    } catch (e) {
      setError(`ลบไม่สำเร็จ: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setDeleting(null);
    }
  }

  async function handleSignOut() {
    await supabase.auth.signOut();
    window.location.href = "/login";
  }

  return (
    <div className="min-h-screen">
      {showModal && <NewProjectModal onClose={() => setShowModal(false)} onCreate={handleCreate} />}

      {/* Nav */}
      <nav className="border-b border-[#1a1a1a]">
        <div className="mx-auto flex w-full max-w-4xl items-center justify-between px-6 py-4">
          <Link href="/"><span className="brand text-xl text-white">WemCut</span></Link>
          <div className="flex items-center gap-3">
            {user?.user_metadata?.avatar_url && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={user.user_metadata.avatar_url} alt="" className="h-7 w-7 rounded-full border border-[#2a2a2a]" />
            )}
            <span className="hidden text-sm text-[#6b6b6b] sm:block">{user?.user_metadata?.name ?? user?.email}</span>
            <button onClick={handleSignOut} title="ออกจากระบบ" className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#2a2a2a] text-[#6b6b6b] hover:text-white transition-colors">
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </nav>

      <main className="mx-auto w-full max-w-4xl px-6 py-10">
        {/* Header */}
        <div className="mb-8 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold text-white">โปรเจ็กต์ของฉัน</h1>
            <p className="mt-1 text-sm text-[#555]">เลือกโปรเจ็กต์ที่มีอยู่ หรือสร้างใหม่</p>
          </div>
          <button
            onClick={() => setShowModal(true)}
            className="flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-black transition-opacity hover:opacity-90"
          >
            <Plus className="h-4 w-4" />
            โปรเจ็กต์ใหม่
          </button>
        </div>

        {error && (
          <p className="mb-6 rounded-lg border border-red-900/40 bg-red-950/20 px-4 py-3 text-sm text-red-400">{error}</p>
        )}

        {/* Projects grid */}
        {loading ? (
          <div className="flex items-center gap-2 text-sm text-[#4a4a4a]">
            <Loader2 className="h-4 w-4 animate-spin" /> กำลังโหลด…
          </div>
        ) : projects.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#1f1f1f] py-20 text-center">
            <Film className="mb-4 h-10 w-10 text-[#2a2a2a]" strokeWidth={1} />
            <p className="text-sm font-medium text-[#4a4a4a]">ยังไม่มีโปรเจ็กต์</p>
            <p className="mt-1 text-xs text-[#333]">กด "โปรเจ็กต์ใหม่" เพื่อเริ่มต้น</p>
            <button
              onClick={() => setShowModal(true)}
              className="mt-5 flex items-center gap-2 rounded-xl border border-[#2a2a2a] px-4 py-2 text-sm text-[#666] hover:text-white transition-colors"
            >
              <Plus className="h-4 w-4" /> สร้างโปรเจ็กต์แรก
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {projects.map(p => {
              const ar = ASPECT_RATIOS.find(a => a.id === (p.aspect_ratio || "16:9")) ?? ASPECT_RATIOS[0];
              const MAX_CARD = 160;
              const scale = MAX_CARD / Math.max(ar.w, ar.h);
              const previewW = Math.round(ar.w * scale);
              const previewH = Math.round(ar.h * scale);
              return (
                <div key={p.id} className="group overflow-hidden rounded-2xl border border-[#1f1f1f] bg-[#0e0e0e] transition-colors hover:border-[#2a2a2a]">
                  {/* Aspect ratio preview */}
                  <div className="flex items-center justify-center bg-[#0a0a0a] p-6" style={{ minHeight: 140 }}>
                    <div
                      className="flex items-center justify-center rounded bg-[#141414]"
                      style={{ width: previewW, height: previewH }}
                    >
                      <Film className="h-6 w-6 text-[#2a2a2a]" strokeWidth={1} />
                    </div>
                  </div>
                  {/* Info */}
                  <div className="p-4">
                    <div className="flex items-start justify-between gap-2">
                      <p className="flex-1 truncate text-sm font-medium text-[#e8e8e8]" title={p.title}>{p.title}</p>
                      <ARBadge ar={p.aspect_ratio || "16:9"} />
                    </div>
                    <p className="mt-1 text-[11px] text-[#3a3a3a]">
                      {new Date(p.created_at).toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "numeric" })}
                    </p>
                    <div className="mt-3 flex items-center gap-2">
                      <Link
                        href={`/studio/${p.id}/edit`}
                        className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#2a2a2a] py-2 text-xs font-medium text-[#999] transition-colors hover:border-[#3a3a3a] hover:text-white"
                      >
                        <Scissors className="h-3 w-3" /> ตัดต่อ
                      </Link>
                      <button
                        onClick={() => deleteProject(p)}
                        disabled={deleting === p.id}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#1e1e1e] text-[#3a3a3a] transition-colors hover:border-red-900/60 hover:text-red-400 disabled:opacity-40"
                      >
                        {deleting === p.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Trash2 className="h-3 w-3" />}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
