#!/usr/bin/env node
// © 2026 GMRSHK. Hak cipta terpelihara. Lihat HAK-CIPTA.md.
// Bina DEMO Portal LPP: app sebenar (login, portal, Penyu) berjalan atas
// database tiruan dalam pelayar, diisi dari fail backup Portal. Untuk
// pembentangan: apa-apa yang ditekan dalam demo TIDAK sampai ke Supabase.
//
//   node alat/demo/bina-demo.mjs <backup-*.json> <folder-keluar>
//
// Privasi: hanya jadual Penyu dibawa masuk. Nama, emel, catatan staf, log
// masuk, audit dan Minyak TIDAK dimasukkan; pencipta rekod = "Staf Demo".
// Folder keluar mengandungi data sebenar (jumlah penyu/telur): JANGAN commit.
import { readFileSync, writeFileSync, mkdirSync, cpSync, rmSync, existsSync, readdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const [src, out] = process.argv.slice(2)
if (!src || !out) { console.error('Guna: node alat/demo/bina-demo.mjs <backup-*.json> <folder-keluar>'); process.exit(1) }

const b = JSON.parse(readFileSync(src, 'utf8'))
if (!b.meta || !b.data) throw new Error('Bukan fail backup Portal LPP')

const DEMO_USER = { id: 'u-demo', email: 'demo@portal-lpp.demo' }
const STAF = 'u-demo-staf'
const join_ = { staff_profiles: { full_name: 'Staf Demo', island: null } }
const clean = (rows = [], { who = true, note = true } = {}) => rows.map((r) => {
  const x = { ...r }
  if (who) { if ('created_by' in x) x.created_by = STAF; if ('updated_by' in x && x.updated_by) x.updated_by = STAF; Object.assign(x, join_) }
  if (note && 'catatan' in x) x.catatan = null
  return x
})
const tables = {
  staff_profiles: [
    { id: DEMO_USER.id, full_name: 'Pegawai Demo', role: 'admin', island: 'PTB', active: true, tukar_kata_laluan: false },
    { id: STAF, full_name: 'Staf Demo', role: 'staff', island: 'PTB', active: true, tukar_kata_laluan: false },
  ],
  daily_entries: clean(b.data.daily_entries),
  nest_records: clean(b.data.nest_records),
  monthly_summaries: clean(b.data.monthly_summaries, { who: false }),
  monthly_hatch: clean(b.data.monthly_hatch),
  monthly_targets: b.data.monthly_targets || [],
  targets: b.data.targets || [],
  app_settings: (b.data.app_settings || []).filter((r) => r.key === 'presentation').map((r) => ({ ...r, updated_by: null })),
  import_log: clean(b.data.import_log, { note: false }).map((r) => ({ ...r, file_name: r.file_name ? 'fail-import.xlsx' : r.file_name })),
}
const seed = { session: false, user: DEMO_USER, aal: 'aal2', tables, accounts: [{ ...DEMO_USER, mfa: true }] }
const ver = `${b.meta.created_at || ''}-${Date.now()}`

// 1) Salin laman (tanpa Minyak, ujian, alat, fail repo).
rmSync(out, { recursive: true, force: true })
mkdirSync(out, { recursive: true })
for (const f of ['index.html', 'login.html', 'portal.html', 'manifest.json']) cpSync(join(ROOT, f), join(out, f))
for (const d of ['shared', 'penyu']) cpSync(join(ROOT, d), join(out, d), { recursive: true })
mkdirSync(join(out, 'assets'))
// Templat Excel tidak dibawa: muat turun disekat dalam paparan artifact.
for (const f of ['logo.png', 'background.mp4', 'icon-192.png', 'icon-512.png', 'logo-gerak.mp4', 'logo-gerak.webm'])
  if (existsSync(join(ROOT, 'assets', f))) cpSync(join(ROOT, 'assets', f), join(out, 'assets', f))
// Peta 3D pulau (satelit + ketinggian) untuk Mod Pembentangan.
cpSync(join(ROOT, 'assets', 'peta'), join(out, 'assets', 'peta'), { recursive: true })
// Model pantai: artifact tidak menghidang .glb, jadi gabung ke satu JSON (base64) dan tukar pemuat.
{
  const dir = join(ROOT, 'assets', 'pantai'), keluar = join(out, 'assets', 'pantai')
  mkdirSync(keluar, { recursive: true })
  const bundel = {}
  for (const f of readdirSync(dir)) if (f.endsWith('.glb')) bundel[f.slice(0, -4)] = readFileSync(join(dir, f)).toString('base64')
  writeFileSync(join(keluar, 'model.json'), JSON.stringify(bundel))
  cpSync(join(dir, 'SUMBER.md'), join(keluar, 'SUMBER.md'))
  const pj = join(out, 'penyu', 'pantai3d.js'), asal = 'const BUNDEL = null'
  const kod = readFileSync(pj, 'utf8')
  if (!kod.includes(asal)) throw new Error('Tidak jumpa BUNDEL dalam pantai3d.js')
  writeFileSync(pj, kod.replace(asal, "const BUNDEL = 'model.json'"))
}

// 2) Portal demo: Minyak dibuang dari senarai app; versi ditanda demo.
const authPath = join(out, 'shared', 'auth.js')
let auth = readFileSync(authPath, 'utf8')
auth = auth.replace(/\n\s*\{ id: 'minyak'[\s\S]*?roles: \[[^\]]*\] \}/, '')
auth = auth.replace(/export const APP_VERSION = '([^']+)'/, "export const APP_VERSION = '$1-demo'")
if (/id: 'minyak'/.test(auth)) throw new Error('Gagal buang Minyak dari APPS')
// Demo tidak menghubungi Supabase: alamat projek sebenar tidak perlu ada.
auth = auth.replace(/export const SUPABASE_URL = '[^']+'/, "export const SUPABASE_URL = 'https://demo.invalid'")
auth = auth.replace(/const SUPABASE_ANON_KEY = '[^']+'/, "const SUPABASE_ANON_KEY = 'demo'")
if (!auth.includes('demo.invalid')) throw new Error('Gagal ganti SUPABASE_URL')
writeFileSync(authPath, auth)
// Penerangan ringkas untuk carian artifact.
{
  const p = join(out, 'index.html')
  const meta = '<meta name="claude:search" content="Demo portal pemuliharaan penyu dengan log masuk staf, dashboard telur dan pendaratan penyu bagi tiga pulau, mod pembentangan skrin penuh dan borang entri harian. Berjalan atas salinan data dalam pelayar, tanpa sambungan ke database sebenar." />'
  writeFileSync(p, readFileSync(p, 'utf8').replace(/(<title>[^<]*<\/title>)/, `$1\n${meta}`))
}
// Contoh nama dalam borang staf: guna nama yang jelas rekaan.
{
  const p = join(out, 'portal.html')
  writeFileSync(p, readFileSync(p, 'utf8').replace(/placeholder="cth [^"]*binti[^"]*"/, 'placeholder="cth Nama Penuh Staf"'))
}
// Tiada service worker dalam demo (cache lama boleh mengelirukan).
for (const f of ['index.html', 'login.html', 'portal.html', 'penyu/index.html']) {
  const p = join(out, f)
  writeFileSync(p, readFileSync(p, 'utf8').replace(/navigator\.serviceWorker\.register\([^)]*\)/g, 'Promise.resolve()'))
}

