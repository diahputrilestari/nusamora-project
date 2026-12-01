-- NusaMora: menu Dress Code di editor dan undangan. Aditif dan idempoten.
-- Prasyarat: essential-schema.sql (pkg_keys), live-luxe-content.sql (live_invitation).
--   1. content.dresscode diizinkan untuk paket Essential dan Luxe (dan Signature menyimpannya, tetapi film 3D Signature belum menampilkannya).
--      Karena get_public_invitation menyaring isi dengan pkg_keys, kunci ini otomatis ikut ke undangan 2D.
--   2. live_invitation (venue Luxe, berbasis token tamu) ikut mengirim dresscode HANYA bila enabled = true.
-- Bentuk: {"enabled":true,"title":"","note":"","men":"","women":"","avoid":"","palette":[{"name":"","color":"#RRGGBB"}]}
-- Validasi bentuk dilakukan di renderer (teks di-escape, warna harus #RRGGBB); batas ukuran konten 60 KB sudah ada di save_invitation.
-- Rollback: kembalikan pkg_keys dari essential-schema.sql dan live_invitation dari live-luxe-content.sql.

create or replace function public.pkg_keys(p text) returns text[] language sql immutable as $$
  select array['names','welcome','event','photos','music','features','gift','avatars','dresscode'] || case p
    when 'essential' then array['design2d','texts','sections','couple','events','story','accounts']
    when 'signature' then array['scene','camera','anim','cinematic','texts','couple','events','story','accounts']
    when 'luxe' then array['scene','venue','live'] else array[]::text[] end
$$;

create or replace function public.live_invitation(p_token text) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare c record; i public.invitations; ct jsonb; r public.invitation_rsvps;
begin
  select * into c from public._guest_ctx(p_token); if c.g is null then return null; end if;
  select * into i from public.invitations where id = c.inv;
  ct := coalesce(i.content, '{}'::jsonb);
  select * into r from public.invitation_rsvps where guest_id = c.g;
  return jsonb_build_object('title', i.title, 'category', i.category, 'event_date', i.event_date,
    'names', coalesce(ct -> 'names', '{}'::jsonb), 'welcome', ct ->> 'welcome', 'event', coalesce(ct -> 'event', '{}'::jsonb), 'photos', coalesce(ct -> 'photos', '{}'::jsonb),
    'features', coalesce(ct -> 'features', '{}'::jsonb), 'live', coalesce(ct -> 'live', '{}'::jsonb), 'music', coalesce(ct -> 'music', '{}'::jsonb),
    'gift', case when coalesce((ct #>> '{features,gift}')::boolean, false) then coalesce(ct -> 'gift', '{}'::jsonb) else null end,
    'dresscode', case when ct #>> '{dresscode,enabled}' = 'true' then ct -> 'dresscode' else null end,
    'guest', jsonb_build_object('name', c.gname),
    'rsvp', case when r.id is null then null else jsonb_build_object('status', r.status, 'pax', r.pax, 'message', r.message) end,
    'wishes', (select coalesce(jsonb_agg(jsonb_build_object('name', w.name, 'message', w.message, 'at', w.created_at) order by w.created_at desc), '[]'::jsonb)
               from (select name, message, created_at from public.guestbook_entries where invitation_id = c.inv and visible order by created_at desc limit 30) w));
end $$;
revoke all on function public.live_invitation(text) from public; grant execute on function public.live_invitation(text) to anon, authenticated;
grant execute on function public.pkg_keys(text) to authenticated, service_role;
