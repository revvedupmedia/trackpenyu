// © 2026 GMRSHK. Hak cipta terpelihara. Lihat HAK-CIPTA.md.
// Admin → Sejarah Log: jadual siapa buat apa, bila, dari peranti mana.
// Data dari activity_log (migration-sejarah-log.sql). Hanya admin dengan kod
// MFA boleh membacanya (RLS); skrin ini cuma memaparkan.
// CSS sendiri di sini: kelas Tailwind hanya dibina dari penyu/index.html.

const SETIAP = 50   // baris setiap kali muat

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

export const TINDAKAN = {
  masuk: ['Log masuk', 'biru'], mfa: ['Kod MFA', 'biru'], keluar: ['Log keluar', 'kelabu'], akaun: ['Akaun', 'ungu'],
  buka: ['Buka app', 'kelabu'], tab: ['Lihat', 'kelabu'], muat_turun: ['Muat turun', 'ungu'],
  tambah: ['Tambah', 'hijau'], ubah: ['Ubah', 'kuning'], padam: ['Padam', 'merah'],
}
const TAPIS = [
  ['semua', 'Semua', null],
  ['masuk', 'Log masuk & akaun', ['masuk', 'mfa', 'keluar', 'akaun']],
  ['tab', 'Lihat tab', ['buka', 'tab']],
  ['tambah', 'Tambah', ['tambah']],
  ['ubah', 'Ubah', ['ubah']],
  ['padam', 'Padam', ['padam']],
  ['muat', 'Muat turun', ['muat_turun']],
]
const JADUAL = {
  daily_entries: 'Entri Harian', nest_records: 'Entri Individu', monthly_hatch: 'Menetas Bulanan',
  monthly_summaries: 'Rekod Bulanan Lama', targets: 'Sasaran Tahunan', monthly_targets: 'Sasaran Bulanan',
  app_settings: 'Tetapan App', notification_rules: 'Tetapan Peringatan', import_log: 'Import Excel',
  minyak_entries: 'Entri Minyak', minyak_settings: 'Tetapan Minyak', staff_profiles: 'Akaun Staf',
}
const APP = { penyu: 'Penyu Tracker', minyak: 'Minyak Tracker', portal: 'Portal' }
const PERANAN = { admin: 'Admin', kerani: 'Kerani', staff: 'Staf', lihat: 'Lihat Sahaja' }
const MEDAN = {
  id: 'ID rekod', island: 'Pulau', tarikh: 'Tarikh', tarikh_dijumpai: 'Tarikh dijumpai', tarikh_menetas: 'Tarikh menetas', entry_date: 'Tarikh',
  ram: 'RAM', year: 'Tahun', month: 'Bulan', species: 'Spesies', bertag: 'Bertag', status: 'Status', catatan: 'Catatan', notes: 'Nota',
  bilangan_penyu: 'Bilangan penyu', bilangan_penyu_bertag: 'Penyu bertag', bilangan_penyu_takbertag: 'Penyu tidak bertag',
  jumlah_telur: 'Jumlah telur', jumlah_telur_diram: 'Telur diram', jumlah_telur_diram_bertag: 'Telur diram (bertag)', jumlah_telur_diram_takbertag: 'Telur diram (tidak bertag)',
  telur_menetas: 'Telur menetas', telur_menetas_bertag: 'Menetas (bertag)', telur_menetas_takbertag: 'Menetas (tidak bertag)', menetas_bertag: 'Menetas (bertag)', menetas_takbertag: 'Menetas (tidak bertag)',
  telur_buruk: 'Telur buruk', telur_buruk_bertag: 'Buruk (bertag)', telur_buruk_takbertag: 'Buruk (tidak bertag)', buruk_bertag: 'Buruk (bertag)', buruk_takbertag: 'Buruk (tidak bertag)',
  telur_dikutip: 'Telur dikutip', jumlah_telur_dikeluarkan: 'Telur dikeluarkan', jumlah_dikeluarkan: 'Telur dikeluarkan', target_value: 'Sasaran',
  full_name: 'Nama', role: 'Peranan', active: 'Aktif', tukar_kata_laluan: 'Wajib tukar kata laluan', created_by: 'Dimasukkan oleh', user_id: 'Dimasukkan oleh',
  import_batch: 'Kumpulan import', batch: 'Kumpulan import', file_name: 'Nama fail', inserted: 'Rekod baharu', updated: 'Rekod dikemas kini', deleted: 'Rekod dipadam', undone_at: 'Dibuang pada',
  fuel_type: 'Jenis minyak', amount: 'Jumlah (RM)', odometer_start: 'Odometer mula', odometer_end: 'Odometer tamat', distance_km: 'Jarak (km)', liters: 'Liter', litres: 'Liter', station: 'Stesen',
  needs_claim: 'Perlu claim', claim_status: 'Status claim', receipt_path: 'Fail resit', receipt_ref: 'No. rujukan resit', user_email: 'Emel', deleted_at: 'Dipadam pada', deleted_by: 'Dipadam oleh', dup_ok: 'Disahkan bukan pendua',
  key: 'Tetapan', value: 'Nilai', created_at: 'Masa dicipta', updated_by: 'Diubah oleh',
  claimed_at: 'Tarikh claim', claimed_by: 'Ditanda claim oleh', receipt_hash: 'Cap jari resit (dikira oleh app)', receipt_url: 'Pautan resit lama',
}
// Medan teknikal: disorok bagi tambah/padam, tetapi SENTIASA dipaparkan bila diubah.
const SEMBUNYI = new Set(['receipt_hash', 'import_batch', 'batch', 'receipt_url'])
const LAJUR = 'id, masa, user_id, nama, peranan, tindakan, app, sasaran, pulau, ringkas, bil, butiran, ip, peranti'

