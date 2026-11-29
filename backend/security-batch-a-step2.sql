-- NusaMora — Security Batch A — LANGKAH 2 (jalankan SETELAH frontend baru + Edge Function guest-submit ter-deploy
-- dan dipastikan berjalan). Mencabut akses anon ke RPC tamu lama agar rate limit per IP di Edge tidak bisa dilewati
-- dengan memanggil PostgREST langsung. Rollback: grant execute ... to anon, authenticated (lihat bawah).
revoke execute on function public.submit_rsvp(text,text,text,int,text), public.submit_wish(text,text,text,text) from public, anon, authenticated;
-- list_wishes (baca) tetap publik.
-- ROLLBACK:
--   grant execute on function public.submit_rsvp(text,text,text,int,text), public.submit_wish(text,text,text,text) to anon, authenticated;
