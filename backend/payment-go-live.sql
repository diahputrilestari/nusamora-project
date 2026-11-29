-- NusaMora — GO-LIVE pembayaran: kunci app_settings 'payment_live_since' (blocker dari sandbox-separation.sql).
-- Masalah: instruksi GO-LIVE di sandbox-separation.sql (insert payment_live_since) DITOLAK app_settings_guard karena kunci
-- tidak ada di daftar putih, sehingga semua invoice tetap ditandai sandbox dan laporan pendapatan admin selalu 0.
-- Perubahan minimal, aditif, idempoten (jalankan SETELAH admin-settings.sql, sandbox-separation.sql, security-mfa.sql):
--   1. 'payment_live_since' masuk daftar kunci dikenal.
--   2. Hanya otoritas berwenang yang boleh menulis kunci ini:
--        - role database pemilik (postgres/supabase_admin, mis. SQL editor/migrasi) tanpa sesi pengguna, ATAU
--        - super admin aktif dengan sesi MFA aal2 (selalu wajib untuk kunci ini, terlepas dari setelan admin_mfa_required).
--      Admin biasa dengan settings.write TIDAK bisa (laporan pendapatan bisa dipalsukan dengan menggeser tanggal).
--   3. Nilai harus timestamp ISO-8601 valid dan tidak lebih dari 1 jam di masa depan.
--   4. RPC admin_payment_go_live(): super admin + aal2, menulis now(); perubahan tercatat di audit_logs (pemicu audit_row).
-- Rollback: lihat bagian bawah.

create or replace function public.app_setting_known(p_key text) returns boolean language sql immutable as $$
  select p_key in ('platform_name','platform_tagline','support_email','support_whatsapp','maintenance_mode','maintenance_message','logo_url','favicon_url','brand_primary','brand_deep',
    'midtrans_mode','midtrans_merchant_id','midtrans_client_key','bank_transfer_info','email_sender_name','email_sender_address','smtp_host','smtp_port','storage_bucket','max_upload_mb',
    'domain_primary','domain_staging','seo_title','seo_description','og_image','default_lang','timezone',
    'social_instagram','social_tiktok','social_facebook','social_youtube','social_x','social_linkedin',
    'payment_live_since') $$;

create or replace function public.app_settings_guard() returns trigger
language plpgsql set search_path = public as $$
declare e text; s text; t timestamptz;
begin
  if not public.app_setting_known(new.key) then raise exception 'kunci_tidak_dikenal: %', new.key using errcode = '22023'; end if;
  if new.key = 'payment_live_since' then
    if auth.uid() is null then
      if current_user not in ('postgres', 'supabase_admin') then raise exception 'payment_live_since_tidak_berwenang' using errcode = '42501'; end if;
    elsif not (public.admin_is_super() and coalesce(auth.jwt() ->> 'aal', '') = 'aal2') then
      raise exception 'payment_live_since_tidak_berwenang' using errcode = '42501';
    end if;
    s := case when jsonb_typeof(new.value) = 'string' then new.value #>> '{}' end;
    if s is null or s !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}[T ][0-9]{2}:[0-9]{2}' then raise exception 'payment_live_since_tidak_valid' using errcode = '22023'; end if;
    begin t := s::timestamptz; exception when others then raise exception 'payment_live_since_tidak_valid' using errcode = '22023'; end;
    if t > now() + interval '1 hour' then raise exception 'payment_live_since_masa_depan' using errcode = '22023'; end if;
    return new;
  end if;
  e := public.app_setting_check(new.key, new.value);
  if e is not null then raise exception '%', e using errcode = '22023'; end if;
  return new;
end $$;
-- Penghapusan kunci ini juga hanya untuk otoritas yang sama (mengembalikan semua invoice baru ke mode sandbox).
create or replace function public.app_settings_guard_delete() returns trigger
language plpgsql set search_path = public as $$
begin
  if old.key = 'payment_live_since' and not ((auth.uid() is null and current_user in ('postgres', 'supabase_admin'))
      or (auth.uid() is not null and public.admin_is_super() and coalesce(auth.jwt() ->> 'aal', '') = 'aal2')) then
    raise exception 'payment_live_since_tidak_berwenang' using errcode = '42501';
  end if;
  return old;
end $$;
drop trigger if exists app_settings_guard_delete on public.app_settings;
create trigger app_settings_guard_delete before delete on public.app_settings for each row execute function public.app_settings_guard_delete();

create or replace function public.admin_payment_go_live() returns jsonb
language plpgsql volatile security invoker set search_path = public as $$
declare v text := to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"');
begin
  -- security invoker: pemeriksaan kewenangan dijalankan pemicu dengan identitas pemanggil (super admin + aal2) dan RLS app_settings.
  insert into public.app_settings (key, value, updated_at) values ('payment_live_since', to_jsonb(v), now())
  on conflict (key) do update set value = excluded.value, updated_at = now();
  return jsonb_build_object('ok', true, 'payment_live_since', v);
end $$;
revoke all on function public.admin_payment_go_live() from public, anon;
grant execute on function public.admin_payment_go_live() to authenticated;

-- Status (baca saja) untuk dasbor admin: kapan pembayaran live dan berapa invoice live sejak itu.
create or replace function public.admin_payment_live_status() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v text;
begin
  if not public.has_perm('settings.read') then raise exception 'forbidden' using errcode = '42501'; end if;
  select trim(both '"' from value::text) into v from public.app_settings where key = 'payment_live_since';
  return jsonb_build_object('live_since', nullif(v, ''), 'live_invoices', (select count(*) from public.invoices where not is_sandbox),
    'sandbox_invoices', (select count(*) from public.invoices where is_sandbox));
end $$;
revoke all on function public.admin_payment_live_status() from public, anon;
grant execute on function public.admin_payment_live_status() to authenticated;

-- =============================================================================================
-- ROLLBACK (manual):
--   drop trigger if exists app_settings_guard_delete on public.app_settings;
--   drop function if exists public.app_settings_guard_delete(), public.admin_payment_go_live(), public.admin_payment_live_status();
--   lalu jalankan ulang backend/admin-settings.sql (mengembalikan app_setting_known & app_settings_guard lama).
--   Bila payment_live_since sudah diisi dan ingin dibatalkan: delete from public.app_settings where key = 'payment_live_since';
--   (sebagai postgres; invoice yang sudah tercatat live tetap live — ubah is_sandbox per invoice bila benar-benar perlu).
-- =============================================================================================
