"use client";

import { useEffect, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { csvCell, guestLink, waLink } from "@/lib/account/validate";
import { addGuestAction, deleteGuestAction, deleteWishAction, markSentAction, setWishVisibleAction, type GuestResult } from "./actions";
import type { GuestData, RsvpStatus } from "./data";

type Inv = { id: string; title: string; slug: string; status: string; packageType: string | null };
type Tab = "guests" | "rsvp" | "wishes";
const inputCls = "w-full rounded-xl border border-soft-lilac bg-white px-3.5 py-2.5 text-base text-midnight outline-none focus-visible:border-primary";
const linkBtn = "text-sm font-semibold text-deep underline underline-offset-4 disabled:opacity-50";

/** Kelola tamu satu undangan: daftar + tautan pribadi + WhatsApp, RSVP (gabungan, unduh CSV), dan buku tamu. */
export function GuestManager({ inv, data, tab: initialTab }: { inv: Inv; data: GuestData; tab: Tab }) {
  const t = useTranslations("guests");
  const router = useRouter();
  const [tab, setTab] = useState<Tab>(initialTab);
  const [msg, setMsg] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [pending, start] = useTransition();
  const [origin, setOrigin] = useState(process.env.NEXT_PUBLIC_SITE_URL ?? "");
  const [filter, setFilter] = useState<"all" | RsvpStatus>("all");
  useEffect(() => { setOrigin(window.location.origin); }, []);

  const run = (p: Promise<GuestResult>, okText: string) => start(async () => {
    const r = await p;
    setMsg(r.ok ? { tone: "success", text: okText } : { tone: "error", text: t(`errors.${r.error}`) });
    if (r.ok) router.refresh();
  });
  const onAdd = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = e.currentTarget, fd = new FormData(f);
    start(async () => {
      const r = await addGuestAction(inv.id, String(fd.get("name") ?? ""), String(fd.get("phone") ?? ""));
      setMsg(r.ok ? { tone: "success", text: t("added") } : { tone: "error", text: t(`errors.${r.error}`) });
      if (r.ok) { f.reset(); router.refresh(); }
    });
  };
  const copy = async (s: string) => { try { await navigator.clipboard.writeText(s); setMsg({ tone: "success", text: t("copied") }); } catch { setMsg({ tone: "error", text: t("copyFailed") }); } };
  const csv = () => {
    const head = [t("csv.name"), t("csv.status"), t("csv.pax"), t("csv.message"), t("csv.updated")].map(csvCell).join(",");
    const body = data.rsvps.map((r) => [r.name, t(`status.${r.status}`), r.pax, r.message, r.updatedAt].map(csvCell).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([`﻿${head}\n${body}`], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a"); a.href = url; a.download = `rsvp-${inv.slug || "undangan"}.csv`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const tabBtn = (k: Tab) => `rounded-full px-4 py-2 text-sm font-semibold ${tab === k ? "bg-deep text-white" : "border border-deep text-deep"}`;
  const s = data.stats;
  const rsvps = data.rsvps.filter((r) => filter === "all" || r.status === filter);

  return (
    <div className="grid gap-6" data-testid="guests">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" data-testid="guest-stats">
        {([["total", s.total], ["opened", s.opened], ["rsvp", s.rsvp], ["paxHadir", s.paxHadir]] as const).map(([k, v]) => (
          <Card key={k} className="py-4"><p className="text-2xl font-bold text-royal" data-stat={k}>{v.toLocaleString("id-ID")}</p><p className="text-sm text-muted-purple">{t(`stats.${k}`)}</p></Card>
        ))}
      </div>
      {data.error ? <Alert tone="warning">{t("loadError")}</Alert> : null}
      {msg ? <Alert tone={msg.tone}>{msg.text}</Alert> : null}
      <div className="flex flex-wrap gap-2" role="tablist">
        {(["guests", "rsvp", "wishes"] as const).map((k) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} className={tabBtn(k)} onClick={() => { setTab(k); setMsg(null); }}>
            {t(`tabs.${k}`)} ({k === "guests" ? data.guests.length : k === "rsvp" ? data.rsvps.length : data.wishes.length})
          </button>
        ))}
      </div>

      {tab === "guests" ? (
        <Card className="grid gap-5">
          {inv.status !== "aktif" ? <Alert tone="info">{t("notActive")}</Alert> : null}
          <form onSubmit={onAdd} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end" data-testid="guest-add" noValidate>
            <label className="grid gap-1.5 text-sm font-medium text-midnight">{t("name")}<input name="name" className={inputCls} maxLength={100} required /></label>
            <label className="grid gap-1.5 text-sm font-medium text-midnight">{t("phone")}<input name="phone" className={inputCls} maxLength={20} inputMode="tel" placeholder="0812xxxxxxx" /></label>
            <Button type="submit" disabled={pending}>{t("add")}</Button>
          </form>
          {data.guests.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm" data-testid="guest-table">
                <thead className="text-muted-purple"><tr><th className="py-2">{t("name")}</th><th>{t("col.status")}</th><th>{t("col.rsvp")}</th><th>{t("col.actions")}</th></tr></thead>
                <tbody>
                  {data.guests.map((g) => {
                    const link = guestLink(origin, inv.slug, inv.packageType, g.name, g.token);
                    const wa = link ? waLink(g.phone, t("waText", { name: g.name, title: inv.title, link })) : "";
                    return (
                      <tr key={g.id} className="border-t border-pale align-top" data-guest={g.name}>
                        <td className="py-2"><b className="text-midnight">{g.name}</b>{g.phone ? <div className="text-xs text-muted-purple">{g.phone}</div> : null}</td>
                        <td>{g.openedAt ? t("opened", { n: g.openCount }) : g.sentAt ? t("sent") : t("notSent")}</td>
                        <td>{g.rsvp ? `${t(`status.${g.rsvp.status}`)}${g.rsvp.status === "hadir" ? ` · ${g.rsvp.pax}` : ""}` : "-"}</td>
                        <td className="space-x-3 whitespace-nowrap py-2">
                          {link ? <button type="button" className={linkBtn} onClick={() => copy(link)} data-testid="copy-link" data-link={link}>{t("copyLink")}</button> : null}
                          {wa ? <a className={linkBtn} href={wa} target="_blank" rel="noopener noreferrer" onClick={() => { if (!g.sentAt) void markSentAction(g.id, true).then(() => router.refresh()); }}>{t("whatsapp")}</a> : null}
                          <button type="button" className={linkBtn} disabled={pending} onClick={() => run(markSentAction(g.id, !g.sentAt), t("updated"))}>{g.sentAt ? t("markUnsent") : t("markSent")}</button>
                          <button type="button" className={linkBtn} disabled={pending} onClick={() => { if (window.confirm(t("confirmDelete", { name: g.name }))) run(deleteGuestAction(g.id), t("deleted")); }}>{t("delete")}</button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : <p className="text-muted-purple">{t("noGuests")}</p>}
        </Card>
      ) : null}

      {tab === "rsvp" ? (
        <Card className="grid gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-purple">{t("rsvpSummary", { hadir: s.hadir, tidak: s.tidak, ragu: s.ragu, pax: s.paxHadir })}</p>
            <div className="flex gap-2">
              <select aria-label={t("filter")} className="rounded-xl border border-soft-lilac bg-white px-3 py-2 text-sm" value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)}>
                <option value="all">{t("all")}</option>
                {(["hadir", "tidak_hadir", "ragu"] as const).map((k) => <option key={k} value={k}>{t(`status.${k}`)}</option>)}
              </select>
              <Button variant="outline" size="sm" onClick={csv} disabled={!data.rsvps.length}>{t("downloadCsv")}</Button>
            </div>
          </div>
          {rsvps.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-left text-sm" data-testid="rsvp-table">
                <thead className="text-muted-purple"><tr><th className="py-2">{t("name")}</th><th>{t("col.status")}</th><th>{t("csv.pax")}</th><th>{t("csv.message")}</th></tr></thead>
                <tbody>{rsvps.map((r, i) => <tr key={`${r.source}-${i}`} className="border-t border-pale"><td className="py-2 font-medium">{r.name}</td><td>{t(`status.${r.status}`)}</td><td>{r.pax}</td><td className="whitespace-pre-line">{r.message || "-"}</td></tr>)}</tbody>
              </table>
            </div>
          ) : <p className="text-muted-purple">{t("noRsvp")}</p>}
        </Card>
      ) : null}

      {tab === "wishes" ? (
        <Card className="grid gap-3">
          {data.wishes.length ? (
            <ul className="grid gap-3" data-testid="wish-list">
              {data.wishes.map((w) => (
                <li key={`${w.source}-${w.id}`} className={`rounded-2xl border border-pale p-4 ${w.visible ? "" : "opacity-60"}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <b className="text-midnight">{w.name}</b>
                    {!w.visible ? <span className="rounded-full bg-pale px-2 py-0.5 text-xs text-deep">{t("hidden")}</span> : null}
                  </div>
                  <p className="mt-1 whitespace-pre-line text-midnight">{w.message}</p>
                  <div className="mt-2 space-x-3">
                    <button type="button" className={linkBtn} disabled={pending} onClick={() => run(setWishVisibleAction(w.id, w.source, !w.visible), t("updated"))}>{w.visible ? t("hide") : t("show")}</button>
                    {w.source === "link" ? <button type="button" className={linkBtn} disabled={pending} onClick={() => { if (window.confirm(t("confirmDeleteWish"))) run(deleteWishAction(w.id), t("deleted")); }}>{t("delete")}</button> : null}
                  </div>
                </li>
              ))}
            </ul>
          ) : <p className="text-muted-purple">{t("noWishes")}</p>}
        </Card>
      ) : null}
    </div>
  );
}
