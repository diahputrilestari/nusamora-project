"use client";

import { startTransition, useActionState, useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import {
  TIMEZONES, checks, contentForSave, hasSecondName, storagePathOf, titleOf, type Caps, type Content,
  MUSIC_TRACKS,
} from "@/lib/invitations/content";
import type { Category, Package } from "@/lib/invitations/slug";
import { mediaUrl } from "@/lib/security/url";
import { checkoutAction, saveInvitationAction, type CheckoutState, type SaveError } from "./editor-actions";
import { PhotoError, removePhoto, uploadPhoto } from "./upload";

type Inv = { id: string; title: string; category: Category; slug: string; status: string; moderation: string };
type Props = {
  inv: Inv; pkg: Package; initial: Content; initialDate: string; caps: Caps; userId: string;
  galleryMax: number; uploadMaxMb: number; templateName: string; siteHost: string; paymentHref: string; previewHref: string;
};
type Save = { k: "ok"; at?: string } | { k: "dirty" } | { k: "busy" } | { k: "err"; e: SaveError };

const inputCls = "w-full rounded-xl border border-soft-lilac bg-white px-3.5 py-2.5 text-base text-midnight outline-none focus-visible:border-primary disabled:bg-pale";

function Section({ id, title, desc, children }: { id: string; title: string; desc?: string; children: ReactNode }) {
  return (
    <Card id={`s-${id}`} className="scroll-mt-24" data-testid={`sec-${id}`}>
      <h2 className="text-xl font-bold text-royal">{title}</h2>
      {desc ? <p className="mt-1 text-sm text-muted-purple">{desc}</p> : null}
      <div className="mt-4 grid gap-4 sm:grid-cols-2">{children}</div>
    </Card>
  );
}
function TextIn({ label, value, onChange, full, area, max = 120, type = "text", placeholder, disabled }: {
  label: string; value: string; onChange: (v: string) => void; full?: boolean; area?: boolean; max?: number; type?: string; placeholder?: string; disabled?: boolean;
}) {
  const id = `e-${label.replace(/\W+/g, "-").toLowerCase()}`;
  return (
    <div className={`grid gap-1.5 ${full ? "sm:col-span-2" : ""}`}>
      <label htmlFor={id} className="text-sm font-semibold text-midnight">{label}</label>
      {area
        ? <textarea id={id} value={value} maxLength={max} rows={4} placeholder={placeholder} disabled={disabled} onChange={(e) => onChange(e.target.value)} className={inputCls} />
        : <input id={id} type={type} value={value} maxLength={max} placeholder={placeholder} disabled={disabled} onChange={(e) => onChange(e.target.value)} className={inputCls} />}
    </div>
  );
}
function Switch({ label, desc, checked, onChange, disabled }: { label: string; desc?: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 sm:col-span-2">
      <input type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="mt-1 h-4 w-4 accent-deep" />
      <span><span className="font-semibold text-midnight">{label}</span>{desc ? <span className="block text-sm text-muted-purple">{desc}</span> : null}</span>
    </label>
  );
}

/**
 * Editor undangan (bagian umum semua paket + desain Essential 2D). Simpan otomatis lewat Server Action
 * save_invitation; validasi akhir (kunci paket, opsi template, URL foto milik pengguna) di database.
 */
export function Editor({ inv, pkg, initial, initialDate, caps, userId, galleryMax, uploadMaxMb, templateName, siteHost, paymentHref, previewHref }: Props) {
  const t = useTranslations("editor");
  const [c, setC] = useState<Content>(initial);
  const [date, setDate] = useState(initialDate);
  const [save, setSave] = useState<Save>({ k: "ok" });
  const [ver, setVer] = useState(0);
  const [photoErr, setPhotoErr] = useState<{ cover?: string; gallery?: string }>({});
  const [uploading, setUploading] = useState<{ cover?: boolean; gallery?: boolean }>({});
  const [showVal, setShowVal] = useState(false);
  const [checkout, checkoutDispatch, paying] = useActionState<CheckoutState, FormData>(checkoutAction, undefined);
  const locked = !(inv.status === "draft" || inv.status === "aktif") || inv.moderation === "takedown";
  const pendingPay = inv.status === "menunggu_pembayaran";
  const latest = useRef({ c, date, ver }), savedVer = useRef(0), busy = useRef(false), timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => { latest.current = { c, date, ver }; });

  const flush = useCallback(async (): Promise<boolean> => {
    if (locked) return true;
    if (busy.current) { await new Promise((r) => setTimeout(r, 300)); return flush(); }
    const { c: cc, date: dd, ver: v } = latest.current;
    if (v === savedVer.current) return true;
    busy.current = true; setSave({ k: "busy" });
    const r = await saveInvitationAction(inv.id, titleOf(inv.category, cc.names, inv.title), dd, contentForSave(pkg, cc)).catch(() => ({ ok: false as const, error: "network" as const }));
    busy.current = false;
    if (!r.ok) { setSave({ k: "err", e: r.error }); return false; }
    savedVer.current = v;
    if (latest.current.ver !== v) { setSave({ k: "dirty" }); return flush(); }
    setSave({ k: "ok", at: r.savedAt });
    return true;
  }, [inv.id, inv.category, inv.title, pkg, locked]);

  useEffect(() => {
    if (ver === 0 || locked) return;
    setSave({ k: "dirty" });
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { void flush(); }, 1200);
    return () => { if (timer.current) clearTimeout(timer.current); };
  }, [ver, flush, locked]);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (latest.current.ver !== savedVer.current || busy.current) e.preventDefault(); };
    addEventListener("beforeunload", warn);
    return () => removeEventListener("beforeunload", warn);
  }, []);

  const edit = (fn: (d: Content) => void) => {
    if (locked) return;
    setC((prev) => { const n = structuredClone(prev); fn(n); return n; });
    setVer((v) => v + 1);
  };
  const editDate = (v: string) => { if (locked) return; setDate(v); setVer((x) => x + 1); };

  const ck = checks(pkg, inv.category, c, date);
  const done = ck.filter((x) => x.ok).length, pct = Math.round((done / ck.length) * 100);
  const missing = ck.filter((x) => !x.ok);
  const sb = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const design = (c.design2d ?? {}) as { palette?: string; font?: string; accent?: string };
  const texts = (c.texts ?? {}) as { opening?: string; quote?: string; closing?: string };
  const sections = (c.sections ?? {}) as { gallery?: boolean; map?: boolean };
  const catLabel = (k: "a" | "b") => t(`names.${inv.category}.${k}`);

  const photoMsg = (e: unknown) => t(`photoErrors.${e instanceof PhotoError ? e.code : "upload"}`);
  async function onCover(f: File | undefined) {
    if (!f) return;
    setPhotoErr((p) => ({ ...p, cover: undefined })); setUploading((u) => ({ ...u, cover: true }));
    try { const url = await uploadPhoto(f, { userId, invitationId: inv.id, maxMb: uploadMaxMb }); edit((d) => { d.photos.cover = url; }); }
    catch (e) { setPhotoErr((p) => ({ ...p, cover: photoMsg(e) })); }
    finally { setUploading((u) => ({ ...u, cover: false })); }
  }
  async function onGallery(list: FileList | null) {
    const files = Array.from(list ?? []);
    if (!files.length) return;
    const room = galleryMax - c.photos.gallery.length;
    if (room <= 0) { setPhotoErr((p) => ({ ...p, gallery: t("galleryFull", { n: galleryMax }) })); return; }
    setPhotoErr((p) => ({ ...p, gallery: files.length > room ? t("galleryTrim", { n: room }) : undefined }));
    setUploading((u) => ({ ...u, gallery: true }));
    const urls: string[] = []; let firstErr: unknown = null;
    for (const f of files.slice(0, room)) {
      try { urls.push(await uploadPhoto(f, { userId, invitationId: inv.id, maxMb: uploadMaxMb })); } catch (e) { firstErr ??= e; }
    }
    if (urls.length) edit((d) => { d.photos.gallery = [...d.photos.gallery, ...urls].slice(0, galleryMax); });
    if (firstErr) setPhotoErr((p) => ({ ...p, gallery: photoMsg(firstErr) }));
    setUploading((u) => ({ ...u, gallery: false }));
  }
  function removeGallery(i: number) {
    const u = c.photos.gallery[i];
    edit((d) => { d.photos.gallery = d.photos.gallery.filter((_, j) => j !== i); });
    const p = u ? storagePathOf(u, userId) : null;
    if (p) void removePhoto(p);
  }

  const onCheckout = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    if (!pendingPay && missing.length) { setShowVal(true); document.getElementById("val-summary")?.focus(); return; }
    if (!(await flush())) return;
    startTransition(() => checkoutDispatch(fd));
  };

  const saveText = save.k === "ok" ? (save.at ? t("save.savedAt", { time: new Date(save.at).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }) }) : t("save.saved"))
    : save.k === "dirty" ? t("save.dirty") : save.k === "busy" ? t("save.busy") : t(`saveErrors.${save.e}`);

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-royal" data-testid="editor-title">{titleOf(inv.category, c.names, inv.title)}</h1>
          <p className="mt-1 text-muted-purple">{t("lead")}</p>
        </div>
        {/* simpan dulu agar pratinjau memuat versi terbaru */}
        <div className="flex flex-wrap gap-2">
          {pkg !== "essential" ? <a href={`/editor-3d?id=${inv.id}`} onClick={() => { void flush(); }} data-testid="editor-3d" className="inline-flex rounded-full bg-deep px-5 py-2.5 text-sm font-semibold text-white">{t("advanced3d")}</a> : null}
          <a href={previewHref} target="_blank" rel="noopener" onClick={() => { void flush(); }} data-testid="editor-preview" className="inline-flex rounded-full border border-deep px-5 py-2.5 text-sm font-semibold text-deep">{t("previewLink")}</a>
        </div>
      </div>
      {pendingPay ? <Alert tone="warning" title={t("banner.pendingTitle")}>{t("banner.pending")} <a href={paymentHref} className="font-semibold underline">{t("banner.toPayment")}</a></Alert> : null}
      {inv.status === "aktif" ? <Alert tone="success" title={t("banner.activeTitle")}>{t("banner.active", { url: `${siteHost}/${inv.slug}` })}</Alert> : null}
      {inv.moderation === "takedown" ? <Alert tone="error">{t("banner.takedown")}</Alert> : null}
      {showVal && missing.length ? (
        <div id="val-summary" tabIndex={-1} data-testid="val-summary">
          <Alert tone="error" title={t("val.title")}>
            <ul className="list-disc pl-5">{missing.map((m) => <li key={m.key}><a href={`#s-${m.key === "design" ? "design" : m.key === "cover" || m.key === "gallery" ? "photos" : m.key === "name" || m.key === "partner" ? "info" : "event"}`} className="underline">{t(`checks.${m.key}`)}</a></li>)}</ul>
          </Alert>
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
        <div className="grid gap-6">
          <Section id="info" title={t("sec.info")}>
            <TextIn label={catLabel("a")} value={c.names.a} onChange={(v) => edit((d) => { d.names.a = v; })} max={80} disabled={locked} full={!hasSecondName(inv.category)} />
            {hasSecondName(inv.category) ? <TextIn label={catLabel("b")} value={c.names.b} onChange={(v) => edit((d) => { d.names.b = v; })} max={80} disabled={locked} /> : null}
          </Section>

          <Section id="event" title={t("sec.event")}>
            <TextIn label={t("f.date")} type="date" value={date} onChange={editDate} disabled={locked} />
            <TextIn label={t("f.eventName")} value={c.event.name ?? ""} onChange={(v) => edit((d) => { d.event.name = v; })} max={60} placeholder={t("ph.eventName")} disabled={locked} />
            <TextIn label={t("f.start")} type="time" value={c.event.start} onChange={(v) => edit((d) => { d.event.start = v; })} disabled={locked} />
            <TextIn label={t("f.end")} type="time" value={c.event.end} onChange={(v) => edit((d) => { d.event.end = v; })} disabled={locked} />
            <div className="grid gap-1.5">
              <label htmlFor="e-tz" className="text-sm font-semibold text-midnight">{t("f.tz")}</label>
              <select id="e-tz" value={c.event.tz} disabled={locked} onChange={(e) => edit((d) => { d.event.tz = e.target.value; })} className={inputCls}>
                {TIMEZONES.map((z) => <option key={z} value={z}>{z}</option>)}
              </select>
            </div>
            <TextIn label={t("f.venue")} value={c.event.venue} onChange={(v) => edit((d) => { d.event.venue = v; })} max={120} placeholder={t("ph.venue")} disabled={locked} />
            <TextIn label={t("f.address")} area full value={c.event.address} onChange={(v) => edit((d) => { d.event.address = v; })} max={400} disabled={locked} />
            <TextIn label={t("f.maps")} type="url" full value={c.event.maps} onChange={(v) => edit((d) => { d.event.maps = v; })} max={500} placeholder="https://maps.google.com/…" disabled={locked} />
          </Section>

          <Section id="welcome" title={t("sec.welcome")}>
            <TextIn label={t("f.welcome")} area full value={c.welcome} onChange={(v) => edit((d) => { d.welcome = v; })} max={1000} placeholder={t("ph.welcome")} disabled={locked} />
          </Section>

          <Section id="photos" title={t("sec.photos")} desc={t("photosDesc", { n: galleryMax, mb: Math.min(3, uploadMaxMb) })}>
            <div className="grid gap-2 sm:col-span-2">
              <span className="text-sm font-semibold text-midnight">{t("f.cover")}</span>
              <div className="flex items-center gap-4">
                <div className="h-24 w-24 overflow-hidden rounded-xl bg-pale" data-testid="cover-preview" data-has={c.photos.cover ? "1" : "0"}>
                  {mediaUrl(c.photos.cover, sb) ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={mediaUrl(c.photos.cover, sb)} alt={t("f.cover")} className="h-full w-full object-cover" />
                  ) : null}
                </div>
                <label className={`inline-flex cursor-pointer rounded-full border border-deep px-4 py-2 text-sm font-semibold text-deep ${locked ? "pointer-events-none opacity-60" : ""}`}>
                  {uploading.cover ? t("uploading") : t("chooseCover")}
                  <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" disabled={locked} data-testid="cover-input" onChange={(e) => { void onCover(e.target.files?.[0]); e.target.value = ""; }} />
                </label>
              </div>
              {photoErr.cover ? <p role="alert" className="text-sm text-red-700">{photoErr.cover}</p> : null}
            </div>
            <div className="grid gap-2 sm:col-span-2">
              <span className="text-sm font-semibold text-midnight">{t("f.gallery")} ({c.photos.gallery.length}/{galleryMax})</span>
              <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5" data-testid="gallery">
                {c.photos.gallery.map((u, i) => (
                  <li key={`${u}-${i}`} className="relative aspect-square overflow-hidden rounded-xl bg-pale">
                    {mediaUrl(u, sb) ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={mediaUrl(u, sb)} alt={t("galleryAlt", { n: i + 1 })} loading="lazy" className="h-full w-full object-cover" />
                    ) : null}
                    {!locked ? <button type="button" onClick={() => removeGallery(i)} aria-label={t("removePhoto", { n: i + 1 })} className="absolute right-1 top-1 rounded-full bg-white/90 px-2 text-sm">×</button> : null}
                  </li>
                ))}
              </ul>
              <label className={`inline-flex w-fit cursor-pointer rounded-full border border-deep px-4 py-2 text-sm font-semibold text-deep ${locked || c.photos.gallery.length >= galleryMax ? "pointer-events-none opacity-60" : ""}`}>
                {uploading.gallery ? t("uploading") : t("addPhotos")}
                <input type="file" multiple accept="image/png,image/jpeg,image/webp" className="sr-only" disabled={locked} data-testid="gallery-input" onChange={(e) => { void onGallery(e.target.files); e.target.value = ""; }} />
              </label>
              {photoErr.gallery ? <p role="alert" className="text-sm text-red-700">{photoErr.gallery}</p> : null}
            </div>
          </Section>

          {pkg === "essential" ? (
            <Section id="design" title={t("sec.design")}>
              {caps.palettes.length ? (
                <fieldset className="grid gap-2 sm:col-span-2">
                  <legend className="text-sm font-semibold text-midnight">{t("f.palette")}</legend>
                  <div className="flex flex-wrap gap-2">
                    {caps.palettes.map((p) => (
                      <label key={p.id} className={`cursor-pointer rounded-full border px-4 py-1.5 text-sm ${design.palette === p.id ? "border-deep bg-pale font-semibold text-deep" : "border-soft-lilac"}`}>
                        <input type="radio" name="palette" className="sr-only" checked={design.palette === p.id} disabled={locked} onChange={() => edit((d) => { d.design2d = { ...design, palette: p.id }; })} />{p.name}
                      </label>
                    ))}
                  </div>
                </fieldset>
              ) : null}
              {caps.fonts.length ? (
                <div className="grid gap-1.5">
                  <label htmlFor="e-font" className="text-sm font-semibold text-midnight">{t("f.font")}</label>
                  <select id="e-font" value={design.font ?? ""} disabled={locked} onChange={(e) => edit((d) => { d.design2d = { ...design, font: e.target.value }; })} className={inputCls}>
                    {caps.fonts.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                  </select>
                </div>
              ) : null}
              <div className="grid gap-1.5">
                <label htmlFor="e-accent" className="text-sm font-semibold text-midnight">{t("f.accent")}</label>
                <div className="flex items-center gap-2">
                  <input id="e-accent" type="color" value={design.accent || "#9673d0"} disabled={locked} onChange={(e) => edit((d) => { d.design2d = { ...design, accent: e.target.value.toLowerCase() }; })} className="h-10 w-14 rounded-lg border border-soft-lilac" />
                  {design.accent ? <button type="button" className="text-sm text-deep underline" onClick={() => edit((d) => { d.design2d = { ...design, accent: "" }; })}>{t("resetAccent")}</button> : null}
                </div>
              </div>
              <TextIn label={t("f.opening")} area full value={texts.opening ?? ""} onChange={(v) => edit((d) => { d.texts = { ...texts, opening: v }; })} max={300} disabled={locked} />
              <TextIn label={t("f.quote")} area full value={texts.quote ?? ""} onChange={(v) => edit((d) => { d.texts = { ...texts, quote: v }; })} max={500} disabled={locked} />
              <TextIn label={t("f.closing")} area full value={texts.closing ?? ""} onChange={(v) => edit((d) => { d.texts = { ...texts, closing: v }; })} max={600} disabled={locked} />
              <Switch label={t("f.secGallery")} checked={sections.gallery !== false} disabled={locked} onChange={(v) => edit((d) => { d.sections = { ...sections, gallery: v }; })} />
              <Switch label={t("f.secMap")} checked={sections.map !== false} disabled={locked} onChange={(v) => edit((d) => { d.sections = { ...sections, map: v }; })} />
            </Section>
          ) : (
            <Card data-testid="pkg-notice"><p className="text-sm text-muted-purple">{t("pkgNotice", { pkg: t(`pkg.${pkg}`) })}</p></Card>
          )}

          <Section id="features" title={t("sec.features")}>
            <Switch label={t("feat.rsvp")} desc={t("feat.rsvpD")} checked={c.features.rsvp} disabled={locked} onChange={(v) => edit((d) => { d.features.rsvp = v; })} />
            <Switch label={t("feat.guestbook")} desc={t("feat.guestbookD")} checked={c.features.guestbook} disabled={locked} onChange={(v) => edit((d) => { d.features.guestbook = v; })} />
            <Switch label={t("feat.countdown")} checked={c.features.countdown} disabled={locked} onChange={(v) => edit((d) => { d.features.countdown = v; })} />
            <Switch label={t("feat.music")} checked={c.music.enabled} disabled={locked} onChange={(v) => edit((d) => { d.music.enabled = v; })} />
            {c.music.enabled ? (
              <div className="grid gap-1.5">
                <label htmlFor="e-music-track" className="text-sm font-semibold text-midnight">{t("feat.musicTrack")}</label>
                <select id="e-music-track" value={MUSIC_TRACKS.some((m) => m.slug === c.music.track) ? c.music.track : MUSIC_TRACKS[0].slug} disabled={locked} onChange={(e) => edit((d) => { d.music.track = e.target.value; })} className={inputCls}>
                  {(["wedding", "birthday"] as const).map((g) => (
                    <optgroup key={g} label={t(`feat.musicGroup.${g}`)}>
                      {MUSIC_TRACKS.filter((m) => m.group === g).map((m) => <option key={m.slug} value={m.slug}>{m.label}</option>)}
                    </optgroup>
                  ))}
                </select>
              </div>
            ) : null}
            <Switch label={t("feat.gift")} desc={t("feat.giftD")} checked={c.features.gift} disabled={locked} onChange={(v) => edit((d) => { d.features.gift = v; })} />
            {c.features.gift ? (
              <>
                <TextIn label={t("f.bank")} value={c.gift.bank} onChange={(v) => edit((d) => { d.gift.bank = v; })} max={40} disabled={locked} />
                <TextIn label={t("f.number")} value={c.gift.number} onChange={(v) => edit((d) => { d.gift.number = v; })} max={40} disabled={locked} />
                <TextIn label={t("f.holder")} full value={c.gift.holder} onChange={(v) => edit((d) => { d.gift.holder = v; })} max={80} disabled={locked} />
              </>
            ) : null}
          </Section>
        </div>

        <aside className="grid h-fit gap-4 lg:sticky lg:top-24">
          <Card>
            <p role="status" aria-live="polite" data-testid="save-status" data-state={save.k} className={`text-sm font-semibold ${save.k === "err" ? "text-red-700" : save.k === "ok" ? "text-green-700" : "text-muted-purple"}`}>{saveText}</p>
            {!locked ? <Button variant="outline" size="sm" className="mt-3" onClick={() => { void flush(); }}>{t("saveNow")}</Button> : null}
            <p className="mt-4 text-sm font-semibold text-midnight">{t("completeness", { pct })}</p>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-pale"><div className="h-full bg-deep" style={{ width: `${pct}%` }} /></div>
            <ul className="mt-3 grid gap-1 text-sm" data-testid="checks">
              {ck.map((x) => <li key={x.key} className={x.ok ? "text-green-700" : "text-muted-purple"}>{x.ok ? "✓ " : "○ "}{t(`checks.${x.key}`)}</li>)}
            </ul>
          </Card>
          <Card>
            <p className="text-xs text-muted-purple">{t("pkg." + pkg)} · {templateName}</p>
            <p className="mt-1 break-all font-semibold text-midnight">{siteHost}/{inv.slug}</p>
            {inv.status === "draft" || pendingPay ? (
              <form onSubmit={onCheckout} action={checkoutDispatch} className="mt-4 grid gap-2" data-testid="checkout-form">
                <input type="hidden" name="invitation" value={inv.id} />
                <input type="hidden" name="plan" value={pkg} />
                {checkout?.error ? (
                  <Alert tone="error">
                    {t.has(`payErrors.${checkout.error}`) ? t(`payErrors.${checkout.error}`) : t("payErrors.network")}
                    {checkout.missing?.length ? <span className="block text-xs">{checkout.missing.join(", ")}</span> : null}
                  </Alert>
                ) : null}
                <Button type="submit" loading={paying} disabled={inv.moderation === "takedown"}>{pendingPay ? t("continuePay") : t("publish")}</Button>
                <p className="text-xs text-muted-purple">{t("publishNote")}</p>
              </form>
            ) : null}
          </Card>
        </aside>
      </div>
    </div>
  );
}
