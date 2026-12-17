#!/usr/bin/env node
// Bina SATU fail HTML: Mod Pembentangan Penyu sahaja, berjalan tanpa internet
// dan tanpa log masuk (cth untuk juruteknik menyediakan slaid PowerPoint, atau
// sandaran jika rangkaian tempat pembentangan lemah).
//
//   node alat/demo/bina-satu-fail.mjs <backup-*.json> <keluar.html>
//
// Asas: binaan demo (alat/demo/bina-demo.mjs) — app sebenar atas database tiruan
// dalam pelayar, angka dikira sama seperti fungsi database (penyu_month_stats).
// Semua library (vendor/), modul, gambar, model 3D, video logo dan fon
// dimasukkan ke dalam fail (data: URL). Perlu: Node + npx (esbuild, versi tetap).
// Fail keluar mengandungi data sebenar (jumlah penyu/telur): JANGAN commit.
import { readFileSync, writeFileSync, mkdtempSync, rmSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { tmpdir } from 'node:os'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const [src, keluar] = process.argv.slice(2)
if (!src || !keluar) { console.error('Guna: node alat/demo/bina-satu-fail.mjs <backup-*.json> <keluar.html>'); process.exit(1) }
const ESBUILD = 'esbuild@0.25.12'

const meta = JSON.parse(readFileSync(src, 'utf8')).meta || {}
const BULAN = ['Januari', 'Februari', 'Mac', 'April', 'Mei', 'Jun', 'Julai', 'Ogos', 'September', 'Oktober', 'November', 'Disember']
const tarikhData = (() => {
  const d = new Date(meta.created_at || Date.now())
  const my = new Date(d.getTime() + 8 * 3600e3) // waktu Malaysia
  return `${my.getUTCDate()} ${BULAN[my.getUTCMonth()]} ${my.getUTCFullYear()}`
})()

// 1) Binaan demo ke folder sementara.
const T = mkdtempSync(join(tmpdir(), 'satu-fail-'))
try {
  execFileSync(process.execPath, [join(ROOT, 'alat', 'demo', 'bina-demo.mjs'), src, T], { stdio: 'inherit' })
  const baca = (p) => readFileSync(join(T, p), 'utf8')
  const tulis = (p, s) => writeFileSync(join(T, p), s)
  const ganti = (s, a, b, label) => { if (!s.includes(a)) throw new Error('Tidak jumpa: ' + (label || a.slice(0, 80))); return s.split(a).join(b) }
  const dataUrl = (p, jenis) => `data:${jenis};base64,${readFileSync(p).toString('base64')}`

  // 2) Database tiruan: terus "log masuk" (tiada halaman log masuk dalam fail tunggal).
  const vdir = baca('shared/auth.js').match(/vendor\/(supabase-js-[^/]+)\//)[1]
  const fakeP = `vendor/${vdir}/supabase-js.min.mjs`
  tulis(fakeP, ganti(baca(fakeP), '{"session":false,', '{"session":true,', 'seed session'))
  // Tiada log keluar automatik: fail ini tiada halaman log masuk untuk kembali.
  tulis('shared/auth.js', ganti(baca('shared/auth.js'), '  startIdleWatch()\n  return { user, profile }', '  return { user, profile }', 'startIdleWatch'))
  // Aset dimuat dari window.__ASET (data: URL) dan bukan dari folder assets/.
  tulis('penyu/peta3d.js', ganti(baca('penyu/peta3d.js'), "const fail = (n) => new URL('../assets/peta/' + n, asas).href",
    "const fail = (n) => window.__ASET?.['peta/' + n] || new URL('../assets/peta/' + n, asas).href"))
  tulis('penyu/pantai3d.js', ganti(baca('penyu/pantai3d.js'), "const fail = (n) => new URL('../assets/pantai/' + n, asas).href",
    "const fail = (n) => window.__ASET?.['pantai/' + n] || new URL('../assets/pantai/' + n, asas).href"))

  // 3) Skrip modul halaman Penyu → satu bundel (esbuild; import dinamik digabung).
  let h = baca('penyu/index.html')
  const buka = '<script type="module">', i0 = h.lastIndexOf(buka), i1 = h.indexOf('</script>', i0)
  let entry = h.slice(i0 + buka.length, i1)
  entry = ganti(entry, "render(location.hash.slice(1) || 'splash') // 'splash' => pulau / entri", 'pelancar()', 'render init')
  entry += `
// ---------- Fail tunggal: pelancar Mod Pembentangan (tiada menu app lain) ----------
function pelancar(bukaTerus = true) {
  document.getElementById('navbar')?.classList.add('hidden')
  const app = document.getElementById('app')
  const thn = new Date().getFullYear()
  const tahun = Array.from({ length: thn - 1990 + 1 }, (_, i) => thn - i)
  app.innerHTML = \`
    <div style="text-align:center; padding-top:7vh">
      <img src="../assets/logo.png" alt="Logo Lembaga Pengurusan Penyu" style="width:96px; height:96px; border-radius:24px; margin:0 auto 18px; background:#fff; object-fit:contain" />
      <div style="font-size:12px; font-weight:600; letter-spacing:.2em; text-transform:uppercase; opacity:.7">Lembaga Pengurusan Penyu</div>
      <h1 class="font-display" style="font-size:2rem; margin:.4rem 0 .3rem">Mod Pembentangan</h1>
      <p style="font-size:.9rem; opacity:.7; margin:0 0 1.6rem">Fail luar talian · data setakat ${tarikhData}</p>
      <button id="spBuka" class="btn btn-primary w-full" style="padding:.95rem; font-size:1rem">Buka Mod Pembentangan</button>
      <div class="glass" style="margin-top:1.2rem; padding:1rem; border-radius:16px; text-align:left">
        <div style="font-weight:700; margin-bottom:.2rem">Muat turun PowerPoint</div>
        <p style="font-size:.8rem; opacity:.7; margin:0 0 .7rem">Slaid sama seperti Mod Pembentangan (tanpa animasi), angka yang sama. Fail .pptx boleh dibuka di PowerPoint atau Google Slides.</p>
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:.5rem; margin-bottom:.6rem">
          <label style="font-size:.75rem; opacity:.8">Pulau<select id="spPulau">\${['PTB', 'PTK', 'PSB', 'ALL'].map(c => \`<option value="\${c}">\${c === 'ALL' ? 'Ketiga-tiga pulau' : c}</option>\`).join('')}</select></label>
          <label style="font-size:.75rem; opacity:.8">Tahun<select id="spTahun">\${tahun.map(y => \`<option value="\${y}" \${y === thn ? 'selected' : ''}>\${y}</option>\`).join('')}</select></label>
        </div>
        <button id="spPptx" class="btn btn-ghost w-full" style="font-size:.9rem">Jana &amp; Muat Turun</button>
      </div>
      <p style="font-size:.75rem; opacity:.6; margin-top:1.4rem; line-height:1.6">Kekunci dalam Mod Pembentangan: → / Enter seterusnya · ← kembali · F skrin penuh · 3 hidup/mati 3D · Esc keluar</p>
    </div>\`
  app.querySelector('#spBuka').onclick = () => openPresentation()
  app.querySelector('#spPptx').onclick = async (e) => {
    const btn = e.currentTarget
    btn.disabled = true; btn.textContent = 'Menjana slaid...'
    try { const f = await generatePresDeck(app.querySelector('#spPulau').value, Number(app.querySelector('#spTahun').value)); toast(f + ' dimuat turun', 'success') }
    catch (err) { toast('Gagal jana PowerPoint: ' + err.message, 'error') }
    btn.disabled = false; btn.textContent = 'Jana & Muat Turun'
  }
  if (bukaTerus) openPresentation()
}
`
  tulis('penyu/__masuk.js', entry)
  const bundel = join(T, 'penyu', '__bundel.js')
  execFileSync('npx', ['--yes', ESBUILD, join(T, 'penyu', '__masuk.js'), '--bundle', '--format=esm', '--minify', '--legal-comments=inline',
    `--alias:three=${join(ROOT, 'vendor', 'three-0.187.0', 'three.module.min.js')}`, `--outfile=${bundel}`, '--log-level=warning'], { stdio: 'inherit' })
  let js = readFileSync(bundel, 'utf8')

  // 4) Aset → data: URL.
  const A = join(ROOT, 'assets')
  const LOGO = dataUrl(join(A, 'logo.png'), 'image/png')
  js = js.split('../assets/logo.png').join(LOGO)
  js = js.split('<source src="../assets/logo-gerak.webm" type="video/webm" />').join('')
  js = ganti(js, '../assets/logo-gerak.mp4', dataUrl(join(A, 'logo-gerak.mp4'), 'video/mp4'), 'logo-gerak.mp4')
  js = js.split('../assets/background.mp4').join('')
  const aset = {}
  for (const f of ['satelit.jpg', 'satelit-kecil.jpg', 'tt-satelit.jpg', 'st-satelit.jpg']) aset['peta/' + f] = dataUrl(join(A, 'peta', f), 'image/jpeg')
  for (const f of ['tinggi.png', 'tt-tinggi.png', 'st-tinggi.png']) aset['peta/' + f] = dataUrl(join(A, 'peta', f), 'image/png')
  aset['pantai/model.json'] = dataUrl(join(T, 'assets', 'pantai', 'model.json'), 'application/json')

  // 5) Fon (Google Fonts, subset latin) → data: URL; jika tiada internet, fon sistem digunakan.
  let fon = ''
  try {
    const cssUrl = h.match(/<link href="(https:\/\/fonts\.googleapis\.com\/css2[^"]+)"/)[1].replace(/&amp;/g, '&')
    const css = execFileSync('curl', ['-sf', '-A', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36', cssUrl]).toString()
    for (const blok of css.split('/* ').slice(1)) {
      if (!blok.startsWith('latin */')) continue
      const url = blok.match(/url\((https:[^)]+\.woff2)\)/)?.[1]
      if (!url) continue
      const b64 = execFileSync('curl', ['-sf', url]).toString('base64')
      fon += blok.slice('latin */'.length).replace(url, 'data:font/woff2;base64,' + b64)
    }
  } catch { console.warn('Amaran: fon tidak dapat dimuat turun; fail guna fon sistem.') }

  // 6) Halaman: CSS, skrip & library dalam fail.
  const sel = (s) => s.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--')
  const inlineJs = (p) => `<script>${sel(readFileSync(p, 'utf8'))}</script>`
  h = h.replace(/<script type="importmap">[\s\S]*?<\/script>\n?/, '')
  h = h.replace(/<script src="https:\/\/cdn\.jsdelivr\.net\/npm\/chart\.js[^"]*"[^>]*><\/script>/, () => inlineJs(join(ROOT, 'vendor', 'chartjs-4.4.4', 'chart.umd.js')))
  h = ganti(h, "<script>window.__demoTiada=function(){throw new Error('tidak tersedia dalam demo')};window.PptxGenJS=window.__demoTiada</script>",
    inlineJs(join(ROOT, 'vendor', 'pptxgenjs-3.12.0', 'pptxgen.bundle.js')), 'PptxGenJS')
  h = h.replace(/<link rel="(manifest|icon|apple-touch-icon|preconnect)"[^>]*>\n?/g, '')
  if (fon) h = h.replace(/<link href="https:\/\/fonts\.googleapis\.com\/css2[^"]+" rel="stylesheet" \/>/, () => `<style>${fon}</style>`)
  h = ganti(h, '<link rel="stylesheet" href="tailwind.css" />', `<style>${baca('penyu/tailwind.css')}</style>`)
  h = ganti(h, '<link rel="stylesheet" href="../shared/kemas.css" />', `<style>${baca('shared/kemas.css')}</style>`)
  h = ganti(h, '<script src="../shared/gerak.js"></script>', `<script>${sel(baca('shared/gerak.js'))}</script>`)
  h = ganti(h, '<script src="../shared/intro.js" data-awal></script>', '')
  h = h.replace(/<title>[^<]*<\/title>/, '<title>Mod Pembentangan · Lembaga Pengurusan Penyu</title>')
  const asetJs = `<script>window.__ASET=${JSON.stringify(aset)}</script>`
  const gaya = '<style>[aria-label="Mod demo"]{display:none!important}</style>'
  h = h.replace('</head>', `${gaya}\n${asetJs}\n</head>`)
  h = h.slice(0, h.lastIndexOf(buka)) + `<script type="module">${sel(js)}</script>` + h.slice(h.lastIndexOf(buka)).slice(h.slice(h.lastIndexOf(buka)).indexOf('</script>') + 9)
  if (/(src|href)="\.\.?\/(?!\/)/.test(h.replace(/<script[\s\S]*?<\/script>/g, ''))) console.warn('Amaran: masih ada pautan fail relatif dalam HTML')
  writeFileSync(keluar, h)
  console.log(`Fail tunggal: ${keluar} (${(h.length / 1048576).toFixed(1)} MB), data setakat ${tarikhData}`)
} finally {
  rmSync(T, { recursive: true, force: true })
}
