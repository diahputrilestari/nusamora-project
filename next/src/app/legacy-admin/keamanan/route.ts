import { serveLegacyAdmin } from "@/features/admin/legacy";

/** /admin-keamanan (lewat rewrite middleware) -> halaman MFA admin vanilla setelah pemeriksaan server. */
export const dynamic = "force-dynamic";
export function GET() { return serveLegacyAdmin("admin-keamanan.html"); }
