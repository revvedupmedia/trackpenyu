-- Ujian migration-sejarah-log.sql: apa yang direkod, dan siapa boleh baca.
-- Dijalankan selepas rls.sql, lihat.sql (admin, kerani, staf, lihat sudah wujud).
\set ON_ERROR_STOP 1
set client_min_messages = notice;
create or replace function public.test_assert(ok boolean, msg text) returns void language plpgsql as $$
begin if not coalesce(ok, false) then raise exception 'GAGAL: %', msg; end if; raise notice 'OK: %', msg; end $$;
-- Log terakhir (dibaca sebagai pentadbir database).
create or replace function public.test_log(n int default 0) returns public.activity_log language sql security definer set search_path = public as $$
  select * from activity_log order by id desc offset n limit 1 $$;
truncate public.activity_log;

-- ---------- Staf: tambah, ubah, padam ----------
set role authenticated;
set request.jwt.claim.sub = 'cccccccc-0000-4000-8000-000000000003';
set request.jwt.claims = '{"aal":"aal1","session_id":"55555555-0000-4000-8000-000000000001"}';
set request.headers = '{"cf-connecting-ip":"203.0.113.7","x-forwarded-for":"1.1.1.1","user-agent":"Pelayar Ujian"}';
insert into daily_entries (id, island, tarikh, ram, created_by, jumlah_telur_diram_bertag)
  values ('66666666-0000-4000-8000-000000000001','PTK','2032-05-01','LPP','cccccccc-0000-4000-8000-000000000003', 100);
select test_assert((l).tindakan = 'tambah' and (l).sasaran = 'daily_entries' and (l).pulau = 'PTK' and (l).user_id = 'cccccccc-0000-4000-8000-000000000003'
  and (l).peranan = 'staff' and (l).ringkas = '01/05/2032 · PTK · LPP' and (l).ip = '203.0.113.7' and (l).peranti = 'Pelayar Ujian'
  and (l).butiran->0->'selepas'->>'jumlah_telur_diram_bertag' = '100', 'tambah entri: siapa, tarikh, pulau, nilai, IP & peranti direkod') from (select test_log() l) x;
update daily_entries set jumlah_telur_diram_bertag = 120, updated_by = 'cccccccc-0000-4000-8000-000000000003' where id = '66666666-0000-4000-8000-000000000001';
select test_assert((l).tindakan = 'ubah' and (l).butiran->0->'sebelum' = '{"jumlah_telur_diram_bertag":100}' and (l).butiran->0->'selepas' = '{"jumlah_telur_diram_bertag":120}',
  'ubah entri: hanya medan yang berubah, nilai sebelum & selepas') from (select test_log() l) x;
update daily_entries set jumlah_telur_diram_bertag = 120 where id = '66666666-0000-4000-8000-000000000001';
select test_assert((l).butiran->0->'sebelum' = '{"jumlah_telur_diram_bertag":100}', 'simpan tanpa perubahan tidak menambah log') from (select test_log() l) x;
update daily_entries set tarikh = '2032-05-02' where id = '66666666-0000-4000-8000-000000000001';
select test_assert((l).bil = 1 and (l).butiran->0->'sebelum' = '{"tarikh":"2032-05-01"}' and (l).butiran->0->'selepas' = '{"tarikh":"2032-05-02"}', 'tukar tarikh entri = satu perubahan, bukan dua rekod') from (select test_log() l) x;
insert into monthly_hatch (island, year, month, ram) values ('PTK', 2033, 6, 'LPP');
update monthly_hatch set updated_by = 'aaaaaaaa-0000-4000-8000-000000000001', created_at = '2020-01-01' where island = 'PTK' and year = 2033 and month = 6;
select test_assert((l).user_id = 'cccccccc-0000-4000-8000-000000000003' and (l).butiran->0->'selepas' ?& array['updated_by','created_at'], 'memalsukan "diubah oleh" / tarikh cipta tetap direkod atas nama sebenar') from (select test_log() l) x;
-- Nota gergasi: cubaan menyumbat log supaya pemadaman tidak direkod.
insert into daily_entries (island, tarikh, ram, created_by, catatan)
  select 'PTK', d, 'LPP', 'cccccccc-0000-4000-8000-000000000003', repeat('x', 100000) from generate_series('2034-01-01'::date, '2034-03-01', '1 day') d;
