"use client";

import { startTransition, useActionState, useEffect, useRef, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { checkSlugLocal, normalizeSlugInput, slugSuggestions, type Category } from "@/lib/invitations/slug";
import { checkSlugAction, createInvitationAction, type CreateState } from "./actions";
import type { Theme } from "./data";

type Status = { kind: "idle" } | { kind: "wait" } | { kind: "ok" } | { kind: "bad"; msg: string; taken?: boolean };
type Props = {
  locale: string; pkg: string; template: { slug: string; name: string; categories: Category[] };
  themes: Theme[]; initialCategory: Category; initialTheme: string; siteHost: string; backHref: string;
};

/** Langkah "Atur kategori & link": validasi lokal instan, ketersediaan dari server (debounce), buat draft lewat Server Action. */
export function CreateForm({ locale, pkg, template, themes, initialCategory, initialTheme, siteHost, backHref }: Props) {
  const t = useTranslations("create");
  const [slug, setSlug] = useState("");
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [category, setCategory] = useState<Category>(initialCategory);
  const [theme, setTheme] = useState(initialTheme);
  const [state, action, pending] = useActionState<CreateState, FormData>(createInvitationAction, undefined);
  const tok = useRef(0);
  const local = checkSlugLocal(slug);

  useEffect(() => {
    const my = ++tok.current;
    if (local.state === "idle") { setStatus({ kind: "idle" }); return; }
    if (local.state === "bad") { setStatus({ kind: "bad", msg: t(`slug.bad.${local.code}`) }); return; }
    setStatus({ kind: "wait" });
    const timer = setTimeout(() => {
      checkSlugAction(slug).then((r) => {
        if (my !== tok.current) return;
        if (r.ok) setStatus({ kind: "ok" });
        else setStatus({ kind: "bad", msg: t(`slug.server.${r.reason}`), taken: r.reason === "digunakan" });
      }, () => { if (my === tok.current) setStatus({ kind: "bad", msg: t("slug.server.unavailable") }); });
    }, 450);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  useEffect(() => {
    if (state?.error === "slug_digunakan" || state?.error === "slug_dicadangkan") {
      setStatus({ kind: "bad", msg: t(`errors.${state.error}`), taken: state.error === "slug_digunakan" });
    }
  }, [state, t]);

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (status.kind !== "ok") return;
    const fd = new FormData(e.currentTarget);
    startTransition(() => action(fd));
  };
  const rules = local.state === "idle" ? null : local.rules;
  const ruleCls = (ok: boolean | undefined) => (ok === undefined ? "text-muted-purple" : ok ? "text-green-700" : "text-red-700");
  const showGeneral = state?.error && state.error !== "slug_digunakan" && state.error !== "slug_dicadangkan";

  return (
    <form onSubmit={onSubmit} action={action} noValidate className="grid gap-6" data-testid="create-form">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="paket" value={pkg} />
      <input type="hidden" name="template" value={template.slug} />
      {showGeneral ? <Alert tone="error">{t(`errors.${state.error!}`)}</Alert> : null}

      <fieldset className="grid gap-2">
        <legend className="text-sm font-semibold text-midnight">{t("category")}</legend>
        <div className="flex flex-wrap gap-2">
          {template.categories.map((c) => (
            <label key={c} className={`cursor-pointer rounded-full border px-4 py-1.5 text-sm ${c === category ? "border-deep bg-pale font-semibold text-deep" : "border-soft-lilac text-midnight"}`}>
              <input type="radio" name="category" value={c} checked={c === category} onChange={() => setCategory(c)} className="sr-only" />
              {t(`categories.${c}`)}
            </label>
          ))}
        </div>
      </fieldset>

      {themes.length ? (
        <div className="grid gap-1.5">
          <label htmlFor="f-theme" className="text-sm font-semibold text-midnight">{t("theme")}</label>
          <select id="f-theme" name="theme" value={theme} onChange={(e) => setTheme(e.target.value)} className="rounded-xl border border-soft-lilac bg-white px-3.5 py-2.5">
            {themes.map((x) => <option key={x.slug} value={x.slug}>{x.name}</option>)}
          </select>
          <p className="text-xs text-muted-purple">{themes.find((x) => x.slug === theme)?.description || t("themeHint")}</p>
        </div>
      ) : null}

      <div className="grid gap-1.5">
        <label htmlFor="f-slug" className="text-sm font-semibold text-midnight">{t("slug.label")}</label>
        <div className={`flex items-center overflow-hidden rounded-xl border bg-white ${status.kind === "bad" ? "border-red-600" : status.kind === "ok" ? "border-green-700" : "border-soft-lilac"}`}>
          <span className="select-none bg-pale px-3 py-2.5 text-sm text-muted-purple" aria-hidden>{siteHost}/</span>
          <input
            id="f-slug" name="slug" value={slug} onChange={(e) => setSlug(normalizeSlugInput(e.target.value))}
            inputMode="url" autoComplete="off" autoCapitalize="off" spellCheck={false} maxLength={40} required
            placeholder={t("slug.placeholder")} aria-describedby="slug-status slug-rules" aria-invalid={status.kind === "bad" || undefined}
            className="min-w-0 flex-1 px-3 py-2.5 text-base text-midnight outline-none"
          />
        </div>
        <p id="slug-status" role="status" aria-live="polite" className={`min-h-5 text-sm ${status.kind === "ok" ? "text-green-700" : status.kind === "bad" ? "text-red-700" : "text-muted-purple"}`} data-testid="slug-status">
          {status.kind === "wait" ? t("slug.checking") : status.kind === "ok" ? t("slug.available", { url: `${siteHost}/${slug}` }) : status.kind === "bad" ? status.msg : ""}
        </p>
        {status.kind === "bad" && status.taken ? (
          <div className="flex flex-wrap gap-2" aria-label={t("slug.suggestions")}>
            {slugSuggestions(slug, new Date().getFullYear()).map((s) => (
              <button key={s} type="button" onClick={() => setSlug(s)} className="rounded-full border border-soft-lilac px-3 py-1 text-xs text-deep hover:bg-pale">{s}</button>
            ))}
          </div>
        ) : null}
        <ul id="slug-rules" className="grid gap-0.5 text-xs" aria-label={t("slug.rulesLabel")}>
          <li className={ruleCls(rules?.len)}>{t("slug.rules.len")}</li>
          <li className={ruleCls(rules?.chars)}>{t("slug.rules.chars")}</li>
          <li className={ruleCls(rules?.edge)}>{t("slug.rules.edge")}</li>
        </ul>
      </div>

      <div className="flex flex-wrap justify-between gap-3">
        <a href={backHref} className="inline-flex items-center rounded-full border border-deep px-5 py-2.5 text-sm font-semibold text-deep hover:bg-pale">{t("back")}</a>
        <Button type="submit" loading={pending} disabled={status.kind !== "ok"}>{pending ? t("creating") : t("submit")}</Button>
      </div>
    </form>
  );
}