// "Chrome · Android" daripada user agent penuh (penuh dipaparkan pada title).
export function namaPeranti(ua) {
  if (!ua) return ''
  const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Macintosh/.test(ua) ? 'Mac' : /CrOS/.test(ua) ? 'Chromebook' : /Linux/.test(ua) ? 'Linux' : ''
  const br = /Edg\w*\//.test(ua) ? 'Edge' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /OPR\//.test(ua) ? 'Opera' : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : ''
  return [br, os].filter(Boolean).join(' · ') || ua.slice(0, 30)
}

// Tetapan disimpan sebagai objek bertingkat: ratakan supaya hanya bahagian yang berubah dipaparkan.
function ratakan(o, sorok, awal = '', keluar = {}) {
  for (const [k, v] of Object.entries(o || {})) {
    const nama = awal ? `${awal} › ${k}` : (MEDAN[k] || k)
    if (sorok && SEMBUNYI.has(k) && !awal) continue
    if (v && typeof v === 'object' && !Array.isArray(v)) ratakan(v, sorok, nama, keluar)
    else keluar[nama] = { k, v }
  }
  return keluar
}

export function perubahan(b, staf = new Map()) {
  const sorok = !(b?.sebelum && b?.selepas)
  const s = ratakan(b?.sebelum, sorok), n = ratakan(b?.selepas, sorok)
  const nilai = (x) => {
    if (!x || x.v === null || x.v === undefined || x.v === '') return '—'
    const { k, v } = x
    if (v === true) return 'Ya'
    if (v === false) return 'Tidak'
    if (['created_by', 'updated_by', 'user_id', 'deleted_by', 'claimed_by'].includes(k)) return staf.get(v) || 'Akaun lain'
    if (k === 'role') return PERANAN[v] || v
    if (k === 'claim_status') return { pending: 'Belum claim', claimed: 'Dah claim', not_applicable: 'Tidak berkaitan' }[v] || v
    if (k === 'fuel_type') return { diesel: 'Diesel', ron95: 'RON95' }[v] || v
    if (typeof v === 'object') return JSON.stringify(v)
    if (/^\d{4}-\d\d-\d\d$/.test(v)) return v.split('-').reverse().join('/')
    if (/^\d{4}-\d\d-\d\dT/.test(v)) return new Date(v).toLocaleString('ms-MY')
    return String(v)
  }
  return [...new Set([...Object.keys(s), ...Object.keys(n)])]
    .map((medan) => ({ medan, sebelum: nilai(s[medan]), selepas: nilai(n[medan]) }))
    .filter((r) => r.sebelum !== r.selepas)
}