update daily_entries set catatan = catatan || 'y' where tarikh = '2034-01-01';
select test_assert((l).butiran->0->'sebelum' <> (l).butiran->0->'selepas', 'ubah hujung nota panjang tetap kelihatan sebagai perubahan') from (select test_log() l) x;
delete from daily_entries where tarikh between '2034-01-01' and '2034-03-01';
select test_assert((l).tindakan = 'padam' and (l).bil = 60 and pg_column_size((l).penuh) < 200000 and (l).cari like '%15/02/2034%', 'nota gergasi dipotong; semua 60 rekod dipadam tetap direkod & boleh dicari') from (select test_log() l) x;
select delete_entries_with_backup('daily_entries', array['66666666-0000-4000-8000-000000000001'::uuid], 'Padam di Log');
select test_assert((l).tindakan = 'padam' and (l).sasaran = 'daily_entries' and (l).butiran->0->'sebelum'->>'jumlah_telur_diram_bertag' = '120' and (l).user_id is not null,
  'padam entri: data yang dipadam disimpan dalam log, sekali sahaja') from (select test_log() l) x;

-- ---------- Import ramai baris = satu rekod log ----------
set request.jwt.claim.sub = 'aaaaaaaa-0000-4000-8000-000000000001';
set request.jwt.claims = '{"aal":"aal2","session_id":"55555555-0000-4000-8000-000000000002"}';
insert into daily_entries (island, tarikh, ram, created_by)
  select 'PSB', d, 'LPP', 'aaaaaaaa-0000-4000-8000-000000000001' from generate_series('2033-01-01'::date, '2033-12-31', '1 day') d;
select test_assert((l).bil = 365 and jsonb_array_length((l).butiran) = 3 and jsonb_array_length((l).penuh) = 365
  and (l).ringkas = '365 rekod: 01/01/2033 · PSB · LPP … 31/12/2033 · PSB · LPP', 'import 365 hari = satu rekod log, semua 365 butiran disimpan') from (select test_log() l) x;
insert into monthly_hatch (island, year, month, ram, menetas_bertag) values ('PTB', 2033, 4, 'LPP', 5);
insert into monthly_hatch (island, year, month, ram, menetas_bertag) values ('PTB', 2033, 4, 'LPP', 9), ('PTB', 2033, 5, 'LPP', 1)
  on conflict (island, year, month, ram) do update set menetas_bertag = excluded.menetas_bertag;
select test_assert((select array_agg(tindakan || bil order by tindakan) from (select tindakan, bil from activity_log order by id desc limit 2) x) = array['tambah1','ubah1'],
  'upsert: baris baharu = tambah, baris sedia ada = ubah');
