-- NusaMora — daftar slug undangan tercadang diselaraskan dengan rute aplikasi Next.js (next/src/lib/routing/routes.ts).
-- Hanya mengganti public.slug_available (tanda tangan, hak akses, dan perilaku lain sama). Aditif & idempoten.
-- Slug yang SUDAH ada tidak diubah. Cek tabrakan di production (baca saja) sebelum/ sesudah menerapkan:
--   select slug, status, created_at from public.invitations where lower(slug) = any (array['admin','akun','masuk','daftar','lupa-password','atur-password','live','assets','api','template','templates','buat','editor','dashboard','login','register','logout','harga','fitur','bantuan','help','support','nusamora','www','app','static','undangan','invoice','tutorial','affiliate','robots','sitemap','favicon','kebijakan-privasi','syarat-layanan','paket','pricing','artikel','article','articles','auth','reset-password','forgot-password','account','settings','checkout','preview','create','payment','pembayaran','admin-keamanan','cari-teman','konten','info','portofolio','syarat-ketentuan','assets-signature','prerender','next','editor-3d','legacy-admin','legacy-editor','staff']);
-- Rollback: jalankan ulang fungsi slug_available dari backend/invitation-schema.sql.
create or replace function public.slug_available(p_slug text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare s text := lower(trim(coalesce(p_slug, '')));
begin
  if auth.uid() is null then raise exception 'unauthorized' using errcode = '28000'; end if;
  if char_length(s) < 3 or char_length(s) > 40 then return jsonb_build_object('ok', false, 'reason', 'panjang'); end if;
  if s !~ '^[a-z0-9]+(-[a-z0-9]+)*$' then return jsonb_build_object('ok', false, 'reason', 'format'); end if;
  if s = any (array['admin','akun','masuk','daftar','lupa-password','atur-password','live','assets','api','template','templates','buat','editor','dashboard','login','register','logout','harga','fitur','bantuan','help','support','nusamora','www','app','static','undangan','invoice','tutorial','affiliate','robots','sitemap','favicon','kebijakan-privasi','syarat-layanan','paket','pricing','artikel','article','articles','auth','reset-password','forgot-password','account','settings','checkout','preview','create','payment','pembayaran','admin-keamanan','cari-teman','konten','info','portofolio','syarat-ketentuan','assets-signature','prerender','next','editor-3d','legacy-admin','legacy-editor','staff']) then
    return jsonb_build_object('ok', false, 'reason', 'dicadangkan');
  end if;
  if exists (select 1 from public.invitations where lower(slug) = s) then return jsonb_build_object('ok', false, 'reason', 'digunakan'); end if;
  return jsonb_build_object('ok', true);
end $$;
