/**
 * Halaman 404 NusaMora (satu sumber untuk semua respons 404 HTML): rute undangan publik /<slug>, alamat bertingkat
 * tak dikenal (/[locale]/[...rest]), kategori template tak ada (/vp), dan panel admin untuk non-admin.
 * Karena semua memakai dokumen yang sama, /staff tanpa sesi tetap tak bisa dibedakan dari alamat acak.
 *
 * Desain: burgundy, champagne gold, ivory, sentuhan lavender; amplop undangan terbuka dengan kartu "404" yang melayang
 * (SVG inline, tanpa gambar eksternal selain logo), partikel emas halus, mikro-interaksi tombol, tilt ringan mengikuti
 * kursor (hanya pointer presisi). Semua gerak dimatikan pada prefers-reduced-motion. Tanpa JS halaman tetap utuh;
 * tombol "Kembali ke halaman sebelumnya" baru muncul bila JS aktif.
 * CSS sengaja tanpa karakter '<', '>' dan '&' agar aman disisipkan di elemen <style> mana pun.
 */

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);

export const NOT_FOUND_CSS = `
.nm4{--burg:#7a2340;--burg-d:#561228;--gold:#c9a25f;--gold-l:#ead6ab;--ivory:#fbf6ee;--lav:#e9ddf8;--ink:#2e1320;--mute:#6b5662;
  --serif:var(--font-playfair,'Playfair Display'),Georgia,'Times New Roman',serif;
  --sans:var(--font-jakarta,'Plus Jakarta Sans'),'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;
  position:relative;min-height:100vh;min-height:100dvh;margin:0;display:flex;align-items:center;justify-content:center;overflow:hidden;
  background:var(--ivory);color:var(--ink);font-family:var(--sans);-webkit-font-smoothing:antialiased;isolation:isolate}
.nm4 *{box-sizing:border-box}
.nm4-overlay{position:fixed;inset:0;z-index:100;overflow-y:auto;background:#fbf6ee}
.nm4-bg{position:absolute;inset:0;z-index:-2;pointer-events:none;
  background:radial-gradient(60% 50% at 12% 8%,rgba(233,221,248,.85),transparent 70%),
  radial-gradient(55% 45% at 92% 92%,rgba(234,214,171,.55),transparent 70%),
  radial-gradient(40% 35% at 85% 12%,rgba(122,35,64,.07),transparent 70%)}
.nm4-particles{position:absolute;inset:0;z-index:-1;pointer-events:none;overflow:hidden}
.nm4-particles i{position:absolute;bottom:-12px;left:var(--x);width:var(--s);height:var(--s);border-radius:50%;opacity:0;
  background:radial-gradient(circle,#fff6df 0,var(--gold) 55%,transparent 72%);animation:nm4-rise var(--t) linear var(--d) infinite}
.nm4-particles i.l{background:radial-gradient(circle,#fff 0,#c9b0f0 55%,transparent 72%)}
.nm4-wrap{width:100%;max-width:660px;padding:clamp(22px,4.5vh,48px) clamp(18px,5vw,32px);text-align:center;display:flex;flex-direction:column;align-items:center}
.nm4-brand{display:inline-flex;border-radius:12px;animation:nm4-in .7s ease-out both}
.nm4-brand img{display:block;height:40px;width:auto}
.nm4-stage{position:relative;width:min(380px,84vw);margin:clamp(8px,2.4vh,18px) 0 clamp(6px,1.6vh,12px);animation:nm4-in .8s .08s ease-out both}
.nm4-ghost{position:absolute;left:50%;top:44%;transform:translate(-50%,-50%);z-index:-1;font-family:var(--serif);font-weight:600;
  font-size:clamp(150px,40vw,300px);line-height:1;letter-spacing:-.02em;white-space:nowrap;user-select:none;
  background:linear-gradient(180deg,rgba(201,162,95,.30),rgba(233,221,248,.55));-webkit-background-clip:text;background-clip:text;color:transparent}
.nm4-scene{display:block;width:100%;height:auto;overflow:visible;transform:perspective(900px) rotateX(var(--rx,0deg)) rotateY(var(--ry,0deg));transition:transform .5s cubic-bezier(.2,.7,.2,1)}
.nm4-seal{transform-box:fill-box;transform-origin:center;transition:transform .35s ease}
.nm4-stage:hover .nm4-seal{transform:rotate(-12deg) scale(1.06)}
.nm4-eyebrow{margin:0 0 12px;display:inline-flex;align-items:center;gap:12px;font:700 12px/1.4 var(--sans);letter-spacing:.22em;text-transform:uppercase;color:#9a7638;animation:nm4-in .8s .16s ease-out both}
.nm4-eyebrow:before,.nm4-eyebrow:after{content:"";width:28px;height:1px;background:linear-gradient(90deg,transparent,var(--gold))}
.nm4-eyebrow:after{background:linear-gradient(270deg,transparent,var(--gold))}
.nm4-title{margin:0 0 14px;max-width:560px;font-family:var(--serif);font-weight:600;font-size:clamp(25px,4.6vw,36px);line-height:1.22;color:#3a1224;letter-spacing:-.01em;text-wrap:balance;animation:nm4-in .8s .24s ease-out both}
.nm4-text{margin:0 0 28px;max-width:500px;font-size:clamp(15px,2.1vw,16.5px);line-height:1.7;color:var(--mute);text-wrap:pretty;animation:nm4-in .8s .32s ease-out both}
.nm4-actions{display:flex;flex-wrap:wrap;gap:12px;justify-content:center;animation:nm4-in .8s .4s ease-out both}
.nm4-btn{-webkit-appearance:none;appearance:none;display:inline-flex;align-items:center;justify-content:center;gap:10px;min-height:50px;padding:0 26px;border-radius:999px;
  font:600 15px/1.2 var(--sans);letter-spacing:.01em;text-decoration:none;cursor:pointer;border:1px solid transparent;
  transition:transform .22s cubic-bezier(.2,.7,.2,1),box-shadow .22s ease,background-color .22s ease,border-color .22s ease,color .22s ease}
.nm4-btn[hidden]{display:none}
.nm4-btn svg{flex:none;transition:transform .25s cubic-bezier(.2,.7,.2,1)}
.nm4-primary{color:#fff;background:linear-gradient(135deg,#8c2a4c,var(--burg) 55%,var(--burg-d));box-shadow:0 10px 24px -10px rgba(122,35,64,.55),inset 0 1px 0 rgba(255,255,255,.18)}
.nm4-primary:hover{transform:translateY(-2px);box-shadow:0 16px 30px -12px rgba(122,35,64,.6),inset 0 1px 0 rgba(255,255,255,.22)}
.nm4-primary:hover svg{transform:translateY(-2px)}
.nm4-second{color:var(--burg);background:rgba(255,255,255,.72);border-color:#dcc293;-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}
.nm4-second:hover{transform:translateY(-2px);background:#fff;border-color:var(--gold);box-shadow:0 12px 26px -14px rgba(154,118,56,.55)}
.nm4-second:hover svg{transform:translateX(-4px)}
.nm4-btn:active{transform:translateY(0) scale(.98);transition-duration:.08s}
.nm4-btn:focus-visible,.nm4-links a:focus-visible,.nm4-brand:focus-visible{outline:3px solid #a98ae0;outline-offset:3px}
.nm4-links{margin-top:26px;display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:6px 10px;font-size:14px;color:var(--mute);animation:nm4-in .8s .48s ease-out both}
.nm4-links a{color:var(--burg);text-decoration:none;font-weight:600;border-radius:6px;background:linear-gradient(var(--gold),var(--gold)) 0 100%/0 1px no-repeat;transition:background-size .25s ease}
.nm4-links a:hover{background-size:100% 1px}
.nm4-links span{color:#cbb48a}
.nm4-sr{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
@keyframes nm4-rise{0%{transform:translate3d(0,0,0);opacity:0}12%{opacity:.85}100%{transform:translate3d(var(--dx),-82vh,0);opacity:0}}
@keyframes nm4-in{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
@media (max-width:520px){.nm4-actions{flex-direction:column;align-items:stretch;width:100%;max-width:360px}.nm4-btn{width:100%}.nm4-brand img{height:34px}}
@media (prefers-reduced-motion:reduce){.nm4 *,.nm4 *:before,.nm4 *:after{animation:none!important;transition:none!important}.nm4-particles{display:none}.nm4-scene{transform:none!important}}
`;