insert into targets (year, target_value, island) values (2033, 5000, 'PTB');
update app_settings set value = '{"intro":{"title":"Ujian"}}' where key = 'tiada';
select admin_save_staff('cccccccc-0000-4000-8000-000000000003', 'Staf Nama Baru', 'PTK', 'kerani');
select test_assert((l).sasaran = 'staff_profiles' and (l).butiran->0->'selepas'->>'role' = 'kerani' and (l).nama is not null, 'tukar peranan staf direkod') from (select test_log() l) x;
select admin_save_staff('cccccccc-0000-4000-8000-000000000003', 'Staf PTK', 'PTK', 'staff');
select admin_reset_mfa('cccccccc-0000-4000-8000-000000000003');
select test_assert((l).tindakan = 'akaun' and (l).ringkas = 'Reset MFA: Staf PTK', 'reset MFA direkod') from (select test_log() l) x;
insert into minyak_entries (id, entry_date, fuel_type, amount, user_id) values ('66666666-0000-4000-8000-000000000009', '2033-01-02', 'diesel', 50, 'aaaaaaaa-0000-4000-8000-000000000001');
update minyak_entries set deleted_at = now() where id = '66666666-0000-4000-8000-000000000009';
select test_assert((l).tindakan = 'padam' and (l).app = 'minyak' and (l).ringkas like '02/01/2033 · Diesel · RM50%', 'Minyak: padam (boleh pulih) dipaparkan sebagai padam') from (select test_log() l) x;
update minyak_entries set claim_status = 'claimed' where id = '66666666-0000-4000-8000-000000000009';
select test_assert((l).tindakan = 'ubah' and (l).butiran->0->>'milik' = 'aaaaaaaa-0000-4000-8000-000000000001', 'Minyak: tanda claim direkod, dengan pemilik entri') from (select test_log() l) x;
update minyak_entries set deleted_at = null where id = '66666666-0000-4000-8000-000000000009';
select test_assert((l).tindakan = 'ubah' and (l).ringkas like 'Dipulihkan: %', 'Minyak: pulih direkod') from (select test_log() l) x;

-- Import yang mengubah 30 hari, kemudian dibuang: satu rekod pemulihan, bukan 60.
insert into import_log (batch, island, year, file_name, created_by) values ('88888888-0000-4000-8000-000000000001', 'PSB', 2033, 'ujian.xlsx', 'aaaaaaaa-0000-4000-8000-000000000001');
insert into import_undo (batch, table_name, row_id, action, before) select '88888888-0000-4000-8000-000000000001', 'daily_entries', id, 'update', to_jsonb(d) from daily_entries d where tarikh between '2033-01-01' and '2033-01-30';
update daily_entries set jumlah_telur_diram_bertag = 7 where tarikh between '2033-01-01' and '2033-01-30';
update import_log set updated = 30 where batch = '88888888-0000-4000-8000-000000000001';
select test_assert((l).ringkas like 'Import siap: %ujian.xlsx%', 'import Excel siap direkod dengan nama fail') from (select test_log() l) x;
select undo_import('88888888-0000-4000-8000-000000000001');
select test_assert((select (l).ringkas like 'Import dibuang%' from (select test_log() l) x) and (l).bil = 30 and (l).ringkas like 'Dikembalikan kepada data asal: 30 rekod%'
  and (select sum(jumlah_telur_diram_bertag) = 0 and count(*) = 30 from daily_entries where tarikh between '2033-01-01' and '2033-01-30'), 'buang import: data asal kembali, satu rekod log pemulihan') from (select test_log(1) l) x;
insert into targets (year, target_value, island) values (2035, 1, 'PTB');
select test_assert((l).tindakan = 'tambah' and (l).ringkas = '2035 · PTB', 'selepas buang import, log berjalan semula') from (select test_log() l) x;

-- ---------- Tab, muat turun, log keluar (dilapor oleh app) ----------
set request.jwt.claim.sub = '11111111-0000-4000-8000-00000000000a';
set request.jwt.claims = '{"aal":"aal1"}';
select catat_aktiviti('penyu', '[{"t":"tab","s":"Dashboard","p":"PTB"},{"t":"tab","s":"Log","p":"XXX","lalu":600}]');
reset role;
select test_assert((l).tindakan = 'tab' and (l).sasaran = 'Dashboard' and (l).pulau = 'PTB' and (l).peranan = 'lihat', 'tab yang dibuka direkod (Lihat Sahaja)') from (select test_log(1) l) x;
select test_assert((l).pulau is null and (l).ringkas = 'luar talian, 10 minit sebelum direkod', 'tab semasa luar talian ditanda; pulau tidak sah diabaikan') from (select test_log() l) x;
set role authenticated;
select catat_aktiviti('penyu', '[{"t":"padam","s":"daily_entries"},{"t":"masuk","s":"x"},{"s":"x"},"x",{"t":"tab"}]');
reset role;
select test_assert((select sasaran from test_log()) = 'Log', 'app tidak boleh memalsukan rekod padam / log masuk');
set role authenticated;
do $$ begin perform catat_aktiviti('lain', '[]'); raise exception 'GAGAL: app tidak sah diterima'; exception when raise_exception then
  if sqlerrm like 'GAGAL%' then raise; end if; raise notice 'OK: app tidak sah ditolak'; end $$;
