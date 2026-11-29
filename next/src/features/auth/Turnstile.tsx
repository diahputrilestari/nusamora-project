"use client";

import { useEffect, useRef } from "react";

type TurnstileApi = { render: (el: HTMLElement, o: Record<string, unknown>) => string; reset: (id?: string) => void; remove: (id: string) => void };
declare global { interface Window { turnstile?: TurnstileApi } }

/** Site key publik. Kosong = CAPTCHA tidak dipakai di lingkungan ini (Supabase Auth juga harus mematikan CAPTCHA). */
export const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";
const SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
let loader: Promise<void> | null = null;
function loadTurnstile(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  // Skrip dibuat oleh skrip ber-nonce: diizinkan CSP 'strict-dynamic' tanpa melonggarkan script-src.
  loader ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = SRC; s.async = true; s.defer = true;
    s.onload = () => resolve();
    s.onerror = () => { loader = null; reject(new Error("turnstile_load")); };
    document.head.appendChild(s);
  });
  return loader;
}

/**
 * Widget Cloudflare Turnstile. Token sekali pakai dikirim ke Supabase Auth (`options.captchaToken`); Supabase yang
 * memverifikasinya dengan secret (secret tidak pernah ada di aplikasi). `resetKey` berubah -> widget meminta token baru.
 */
export function Turnstile({ onToken, resetKey, action }: { onToken: (token: string) => void; resetKey: number; action: string }) {
  const el = useRef<HTMLDivElement>(null), id = useRef<string | null>(null), cb = useRef(onToken);
  useEffect(() => { cb.current = onToken; });
  useEffect(() => {
    if (!TURNSTILE_SITE_KEY || !el.current) return;
    let gone = false;
    loadTurnstile().then(() => {
      if (gone || !el.current || !window.turnstile) return;
      id.current = window.turnstile.render(el.current, {
        sitekey: TURNSTILE_SITE_KEY, action, language: "auto", appearance: "interaction-only",
        callback: (t: string) => cb.current(t), "expired-callback": () => cb.current(""), "error-callback": () => cb.current(""),
      });
    }, () => cb.current(""));
    return () => { gone = true; if (id.current && window.turnstile) window.turnstile.remove(id.current); id.current = null; };
  }, [action]);
  useEffect(() => { if (resetKey > 0 && id.current && window.turnstile) { cb.current(""); window.turnstile.reset(id.current); } }, [resetKey]);
  return TURNSTILE_SITE_KEY ? <div ref={el} className="min-h-[65px]" data-testid="turnstile" /> : null;
}
