import { serveLegacyEditor } from "@/features/admin/legacy";

/** /editor-3d?id= (lewat rewrite middleware) -> editor vanilla untuk pengaturan 3D Signature/Luxe (scene, kamera, avatar, venue). */
export const dynamic = "force-dynamic";
export function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("id") ?? "";
  return serveLegacyEditor(/^[0-9a-f-]{36}$/i.test(id) ? `?id=${id}` : "");
}