do $$ begin perform catat_aktiviti('penyu', (select jsonb_agg(jsonb_build_object('t','tab','s','x')) from generate_series(1,51))); raise exception 'GAGAL: terlalu banyak acara diterima'; exception when raise_exception then
  if sqlerrm like 'GAGAL%' then raise; end if; raise notice 'OK: lebih 50 acara sekali hantar ditolak'; end $$;
do $$ begin for i in 1..20 loop perform catat_aktiviti('penyu', (select jsonb_agg(jsonb_build_object('t','tab','s','Banjir')) from generate_series(1,50))); end loop; end $$;
select catat_aktiviti('penyu', '[{"t":"muat_turun","s":"Excel"}]');
reset role;
select test_assert((select tindakan from test_log()) = 'muat_turun', 'had tab penuh: muat turun tetap direkod');
select test_assert((select count(*) from activity_log where user_id = '11111111-0000-4000-8000-00000000000a') between 600 and 650, 'had sejam: tidak boleh memenuhkan database');
delete from activity_log where sasaran = 'Banjir';

-- ---------- Log masuk ----------
begin;
update auth.users set last_sign_in_at = now() where email = 'staf@contoh.my';           -- sesi dicipta SELEPAS kemas kini: masih direkod
insert into auth.sessions (id, user_id, ip, user_agent) select '55555555-0000-4000-8000-000000000001', id, '198.51.100.9', 'Telefon Staf' from auth.users where email = 'staf@contoh.my';
commit;
select test_assert((l).tindakan = 'masuk' and (l).ip = '198.51.100.9' and (l).peranti = 'Telefon Staf' and (l).nama = 'Staf PTK', 'log masuk direkod oleh database dengan IP & peranti') from (select test_log() l) x;
update auth.users set last_sign_in_at = now() + interval '1 hour' where email = 'staf@contoh.my';
select test_assert((select count(*) from activity_log where tindakan = 'masuk') = 1, 'token diperbaharui bukan log masuk baharu');
update staff_profiles set tukar_kata_laluan = true where full_name = 'Staf PTK';
create temp table sblm as select max(id) id from activity_log;
update auth.users set encrypted_password = 'baru' where email = 'staf@contoh.my';
select test_assert((select count(*) from activity_log where id > (select id from sblm)) = 1, 'tukar kata laluan kali pertama: tiada rekod palsu "Sistem"');
select test_assert((l).tindakan = 'akaun' and (l).ringkas like 'Kata laluan akaun ini ditukar%' and (l).nama = 'Staf PTK' and to_jsonb(l)::text not like '%"baru"%', 'tukar kata laluan direkod tanpa kata laluan') from (select test_log() l) x;
insert into auth.sessions (id, user_id, ip) values ('55555555-0000-4000-8000-000000000002', 'aaaaaaaa-0000-4000-8000-000000000001', '192.0.2.1');
set role authenticated;
set request.jwt.claim.sub = 'aaaaaaaa-0000-4000-8000-000000000001';
set request.jwt.claims = '{"aal":"aal2","session_id":"55555555-0000-4000-8000-000000000002"}';
select catat_aktiviti('portal', '[{"t":"buka","s":"Portal"}]'); select catat_aktiviti('portal', '[{"t":"keluar","s":"Log keluar"}]');
select test_assert((select string_agg(tindakan, ',' order by id) from activity_log where id > (select max(id) from activity_log where tindakan = 'akaun')) = 'masuk,mfa,buka,keluar',
  'admin: log masuk, kod MFA, buka app, log keluar (setiap satu sekali)');
