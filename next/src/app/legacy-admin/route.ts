import { serveLegacyAdmin } from "@/features/admin/legacy";

/** /admin, /en/admin (lewat rewrite middleware) -> panel admin vanilla setelah pemeriksaan server. */
export const dynamic = "force-dynamic";
export function GET() { return serveLegacyAdmin("admin.html"); }
