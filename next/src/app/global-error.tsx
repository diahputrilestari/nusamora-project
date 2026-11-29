"use client";

/** Error boundary paling luar (galat di root layout). Teks dwibahasa statis karena provider i18n mungkin gagal. */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="id">
      <body style={{ fontFamily: "system-ui, sans-serif", background: "#FAF8FF", color: "#302442" }}>
        <main role="alert" style={{ maxWidth: 520, margin: "96px auto", padding: "0 16px", textAlign: "center" }}>
          <h1 style={{ fontSize: 28 }}>Terjadi kesalahan / Something went wrong</h1>
          <p>Silakan coba lagi. / Please try again.</p>
          <button type="button" onClick={reset} style={{ marginTop: 16, padding: "10px 20px", borderRadius: 999, border: 0, background: "#7552A8", color: "#fff" }}>
            Coba lagi / Retry
          </button>
        </main>
      </body>
    </html>
  );
}