reset role;
insert into auth.mfa_factors (id, user_id, status) values ('99999999-0000-4000-8000-0000000000aa', 'aaaaaaaa-0000-4000-8000-000000000001', 'unverified');
update auth.mfa_factors set status = 'verified' where id = '99999999-0000-4000-8000-0000000000aa';
select test_assert((l).ringkas like 'Peranti MFA BAHARU%' and (l).user_id = 'aaaaaaaa-0000-4000-8000-000000000001', 'peranti MFA baharu direkod') from (select test_log() l) x;
set request.jwt.claim.sub = '';
delete from auth.mfa_factors where id = '99999999-0000-4000-8000-0000000000aa';
select test_assert((l).ringkas like 'Peranti MFA dibuang%' and (l).user_id is null, 'peranti MFA dibuang terus di Supabase direkod') from (select test_log() l) x;
insert into auth.users (id, email) values ('77777777-0000-4000-8000-000000000001', 'baru@contoh.my');
delete from auth.users where id = '77777777-0000-4000-8000-000000000001';
select test_assert((select ringkas from test_log(1)) = 'Akaun login dicipta: baru@contoh.my' and (select ringkas from test_log()) = 'Akaun login dipadam: baru@contoh.my', 'akaun login dicipta & dipadam direkod');
set request.jwt.claim.sub = ''; set request.jwt.claims = ''; set request.headers = '';
delete from targets where year = 2033;
select test_assert((l).nama = 'Sistem (terus di Supabase)' and (l).tindakan = 'padam', 'perubahan terus dalam Supabase turut direkod') from (select test_log() l) x;

-- ---------- Log gagal tidak menghalang kerja ----------
alter table activity_log add constraint uji_gagal check (ringkas not like '2034%');
insert into targets (year, target_value, island) values (2034, 1, 'PTB');
select test_assert((select count(*) from targets where year = 2034) = 1 and (select count(*) from client_errors where page = 'targets INSERT') = 1, 'log gagal: data tetap disimpan, ralat dicatat untuk admin');
alter table activity_log drop constraint uji_gagal;
select test_assert((l).tindakan = 'tambah' and (l).sasaran = 'targets' and (l).ringkas like 'Butiran gagal direkod%', 'butiran gagal: siapa, bila dan jadual tetap direkod') from (select test_log() l) x;
begin; truncate monthly_targets; select test_assert((l).tindakan = 'padam' and (l).sasaran = 'monthly_targets', 'kosongkan jadual terus di Supabase direkod') from (select test_log() l) x; rollback;
alter table activity_log rename column ip to ip_x;
update auth.users set last_sign_in_at = now() + interval '2 hour', encrypted_password = 'lain' where email = 'staf@contoh.my';
select test_assert((select encrypted_password from auth.users where email = 'staf@contoh.my') = 'lain', 'log gagal: log masuk tidak terhalang');
alter table activity_log rename column ip_x to ip;
delete from targets where year = 2034; delete from client_errors where app_version = 'database';

