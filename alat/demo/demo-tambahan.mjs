// © 2026 GMRSHK. Hak cipta terpelihara. Lihat HAK-CIPTA.md.
// ---- Tambahan MOD DEMO (dilampirkan selepas tests/fixtures/fake-supabase.mjs) ----
// Hanya untuk binaan demo (alat/demo/bina-demo.mjs). TIDAK digunakan oleh laman
// sebenar. Database dalam memori pelayar: tiada apa-apa dihantar ke Supabase.
//
// 1. Isi awal dari DEMO_SEED (snapshot data penyu, tanpa nama/emel staf).
// 2. Fungsi dashboard (get_dashboard_totals, get_multi_year_monthly) dikira
//    sama seperti penyu_month_stats dalam database sebenar.
// 3. Log masuk demo: apa-apa kata laluan, tanpa MFA.
// 4. Lencana "Mod Demo" + butang set semula di setiap halaman.

function demoStats(year, island) {
  const de = T('daily_entries'), nr = T('nest_records'), mh = T('monthly_hatch'), ms = T('monthly_summaries')
  const yOf = (d) => +String(d).slice(0, 4), mOf = (d) => +String(d).slice(5, 7)
  const n = (v) => +v || 0
  const out = []
  for (let mon = 1; mon <= 12; mon++) {
    let telur = 0, penyu = 0, menetas = 0, buruk = 0
    for (const ram of ['LPP', 'SFC']) {
      let t = 0, p = 0, me = 0, b = 0
      for (const r of de) {
        if (r.island !== island || r.ram !== ram || yOf(r.tarikh) !== year || mOf(r.tarikh) !== mon) continue
        t += n(r.jumlah_telur_diram_bertag) + n(r.jumlah_telur_diram_takbertag)
        p += n(r.bilangan_penyu_bertag) + n(r.bilangan_penyu_takbertag)
        me += n(r.telur_menetas_bertag) + n(r.telur_menetas_takbertag)
        b += (r.telur_buruk_bertag != null ? n(r.telur_buruk_bertag) : r.telur_menetas_bertag != null ? Math.max(n(r.jumlah_telur_diram_bertag) - n(r.telur_menetas_bertag), 0) : 0)
           + (r.telur_buruk_takbertag != null ? n(r.telur_buruk_takbertag) : r.telur_menetas_takbertag != null ? Math.max(n(r.jumlah_telur_diram_takbertag) - n(r.telur_menetas_takbertag), 0) : 0)
      }
      for (const r of nr) {
        if (r.island !== island || r.ram !== ram || yOf(r.tarikh_dijumpai) !== year || mOf(r.tarikh_dijumpai) !== mon) continue
        t += n(r.jumlah_telur_diram); p += 1; me += n(r.telur_menetas)
        b += r.telur_buruk != null ? n(r.telur_buruk) : r.telur_menetas != null ? Math.max(n(r.jumlah_telur_diram) - n(r.telur_menetas), 0) : 0
      }
      const h = mh.find((x) => x.island === island && +x.year === year && +x.month === mon && x.ram === ram)
      if (h) { me = n(h.menetas_bertag) + n(h.menetas_takbertag); b = n(h.buruk_bertag) + n(h.buruk_takbertag) }
      telur += t; penyu += p; menetas += me; buruk += b
    }
    const all = mh.find((x) => x.island === island && +x.year === year && +x.month === mon && x.ram === 'ALL')
    if (all) { menetas = n(all.menetas_bertag) + n(all.menetas_takbertag); buruk = Math.max(telur - menetas, 0) }
    const s = ms.find((x) => x.island === island && +x.year === year && +x.month === mon)
    if (s) { telur += n(s.jumlah_telur); penyu += n(s.bilangan_penyu); menetas += n(s.telur_menetas); buruk += n(s.telur_buruk) }
    out.push({ mon, telur, penyu, menetas, buruk })
  }
  return out
}
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const sum = (a, k) => a.reduce((t, r) => t + r[k], 0)

