-- © 2026 GMRSHK. Hak cipta terpelihara. Lihat HAK-CIPTA.md.
-- Sejarah Log: satu jadual untuk "siapa buat apa, bila, dari mana".
-- Dipaparkan dalam Penyu Tracker -> Admin -> Sejarah Log (admin sahaja).
--
-- Dua sumber:
--   1. DATABASE sendiri (tidak boleh dielak dari app): log masuk, tukar kata
--      laluan, akaun login baharu/dipadam, dan setiap tambah/ubah/padam data
--      Penyu, Minyak, staf, sasaran dan tetapan.
--   2. APP melaporkan melalui catat_aktiviti(): app/tab dibuka, muat turun dan
--      log keluar. Pengguna hanya boleh merekod atas nama sendiri.
--
-- Rekod hanya bertambah: tiada polisi tambah/ubah/padam, jadi admin pun tidak
-- boleh mengubah log dari app. Rekod "lihat tab" dipadam selepas 180 hari
-- supaya database percuma tidak penuh; rekod lain disimpan terus.
--
-- Jika merekod gagal, kerja staf TETAP disimpan (ralat dicatat dalam
-- client_errors: Portal -> Pentadbiran -> Log Ralat).
--
-- Selamat diulang. Log lama (login_log, *_audit) disalin sekali sahaja, semasa
-- jadual ini mula-mula dicipta.

-- ---------- Alat kecil (tiada kuasa istimewa) ----------

-- Nama rekod yang manusia faham, cth "02/10/2026 · PTB · LPP".
create or replace function public._log_label(r jsonb)
returns text language sql stable set search_path to 'public' as $$
  select nullif(concat_ws(' · ',
    to_char(coalesce(r->>'tarikh', r->>'tarikh_dijumpai', r->>'entry_date')::date, 'DD/MM/YYYY'),
    case when r ? 'year' then concat_ws('/', lpad(r->>'month', 2, '0'), r->>'year') end,
    r->>'full_name', r->>'key', r->>'file_name',
    r->>'island', r->>'ram',
    case r->>'fuel_type' when 'diesel' then 'Diesel' when 'ron95' then 'RON95' end,
    'RM' || (r->>'amount')), '');
$$;

-- Nilai lajur kunci, untuk memadankan baris sebelum & selepas.
create or replace function public._log_kunci(r jsonb, kunci text[])
returns jsonb language sql immutable set search_path to 'public' as $$
  select jsonb_agg(r->k order by n) from unnest(kunci) with ordinality u(k, n);
$$;