const PARTICLES: Array<[string, string, string, string, string, string?]> = [
  // [left, ukuran, durasi, jeda, geser-x, kelas]
  ["6%", "6px", "13s", "0s", "18px"], ["14%", "4px", "11s", "3.5s", "-12px", "l"], ["23%", "7px", "15s", "6s", "22px"],
  ["33%", "4px", "12s", "1.5s", "-16px"], ["44%", "5px", "14s", "8s", "14px", "l"], ["55%", "6px", "12.5s", "4.5s", "-20px"],
  ["64%", "4px", "10.5s", "2s", "12px"], ["72%", "7px", "16s", "7s", "-14px", "l"], ["81%", "5px", "12s", "0.8s", "20px"],
  ["90%", "4px", "13.5s", "5.2s", "-10px"], ["96%", "6px", "15s", "9s", "-18px", "l"], ["38%", "3px", "9.5s", "10s", "10px"],
];

const ICON_HOME = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5"/></svg>`;
const ICON_BACK = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M19 12H5"/><path d="m11 18-6-6 6-6"/></svg>`;
const STAR = (x: number, y: number, r: number, cls: string, fill: string) =>
  `<path class="nm4-tw ${cls}" d="M${x} ${y - r}C${x + r * 0.18} ${y - r * 0.18} ${x + r * 0.18} ${y - r * 0.18} ${x + r} ${y}C${x + r * 0.18} ${y + r * 0.18} ${x + r * 0.18} ${y + r * 0.18} ${x} ${y + r}C${x - r * 0.18} ${y + r * 0.18} ${x - r * 0.18} ${y + r * 0.18} ${x - r} ${y}C${x - r * 0.18} ${y - r * 0.18} ${x - r * 0.18} ${y - r * 0.18} ${x} ${y - r}Z" fill="${fill}"/>`;

