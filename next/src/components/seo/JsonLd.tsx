/**
 * Data terstruktur schema.org. SATU-SATUNYA tempat yang boleh memakai dangerouslySetInnerHTML (dijaga tes
 * security-guard): isinya JSON dari objek server, "<" di-escape sehingga tidak bisa menutup tag <script>.
 * type="application/ld+json" tidak dieksekusi browser.
 */
export function JsonLd({ data, nonce }: { data: Record<string, unknown>; nonce?: string }) {
  const json = JSON.stringify(data).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
  return <script type="application/ld+json" nonce={nonce} dangerouslySetInnerHTML={{ __html: json }} />;
}