-- ---------- Siapa boleh baca / ubah log ----------
set role anon;
do $$ begin perform 1 from activity_log; raise exception 'GAGAL: tanpa log masuk boleh baca log'; exception when insufficient_privilege then raise notice 'OK: tanpa log masuk tidak boleh baca log'; end $$;
do $$ begin perform catat_aktiviti('penyu', '[]'); raise exception 'GAGAL: tanpa log masuk boleh menulis log'; exception when insufficient_privilege then raise notice 'OK: tanpa log masuk tidak boleh menulis log'; end $$;
reset role; set role authenticated;
set request.jwt.claims = '{"aal":"aal1"}';
set request.jwt.claim.sub = 'cccccccc-0000-4000-8000-000000000003';
select test_assert((select count(*) from activity_log) = 0, 'staf tidak boleh baca log (termasuk log sendiri)');
set request.jwt.claim.sub = 'bbbbbbbb-0000-4000-8000-000000000002';
select test_assert((select count(*) from activity_log) = 0, 'kerani tidak boleh baca log');
set request.jwt.claim.sub = '11111111-0000-4000-8000-00000000000a';
select test_assert((select count(*) from activity_log) = 0, 'Lihat Sahaja tidak boleh baca log');
set request.jwt.claim.sub = 'aaaaaaaa-0000-4000-8000-000000000001';
select test_assert((select count(*) from activity_log) = 0, 'admin tanpa kod MFA tidak boleh baca log');
set request.jwt.claims = '{"aal":"aal2"}';
select test_assert((select count(*) from activity_log) > 10, 'admin boleh baca semua log');
do $$ begin delete from activity_log; raise exception 'GAGAL: admin boleh padam log'; exception when insufficient_privilege then raise notice 'OK: admin pun tidak boleh padam log'; end $$;
do $$ begin update activity_log set nama = 'x'; raise exception 'GAGAL: admin boleh ubah log'; exception when insufficient_privilege then raise notice 'OK: admin pun tidak boleh ubah log'; end $$;
do $$ begin insert into activity_log (nama, tindakan) values ('x', 'tab'); raise exception 'GAGAL: boleh tulis log terus'; exception when insufficient_privilege then raise notice 'OK: tiada sesiapa boleh tulis log terus'; end $$;
do $$ begin perform _log_tulis('padam','penyu','x',null,'palsu'); raise exception 'GAGAL: fungsi dalaman boleh dipanggil'; exception when insufficient_privilege then raise notice 'OK: fungsi dalaman log tidak boleh dipanggil dari app'; end $$;
-- Staf dinyahaktif: token lama tidak boleh menulis log.
reset role; update staff_profiles set active = false where id = 'cccccccc-0000-4000-8000-000000000003';
set role authenticated; set request.jwt.claim.sub = 'cccccccc-0000-4000-8000-000000000003';
do $$ begin perform catat_aktiviti('penyu', '[]'); raise exception 'GAGAL: staf dinyahaktif boleh menulis log'; exception when insufficient_privilege then raise notice 'OK: staf dinyahaktif tidak boleh menulis log'; end $$;
reset role; update staff_profiles set active = true where id = 'cccccccc-0000-4000-8000-000000000003';
set request.jwt.claim.sub = ''; set request.jwt.claims = '';

-- ---------- Salin log lama (jadual dicipta semula) ----------
delete from daily_entries where tarikh >= '2033-01-01'; delete from monthly_hatch where year = 2033; delete from minyak_entries where id = '66666666-0000-4000-8000-000000000009';
delete from auth.sessions;
insert into login_log (staff_id, island) values ('cccccccc-0000-4000-8000-000000000003', 'PTK');
drop function public.test_log(int);
drop table activity_log; delete from targets where year = 2035;
\ir ../../migration-sejarah-log.sql
create temp table n1 as select count(*) n from activity_log;
\ir ../../migration-sejarah-log.sql
select test_assert((select count(*) from activity_log) = (select n from n1) and (select n from n1) > 3, 'log lama disalin sekali sahaja');
select test_assert((select count(*) from activity_log where tindakan = 'masuk') = (select count(*) from login_log)
  and (select count(*) from activity_log where sasaran = 'minyak_entries') > 0 and (select count(*) from activity_log where sasaran = 'staff_profiles') > 0
  and (select bool_and(a.masa <= b.masa) from activity_log a join activity_log b on b.id = a.id + 1), 'log lama: log masuk, Minyak & staf disalin ikut susunan masa');

drop function public.test_assert(boolean, text);
