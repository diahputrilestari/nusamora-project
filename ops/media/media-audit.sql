-- Audit media undangan lama terhadap aturan A3 (Security Batch A). HANYA BACA: berjalan di transaksi read only,
-- tidak membuat objek, tidak mengubah data, tidak mengambil URL apa pun.
-- Pakai (di environment yang aman, oleh pemilik/DBA, dengan koneksi read-only bila tersedia):
--   psql "$DB_URL" -v project_host=<ref>.supabase.co -v ON_ERROR_STOP=1 -f ops/media/media-audit.sql --csv -o media-audit.csv
-- Aksesibilitas URL diperiksa terpisah dengan ops/media/check-access.mjs (HEAD, dari mesin operator, bukan dari server aplikasi).
begin transaction read only;
with src as (
  select i.id, i.user_id, i.slug, i.status, i.package_type, k as field, i.content #>> array['photos', k] as url
    from public.invitations i, unnest(array['cover', 'bride', 'groom']) k
  union all
  select i.id, i.user_id, i.slug, i.status, i.package_type, 'gallery[' || (g.n - 1) || ']', g.v #>> '{}'
    from public.invitations i,
         jsonb_array_elements(case when jsonb_typeof(i.content #> '{photos,gallery}') = 'array' then i.content #> '{photos,gallery}' else '[]' end) with ordinality g(v, n)
  union all
  select i.id, i.user_id, i.slug, i.status, i.package_type, 'story[' || (s.n - 1) || '].photo', s.v ->> 'photo'
    from public.invitations i,
         jsonb_array_elements(case when jsonb_typeof(i.content -> 'story') = 'array' then i.content -> 'story' else '[]' end) with ordinality s(v, n)
), x as (
  select *, lower(substring(url from '^https?://([^/:?#]+)')) as host from src where coalesce(url, '') <> ''
), c as (
  select *,
    case
      when url ~ '^/[^/]' then 'relatif (situs sendiri)'
      when host = lower(:'project_host') then 'supabase-proyek'
      when host like '%.supabase.co' then 'supabase-lain'
      when host is null then 'bukan-url'
      else 'eksternal'
    end as provider,
    case
      when url ~ '^/[^/]' then case when url ~ '(^|/)\.\.(/|$)|[\\#]' then 'ditolak: path tidak aman' else 'lolos (renderer)' end
      when url !~* '^https://' then 'ditolak: bukan https'
      when url ~ '^https://[^/]*@' then 'ditolak: kredensial di URL'
      when url ~ '^https://[^/]*:[0-9]+' then 'ditolak: port'
      when host ~ '^[0-9.]+$' or host ~ '^\[' or host in ('localhost') then 'ditolak: IP/localhost'
      when url ~ '[?#\\\s]' or url ~* '%(2e|2f|5c|00)' or position('/../' in url) > 0 then 'ditolak: karakter/path tidak aman'
      when host <> lower(:'project_host') then 'ditolak: host bukan storage proyek'
      when url !~ ('^https://[^/]+/storage/v1/object/public/invitation-media/' || x.user_id::text || '/') then 'ditolak: bukan folder milik pemilik'
      else 'lolos'
    end as validasi
  from x
)
select id as invitation_id, user_id as owner_id, slug, status, package_type, field as media_type, left(url, 300) as media_url,
       provider as storage_provider, validasi as validation_status,
       case
         when validasi like 'lolos%' then 'tidak perlu tindakan'
         when provider = 'supabase-proyek' then 'periksa manual: storage proyek tetapi path/milik tidak sesuai'
         when provider in ('eksternal', 'supabase-lain') and status = 'aktif' then 'migrasi ke invitation-media/<owner>/<invitation>/ setelah persetujuan (undangan aktif)'
         when provider in ('eksternal', 'supabase-lain') then 'migrasi opsional (undangan tidak aktif)'
         else 'tinjau manual'
       end as migration_recommendation
from c
order by (validasi like 'lolos%'), status = 'aktif' desc, invitation_id, field;
rollback;
