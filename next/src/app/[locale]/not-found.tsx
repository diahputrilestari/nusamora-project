import { NotFoundBack } from "@/features/not-found/NotFoundEnhance";

/**
 * 404 untuk halaman React yang memanggil notFound(). Tampilan sama dengan dokumen 404 utama
 * (features/not-found/design.ts): gaya dari /nm-404.css dan ilustrasi /nm-404.svg (sumber tunggal), menutupi header aplikasi.
 */
const PARTICLES: Array<[string, string, string, string, string, string?]> = [
  ["6%", "6px", "13s", "0s", "18px"], ["14%", "4px", "11s", "3.5s", "-12px", "l"], ["23%", "7px", "15s", "6s", "22px"],
  ["33%", "4px", "12s", "1.5s", "-16px"], ["44%", "5px", "14s", "8s", "14px", "l"], ["55%", "6px", "12.5s", "4.5s", "-20px"],
  ["64%", "4px", "10.5s", "2s", "12px"], ["72%", "7px", "16s", "7s", "-14px", "l"], ["81%", "5px", "12s", "0.8s", "20px"],
  ["90%", "4px", "13.5s", "5.2s", "-10px"], ["96%", "6px", "15s", "9s", "-18px", "l"], ["38%", "3px", "9.5s", "10s", "10px"],
];

export default function NotFound() {
  return (
    <div className="nm4-overlay">
      <link rel="stylesheet" href="/nm-404.css" precedence="default" />
      <div className="nm4">
        <div className="nm4-bg" aria-hidden="true" />
        <div className="nm4-particles" aria-hidden="true">
          {PARTICLES.map(([x, s, t, d, dx, c], i) => (
            <i key={i} className={c} style={{ "--x": x, "--s": s, "--t": t, "--d": d, "--dx": dx } as React.CSSProperties} />
          ))}
        </div>
        <div className="nm4-wrap">
          <a className="nm4-brand" href="/" aria-label="NusaMora, ke beranda">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/assets/logo-nusamora.png" width={82} height={40} alt="NusaMora" />
          </a>
          <div className="nm4-stage">
            <div className="nm4-ghost" aria-hidden="true">404</div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="nm4-scene" src="/nm-404.svg" width={360} height={300} alt="Ilustrasi amplop undangan terbuka dengan kartu bertuliskan 404" />
          </div>
          <h1 className="nm4-eyebrow">Halaman tidak ditemukan</h1>
          <p className="nm4-title">Sepertinya Anda tersesat sebelum menemukan momen istimewa.</p>
          <p className="nm4-text">Halaman atau undangan yang Anda cari mungkin sudah dipindahkan, belum dipublikasikan, atau alamatnya salah ketik. Mari kembali dan lanjutkan perjalanan Anda.</p>
          <div className="nm4-actions">
            <a className="nm4-btn nm4-primary" href="/">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d="M3 10.5 12 3l9 7.5" /><path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5" /></svg>
              <span>Kembali ke Beranda</span>
            </a>
            <NotFoundBack />
          </div>
          <nav className="nm4-links" aria-label="Jelajahi NusaMora">
            <a href="/artikel">Artikel</a><span aria-hidden="true">·</span><a href="/portofolio">Portofolio</a><span aria-hidden="true">·</span><a href="/bantuan">Pusat Bantuan</a>
          </nav>
        </div>
      </div>
    </div>
  );
}
