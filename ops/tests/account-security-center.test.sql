-- Uji preferensi notifikasi pelanggan (backend/account-security-center.sql). Satu transaksi, ROLLBACK di akhir.
\set ON_ERROR_STOP on
\set QUIET on
\o /dev/null
begin;
create or replace function pg_temp.ok(name text, cond boolean) returns void language plpgsql as $$
begin if cond is not true then raise exception 'GAGAL: %', name; end if; raise notice 'LULUS  %', name; end $$;
create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$ begin reset role;
  perform set_config('request.jwt.claim.sub', u::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  set role authenticated; end $$;
grant execute on function pg_temp.as_user(uuid) to public;
create or replace function pg_temp.err(sql text) returns text language plpgsql as $$
begin execute sql; return 'LOLOS'; exception when others then return sqlerrm; end $$;
grant execute on function pg_temp.err(text) to public;

insert into auth.users (id, email) values ('c1111111-1111-4111-8111-111111111111', 'pref.satu@uji.local'), ('c2222222-2222-4222-8222-222222222222', 'pref.dua@uji.local');

-- A. RLS: hanya baris sendiri
select pg_temp.as_user('c1111111-1111-4111-8111-111111111111');
insert into public.notif_preferences (user_id, email_pengumuman) values ('c1111111-1111-4111-8111-111111111111', false);
select pg_temp.ok('A1 pelanggan bisa membuat preferensi sendiri', (select count(*) = 1 from public.notif_preferences));
select pg_temp.ok('A2 default kanal lain tetap aktif', (select wa_pengumuman and email_pengingat and wa_pengingat and not email_pengumuman from public.notif_preferences));
select pg_temp.ok('A3 tidak bisa membuat preferensi atas nama orang lain',
  pg_temp.err($q$insert into public.notif_preferences (user_id) values ('c2222222-2222-4222-8222-222222222222')$q$) <> 'LOLOS');
reset role;
insert into public.notif_preferences (user_id, wa_pengingat) values ('c2222222-2222-4222-8222-222222222222', false);
select pg_temp.as_user('c1111111-1111-4111-8111-111111111111');
select pg_temp.ok('A4 tidak bisa membaca preferensi orang lain', (select count(*) = 1 and bool_and(user_id = 'c1111111-1111-4111-8111-111111111111') from public.notif_preferences));
update public.notif_preferences set wa_pengumuman = false where user_id = 'c2222222-2222-4222-8222-222222222222';
reset role;
select pg_temp.ok('A5 ubah baris orang lain tidak berpengaruh', (select wa_pengumuman from public.notif_preferences where user_id = 'c2222222-2222-4222-8222-222222222222'));
select pg_temp.as_user('c1111111-1111-4111-8111-111111111111');
select pg_temp.ok('A6 tidak bisa memindahkan baris ke pengguna lain',
  pg_temp.err($q$update public.notif_preferences set user_id = 'c2222222-2222-4222-8222-222222222222' where user_id = 'c1111111-1111-4111-8111-111111111111'$q$) <> 'LOLOS');
select pg_temp.ok('A7 tidak bisa menghapus (tanpa hak delete)', pg_temp.err($q$delete from public.notif_preferences$q$) <> 'LOLOS');
update public.notif_preferences set email_pengingat = false where user_id = 'c1111111-1111-4111-8111-111111111111';
reset role;
select pg_temp.ok('A8 pelanggan bisa mengubah preferensi sendiri', (select not email_pengingat from public.notif_preferences where user_id = 'c1111111-1111-4111-8111-111111111111'));
select pg_temp.ok('A9 anon tidak punya akses', (select not has_table_privilege('anon', 'public.notif_preferences', 'select')));

-- B. Pemicu antrean menghormati preferensi (hanya non-transaksional, hanya pelanggan)
-- pelanggan 1: email_pengumuman=false, email_pengingat=false; wa_* aktif. pelanggan 2: wa_pengingat=false, wa_pengumuman=true
insert into public.notif_outbox (event, channel, recipient_kind, user_id, to_address, subject, body, status, dedupe_key) values
  ('announcement', 'email', 'customer', 'c1111111-1111-4111-8111-111111111111', 'a@uji.local', 's', 'b', 'pending', 'uji-pref:1'),
  ('announcement', 'whatsapp', 'customer', 'c1111111-1111-4111-8111-111111111111', '6281', null, 'b', 'pending', 'uji-pref:2'),
  ('subscription_expiring', 'email', 'customer', 'c1111111-1111-4111-8111-111111111111', 'a@uji.local', 's', 'b', 'pending', 'uji-pref:3'),
  ('payment_paid', 'email', 'customer', 'c1111111-1111-4111-8111-111111111111', 'a@uji.local', 's', 'b', 'pending', 'uji-pref:4'),
  ('subscription_expiring', 'whatsapp', 'customer', 'c2222222-2222-4222-8222-222222222222', '6282', null, 'b', 'pending', 'uji-pref:5'),
  ('announcement', 'whatsapp', 'customer', 'c2222222-2222-4222-8222-222222222222', '6282', null, 'b', 'pending', 'uji-pref:6'),
  ('announcement', 'email', 'internal', 'c1111111-1111-4111-8111-111111111111', 'adm@uji.local', 's', 'b', 'pending', 'uji-pref:7'),
  ('announcement', 'email', 'customer', null, 'x@uji.local', 's', 'b', 'pending', 'uji-pref:8');
select pg_temp.ok('B1 pengumuman email dimatikan -> skipped + alasan', (select status = 'skipped' and last_error like 'Dinonaktifkan%' from public.notif_outbox where dedupe_key = 'uji-pref:1'));
select pg_temp.ok('B2 pengumuman WhatsApp tetap aktif -> pending', (select status = 'pending' from public.notif_outbox where dedupe_key = 'uji-pref:2'));
select pg_temp.ok('B3 pengingat langganan email dimatikan -> skipped', (select status = 'skipped' from public.notif_outbox where dedupe_key = 'uji-pref:3'));
select pg_temp.ok('B4 notifikasi transaksional (pembayaran) TIDAK pernah dilewati', (select status = 'pending' from public.notif_outbox where dedupe_key = 'uji-pref:4'));
select pg_temp.ok('B5 pelanggan 2: pengingat WhatsApp dimatikan -> skipped', (select status = 'skipped' from public.notif_outbox where dedupe_key = 'uji-pref:5'));
select pg_temp.ok('B6 pelanggan 2: pengumuman WhatsApp aktif -> pending', (select status = 'pending' from public.notif_outbox where dedupe_key = 'uji-pref:6'));
select pg_temp.ok('B7 penerima internal tidak terpengaruh', (select status = 'pending' from public.notif_outbox where dedupe_key = 'uji-pref:7'));
select pg_temp.ok('B8 tanpa user_id tidak terpengaruh', (select status = 'pending' from public.notif_outbox where dedupe_key = 'uji-pref:8'));
insert into auth.users (id, email) values ('c3333333-3333-4333-8333-333333333333', 'pref.tiga@uji.local');
insert into public.notif_outbox (event, channel, recipient_kind, user_id, to_address, subject, body, status, dedupe_key)
  values ('announcement', 'email', 'customer', 'c3333333-3333-4333-8333-333333333333', 'c@uji.local', 's', 'b', 'pending', 'uji-pref:9');
select pg_temp.ok('B10 tanpa baris preferensi -> pending', (select status = 'pending' from public.notif_outbox where dedupe_key = 'uji-pref:9'));
select pg_temp.ok('B11 pelanggan tidak bisa menulis ke antrean', (select not has_table_privilege('authenticated', 'public.notif_outbox', 'insert')));

-- D. Foto profil: kolom, constraint, bucket privat, RLS storage
insert into public.profiles (id, full_name) values ('c1111111-1111-4111-8111-111111111111', 'Uji Satu'), ('c2222222-2222-4222-8222-222222222222', 'Uji Dua') on conflict (id) do nothing;
select pg_temp.ok('D0 pelanggan punya hak UPDATE kolom avatar_path', has_column_privilege('authenticated', 'public.profiles', 'avatar_path', 'update'));
select pg_temp.ok('D1 bucket avatars privat, batas 1 MB, hanya png/jpeg/webp', (select not public and file_size_limit = 1048576 and allowed_mime_types @> array['image/jpeg','image/png','image/webp'] and cardinality(allowed_mime_types) = 3 from storage.buckets where id = 'avatars'));
grant select on public.profiles to authenticated; grant select, insert, update, delete on storage.objects to authenticated;   -- hak bawaan Supabase yang tidak ada di skema tiruan CI; dibatalkan oleh rollback
select pg_temp.as_user('c1111111-1111-4111-8111-111111111111');
update public.profiles set avatar_path = 'c1111111-1111-4111-8111-111111111111/a1.jpg' where id = 'c1111111-1111-4111-8111-111111111111';
select pg_temp.ok('D2 pelanggan bisa menunjuk avatar di foldernya sendiri', (select avatar_path = 'c1111111-1111-4111-8111-111111111111/a1.jpg' from public.profiles where id = 'c1111111-1111-4111-8111-111111111111'));
select pg_temp.ok('D3 tidak bisa menunjuk ke folder pengguna lain', pg_temp.err($q$update public.profiles set avatar_path = 'c2222222-2222-4222-8222-222222222222/a.jpg' where id = 'c1111111-1111-4111-8111-111111111111'$q$) <> 'LOLOS');
select pg_temp.ok('D4 path traversal ditolak', pg_temp.err($q$update public.profiles set avatar_path = 'c1111111-1111-4111-8111-111111111111/../x.jpg' where id = 'c1111111-1111-4111-8111-111111111111'$q$) <> 'LOLOS');
update public.profiles set avatar_path = null where id = 'c1111111-1111-4111-8111-111111111111';
select pg_temp.ok('D5 foto bisa dihapus (avatar_path null)', (select avatar_path is null from public.profiles where id = 'c1111111-1111-4111-8111-111111111111'));
insert into storage.objects (bucket_id, name, owner) values ('avatars', 'c1111111-1111-4111-8111-111111111111/a1.jpg', 'c1111111-1111-4111-8111-111111111111');
select pg_temp.ok('D6 unggah ke folder sendiri diizinkan', (select count(*) = 1 from storage.objects where bucket_id = 'avatars' and name = 'c1111111-1111-4111-8111-111111111111/a1.jpg'));
select pg_temp.ok('D7 unggah ke folder orang lain ditolak', pg_temp.err($q$insert into storage.objects (bucket_id, name, owner) values ('avatars', 'c2222222-2222-4222-8222-222222222222/x.jpg', 'c1111111-1111-4111-8111-111111111111')$q$) <> 'LOLOS');
select pg_temp.ok('D8 subfolder bersarang ditolak', pg_temp.err($q$insert into storage.objects (bucket_id, name, owner) values ('avatars', 'c1111111-1111-4111-8111-111111111111/a/b.jpg', 'c1111111-1111-4111-8111-111111111111')$q$) <> 'LOLOS');
reset role;
insert into storage.objects (bucket_id, name, owner) values ('avatars', 'c2222222-2222-4222-8222-222222222222/milik-dua.jpg', 'c2222222-2222-4222-8222-222222222222');
select pg_temp.as_user('c1111111-1111-4111-8111-111111111111');
select pg_temp.ok('D9 hanya melihat berkas sendiri', (select count(*) = 1 and bool_and(name like 'c1111111%') from storage.objects where bucket_id = 'avatars'));
delete from storage.objects where bucket_id = 'avatars' and name = 'c2222222-2222-4222-8222-222222222222/milik-dua.jpg';
reset role;
select pg_temp.ok('D10 tidak bisa menghapus berkas orang lain', (select count(*) = 1 from storage.objects where name = 'c2222222-2222-4222-8222-222222222222/milik-dua.jpg'));
select pg_temp.as_user('c1111111-1111-4111-8111-111111111111');
delete from storage.objects where bucket_id = 'avatars' and name = 'c1111111-1111-4111-8111-111111111111/a1.jpg';
reset role;
select pg_temp.ok('D11 bisa menghapus berkas sendiri', (select count(*) = 0 from storage.objects where name = 'c1111111-1111-4111-8111-111111111111/a1.jpg'));

-- C. Idempoten: berkas dapat diterapkan ulang tanpa galat dan tanpa menghapus data
\i backend/account-security-center.sql
select pg_temp.ok('C1 diterapkan ulang: data tetap ada', (select count(*) = 2 from public.notif_preferences where user_id in ('c1111111-1111-4111-8111-111111111111', 'c2222222-2222-4222-8222-222222222222')));
select pg_temp.ok('C2 hanya satu pemicu preferensi di notif_outbox', (select count(*) = 1 from pg_trigger where tgrelid = 'public.notif_outbox'::regclass and tgname = 'notif_outbox_prefs_trg'));
\o
select 'SEMUA LULUS: account-security-center';
rollback;
