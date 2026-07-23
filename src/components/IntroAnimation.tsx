"use client";

import { useEffect, useState } from "react";

export function IntroAnimation() {
  const [phase, setPhase] = useState<"enter" | "exit" | "done">("enter");

  useEffect(() => {
    if (sessionStorage.getItem("wc-intro")) {
      setPhase("done");
      return;
    }
    const t1 = setTimeout(() => setPhase("exit"), 2000);
    const t2 = setTimeout(() => {
      setPhase("done");
      sessionStorage.setItem("wc-intro", "1");
    }, 2750);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []);

  if (phase === "done") return null;

  return (
    <div className={`intro-overlay${phase === "exit" ? " intro-exit" : ""}`}>
      {/* grid texture */}
      <div className="intro-grid" />

      {/* glow */}
      <div className="intro-glow" />

      <div className="intro-content">
        <span className="intro-brand">WemCut</span>
        <div className="intro-line" />
        <span className="intro-tag">AI‑Powered Video Editor</span>
      </div>
    </div>
  );
}