// Library: hanya Chart.js diperlukan untuk demo. Ia dimuat dari jsDelivr
// (fail npm rasmi, sama bait dengan vendor/ — disemak dengan SRI) kerana
// artifact hanya membenarkan CDN yang disenaraikan. Excel/PowerPoint/PDF
// tidak berfungsi dalam bingkai artifact (muat turun disekat), jadi
// library itu diganti dengan mesej mesra.
const CHART = '<script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.4/dist/chart.umd.js" integrity="sha384-G436+Z2nlA8+PNoeRvWdxKbvOf8E/y+lYxqht2iBwNHTQDV5CJr3+AGVj8fGZi5t" crossorigin="anonymous"></script>'
// Jika CDN disekat (cth rangkaian tempat pembentangan), app tetap berjalan tanpa carta.
const CHART_GANTI = "<script>if(!window.Chart){const C=function(){return{destroy(){},update(){},resize(){},getActiveElements(){return[]},data:{labels:[],datasets:[]},options:{}}};C.register=function(){};C.instances={};window.Chart=C}</script>"
const TIADA = "<script>window.__demoTiada=function(){throw new Error('tidak tersedia dalam demo')};window.PptxGenJS=window.__demoTiada</script>"
{
  const p = join(out, 'penyu', 'index.html')
  let h = readFileSync(p, 'utf8')
  for (const [a, b] of [
    ['<script src="../vendor/chartjs-4.4.4/chart.umd.js"></script>', CHART + CHART_GANTI],
    ['<script src="../vendor/sheetjs-0.20.3/xlsx.full.min.js"></script>', ''],
    ['<script src="../vendor/pptxgenjs-3.12.0/pptxgen.bundle.js"></script>', TIADA],
  ]) { if (!h.includes(a)) throw new Error('Tidak jumpa: ' + a); h = h.replace(a, b) }
  // three.js (latar 3D Mod Pembentangan): fail npm rasmi dari jsDelivr, disemak
  // dengan SRI melalui importmap. Jika CDN disekat, laut3d.js gagal dimuat dan
  // Mod Pembentangan kekal dengan latar 2D biasa.
  const T = 'https://cdn.jsdelivr.net/npm/three@0.187.0/build/'
  const peta = { imports: { three: T + 'three.module.js' }, integrity: {
    [T + 'three.module.js']: 'sha384-T/E3B9AvPtLn5PKD7aTSFqizQcA4kHDfU0lub7u0fvM4w9BMGcSb3yI7r5LqMAMn',
    [T + 'three.core.js']: 'sha384-drH6BueSlcvoXCwAqWkNJvXwu2Ax3mnGOmZnIXaomedIw+uXSP9Bf/XIUINgLUW+',
  } }
  if (!/<head>/.test(h)) throw new Error('Tidak jumpa <head> dalam penyu/index.html')
  h = h.replace('<head>', `<head>\n<script type="importmap">${JSON.stringify(peta)}</script>`)
  writeFileSync(p, h)
  const l3 = join(out, 'penyu', 'laut3d.js')
  const asal = "'../vendor/three-0.187.0/three.module.min.js'"
  let j = readFileSync(l3, 'utf8')
  if (!j.includes(asal)) throw new Error('Tidak jumpa import three dalam laut3d.js')
  writeFileSync(l3, j.replace(asal, "'three'"))
}
// 3) Ganti supabase-js dengan database tiruan + data.
const fake = readFileSync(join(ROOT, 'tests', 'fixtures', 'fake-supabase.mjs'), 'utf8')
  .replace('export function createClient(', 'function fakeCreateClient(')
const extra = readFileSync(join(ROOT, 'alat', 'demo', 'demo-tambahan.mjs'), 'utf8')
const head = `// DEMO Portal LPP: database tiruan dalam pelayar (alat/demo/bina-demo.mjs).
const DEMO_VER = ${JSON.stringify(ver)}
try {
  if (localStorage.__demoVer !== DEMO_VER) {
    localStorage.clear()
    localStorage.__fake = JSON.stringify(${JSON.stringify(seed)})
    localStorage.__demoVer = DEMO_VER
  }
} catch {}
`
const vendorDir = readFileSync(join(ROOT, 'shared', 'auth.js'), 'utf8').match(/vendor\/(supabase-js-[^/]+)\//)[1]
mkdirSync(join(out, 'vendor', vendorDir), { recursive: true })
writeFileSync(join(out, 'vendor', vendorDir, 'supabase-js.min.mjs'), head + fake + '\n' + extra)

const n = (t) => tables[t].length
console.log(`Demo dibina di ${out}: ${n('daily_entries')} entri harian, ${n('monthly_summaries')} ringkasan bulanan, ${n('monthly_hatch')} menetas bulanan, ${n('targets')} sasaran.`)
