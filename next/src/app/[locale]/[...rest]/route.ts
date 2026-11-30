import { headers } from "next/headers";
import { notFoundResponse } from "@/features/not-found/design";

/**
 * Semua URL tak dikenal di bawah /[locale] (alamat bertingkat seperti /a/b): 404 sungguhan dengan halaman 404 NusaMora
 * yang sama persis dengan rute undangan publik. Nonce CSP dari middleware dipasang pada skrip kecil halaman.
 */
export const dynamic = "force-dynamic";
async function respond() {
  return notFoundResponse((await headers()).get("x-nonce") ?? "");
}
export const GET = respond;
export const POST = respond;
