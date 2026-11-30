#!/usr/bin/env python3
"""Membangun gambar Open Graph NusaMora 1200x630 -> assets/og/nusamora-og-1200x630.jpg.

Desain: minimalis premium, latar ivory -> lavender lembut, bingkai tipis lavender, logo NusaMora di tengah
(tetap utuh bila WhatsApp memotong pratinjau menjadi persegi di tengah), judul serif + tagline.
Dirender dengan Chromium (Playwright), lalu disimpan sebagai JPEG progresif < 300 KB agar pratinjau WhatsApp andal.
Font: Lora (serif) & DM Sans memakai font yang terpasang di mesin build; hasil JPEG di-commit, jadi build situs
tidak bergantung pada skrip ini. Jalankan: python3 ops/brand/build-og-image.py
"""
import io
import pathlib

from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[2]
LOGO = ROOT / "assets" / "logo-nusamora.png"
OUT = ROOT / "assets" / "og" / "nusamora-og-1200x630.jpg"

HTML = f"""<!doctype html><html><head><meta charset="utf-8"><style>
*{{margin:0;padding:0;box-sizing:border-box}}
html,body{{width:1200px;height:630px;overflow:hidden}}
body{{background:radial-gradient(120% 140% at 50% 0%,#fdfaf4 0%,#fbf6ee 38%,#f3ebfb 78%,#eee3fa 100%);
  font-family:'DM Sans',sans-serif;color:#241046;display:flex;align-items:center;justify-content:center}}
.frame{{position:absolute;inset:26px;border:1.5px solid #e2d4f5;border-radius:28px}}
.frame:after{{content:"";position:absolute;inset:8px;border:1px solid rgba(226,212,245,.55);border-radius:22px}}
.c{{position:relative;text-align:center;display:flex;flex-direction:column;align-items:center}}
.logo{{width:430px;height:auto;display:block}}
.rule{{width:64px;height:2px;background:#d9c7f2;margin:30px 0 26px;border-radius:2px}}
h1{{font-family:'Lora',serif;font-weight:600;font-size:50px;line-height:1.12;letter-spacing:-.3px;color:#241046}}
.tag{{margin-top:18px;font-size:19px;font-weight:600;letter-spacing:4.5px;text-transform:uppercase;color:#6a34b6}}
.url{{position:absolute;left:0;right:0;bottom:50px;text-align:center;font-size:17px;font-weight:500;letter-spacing:1.5px;color:#7a6c94}}
</style></head><body>
<div class="frame"></div>
<div class="c">
  <img class="logo" src="{LOGO.as_uri()}" alt="">
  <div class="rule"></div>
  <h1>Undangan Digital Interaktif</h1>
  <div class="tag">Elegan &middot; Personal &middot; Berkesan</div>
</div>
<div class="url">nusamora.com</div>
</body></html>"""


def main() -> None:
    OUT.parent.mkdir(parents=True, exist_ok=True)
    tmp = pathlib.Path("/tmp/nusamora-og.html")
    tmp.write_text(HTML, encoding="utf-8")
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": 1200, "height": 630}, device_scale_factor=1)
        pg.goto(tmp.as_uri())
        pg.wait_for_function("document.fonts.ready.then(() => true)")
        png = pg.screenshot(type="png")
        b.close()
    img = Image.open(io.BytesIO(png)).convert("RGB")
    assert img.size == (1200, 630), img.size
    for q in (90, 86, 82, 78):
        buf = io.BytesIO()
        img.save(buf, "JPEG", quality=q, optimize=True, progressive=True, subsampling=0)
        if buf.tell() <= 300_000:
            break
    OUT.write_bytes(buf.getvalue())
    print(f"{OUT.relative_to(ROOT)} {img.size[0]}x{img.size[1]} {buf.tell() // 1024} KB (q={q})")


if __name__ == "__main__":
    main()
