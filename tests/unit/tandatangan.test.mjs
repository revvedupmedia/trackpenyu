// Tandatangan pemilik (HAK-CIPTA.md) mesti kekal: pada setiap skrin, dalam
// setiap fail kod sendiri, dan dalam fail yang dibaca oleh orang dan alat AI.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('../../', import.meta.url))
const baca = (f) => readFileSync(ROOT + f, 'utf8')
const NOTIS = '© 2026 GMRSHK. Hak cipta terpelihara. Lihat HAK-CIPTA.md.'
const fail = execFileSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8' }).split('\n')
  .filter((f) => /\.(js|mjs|css|html)$/.test(f))
  // Bukan kod sendiri, atau dijana (tailwind.css dibina semula).
  .filter((f) => !/^(vendor|tests|docs|assets|\.claude)\//.test(f) && f !== 'penyu/tailwind.css')

test('setiap fail kod sendiri ada notis hak cipta di atas', () => {
  assert.ok(fail.length >= 25, `hanya ${fail.length} fail dijumpai`)
  const tiada = fail.filter((f) => !baca(f).split('\n').slice(0, 3).join('\n').includes(NOTIS))
  assert.deepEqual(tiada, [], 'Tambah baris: ' + NOTIS)
})

test('setiap halaman ada meta pemilik', () => {
  for (const f of fail.filter((f) => f.endsWith('.html'))) {
    assert.match(baca(f), /<meta name="author" content="GMRSHK" \/>/, f)
    assert.match(baca(f), /<meta name="copyright" content="© 2026 GMRSHK" \/>/, f)
  }
})

test('setiap skrin memaparkan tandatangan', () => {
  assert.match(baca('shared/auth.js'), /export const PEMILIK = '© 2026 GMRSHK'/)
  for (const f of ['login.html', 'portal.html']) assert.match(baca(f), /getElementById\('ver'\)\.textContent = `\$\{PEMILIK\} · /, f)
  assert.match(baca('penyu/index.html'), /<div class="pres-tutup-ttd[^>]*>\$\{PEMILIK\}<\/div>/, 'penutup Mod Pembentangan')
  for (const f of ['index.html', 'penyu/index.html', 'minyak/index.html']) assert.match(baca(f), /<footer[^>]*>[^\n]*© 2026 GMRSHK<\/footer>/, f)
})

test('dokumen yang dibaca orang dan alat AI menyebut pemilik', () => {
  for (const f of ['HAK-CIPTA.md', 'README.md', 'CLAUDE.md', 'AGENTS.md']) assert.match(baca(f), /GMRSHK/, f)
})
