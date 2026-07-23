"use client";

import { useEffect } from "react";

export function HoverEffects() {
  useEffect(() => {
    if (window.matchMedia("(pointer: coarse)").matches) return;

    const cleanups: (() => void)[] = [];

    // ── Multi-glow ambient system ─────────────────────────────────
    const glowA = document.getElementById("glow-a");
    const glowB = document.getElementById("glow-b");
    const glowC = document.getElementById("glow-c");
    const glowCore = document.getElementById("glow-core");

    if (glowA || glowB || glowC) {
      const W = window.innerWidth;
      const H = window.innerHeight;

      // lerped positions for each layer
      let ax = W * 0.55, ay = H * 0.40;
      let bx = W * 0.30, by = H * 0.55;
      let cx2 = W * 0.70, cy2 = H * 0.30;
      let kx = W * 0.55, ky = H * 0.40;

      let mouseX = W * 0.55, mouseY = H * 0.40;
      let mouseActive = false;
      let mouseTimer: ReturnType<typeof setTimeout>;
      let t = 0;
      let rafId: number;

      // staggered fade-in
      setTimeout(() => { if (glowA) glowA.style.opacity = "1"; }, 300);
      setTimeout(() => { if (glowB) glowB.style.opacity = "1"; }, 700);
      setTimeout(() => { if (glowC) glowC.style.opacity = "1"; }, 1100);
      setTimeout(() => { if (glowCore) glowCore.style.opacity = "1"; }, 400);

      const onMove = (e: MouseEvent) => {
        mouseX = e.clientX;
        mouseY = e.clientY + window.scrollY;
        mouseActive = true;
        clearTimeout(mouseTimer);
        mouseTimer = setTimeout(() => { mouseActive = false; }, 2000);
      };

      const tick = () => {
        t += 0.003;

        // Each glow has its own independent drift path
        const targA = mouseActive
          ? { x: mouseX, y: mouseY }
          : {
              x: W * 0.50 + Math.sin(t * 1.0) * W * 0.22 + Math.sin(t * 0.55) * W * 0.10,
              y: H * 0.40 + Math.cos(t * 0.7) * H * 0.28 + Math.cos(t * 1.2) * H * 0.10,
            };

        const targB = {
          x: W * 0.45 + Math.sin(t * 0.6 + 1.5) * W * 0.28 + Math.cos(t * 1.1) * W * 0.08,
          y: H * 0.50 + Math.cos(t * 0.9 + 0.8) * H * 0.25 + Math.sin(t * 0.5) * H * 0.12,
        };

        const targC = {
          x: W * 0.60 + Math.cos(t * 0.8 + 2.0) * W * 0.25 + Math.sin(t * 1.3) * W * 0.09,
          y: H * 0.35 + Math.sin(t * 1.1 + 1.0) * H * 0.22 + Math.cos(t * 0.6) * H * 0.10,
        };

        const targCore = mouseActive
          ? { x: mouseX, y: mouseY }
          : targA;

        // lerp — A and core are responsive; B and C drift independently
        ax += (targA.x - ax) * 0.030;
        ay += (targA.y - ay) * 0.030;
        bx += (targB.x - bx) * 0.018;
        by += (targB.y - by) * 0.018;
        cx2 += (targC.x - cx2) * 0.022;
        cy2 += (targC.y - cy2) * 0.022;
        kx  += (targCore.x - kx) * 0.080;
        ky  += (targCore.y - ky) * 0.080;

        if (glowA)    { glowA.style.left    = `${ax}px`;  glowA.style.top    = `${ay}px`;  }
        if (glowB)    { glowB.style.left    = `${bx}px`;  glowB.style.top    = `${by}px`;  }
        if (glowC)    { glowC.style.left    = `${cx2}px`; glowC.style.top    = `${cy2}px`; }
        if (glowCore) { glowCore.style.left = `${kx}px`;  glowCore.style.top = `${ky}px`;  }

        rafId = requestAnimationFrame(tick);
      };

      window.addEventListener("mousemove", onMove);
      rafId = requestAnimationFrame(tick);

      cleanups.push(() => {
        window.removeEventListener("mousemove", onMove);
        clearTimeout(mouseTimer);
        cancelAnimationFrame(rafId);
      });
    }

    // ── Spotlight tilt on feature cards ──────────────────────────
    document.querySelectorAll<HTMLElement>(".spotlight-card").forEach((card) => {
      const inner = card.querySelector<HTMLElement>(".spotlight-inner");

      const onMove = (e: MouseEvent) => {
        const r = card.getBoundingClientRect();
        const x = e.clientX - r.left;
        const y = e.clientY - r.top;
        const rx = (x / r.width - 0.5) * 14;
        const ry = (y / r.height - 0.5) * -14;

        card.style.transform = `perspective(700px) rotateX(${ry}deg) rotateY(${rx}deg) translateZ(6px)`;
        card.style.transition = "transform 0.05s linear";

        if (inner) {
          inner.style.background = `radial-gradient(260px circle at ${x}px ${y}px, rgba(255,98,77,0.09), transparent 70%)`;
        }
      };

      const onLeave = () => {
        card.style.transform = "";
        card.style.transition = "transform 0.55s cubic-bezier(0.22,1,0.36,1)";
        if (inner) inner.style.background = "";
      };

      card.addEventListener("mousemove", onMove);
      card.addEventListener("mouseleave", onLeave);
      cleanups.push(() => {
        card.removeEventListener("mousemove", onMove);
        card.removeEventListener("mouseleave", onLeave);
      });
    });

    // ── Magnetic pull on CTA buttons ─────────────────────────────
    document.querySelectorAll<HTMLElement>(".btn-magnetic").forEach((btn) => {
      const STRENGTH = 0.28;

      const onMove = (e: MouseEvent) => {
        const r = btn.getBoundingClientRect();
        const dx = e.clientX - (r.left + r.width / 2);
        const dy = e.clientY - (r.top + r.height / 2);
        btn.style.transform = `translate(${dx * STRENGTH}px, ${dy * STRENGTH}px)`;
        btn.style.transition = "transform 0.12s ease";
      };

      const onLeave = () => {
        btn.style.transform = "";
        btn.style.transition = "transform 0.45s cubic-bezier(0.22,1,0.36,1)";
      };

      btn.addEventListener("mousemove", onMove);
      btn.addEventListener("mouseleave", onLeave);
      cleanups.push(() => {
        btn.removeEventListener("mousemove", onMove);
        btn.removeEventListener("mouseleave", onLeave);
      });
    });

    return () => cleanups.forEach((fn) => fn());
  }, []);

  return null;
}
