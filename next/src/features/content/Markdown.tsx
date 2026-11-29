import type { ReactNode } from "react";
import { parseMarkdown, type Inline } from "@/lib/content/markdown";

function renderInline(items: Inline[], key: string): ReactNode[] {
  return items.map((x, i) => {
    const k = `${key}-${i}`;
    switch (x.t) {
      case "strong": return <strong key={k}>{x.v}</strong>;
      case "em": return <em key={k}>{x.v}</em>;
      case "link": return x.external
        ? <a key={k} href={x.href} rel="noopener nofollow ugc" target="_blank" className="font-medium text-deep underline underline-offset-4">{x.v}</a>
        : <a key={k} href={x.href} className="font-medium text-deep underline underline-offset-4">{x.v}</a>;
      // eslint-disable-next-line @next/next/no-img-element
      case "img": return <img key={k} src={x.src} alt={x.alt} loading="lazy" decoding="async" className="my-6 w-full rounded-2xl" referrerPolicy="no-referrer" />;
      case "br": return <br key={k} />;
      default: return x.v;
    }
  });
}
const lines = (ls: Inline[][], key: string): ReactNode[] => ls.flatMap((l, i) => (i ? [<br key={`${key}-br${i}`} />, ...renderInline(l, `${key}-${i}`)] : renderInline(l, `${key}-${i}`)));

/** Render isi artikel/FAQ (markdown terbatas) sebagai elemen React; tidak ada HTML mentah yang dieksekusi. */
export function Markdown({ source, className }: { source: string; className?: string }) {
  const blocks = parseMarkdown(source);
  return (
    <div className={className ?? "grid gap-4 leading-relaxed text-midnight"}>
      {blocks.map((b, i) => {
        const k = `b${i}`;
        if (b.t === "h") { const H = (`h${b.level}` as "h2" | "h3" | "h4"); return <H key={k} className="mt-4 font-display text-2xl text-royal">{renderInline(b.c, k)}</H>; }
        if (b.t === "quote") return <blockquote key={k} className="border-l-4 border-soft-lilac pl-4 italic text-muted-purple">{lines(b.lines, k)}</blockquote>;
        if (b.t === "ul") return <ul key={k} className="list-disc space-y-1 pl-6">{b.items.map((it, j) => <li key={`${k}-${j}`}>{renderInline(it, `${k}-${j}`)}</li>)}</ul>;
        return <p key={k}>{lines(b.lines, k)}</p>;
      })}
    </div>
  );
}
