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

-- Ekspor/impor konfigurasi (admin-settings.sql): payment_live_since adalah saklar operasional, BUKAN konfigurasi
-- portabel. Tanpa ini, setelah go-live setiap impor (bahkan berkas hasil ekspor sendiri) gagal karena pemicu di atas
-- menolak admin non-super, dan ekspor staging bisa membawa tanggal go-live staging ke production.
-- Ekspor tidak lagi memuat kunci ini; impor yang memuatnya ditolak utuh dengan pesan jelas (dry-run melaporkannya).
-- Isi fungsi lain sama persis dengan admin-settings.sql (hak akses tetap; create or replace mempertahankan GRANT).
create or replace function public.admin_config_export() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_perm('settings.read') then raise exception 'forbidden' using errcode = '42501'; end if;
  return jsonb_build_object('format', 'nusamora-config', 'version', 1, 'exported_at', now(),
    'app_settings', coalesce((select jsonb_object_agg(key, value) from public.app_settings where key <> 'payment_live_since'), '{}'::jsonb),
    'notif_settings', coalesce((select jsonb_object_agg(key, value) from public.notif_settings where key not in ('last_dispatch_at','paused')), '{}'::jsonb),
    'notif_templates', coalesce((select jsonb_agg(jsonb_build_object('key', key, 'channel', channel, 'lang', lang, 'name', name, 'subject', subject, 'body', body, 'active', active) order by key, channel) from public.notif_templates), '[]'::jsonb),
    'notif_rules', coalesce((select jsonb_agg(jsonb_build_object('event', event, 'channel', channel, 'recipient', recipient, 'template_key', template_key, 'enabled', enabled) order by event, channel, recipient) from public.notif_rules), '[]'::jsonb));
end $$;

create or replace function public.admin_config_import(p jsonb, p_apply boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare k text; v jsonb; t jsonb; e text; probs jsonb := '[]'::jsonb; n_set int := 0; n_not int := 0; n_tpl int := 0; n_rule int := 0;
begin
  if not public.has_perm('settings.write') then raise exception 'forbidden' using errcode = '42501'; end if;
  if p is null or jsonb_typeof(p) <> 'object' or p ->> 'format' <> 'nusamora-config' or (p ->> 'version') <> '1' then raise exception 'format_tidak_dikenal'; end if;
  if pg_column_size(p) > 1048576 then raise exception 'berkas_terlalu_besar'; end if;
  for k, v in select * from jsonb_each(coalesce(p -> 'app_settings', '{}'::jsonb)) loop
    if not public.app_setting_known(k) then probs := probs || to_jsonb('app_settings.' || k || ': kunci tidak dikenal'); continue; end if;
    if k = 'payment_live_since' then probs := probs || to_jsonb('app_settings.payment_live_since: tidak dapat diimpor (gunakan admin_payment_go_live)'::text); continue; end if;
    e := public.app_setting_check(k, v); if e is not null then probs := probs || to_jsonb('app_settings.' || k || ': ' || e); continue; end if;
    n_set := n_set + 1; if p_apply and jsonb_array_length(probs) = 0 then insert into public.app_settings (key, value, updated_at) values (k, v, now()) on conflict (key) do update set value = excluded.value, updated_at = now(); end if;
  end loop;
  for k, v in select * from jsonb_each(coalesce(p -> 'notif_settings', '{}'::jsonb)) loop
    if k not in ('email_from_name','email_from_address','email_reply_to','max_attempts','retry_base_minutes','internal_emails','internal_whatsapp') then probs := probs || to_jsonb('notif_settings.' || k || ': kunci tidak dikenal'); continue; end if;
    n_not := n_not + 1;
    if p_apply and jsonb_array_length(probs) = 0 then
      begin perform public.admin_notif_settings_save(jsonb_build_object(k, v)); exception when others then probs := probs || to_jsonb('notif_settings.' || k || ': ' || sqlerrm); end;
    end if;
  end loop;
  for t in select * from jsonb_array_elements(coalesce(p -> 'notif_templates', '[]'::jsonb)) loop
    n_tpl := n_tpl + 1;
    if (t ->> 'channel') not in ('email','whatsapp') or coalesce(t ->> 'key', '') !~ '^[a-z][a-z0-9_]{1,40}$' or coalesce(t ->> 'lang', 'id') not in ('id','en') or char_length(coalesce(t ->> 'name', '')) < 2 or char_length(coalesce(t ->> 'body', '')) not between 1 and 4000 or char_length(coalesce(t ->> 'subject', '')) > 150 or coalesce(t ->> 'subject', '') ~ '[\r\n]' then
      probs := probs || to_jsonb('notif_templates.' || coalesce(t ->> 'key', '?') || ': tidak valid'); continue; end if;
    if p_apply and jsonb_array_length(probs) = 0 then
      insert into public.notif_templates (key, channel, lang, name, subject, body, active, updated_by) values (t ->> 'key', t ->> 'channel', coalesce(t ->> 'lang', 'id'), t ->> 'name', nullif(t ->> 'subject', ''), t ->> 'body', coalesce((t ->> 'active')::boolean, true), auth.uid())
        on conflict (key, channel, lang) do update set name = excluded.name, subject = excluded.subject, body = excluded.body, active = excluded.active, updated_by = auth.uid(), updated_at = now();
    end if;
  end loop;
  for t in select * from jsonb_array_elements(coalesce(p -> 'notif_rules', '[]'::jsonb)) loop
    n_rule := n_rule + 1;
    if not exists (select 1 from public.notif_rules r where r.event = t ->> 'event' and r.channel = t ->> 'channel' and r.recipient = t ->> 'recipient') then probs := probs || to_jsonb('notif_rules.' || coalesce(t ->> 'event', '?') || ': aturan tidak ada'); continue; end if;
    if p_apply and jsonb_array_length(probs) = 0 then update public.notif_rules set enabled = coalesce((t ->> 'enabled')::boolean, false), updated_at = now() where event = t ->> 'event' and channel = t ->> 'channel' and recipient = t ->> 'recipient'; end if;
  end loop;
  if p_apply and jsonb_array_length(probs) > 0 then raise exception 'impor_dibatalkan: %', probs ->> 0; end if;
  if p_apply then
    insert into public.audit_logs (actor_id, action, table_name, row_id, summary) values (auth.uid(), 'update', 'config', 'import', jsonb_build_object('app_settings', n_set, 'notif_settings', n_not, 'notif_templates', n_tpl, 'notif_rules', n_rule));
    insert into public.backup_log (kind, ok, detail) values ('config', true, 'Impor konfigurasi: ' || n_set || ' pengaturan, ' || n_tpl || ' template, ' || n_rule || ' aturan');
  end if;
  return jsonb_build_object('applied', p_apply, 'valid', jsonb_array_length(probs) = 0, 'problems', probs, 'counts', jsonb_build_object('app_settings', n_set, 'notif_settings', n_not, 'notif_templates', n_tpl, 'notif_rules', n_rule));
end $$;

-- =============================================================================================
-- ROLLBACK (manual):
--   drop trigger if exists app_settings_guard_delete on public.app_settings;
--   drop function if exists public.app_settings_guard_delete(), public.admin_payment_go_live(), public.admin_payment_live_status();
--   lalu jalankan ulang backend/admin-settings.sql (mengembalikan app_setting_known, app_settings_guard, admin_config_export/import lama).
--   Bila payment_live_since sudah diisi dan ingin dibatalkan: delete from public.app_settings where key = 'payment_live_since';
--   (sebagai postgres; invoice yang sudah tercatat live tetap live — ubah is_sandbox per invoice bila benar-benar perlu).
-- =============================================================================================