/** Animasi adegan hidup di dalam SVG sendiri, sehingga tetap jalan saat SVG dipakai sebagai berkas (/nm-404.svg). */
const SCENE_CSS = `.nm4-card{animation:nm4-float 6s ease-in-out infinite}
.nm4-shadow{transform-box:fill-box;transform-origin:center;animation:nm4-shadow 6s ease-in-out infinite}
.nm4-tw{transform-box:fill-box;transform-origin:center;animation:nm4-twinkle 3.2s ease-in-out infinite}
.nm4-tw.b{animation-delay:1.1s}.nm4-tw.c{animation-delay:2s}.nm4-tw.d{animation-delay:.6s}
.nm4-num{font-family:var(--font-playfair,'Playfair Display'),Georgia,'Times New Roman',serif;font-weight:600;font-size:62px;letter-spacing:1px}
@keyframes nm4-float{0%,100%{transform:translateY(0)}50%{transform:translateY(-12px)}}
@keyframes nm4-shadow{0%,100%{transform:scaleX(1);opacity:.16}50%{transform:scaleX(.86);opacity:.08}}
@keyframes nm4-twinkle{0%,100%{opacity:.15;transform:scale(.55)}50%{opacity:1;transform:scale(1)}}
@media (prefers-reduced-motion:reduce){.nm4-card,.nm4-shadow,.nm4-tw{animation:none}}`;