-- Teks sangat panjang dipotong supaya log tidak boleh disumbat sampai gagal.
-- Panjang & cap (md5) menunjukkan perubahan walaupun selepas bahagian yang dipotong.
create or replace function public._log_pendek(o jsonb)
returns jsonb language sql immutable set search_path to 'public' as $$
  select coalesce(jsonb_object_agg(k, case when jsonb_typeof(v) = 'string' and length(v#>>'{}') > 2000
    then to_jsonb(left(v#>>'{}', 2000) || '… (dipotong: ' || length(v#>>'{}') || ' aksara, ' || left(md5(v#>>'{}'), 6) || ')') else v end), '{}') from jsonb_each(o) e(k, v);
$$;

-- Satu butiran: rekod mana, nilai sebelum & selepas. Untuk UBAH, hanya lajur
-- yang benar-benar berubah; NULL jika tiada apa berubah.
create or replace function public._log_butiran(lama jsonb, baru jsonb)
returns jsonb language plpgsql stable set search_path to 'public' as $$
declare
  bising text[] := array['created_at','updated_at','updated_by'];
  s jsonb; b jsonb;
begin
  if lama is not null and baru is not null then
    -- "Diubah oleh" yang jujur (diri sendiri) tidak perlu dipaparkan; jika
    -- ditukar kepada nama orang lain, atau tarikh cipta diusik, rekodkan.
    bising := case when auth.uid() is null or baru->>'updated_by' = auth.uid()::text
      then array['updated_at','updated_by'] else array['updated_at'] end;
    select jsonb_object_agg(k, lama->k), jsonb_object_agg(k, baru->k) into s, b
      from (select jsonb_object_keys(lama || baru) k) x
     where (lama->k) is distinct from (baru->k) and not k = any(bising);
    if b is null then return null; end if;
  else
    s := jsonb_strip_nulls(lama - bising);
    b := jsonb_strip_nulls(baru - bising);
  end if;
  return jsonb_strip_nulls(jsonb_build_object(
    'rekod', _log_label(coalesce(baru, lama)),
    'milik', coalesce(coalesce(baru, lama)->>'created_by', coalesce(baru, lama)->>'user_id')))
    || case when s is null then '{}' else jsonb_build_object('sebelum', _log_pendek(s)) end
    || case when b is null then '{}' else jsonb_build_object('selepas', _log_pendek(b)) end;
end;
$$;

-- "1 rekod" -> nama rekod; ramai -> "365 rekod: pertama … terakhir".
create or replace function public._log_ringkas(b jsonb)
returns text language sql immutable set search_path to 'public' as $$
  select left(case when jsonb_array_length(b) = 1 then b->0->>'rekod'
    else jsonb_array_length(b) || ' rekod' || coalesce(': ' || (b->0->>'rekod') || ' … ' || (b->-1->>'rekod'), '') end, 300);
$$;

-- ---------- Jadual ----------
do $mula$
begin
  if to_regclass('public.activity_log') is not null then return; end if;

  create table public.activity_log (
    id bigint generated always as identity primary key,
    masa timestamptz not null default now(),
    user_id uuid,                 -- tiada foreign key: log kekal walaupun akaun dipadam
    nama text not null,           -- nama & peranan SEMASA kejadian
    peranan text,
    tindakan text not null check (tindakan in
      ('masuk','mfa','keluar','buka','tab','muat_turun','tambah','ubah','padam','akaun')),
    app text,
    sasaran text,                 -- nama jadual (data) atau nama skrin (tab)
    pulau text,
    ringkas text,
    bil integer not null default 1,
    butiran jsonb,                -- 3 rekod pertama: [{rekod, milik, sebelum, selepas}]
    penuh jsonb,                  -- semua rekod, jika lebih daripada 3
    -- Untuk carian: ringkasan + nama SETIAP rekod (import 100 hari = 100 tarikh).
    cari text generated always as (coalesce(ringkas, '') || ' ' ||
      coalesce(jsonb_path_query_array(coalesce(penuh, butiran), '$[*].rekod')::text, '')) stored,
    ip text,
    peranti text,
    sesi uuid
  );

  -- Salin log lama, ikut susunan masa. Sekali sahaja.
  insert into public.activity_log (masa, user_id, nama, peranan, tindakan, app, sasaran, pulau, ringkas, butiran)
  select l.masa, l.oleh, coalesce(p.full_name, 'Tidak diketahui'), p.role::text, l.tindakan, l.app, l.sasaran,
         l.pulau, coalesce(l.ringkas, l.b->>'rekod'), case when l.b is not null then jsonb_build_array(l.b) end
  from (
    select logged_in_at masa, staff_id oleh, 'masuk' tindakan, 'penyu' app, 'Penyu Tracker' sasaran, island::text pulau,
           'Log lama' ringkas, null::jsonb b from public.login_log
    union all
    select changed_at, changed_by, 'ubah', 'penyu', 'daily_entries', after->>'island', null, public._log_butiran(before, after) from public.daily_entries_audit
    union all
    select changed_at, changed_by, 'ubah', 'penyu', 'nest_records', after->>'island', null, public._log_butiran(before, after) from public.nest_records_audit
    union all
    select changed_at, changed_by,
           case when action = 'insert' then 'tambah'
                when action = 'delete' or (before->>'deleted_at' is null and after->>'deleted_at' is not null) then 'padam'
                else 'ubah' end,
           'minyak', 'minyak_entries', null, null, public._log_butiran(before, after) from public.minyak_entries_audit
    union all
    select changed_at, changed_by, case action when 'daftar' then 'tambah' when 'reset_mfa' then 'akaun' else 'ubah' end,
           'portal', 'staff_profiles', coalesce(after, before)->>'island',
           case action when 'reset_mfa' then 'Reset MFA: ' || coalesce((select s.full_name from public.staff_profiles s where s.id = target_id), '?') end,
           case when before is null and after is null then null else public._log_butiran(before, after) end from public.staff_audit
  ) l
  left join public.staff_profiles p on p.id = l.oleh
  where l.b is not null or l.ringkas is not null
  order by l.masa;
end;
$mula$;

create index if not exists idx_activity_log_masa on public.activity_log (masa desc);
create index if not exists idx_activity_log_user on public.activity_log (user_id, id desc);
create index if not exists idx_activity_log_user_masa on public.activity_log (user_id, masa desc);
create index if not exists idx_activity_log_tindakan on public.activity_log (tindakan, id desc);
-- Satu sesi login = satu rekod "masuk" dan satu rekod "mfa".
create unique index if not exists uq_activity_log_sesi on public.activity_log (sesi, tindakan)
  where tindakan in ('masuk','mfa');

alter table public.activity_log enable row level security;
revoke all on public.activity_log from public, anon, authenticated;
grant select on public.activity_log to authenticated;
drop policy if exists "admin reads activity log" on public.activity_log;
create policy "admin reads activity log" on public.activity_log
  for select to authenticated using ((select public.is_admin()));

-- ---------- Menulis log (dalaman sahaja) ----------
create or replace function public._log_tulis(
  p_tindakan text, p_app text, p_sasaran text, p_pulau text, p_ringkas text,
  p_semua jsonb default null, p_user uuid default null)
returns void language plpgsql security definer set search_path to 'public' as $$
declare
  v_uid uuid := coalesce(p_user, auth.uid());
  v_nama text; v_peranan text; v_hdr jsonb;
  v_n int := coalesce(jsonb_array_length(p_semua), 1);
begin
  select full_name, role::text into v_nama, v_peranan from public.staff_profiles where id = v_uid;
  if v_nama is null and v_uid is not null then
    select email::text into v_nama from auth.users where id = v_uid;
  end if;
  -- Permintaan dari app membawa alamat IP & jenis pelayar (diisi oleh Supabase).
  begin v_hdr := nullif(current_setting('request.headers', true), '')::jsonb;
  exception when others then v_hdr := null; end;
  insert into public.activity_log (user_id, nama, peranan, tindakan, app, sasaran, pulau, ringkas, bil, butiran, penuh, ip, peranti)
  values (v_uid,
    coalesce(v_nama, case when v_uid is null then 'Sistem (terus di Supabase)' else 'Akaun dipadam' end), v_peranan,
    p_tindakan, p_app, p_sasaran, p_pulau, left(p_ringkas, 300), v_n,
    case when v_n <= 3 then p_semua else jsonb_build_array(p_semua->0, p_semua->1, p_semua->2) end,
    case when v_n > 3 then p_semua end,
    left(coalesce(v_hdr->>'cf-connecting-ip', trim(split_part(v_hdr->>'x-forwarded-for', ',', 1))), 60),
    left(v_hdr->>'user-agent', 300));
end;
$$;

-- Log gagal ditulis: jangan halang kerja staf, tetapi jangan diam.
create or replace function public._log_gagal(p_di text, p_ralat text)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  insert into public.client_errors (app_version, page, message) values ('database', p_di, left('Sejarah Log gagal merekod: ' || p_ralat, 2000));
exception when others then raise warning 'Sejarah Log: %', p_ralat;
end;
$$;

-- Trigger data: sekali setiap arahan SQL (tambah 100 baris serentak = satu
-- rekod log dengan 100 butiran). Argumen: app, lajur kunci/susunan.
create or replace function public._log_data()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare
  v_kunci text[] := string_to_array(tg_argv[1], ',');
  v_b jsonb; v_tindakan text; v_pulau text; v_ringkas text;
begin
  -- Buang import memulihkan rekod satu demi satu; undo_import() menulis satu
  -- rekod log untuk semuanya. Tetapan ini tidak boleh dihidupkan dari app.
  if current_setting('lpp.log_senyap', true) = '1' then return null; end if;
  if tg_op = 'TRUNCATE' then
    perform _log_tulis('padam', tg_argv[0], tg_table_name, null, 'SEMUA rekod dikosongkan (TRUNCATE)');
    return null;
  end if;
  if tg_op = 'INSERT' then
    v_tindakan := 'tambah';
    select jsonb_agg(_log_butiran(null, r) order by _log_kunci(r, v_kunci)), case when count(distinct r->>'island') = 1 then min(r->>'island') end
      into v_b, v_pulau from (select to_jsonb(t) r from baru t) x;
  elsif tg_op = 'DELETE' then
    v_tindakan := 'padam';
    select jsonb_agg(_log_butiran(r, null) order by _log_kunci(r, v_kunci)), case when count(distinct r->>'island') = 1 then min(r->>'island') end
      into v_b, v_pulau from (select to_jsonb(t) r from lama t) x;
  else
    v_tindakan := 'ubah';
    select jsonb_agg(b order by k), case when count(distinct isl) = 1 then min(isl) end into v_b, v_pulau
      -- Padankan ikut id (tarikh & RAM boleh diubah staf), atau kunci jika tiada id.
      -- distinct on: foreign key boleh mengubah baris yang sama dua kali dalam satu arahan.
      from (select _log_butiran(l.r, n.r) b, _log_kunci(coalesce(n.r, l.r), v_kunci) k, coalesce(n.r, l.r)->>'island' isl
              from (select distinct on (p) r, p from (select r, i, coalesce(r->'id', _log_kunci(r, v_kunci)) p
                      from (select to_jsonb(t) r, row_number() over () i from lama t) a) b order by p, i) l
              full join (select distinct on (p) r, p from (select r, i, coalesce(r->'id', _log_kunci(r, v_kunci)) p
                      from (select to_jsonb(t) r, row_number() over () i from baru t) a) b order by p, i desc) n on n.p = l.p) x
     where b is not null;
  end if;
  if v_b is null then return null; end if;   -- tiada baris / tiada apa berubah
  v_ringkas := _log_ringkas(v_b);

  if tg_table_name = 'import_log' and tg_op = 'INSERT' then
    -- Padam di skrin Log turut menulis import_log; padaman itu sudah direkod.
    if coalesce((v_b->0->'selepas'->>'inserted')::int, 0) + coalesce((v_b->0->'selepas'->>'updated')::int, 0) = 0 then return null; end if;
  elsif tg_table_name = 'import_log' and tg_op = 'UPDATE' then
    v_ringkas := case when v_b->0->'selepas'->>'undone_at' is not null then 'Import dibuang, data asal dipulihkan: '
      when v_b->0->'selepas' ?| array['inserted','updated','deleted'] then 'Import siap: ' else '' end || v_ringkas;
  elsif tg_table_name = 'minyak_entries' and tg_op = 'UPDATE' and v_b @? '$[*].selepas.deleted_at' then
    -- Minyak: padam = tanda deleted_at, boleh dipulihkan.
    if v_b @? '$[*].selepas.deleted_at ? (@ != null)' then v_tindakan := 'padam';
    else v_ringkas := 'Dipulihkan: ' || v_ringkas; end if;
  elsif tg_table_name = 'staff_profiles' and pg_trigger_depth() > 1 and v_b->0->'selepas' = '{"tukar_kata_laluan": false}' then
    -- Kesan automatik staf menukar kata laluan; sudah direkod sebagai "Kata laluan ditukar".
    return null;
  end if;

  perform _log_tulis(v_tindakan, tg_argv[0], tg_table_name, v_pulau, v_ringkas, v_b);
  return null;
exception when others then
  perform _log_gagal(tg_table_name || ' ' || tg_op, sqlerrm);
  -- Butiran gagal (cth terlalu besar): tetap rekod siapa, bila dan jadual mana.
  begin
    perform _log_tulis(case tg_op when 'INSERT' then 'tambah' when 'UPDATE' then 'ubah' else 'padam' end,
      tg_argv[0], tg_table_name, null, 'Butiran gagal direkod: ' || sqlerrm);
  exception when others then null; end;
  return null;
end;
$$;

do $pasang$
declare t record;
begin
  for t in select * from (values
    ('daily_entries', 'penyu', 'tarikh,island,ram,id'), ('nest_records', 'penyu', 'tarikh_dijumpai,island,id'),
    ('monthly_hatch', 'penyu', 'island,year,month,ram'), ('monthly_summaries', 'penyu', 'island,year,month'),
    ('targets', 'penyu', 'year,island'), ('monthly_targets', 'penyu', 'island,year,month'),
    ('app_settings', 'penyu', 'key'), ('notification_rules', 'penyu', 'id'), ('import_log', 'penyu', 'batch'),
    ('minyak_entries', 'minyak', 'id'), ('minyak_settings', 'minyak', 'key'),
    ('staff_profiles', 'portal', 'id')) v(jadual, app, kunci)
  loop
    execute format('drop trigger if exists log_tambah on public.%I', t.jadual);
    execute format('drop trigger if exists log_ubah on public.%I', t.jadual);
    execute format('drop trigger if exists log_padam on public.%I', t.jadual);
    execute format('drop trigger if exists log_kosong on public.%I', t.jadual);
    execute format('create trigger log_kosong after truncate on public.%I for each statement execute function public._log_data(%L, %L)', t.jadual, t.app, t.kunci);
    execute format('create trigger log_tambah after insert on public.%I referencing new table as baru for each statement execute function public._log_data(%L, %L)', t.jadual, t.app, t.kunci);
    execute format('create trigger log_ubah after update on public.%I referencing old table as lama new table as baru for each statement execute function public._log_data(%L, %L)', t.jadual, t.app, t.kunci);
    execute format('create trigger log_padam after delete on public.%I referencing old table as lama for each statement execute function public._log_data(%L, %L)', t.jadual, t.app, t.kunci);
  end loop;
end;
$pasang$;

-- Reset MFA tidak mengubah mana-mana jadual di atas; ambil dari staff_audit.
create or replace function public._log_reset_mfa()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  perform _log_tulis('akaun', 'portal', 'staff_profiles', null,
    'Reset MFA: ' || coalesce((select full_name from public.staff_profiles where id = new.target_id), '?'));
  return null;
exception when others then perform _log_gagal('reset_mfa', sqlerrm); return null;
end;
$$;
drop trigger if exists log_reset_mfa on public.staff_audit;
create trigger log_reset_mfa after insert on public.staff_audit
  for each row when (new.action = 'reset_mfa') execute function public._log_reset_mfa();

-- ---------- Log masuk & akaun ----------
-- Rekod sesi login yang belum direkod (IP & pelayar dari Supabase Auth).
create or replace function public._log_masuk(p_user uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  insert into public.activity_log (masa, user_id, nama, peranan, tindakan, app, sasaran, pulau, ringkas, ip, peranti, sesi)
  select s.created_at, p_user, coalesce(p.full_name, u.email::text), p.role::text, 'masuk', 'portal', 'Log masuk', null,
         case when p.id is null then 'Akaun belum didaftar sebagai staf' when p.role = 'admin' then 'Kata laluan betul (kod MFA disemak selepas ini)' end,
         left(split_part(to_jsonb(s)->>'ip', '/', 1), 60), left(to_jsonb(s)->>'user_agent', 300), s.id
    from auth.sessions s join auth.users u on u.id = s.user_id
    left join public.staff_profiles p on p.id = u.id
   where s.user_id = p_user and s.created_at > now() - interval '1 day'
     and not exists (select 1 from public.activity_log a where a.sesi = s.id and a.tindakan = 'masuk')
   order by s.created_at
  on conflict (sesi, tindakan) where tindakan in ('masuk','mfa') do nothing;
end;
$$;

create or replace function public._log_akaun()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if tg_op = 'INSERT' then
    perform _log_tulis('akaun', 'portal', 'Akaun login', null, 'Akaun login dicipta: ' || coalesce(new.email, '?'));
  elsif tg_op = 'DELETE' then
    perform _log_tulis('akaun', 'portal', 'Akaun login', null, 'Akaun login dipadam: ' || coalesce(old.email, '?'));
  else
    if new.encrypted_password is distinct from old.encrypted_password then
      perform _log_tulis('akaun', 'portal', 'Akaun login', null, 'Kata laluan akaun ini ditukar (oleh pemiliknya, atau direset di Supabase)', null, new.id);
    end if;
    if new.email is distinct from old.email then
      perform _log_tulis('akaun', 'portal', 'Akaun login', null, 'Emel akaun ini ditukar: ' || coalesce(old.email, '?') || ' → ' || coalesce(new.email, '?'), null, new.id);
    end if;
    if new.last_sign_in_at is distinct from old.last_sign_in_at then perform _log_masuk(new.id); end if;
  end if;
  return null;
-- Log TIDAK BOLEH menghalang sesiapa log masuk.
exception when others then perform _log_gagal('auth.users ' || tg_op, sqlerrm); return null;
end;
$$;

do $auth$
begin
  drop trigger if exists log_akaun on auth.users;
  -- Dijalankan di hujung transaksi: rekod sesi pasti sudah ada, dan UPDATE
  -- berulang semasa memperbaharui token tidak menambah log.
  create constraint trigger log_akaun
    after insert or delete or update of last_sign_in_at, encrypted_password, email on auth.users
    deferrable initially deferred for each row execute function public._log_akaun();
exception when insufficient_privilege then
  raise warning 'Trigger auth.users tidak dibenarkan: log masuk direkod oleh catat_aktiviti() sahaja';
end;
$auth$;

-- Peranti MFA (telefon Authenticator) didaftar atau dibuang.
create or replace function public._log_mfa()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare v_nama text;
begin
  if tg_op = 'DELETE' then
    -- auth.uid() ada = butang Reset MFA di Portal (sudah direkod dari staff_audit).
    if old.status::text <> 'verified' or auth.uid() is not null then return null; end if;
    select coalesce(p.full_name, u.email::text) into v_nama from auth.users u left join public.staff_profiles p on p.id = u.id where u.id = old.user_id;
    if v_nama is null then return null; end if;   -- akaun itu sendiri dipadam
    perform _log_tulis('akaun', 'portal', 'Akaun login', null, 'Peranti MFA dibuang (bukan melalui Portal): ' || v_nama);
  elsif new.status::text = 'verified' and (tg_op = 'INSERT' or old.status::text is distinct from new.status::text) then
    perform _log_tulis('akaun', 'portal', 'Akaun login', null, 'Peranti MFA BAHARU didaftar untuk akaun ini', null, new.user_id);
  end if;
  return null;
exception when others then perform _log_gagal('auth.mfa_factors ' || tg_op, sqlerrm); return null;
end;
$$;

do $mfa$
begin
  drop trigger if exists log_mfa on auth.mfa_factors;
  create trigger log_mfa after insert or update or delete on auth.mfa_factors for each row execute function public._log_mfa();
exception when insufficient_privilege then
  raise warning 'Trigger auth.mfa_factors tidak dibenarkan: pendaftaran peranti MFA tidak akan direkod';
end;
$mfa$;

-- Buang import: sama seperti asal (schema-snapshot), kecuali pemulihan ditulis
-- sebagai SATU rekod log, bukan beratus "Padam" + "Tambah" yang mengelirukan.
create or replace function public.undo_import(p_batch uuid)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  r record;
  n_removed integer := 0;
  n_tmp integer := 0;
  n_restored integer := 0;
  v_b jsonb;
begin
  if not is_admin() then
    raise exception 'Hanya admin boleh buang import';
  end if;

  delete from daily_entries where import_batch = p_batch;
  get diagnostics n_removed = row_count;
  delete from monthly_summaries where import_batch = p_batch;
  get diagnostics n_tmp = row_count;
  n_removed := n_removed + n_tmp;
  delete from monthly_hatch where import_batch = p_batch;
  get diagnostics n_tmp = row_count;
  n_removed := n_removed + n_tmp;

  perform set_config('lpp.log_senyap', '1', true);
  for r in select * from import_undo where batch = p_batch order by id desc loop
    if r.table_name = 'daily_entries' then
      delete from daily_entries where id = r.row_id;
      insert into daily_entries select * from jsonb_populate_record(null::daily_entries, r.before);
    elsif r.table_name = 'nest_records' then
      delete from nest_records where id = r.row_id;
      insert into nest_records select * from jsonb_populate_record(null::nest_records, r.before);
    else
      delete from monthly_summaries
        where island = (r.before->>'island')::island_code
          and year = (r.before->>'year')::int and month = (r.before->>'month')::int;
      insert into monthly_summaries select * from jsonb_populate_record(null::monthly_summaries, r.before);
    end if;
    n_restored := n_restored + 1;
  end loop;
  perform set_config('lpp.log_senyap', '', true);

  if n_restored > 0 then
    begin
      select jsonb_agg(_log_butiran(null, before) order by before->>'tarikh', before->>'tarikh_dijumpai', id) into v_b from import_undo where batch = p_batch;
      perform _log_tulis('ubah', 'penyu', 'import_log', null, 'Dikembalikan kepada data asal: ' || _log_ringkas(v_b), v_b);
    exception when others then perform _log_gagal('undo_import', sqlerrm);
    end;
  end if;

  delete from import_undo where batch = p_batch;
  update import_log set undone_at = now() where batch = p_batch;
  return jsonb_build_object('removed', n_removed, 'restored', n_restored);
end;
$$;
revoke all on function public.undo_import(uuid) from public, anon;
grant execute on function public.undo_import(uuid) to authenticated;

-- ---------- Dipanggil oleh app ----------
-- p_acara: [{"t":"tab","s":"Dashboard","p":"PTB","r":"...","lalu":0}, ...]
create or replace function public.catat_aktiviti(p_app text, p_acara jsonb)
returns void language plpgsql security definer set search_path to 'public' as $$
declare
  v_uid uuid := auth.uid(); v_tab int; v_lain int; v_aal text := auth.jwt()->>'aal'; v_sesi uuid; e jsonb; v_lalu numeric; v_r text;
begin
  if v_uid is null then raise exception 'Perlu log masuk' using errcode = '42501'; end if;
  if not exists (select 1 from public.staff_profiles where id = v_uid and active) then
    raise exception 'Staf aktif sahaja' using errcode = '42501';
  end if;
  if p_app is null or p_app not in ('portal','penyu','minyak') then raise exception 'App tidak sah'; end if;
  if p_acara is null or jsonb_typeof(p_acara) <> 'array' or jsonb_array_length(p_acara) > 50 then raise exception 'Acara tidak sah'; end if;
  -- Had: elak sesiapa memenuhkan database dengan rekod palsu.
  -- Dikira berasingan: banyak lihat tab tidak boleh menyorok muat turun / log keluar.
  select count(*) filter (where tindakan in ('buka','tab')), count(*) filter (where tindakan in ('muat_turun','keluar'))
    into v_tab, v_lain from public.activity_log where user_id = v_uid and masa > now() - interval '1 hour';

  -- Sandaran jika trigger auth.users tiada, dan pengesahan MFA admin.
  begin
    perform _log_masuk(v_uid);
    v_sesi := (auth.jwt()->>'session_id')::uuid;
    if v_aal = 'aal2' and v_sesi is not null
       and not exists (select 1 from public.activity_log where sesi = v_sesi and tindakan = 'mfa') then
      insert into public.activity_log (user_id, nama, peranan, tindakan, app, sasaran, ringkas, ip, peranti, sesi)
      select v_uid, p.full_name, p.role::text, 'mfa', 'portal', 'Log masuk', 'Kod MFA disahkan', m.ip, m.peranti, v_sesi
        from public.staff_profiles p
        left join public.activity_log m on m.sesi = v_sesi and m.tindakan = 'masuk'
       where p.id = v_uid
      on conflict (sesi, tindakan) where tindakan in ('masuk','mfa') do nothing;
    end if;
  exception when others then perform _log_gagal('catat_aktiviti sesi', sqlerrm);
  end;

  for e in select * from jsonb_array_elements(p_acara) loop
    continue when coalesce(e->>'t', '') not in ('buka','tab','muat_turun','keluar') or coalesce(e->>'s', '') = '';
    if e->>'t' in ('buka','tab') then v_tab := v_tab + 1; continue when v_tab > 600;
    else v_lain := v_lain + 1; continue when v_lain > 200; end if;
    v_lalu := case when jsonb_typeof(e->'lalu') = 'number' then (e->>'lalu')::numeric else 0 end;
    v_r := nullif(left(coalesce(e->>'r', ''), 200), '');
    -- Dibuka semasa tiada internet: masa rekod ialah masa server terima.
    if v_lalu >= 60 then v_r := concat_ws(' · ', v_r, 'luar talian, ' || least(round(v_lalu / 60), 99999) || ' minit sebelum direkod'); end if;
    perform _log_tulis(e->>'t', p_app, left(e->>'s', 80),
      case when e->>'p' = any(enum_range(null::public.island_code)::text[]) then e->>'p' end, v_r);
  end loop;

  -- Kemas rekod "lihat tab" lama sekali-sekala (tiada penjadual pada pelan percuma).
  if random() < 0.01 then
    delete from public.activity_log where tindakan in ('buka','tab') and masa < now() - interval '180 days';
  end if;
end;
$$;

-- ---------- Tutup semua fungsi dalaman ----------
revoke all on function public._log_label(jsonb) from public, anon, authenticated;
revoke all on function public._log_kunci(jsonb, text[]) from public, anon, authenticated;
revoke all on function public._log_butiran(jsonb, jsonb) from public, anon, authenticated;
revoke all on function public._log_pendek(jsonb) from public, anon, authenticated;
revoke all on function public._log_mfa() from public, anon, authenticated;
revoke all on function public._log_ringkas(jsonb) from public, anon, authenticated;
revoke all on function public._log_tulis(text, text, text, text, text, jsonb, uuid) from public, anon, authenticated;
revoke all on function public._log_gagal(text, text) from public, anon, authenticated;
revoke all on function public._log_data() from public, anon, authenticated;
revoke all on function public._log_reset_mfa() from public, anon, authenticated;
revoke all on function public._log_masuk(uuid) from public, anon, authenticated;
revoke all on function public._log_akaun() from public, anon, authenticated;
revoke all on function public.catat_aktiviti(text, jsonb) from public, anon;
grant execute on function public.catat_aktiviti(text, jsonb) to authenticated;