const CSS = `
.slog { --g: rgba(255,255,255,.12); --g2: rgba(255,255,255,.05); }
html.light .slog { --g: rgba(10,31,43,.14); --g2: rgba(10,31,43,.04); }
.slog { --w: min(1240px, calc(100vw - 32px)); width: var(--w); margin-left: calc(50% - var(--w) / 2); }
.slog h2 { font-size: 1.125rem; margin-bottom: .25rem; }
.slog-nota { font-size: .82rem; opacity: .75; margin-bottom: .9rem; max-width: 75ch; }
.slog-jenis { display: flex; flex-wrap: wrap; gap: .4rem; margin-bottom: .75rem; }
.slog-jenis button { padding: .45rem .8rem; border-radius: 999px; border: 1px solid var(--g); font-size: .8rem; font-weight: 600; }
.slog-jenis button[aria-pressed=true] { background: #1F6F78; border-color: #2E9099; color: #F7F2E7; }
.slog-tapis { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: .6rem; margin-bottom: .9rem; }
.slog-tapis label { font-size: .72rem; opacity: .85; display: block; }
.slog-tapis input, .slog-tapis select { padding: .55rem .7rem; font-size: .85rem; margin-top: .2rem; }
.slog-jadual { overflow-x: auto; border: 1px solid var(--g); border-radius: .9rem; }
.slog table { width: 100%; border-collapse: collapse; font-size: .82rem; text-align: left; }
.slog-utama { min-width: 860px; }
.slog th { font-size: .7rem; letter-spacing: .04em; opacity: .7; font-weight: 700; padding: .6rem .7rem; white-space: nowrap; border-bottom: 1px solid var(--g); }
.slog td { padding: .55rem .7rem; vertical-align: top; border-bottom: 1px solid var(--g2); overflow-wrap: anywhere; }
.slog-utama > tbody > tr.buka-boleh { cursor: pointer; }
.slog-utama > tbody > tr.buka-boleh:hover { background: var(--g2); }
.slog .masa { white-space: nowrap; font-variant-numeric: tabular-nums; }
.slog .kecil { font-size: .72rem; opacity: .68; }
.slog .tanda { display: inline-block; white-space: nowrap; padding: .15rem .55rem; border-radius: 999px; font-size: .72rem; font-weight: 700; border: 1px solid; }
.slog .biru { color: #7CC7F5; background: rgba(56,152,214,.16); } .slog .hijau { color: #6EE7B7; background: rgba(16,185,129,.16); }
.slog .kuning { color: #F4C35A; background: rgba(232,160,32,.16); } .slog .merah { color: #FF9C8C; background: rgba(225,96,76,.18); }
.slog .ungu { color: #C9B5FF; background: rgba(139,108,240,.18); } .slog .kelabu { color: inherit; background: var(--g2); border-color: var(--g); }
html.light .slog .biru { color: #14577F; } html.light .slog .hijau { color: #0B6B4C; } html.light .slog .kuning { color: #7A4B00; }
html.light .slog .merah { color: #A3301D; } html.light .slog .ungu { color: #553099; }
.slog-togol { font-size: .75rem; font-weight: 700; text-decoration: underline; text-underline-offset: 2px; white-space: nowrap; padding: .2rem 0; }
.slog-butiran > td { background: var(--g2); }
.slog-butiran .rekod { font-weight: 700; margin: .5rem 0 .2rem; }
.slog-butiran table { width: auto; min-width: min(560px, 100%); margin-bottom: .5rem; }
.slog-butiran table td, .slog-butiran table th { padding: .3rem .7rem .3rem 0; }
.slog del { text-decoration: none; opacity: .75; } .slog ins { text-decoration: none; font-weight: 700; }
.slog-kaki { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .6rem; margin-top: .8rem; font-size: .8rem; }
.slog-kosong { padding: 1.6rem 1rem; text-align: center; font-size: .88rem; }
@media (max-width: 700px) {
  .slog-utama { min-width: 0; } .slog-utama > thead { display: none; }
  .slog-utama, .slog-utama > tbody { display: block; }
  .slog-utama > tbody > tr { display: grid; grid-template-columns: 1fr auto; gap: .1rem .6rem; padding: .7rem .8rem; border-bottom: 1px solid var(--g); }
  .slog-utama > tbody > tr > td { padding: 0; border: 0; }
  .slog-utama > tbody > tr > td.lebar { grid-column: 1 / -1; }
  .slog-utama > tbody > tr.slog-butiran { display: block; background: var(--g2); } .slog-butiran > td { display: block; background: none; }
}`