export const NOT_FOUND_SCENE = `<svg class="nm4-scene" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 300" role="img" aria-labelledby="nm4-scene-t" focusable="false">
<title id="nm4-scene-t">Ilustrasi amplop undangan terbuka dengan kartu bertuliskan 404</title>
<style>${SCENE_CSS}</style>
<defs>
<linearGradient id="nm4-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f1dfb5"/><stop offset=".5" stop-color="#c9a25f"/><stop offset="1" stop-color="#a6813f"/></linearGradient>
<linearGradient id="nm4-burg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6c1c38"/><stop offset="1" stop-color="#4e1026"/></linearGradient>
<linearGradient id="nm4-front" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#93305a"/><stop offset="1" stop-color="#6e1d3c"/></linearGradient>
<linearGradient id="nm4-lav" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f3ebfd"/><stop offset="1" stop-color="#dccbf3"/></linearGradient>
<linearGradient id="nm4-paper" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fffdf8"/><stop offset="1" stop-color="#f6ecdb"/></linearGradient>
<linearGradient id="nm4-ink" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8c2a4c"/><stop offset="1" stop-color="#561228"/></linearGradient>
</defs>
<ellipse class="nm4-shadow" cx="180" cy="288" rx="120" ry="9" fill="#561228"/>
<path d="M58 142 180 60l122 82Z" fill="#4a0f24"/>
<path d="M76 140 180 72l104 68Z" fill="url(#nm4-lav)"/>
<rect x="58" y="140" width="244" height="140" rx="12" fill="url(#nm4-burg)"/>
<g class="nm4-card">
<rect x="96" y="36" width="168" height="176" rx="10" fill="url(#nm4-paper)" stroke="url(#nm4-gold)" stroke-width="1.6"/>
<rect x="106" y="46" width="148" height="156" rx="6" fill="none" stroke="#dcc293" stroke-width=".8" stroke-dasharray="2 3"/>
<path d="M146 70q17-11 34 0 17 11 34 0" fill="none" stroke="url(#nm4-gold)" stroke-width="1.4" stroke-linecap="round"/>
<path d="m180 63 4 6.5-4 6.5-4-6.5Z" fill="url(#nm4-gold)"/>
<text class="nm4-num" x="180" y="136" text-anchor="middle" fill="url(#nm4-ink)">404</text>
<rect x="134" y="152" width="92" height="3" rx="1.5" fill="#e4d2b4"/>
<rect x="148" y="162" width="64" height="3" rx="1.5" fill="#ece0cc"/>
</g>
<path d="M58 142 180 216l122-74v124a12 12 0 0 1-12 12H70a12 12 0 0 1-12-12Z" fill="url(#nm4-front)"/>
<path d="M58 278 162 205M302 278 198 205" stroke="#3f0b1d" stroke-opacity=".3" stroke-width="1.2"/>
<path d="M58 142 180 216l122-74" fill="none" stroke="url(#nm4-gold)" stroke-width="1.3" stroke-opacity=".85"/>
<g class="nm4-seal">
<circle cx="180" cy="216" r="19" fill="url(#nm4-gold)"/>
<circle cx="180" cy="216" r="14" fill="none" stroke="#fff6e2" stroke-opacity=".65" stroke-dasharray="1.5 2.6"/>
<path d="M180 207.5c1.6 3.4 3.1 4.9 6.5 6.5-3.4 1.6-4.9 3.1-6.5 6.5-1.6-3.4-3.1-4.9-6.5-6.5 3.4-1.6 4.9-3.1 6.5-6.5Z" fill="#6c1c38"/>
</g>
${STAR(38, 74, 7, "a", "url(#nm4-gold)")}${STAR(322, 56, 9, "b", "url(#nm4-gold)")}${STAR(334, 196, 6, "c", "#c9b0f0")}${STAR(26, 206, 5, "d", "url(#nm4-gold)")}
</svg>`;

