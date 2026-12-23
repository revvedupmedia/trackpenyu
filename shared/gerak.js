// © 2026 GMRSHK. Hak cipta terpelihara. Lihat HAK-CIPTA.md.
// Gerak "Kemas 2026": reka bentuk baharu + peralihan pada setiap klik.
// Skrip biasa (bukan modul), dimuat dalam <head> sebelum halaman dilukis.
//  - Letak kelas "kemas" pada <html> (shared/kemas.css).
//  - Riak bila butang ditekan.
//  - Pil tab bersegmen (.seg) meluncur ke tab aktif.
//  - Nombor besar dikira naik bila muncul.
//  - window.lppTema(fn): tukar tema dengan pendedahan bulat dari titik klik.
// Semua gerak dimatikan jika pengguna memilih "kurangkan gerakan".
;(function () {
  var html = document.documentElement
  html.classList.add('kemas')
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches

  // Titik klik terakhir (untuk pendedahan tema).
  var lastX = innerWidth / 2, lastY = innerHeight / 2
  addEventListener('pointerdown', function (e) {
    lastX = e.clientX; lastY = e.clientY
    if (reduce || e.button !== 0) return
    var t = e.target.closest && e.target.closest('button, .btn, nav a, .seg button, .isl-card, .month-hp.cursor-pointer, a.app-card')
    if (!t || t.disabled) return
    var cs = getComputedStyle(t)
    if (cs.position === 'static') t.style.position = 'relative'
    if (cs.overflow === 'visible') t.style.overflow = 'hidden'
    var r = t.getBoundingClientRect(), d = Math.max(r.width, r.height) * 2.2
    var s = document.createElement('span')
    s.className = 'k-riak'
    s.style.width = s.style.height = d + 'px'
    s.style.left = (e.clientX - r.left - d / 2) + 'px'
    s.style.top = (e.clientY - r.top - d / 2) + 'px'
    t.appendChild(s)
    setTimeout(function () { s.remove() }, 650)
  }, true)

  // Tukar tema dengan pendedahan bulat.
  window.lppTema = function (fn) {
    if (reduce || !document.startViewTransition) { fn(); return }
    html.style.setProperty('--k-x', lastX + 'px')
    html.style.setProperty('--k-y', lastY + 'px')
    html.classList.add('k-tema')
    var vt = document.startViewTransition(fn)
    vt.finished.finally(function () { html.classList.remove('k-tema') })
  }

  // Pil yang meluncur ke pilihan aktif: tab bersegmen (.seg > button.active)
  // dan menu bawah Penyu (#navbar ... > .on).
  function pasangPil(seg, aktif) {
    aktif = aktif || ':scope > button.active'
    if (seg.querySelector(':scope > .k-pil')) return
    var pil = document.createElement('span')
    pil.className = 'k-pil'
    seg.prepend(pil)
    seg.classList.add('k-ada-pil')
    var first = true
    function letak() {
      var a = seg.querySelector(aktif)
      if (!a || !a.offsetWidth) { pil.style.opacity = '0'; return }
      pil.style.opacity = '1'
      if (first) { pil.style.transition = 'none' }
      pil.style.width = a.offsetWidth + 'px'
      pil.style.height = a.offsetHeight + 'px'
      pil.style.top = a.offsetTop + 'px'
      pil.style.left = '0px'
      pil.style.transform = 'translateX(' + a.offsetLeft + 'px)'
      if (first) { pil.offsetWidth; pil.style.transition = ''; first = false }
    }
    new MutationObserver(letak).observe(seg, { subtree: true, attributes: true, attributeFilter: ['class'] })
    if (window.ResizeObserver) new ResizeObserver(letak).observe(seg)
    letak()
  }

  // Kira naik: nombor berkoma (1,254) atau peratus (85%) yang baru muncul.
  var NUM = /^(\d{1,3}(,\d{3})+|\d+(\.\d+)?%)$/
  function kira(el) {
    if (reduce || el.dataset.kKira) return
    var txt = el.textContent.trim()
    if (!NUM.test(txt)) return
    el.dataset.kKira = '1'
    var pct = txt.slice(-1) === '%', dec = (txt.split('.')[1] || '').replace('%', '').length
    var end = parseFloat(txt.replace(/[,%]/g, ''))
    if (!(end > 0)) return
    var t0 = performance.now(), dur = 750
    function step(now) {
      if (el.textContent.trim() !== shown && shown !== null) return // app menukar nombor sendiri
      var k = Math.min(1, (now - t0) / dur), v = end * (1 - Math.pow(1 - k, 3))
      shown = pct ? v.toFixed(dec) + '%' : Math.round(v).toLocaleString('en-US')
      el.textContent = shown
      if (k < 1) requestAnimationFrame(step)
      else el.textContent = txt
    }
    var shown = null
    requestAnimationFrame(step)
  }

  // Kad muncul bila ditatal ke dalam pandangan (Penyu sahaja).
  var io = !reduce && window.IntersectionObserver && new IntersectionObserver(function (list) {
    list.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('k-nampak'); io.unobserve(en.target) } })
  }, { rootMargin: '0px 0px -6% 0px' })
  function tatal(el) {
    if (!io || el.dataset.kTatal) return
    el.dataset.kTatal = '1'
    if (el.getBoundingClientRect().top < innerHeight) return // sudah kelihatan: biar animasi masuk biasa
    el.classList.add('k-sorok')
    io.observe(el)
  }

  function imbas(root) {
    if (!root.querySelectorAll) return
    if (root.matches && root.matches('.seg')) pasangPil(root)
    root.querySelectorAll('.seg').forEach(function (s) { pasangPil(s) })
    var nav = document.querySelector('#navbar > div')
    if (nav && root.contains(nav)) pasangPil(nav, ':scope > .on')
    var app = document.getElementById('app')
    if (app && (app === root || app.contains(root))) {
      requestAnimationFrame(function () {
        ;(root === app ? app : root).querySelectorAll('.frosted, .frosted-flat').forEach(function (el) { if (el.closest('#app') && !el.closest('nav')) tatal(el) })
        if (root.matches && root.matches('.frosted, .frosted-flat')) tatal(root)
      })
    }
    var nums = root.querySelectorAll('.tabular-num, .month-hp-value, .isl-eggs b')
    if (nums.length <= 80) nums.forEach(kira)
  }

  function mula() {
    imbas(document.body)
    new MutationObserver(function (list) {
      list.forEach(function (m) { m.addedNodes.forEach(function (n) { if (n.nodeType === 1) imbas(n) }) })
    }).observe(document.body, { childList: true, subtree: true })
  }
  if (document.body) mula(); else document.addEventListener('DOMContentLoaded', mula)
})()
