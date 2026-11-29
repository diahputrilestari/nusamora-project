import { headers } from "next/headers";

/**
 * Data terstruktur schema.org. SATU-SATUNYA tempat yang boleh memakai dangerouslySetInnerHTML (dijaga tes
 * security-guard): isinya JSON dari objek server, "<" di-escape sehingga tidak bisa menutup tag <script>.
 * type="application/ld+json" tidak dieksekusi browser; nonce tetap dipasang agar semua <script> konsisten dengan CSP.
 */
export async function JsonLd({ data }: { data: Record<string, unknown> }) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  const json = JSON.stringify(data).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
  return <script type="application/ld+json" nonce={nonce} dangerouslySetInnerHTML={{ __html: json }} />;
}