/** Isi <main> halaman 404 (tanpa skrip). */
export const NOT_FOUND_MARKUP = `<main class="nm4" id="main">
<div class="nm4-bg" aria-hidden="true"></div>
<div class="nm4-particles" aria-hidden="true">${PARTICLES.map(([x, s, t, d, dx, c]) => `<i${c ? ` class="${c}"` : ""} style="--x:${x};--s:${s};--t:${t};--d:${d};--dx:${dx}"></i>`).join("")}</div>
<div class="nm4-wrap">
<a class="nm4-brand" href="/" aria-label="NusaMora, ke beranda"><img src="/assets/logo-nusamora.png" width="82" height="40" alt="NusaMora"></a>
<div class="nm4-stage"><div class="nm4-ghost" aria-hidden="true">404</div>${NOT_FOUND_SCENE}</div>
<h1 class="nm4-eyebrow">Halaman tidak ditemukan</h1>
<p class="nm4-title">Sepertinya Anda tersesat sebelum menemukan momen istimewa.</p>
<p class="nm4-text">Halaman atau undangan yang Anda cari mungkin sudah dipindahkan, belum dipublikasikan, atau alamatnya salah ketik. Mari kembali dan lanjutkan perjalanan Anda.</p>
<div class="nm4-actions">
<a class="nm4-btn nm4-primary" href="/">${ICON_HOME}<span>Kembali ke Beranda</span></a>
<button class="nm4-btn nm4-second" type="button" data-nm4-back hidden>${ICON_BACK}<span>Kembali ke Halaman Sebelumnya</span></button>
</div>
<nav class="nm4-links" aria-label="Jelajahi NusaMora"><a href="/artikel">Artikel</a><span aria-hidden="true">&middot;</span><a href="/portofolio">Portofolio</a><span aria-hidden="true">&middot;</span><a href="/bantuan">Pusat Bantuan</a></nav>
</div>
</main>`;

/** Perilaku kecil: tombol kembali (riwayat; tanpa riwayat -> beranda) dan tilt ilustrasi mengikuti kursor. */
export const NOT_FOUND_SCRIPT = `(function(){var b=document.querySelector("[data-nm4-back]");if(b){b.hidden=false;b.addEventListener("click",function(){if(history.length>1){history.back();}else{location.href="/";}});}
var s=document.querySelector(".nm4-scene"),mm=window.matchMedia;if(!s||!mm||mm("(prefers-reduced-motion: reduce)").matches||!mm("(pointer: fine)").matches)return;
var raf=0;window.addEventListener("pointermove",function(e){if(raf)return;raf=requestAnimationFrame(function(){raf=0;var x=e.clientX/window.innerWidth-.5,y=e.clientY/window.innerHeight-.5;s.style.setProperty("--rx",(-y*8).toFixed(2)+"deg");s.style.setProperty("--ry",(x*10).toFixed(2)+"deg");});},{passive:true});
document.addEventListener("pointerleave",function(){s.style.setProperty("--rx","0deg");s.style.setProperty("--ry","0deg");});})();`;

/** Dokumen HTML 404 utuh. `nonce` diisi bila halaman berada di bawah CSP bernonce (strict-dynamic). */
export function notFoundDocument(nonce = ""): string {
  const n = nonce ? ` nonce="${esc(nonce)}"` : "";
  return `<!doctype html>
<html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="no-referrer"><meta name="theme-color" content="#7a2340">
<title>Halaman tidak ditemukan | NusaMora</title>
<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@600&amp;family=Plus+Jakarta+Sans:wght@400;600;700&amp;display=swap">
<style>html,body{margin:0;background:#fbf6ee}${NOT_FOUND_CSS}</style>
</head><body>
${NOT_FOUND_MARKUP}
<script${n}>${NOT_FOUND_SCRIPT}</script>
</body></html>`;
}

/** Respons 404 sungguhan dengan dokumen di atas. */
export function notFoundResponse(nonce = ""): Response {
  return new Response(notFoundDocument(nonce), {
    status: 404,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow" },
  });
}
