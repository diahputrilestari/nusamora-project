import { NOT_FOUND_SCENE } from "@/features/not-found/design";

/** Ilustrasi amplop 404 sebagai berkas (dipakai versi React lewat <img>); animasi ada di dalam SVG. */
export const dynamic = "force-static";
export function GET() {
  return new Response(NOT_FOUND_SCENE, { headers: { "Content-Type": "image/svg+xml; charset=utf-8", "Cache-Control": "public, max-age=3600", "X-Content-Type-Options": "nosniff" } });
}
