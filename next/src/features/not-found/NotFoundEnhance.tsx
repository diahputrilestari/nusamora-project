"use client";

import { useEffect, useState } from "react";

/** Tombol "Kembali ke halaman sebelumnya" (muncul setelah JS aktif) + tilt ringan ilustrasi mengikuti kursor. */
export function NotFoundBack() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setReady(true);
    const s = document.querySelector<HTMLElement>(".nm4-scene");
    if (!s || window.matchMedia("(prefers-reduced-motion: reduce)").matches || !window.matchMedia("(pointer: fine)").matches) return;
    let raf = 0;
    const move = (e: PointerEvent) => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const x = e.clientX / window.innerWidth - 0.5, y = e.clientY / window.innerHeight - 0.5;
        s.style.setProperty("--rx", `${(-y * 8).toFixed(2)}deg`);
        s.style.setProperty("--ry", `${(x * 10).toFixed(2)}deg`);
      });
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => { window.removeEventListener("pointermove", move); cancelAnimationFrame(raf); };
  }, []);
  if (!ready) return null;
  return (
    <button className="nm4-btn nm4-second" type="button" onClick={() => (window.history.length > 1 ? window.history.back() : window.location.assign("/"))}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d="M19 12H5" /><path d="m11 18-6-6 6-6" /></svg>
      <span>Kembali ke Halaman Sebelumnya</span>
    </button>
  );
}
