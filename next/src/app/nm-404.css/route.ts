import { NOT_FOUND_CSS } from "@/features/not-found/design";

/** Gaya halaman 404 untuk versi React (app/[locale]/not-found.tsx); sumber tunggal di features/not-found/design.ts. */
export const dynamic = "force-static";
export function GET() {
  return new Response(NOT_FOUND_CSS, { headers: { "Content-Type": "text/css; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
}