export function paparSejarahLog(supabase, { toast = () => {} } = {}) {
  if (!document.getElementById('slog-css')) {
    const st = document.createElement('style'); st.id = 'slog-css'; st.textContent = CSS; document.head.appendChild(st)
  }
  const el = document.createElement('div')
  el.className = 'slog frosted p-5'
  el.innerHTML = `
    <h2 class="font-display">Sejarah Log</h2>
    <p class="slog-nota">Siapa log masuk, tab apa yang dilihat, dan data apa yang ditambah, diubah atau dipadam. Tekan satu baris untuk lihat nilai sebelum dan selepas. Log ini tidak boleh diubah atau dipadam dari app.</p>
    <div class="slog-jenis" role="group" aria-label="Jenis tindakan">${TAPIS.map(([k, n]) => `<button type="button" data-k="${k}" aria-pressed="${k === 'semua'}">${esc(n)}</button>`).join('')}</div>
    <div class="slog-tapis">
      <label>Staf<select data-f="staf"><option value="">Semua staf</option><option value="sistem">Sistem (terus di Supabase)</option></select></label>
      <label>Dari tarikh<input type="date" max="9999-12-31" data-f="dari"></label>
      <label>Hingga tarikh<input type="date" max="9999-12-31" data-f="hingga"></label>
      <label>Cari tarikh / nama rekod<input type="search" data-f="cari" placeholder="cth: 02/10/2026" maxlength="80"></label>
    </div>
    <div class="slog-jadual"><table class="slog-utama">
      <thead><tr><th>Masa</th><th>Staf</th><th>Tindakan</th><th>Perkara</th><th>Butiran</th><th>Peranti &amp; IP</th></tr></thead>
      <tbody></tbody></table><div class="slog-kosong" role="status">Memuatkan log…</div></div>
    <div class="slog-kaki"><span data-kira></span><span><button type="button" class="btn btn-ghost btn-sm" data-segar>Muat semula</button> <button type="button" class="btn btn-ghost btn-sm" data-lagi hidden>Lihat 50 lagi</button></span></div>`
  const q = (s) => el.querySelector(s)
  const tbody = q('tbody'), status = q('.slog-kosong'), lagi = q('[data-lagi]')
  const staf = new Map()
  let jenis = 'semua', terakhir = null, bilangan = 0, giliran = 0

  const satuItem = (b) => {
    const p = perubahan(b, staf)
    if (!p.length) return ''
    const dua = b.sebelum && b.selepas
    const satu = b.sebelum ? 'sebelum' : 'selepas'
    return `<table><thead><tr><th>Medan</th>${dua ? '<th>Sebelum</th><th>Selepas</th>' : `<th>${b.sebelum ? 'Data yang dipadam' : 'Data'}</th>`}</tr></thead><tbody>${p.map((r) =>
      `<tr><td>${esc(r.medan)}</td>${dua ? `<td><del>${esc(r.sebelum)}</del></td><td><ins>${esc(r.selepas)}</ins></td>` : `<td>${esc(r[satu])}</td>`}</tr>`).join('')}</tbody></table>`
  }
  const satuBaris = (b) => perubahan(b, staf).filter((r) => r.medan !== MEDAN.id)
    .map((r) => `${esc(r.medan)}: ${b.sebelum && b.selepas ? `<del>${esc(r.sebelum)}</del> → <ins>${esc(r.selepas)}</ins>` : esc(b.sebelum ? r.sebelum : r.selepas)}`).join(', ')

  async function bukaButiran(tr, r, togol) {
    if (tr.nextElementSibling?.classList.contains('slog-butiran')) {
      tr.nextElementSibling.remove(); togol.textContent = 'Lihat butiran'; togol.setAttribute('aria-expanded', 'false'); return
    }
    const baris = document.createElement('tr')
    baris.className = 'slog-butiran'
    baris.innerHTML = '<td colspan="6">Memuatkan…</td>'
    tr.after(baris); togol.textContent = 'Tutup'; togol.setAttribute('aria-expanded', 'true')
    let semua = r.butiran || [], nota = ''
    if (r.bil > semua.length) {
      const { data, error } = await supabase.from('activity_log').select('penuh').eq('id', r.id).maybeSingle()
      if (error) nota = `<div>Gagal memuatkan semua ${esc(r.bil)} rekod: ${esc(error.message)}</div>`
      else if (data?.penuh) semua = data.penuh
    }
    const milik = (b) => b.milik && b.milik !== r.user_id ? ` <span class="kecil">(rekod milik ${esc(staf.get(b.milik) || 'akaun lain')})</span>` : ''
    baris.firstElementChild.innerHTML = nota + (semua.length > 3
      ? `<table><thead><tr><th>Rekod (${semua.length})</th><th>Nilai</th></tr></thead><tbody>${semua.map((b) => `<tr><td>${esc(b.rekod || '-')}${milik(b)}</td><td>${satuBaris(b)}</td></tr>`).join('')}</tbody></table>`
      : semua.map((b) => `<div class="rekod">${esc(b.rekod || 'Rekod')}${milik(b)}</div>${satuItem(b)}`).join(''))
  }

  function tambahBaris(r) {
    const [nama, warna] = TINDAKAN[r.tindakan] || [r.tindakan, 'kelabu']
    const masa = new Date(r.masa)
    const ada = !!r.butiran?.length
    const ringkasUbah = r.tindakan === 'ubah' && r.bil === 1 && ada ? perubahan(r.butiran[0], staf) : []
    const tr = document.createElement('tr')
    if (ada) tr.className = 'buka-boleh'
    tr.innerHTML = `
      <td class="masa">${esc(masa.toLocaleDateString('ms-MY', { day: '2-digit', month: 'short', year: 'numeric' }))}<br><span class="kecil">${esc(masa.toLocaleTimeString('ms-MY', { hour: '2-digit', minute: '2-digit', second: '2-digit' }))}</span></td>
      <td><b>${esc(r.nama)}</b><br><span class="kecil">${esc(PERANAN[r.peranan] || r.peranan || '')}</span></td>
      <td><span class="tanda ${warna}">${esc(nama)}</span></td>
      <td class="lebar">${esc(JADUAL[r.sasaran] || r.sasaran || '-')}${r.pulau ? ` <b>${esc(r.pulau)}</b>` : ''}<br><span class="kecil">${esc(APP[r.app] || r.app || '')}</span></td>
      <td class="lebar">${esc(r.ringkas || '')}${ringkasUbah.length && ringkasUbah.length <= 2 ? `<div>${satuBaris(r.butiran[0])}</div>` : ''}${ada ? '<div><button type="button" class="slog-togol" aria-expanded="false">Lihat butiran</button></div>' : ''}</td>
      <td class="lebar" title="${esc(r.peranti || '')}">${esc(namaPeranti(r.peranti))}<br><span class="kecil">${esc(r.ip || '')}</span></td>`
    if (ada) tr.onclick = () => { if (!String(getSelection?.() || '')) bukaButiran(tr, r, tr.querySelector('.slog-togol')) }
    tbody.appendChild(tr)
  }

  async function muat(semula) {
    const g = ++giliran
    lagi.disabled = true
    if (semula) { terakhir = null; bilangan = 0; status.hidden = false; status.textContent = 'Memuatkan log…'; tbody.innerHTML = ''; lagi.hidden = true; q('[data-kira]').textContent = '' }
    let s = supabase.from('activity_log').select(LAJUR)
    const f = Object.fromEntries([...el.querySelectorAll('[data-f]')].map((i) => [i.dataset.f, i.value.trim()]))
    if ([f.dari, f.hingga].some((t) => t && !/^[12]\d{3}-\d\d-\d\d$/.test(t))) { status.hidden = false; status.textContent = 'Tarikh tidak sah. Semak tahun yang ditaip.'; return }
    const kinds = TAPIS.find(([k]) => k === jenis)[2]
    if (kinds) s = s.in('tindakan', kinds)
    if (f.staf === 'sistem') s = s.is('user_id', null)
    else if (f.staf) s = s.eq('user_id', f.staf)
    // Tarikh ikut waktu peranti admin (Malaysia), bukan UTC.
    if (f.dari) s = s.gte('masa', new Date(f.dari + 'T00:00:00').toISOString())
    if (f.hingga) { const d = new Date(f.hingga + 'T00:00:00'); d.setDate(d.getDate() + 1); s = s.lt('masa', d.toISOString()) }
    if (f.cari) s = s.ilike('cari', '%' + f.cari.replace(/[\\%_*]/g, (c) => c === '*' ? '_' : '\\' + c) + '%')
    if (terakhir) s = s.lt('id', terakhir)
    const { data, error } = await s.order('id', { ascending: false }).limit(SETIAP + 1)
    if (g !== giliran) return   // tapisan sudah ditukar semasa menunggu
    lagi.disabled = false
    if (error) {
      status.hidden = false
      status.textContent = /activity_log|PGRST205|42P01/.test((error.message || '') + (error.code || ''))
        ? 'Sejarah Log belum dipasang dalam database: run migration-sejarah-log.sql di Supabase SQL Editor.' : 'Gagal memuatkan log: ' + error.message
      return
    }
    const ada = data.slice(0, SETIAP)
    ada.forEach(tambahBaris)
    bilangan += ada.length
    if (ada.length) terakhir = ada[ada.length - 1].id
    lagi.hidden = data.length <= SETIAP
    status.hidden = bilangan > 0
    if (!bilangan) status.textContent = 'Tiada log yang sepadan dengan tapisan ini.'
    q('[data-kira]').textContent = bilangan ? `${bilangan} rekod dipaparkan${lagi.hidden ? ' (semua)' : ', terbaru dahulu'}` : ''
  }

  el.querySelectorAll('.slog-jenis button').forEach((b) => b.onclick = () => {
    jenis = b.dataset.k
    el.querySelectorAll('.slog-jenis button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)))
    muat(true)
  })
  let tunggu
  el.querySelectorAll('[data-f]').forEach((i) => {
    if (i.type === 'search') i.oninput = () => { clearTimeout(tunggu); tunggu = setTimeout(() => muat(true), 350) }
    else i.onchange = () => muat(true)
  })
  lagi.onclick = () => muat(false)
  q('[data-segar]').onclick = () => muat(true)

  el.mula = async () => {
    const { data } = await supabase.from('staff_profiles').select('id, full_name').order('full_name')
    const pilih = q('[data-f=staf]')
    for (const p of data || []) {
      if (staf.has(p.id)) continue
      staf.set(p.id, p.full_name)
      const o = document.createElement('option'); o.value = p.id; o.textContent = p.full_name; pilih.appendChild(o)
    }
    await muat(true)
  }
  return el
}
