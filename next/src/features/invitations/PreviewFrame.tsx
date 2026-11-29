"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";

/**
 * Bingkai pratinjau draft: memuat /assets/invite/frame.html?preview=<id> (mesin undangan 2D vanilla; paket Signature
 * dialihkan mesin ke build 3D). Data draft dibaca di browser dengan sesi pemilik (RLS), lewat jembatan sesi cookie ->
 * localStorage di /assets/config.js. Bingkai same-origin (frame-src 'self').
 */
export function PreviewFrame({ id }: { id: string }) {
  const t = useTranslations("preview");
  const [device, setDevice] = useState<"mobile" | "desktop">("mobile");
  const [key, setKey] = useState(0);
  const btn = (on: boolean) => `rounded-full px-4 py-1.5 text-sm font-semibold ${on ? "bg-deep text-white" : "border border-deep text-deep"}`;
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t("device")}>
        <button type="button" className={btn(device === "mobile")} aria-pressed={device === "mobile"} onClick={() => setDevice("mobile")}>{t("mobile")}</button>
        <button type="button" className={btn(device === "desktop")} aria-pressed={device === "desktop"} onClick={() => setDevice("desktop")}>{t("desktop")}</button>
        <button type="button" className={btn(false)} onClick={() => setKey((k) => k + 1)}>{t("reload")}</button>
      </div>
      <div className="flex justify-center rounded-3xl bg-pale p-3 sm:p-6">
        <iframe
          key={key}
          src={`/assets/invite/frame.html?preview=${id}`}
          title={t("frameTitle")}
          data-testid="preview-frame"
          className={`h-[78vh] rounded-2xl border border-soft-lilac bg-white shadow-lg ${device === "mobile" ? "w-[390px] max-w-full" : "w-full"}`}
          allow="autoplay; fullscreen"
          referrerPolicy="no-referrer"
        />
      </div>
    </div>
  );
}