export function createClient(url, key, opts) {
  const c = fakeCreateClient(url, key, opts)
  if (!c.rpc) return c
  const base = c.rpc
  c.rpc = async (fn, a = {}) => {
    if (fn === 'get_dashboard_totals') {
      const s = demoStats(+a.p_year, a.p_island)
      const tg = T('targets').find((t) => +t.year === +a.p_year && t.island === a.p_island)
      return { data: {
        jumlah_telur: sum(s, 'telur'), jumlah_penyu: sum(s, 'penyu'), jumlah_menetas: sum(s, 'menetas'), jumlah_buruk: sum(s, 'buruk'),
        target: tg ? tg.target_value : null,
        monthly: s.map((r) => ({ month: MON[r.mon - 1], telur: r.telur })),
        monthly_penyu: s.map((r) => ({ month: MON[r.mon - 1], penyu: r.penyu })),
        monthly_hatch: s.map((r) => ({ month: r.mon, telur: r.telur, menetas: r.menetas, buruk: r.buruk })),
      }, error: null }
    }
    if (fn === 'get_multi_year_monthly') {
      const o = {}
      for (const y of a.p_years || []) o[y] = demoStats(+y, a.p_island).map((r) => ({ month: MON[r.mon - 1], telur: r.telur, penyu: r.penyu, menetas: r.menetas, buruk: r.buruk }))
      return { data: o, error: null }
    }
    if (fn === 'delete_entries_with_backup') {
      const ids = (a.p_ids || []).map(String)
      const before = T(a.p_table).length
      F().tables[a.p_table] = T(a.p_table).filter((r) => !ids.includes(String(r.id)))
      save(); return { data: before - T(a.p_table).length, error: null }
    }
    if (fn === 'undo_import') return { data: { removed: 0, restored: 0 }, error: null }
    return base(fn, a)
  }
  // Demo: sesiapa boleh log masuk dengan apa-apa kata laluan; tiada MFA.
  c.auth.signInWithPassword = async () => { F().session = true; F().aal = 'aal2'; save(); return { data: { user: me() }, error: null } }
  c.auth.mfa.getAuthenticatorAssuranceLevel = async () => ({ data: { currentLevel: 'aal2', nextLevel: 'aal2' } })
  return c
}

// Bingkai artifact menyekat confirm() (sentiasa "Tidak"). Dalam demo,
// anggap "Ya" supaya padam/ubah boleh dicuba; "Set semula" memulihkan data.
try { if (typeof window !== 'undefined') window.confirm = () => true } catch {}

// Lencana Mod Demo + isi borang log masuk.
;(() => {
  if (typeof document === 'undefined') return
  const ready = (fn) => document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', fn) : fn()
  ready(() => {
    const b = document.createElement('div')
    b.setAttribute('aria-label', 'Mod demo')
    b.style.cssText = 'position:fixed;right:8px;top:calc(8px + env(safe-area-inset-top));z-index:2147483600;display:flex;gap:8px;align-items:center;background:rgba(17,24,20,.82);color:#fff;font:600 11px/1 system-ui,sans-serif;padding:4px 4px 4px 10px;border-radius:999px;opacity:.85;backdrop-filter:blur(6px);pointer-events:auto'
    const t = document.createElement('span'); t.textContent = 'DEMO'; t.title = 'Demo: tidak disambung ke database sebenar'; t.style.textShadow = 'none'; t.style.setProperty('color', '#fff', 'important')
    const r = document.createElement('button'); r.type = 'button'; r.textContent = 'Set semula'
    r.style.cssText = 'border:0;border-radius:999px;background:#fff;color:#111;font:600 11px/1 system-ui,sans-serif;padding:5px 9px;cursor:pointer;text-shadow:none'
    // confirm() disekat dalam bingkai artifact: tekan dua kali untuk sahkan.
    let armed = 0
    r.onclick = () => {
      if (Date.now() - armed > 3000) { armed = Date.now(); r.textContent = 'Tekan lagi untuk set semula'; setTimeout(() => { if (Date.now() - armed >= 3000) r.textContent = 'Set semula' }, 3100); return }
      try { localStorage.clear(); sessionStorage.clear() } catch {}
      location.href = new URL('../../index.html', import.meta.url).href
    }
    b.append(t, r); document.body.appendChild(b)
    // Mod Pembentangan ada butang sendiri di penjuru kanan atas: sembunyikan lencana.
    new MutationObserver(() => { b.style.display = document.getElementById('pres') ? 'none' : 'flex' }).observe(document.body, { childList: true })
    if (/login\.html$/.test(location.pathname)) {
      const note = () => {
        const f = document.getElementById('f')
        if (!f || !document.getElementById('email') || document.getElementById('demoNote')) return
        const n = document.createElement('p'); n.id = 'demoNote'
        n.textContent = 'Demo: tekan Log Masuk sahaja. Akaun dan kata laluan di sini rekaan; tiada apa-apa dihantar ke mana-mana.'
        n.style.cssText = 'margin:12px 0 0;padding:10px 12px;border-radius:10px;background:rgba(255,255,255,.08);font-size:13px;line-height:1.45;text-align:center'
        f.after(n)
      }
      const fill = () => { note(); const e = document.getElementById('email'), p = document.getElementById('pw'); if (e && !e.value) e.value = me().email; if (p && !p.value) p.value = 'demo1234' }
      fill(); new MutationObserver(fill).observe(document.body, { childList: true, subtree: true })
    }
  })
})()
