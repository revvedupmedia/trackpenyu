// © 2026 GMRSHK. Hak cipta terpelihara. Lihat HAK-CIPTA.md.
// Animasi pembukaan LPP: satu animasi sahaja untuk semua app.
// Skrip biasa (bukan module) dalam <head>, supaya lapisan muncul serta-merta
// sebelum halaman dilukis.
//
// Bila dimainkan (sessionStorage 'lpp-intro'):
//   '1' = baru log masuk (login.html) atau app dibuka tanpa skrin tertentu
//         (<script ... data-awal> dan alamat tiada #):
//         logo muncul di tengah latar hijau gelap
//   '2' = sambungan dari Portal (lppMasuk di bawah): logo sudah di tengah
// Kemudian logo menunggu sehingga app siap (app panggil window.lppIntroSiap(),
// atau masa tamat), bergerak ke penjuru kiri atas, dan bulatan membesar dari
// logo mendedahkan app.
//
// window.lppMasuk(href): animasi terbalik di Portal sebelum membuka app:
// bulatan mengecil ke logo, logo ke tengah, kemudian halaman app dibuka dan
// meneruskan animasi di atas.
//
// Hanya hiasan: tiada data, tiada teks dari pengguna. Lapisan tidak menyekat
// klik (pointer-events: none). Dilangkau jika peranti minta kurang animasi.
;(function () {
  var KEY = 'lpp-intro'
  var me = document.currentScript
  var logoSrc = new URL('../assets/logo.png', me ? me.src : location.href).href
  var kurang = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)
  var CX = 44, CY = 44 // kedudukan logo kecil di penjuru

  var css = null
  function pasangCss() {
    if (css) return
    css = document.createElement('style')
    css.textContent =
      '#lpp-intro{position:fixed;inset:0;z-index:2147483000;pointer-events:none}' +
      '#lpp-intro .li-bg{position:absolute;inset:0;' +
      'background:radial-gradient(circle at 50% 50%,#1f4a36 0%,#12291f 45%,#0a1611 100%)}' +
      '#lpp-intro .li-logo{position:fixed;left:50%;top:50%;width:96px;height:96px;margin:-48px 0 0 -48px;' +
      'border-radius:50%;object-fit:contain;filter:drop-shadow(0 0 22px rgba(167,243,208,.55));' +
      'opacity:0;transform:scale(.6);transition:transform .55s cubic-bezier(.2,.8,.2,1),opacity .45s ease,left .6s cubic-bezier(.65,0,.35,1),top .6s cubic-bezier(.65,0,.35,1)}' +
      '#lpp-intro .li-name{position:fixed;left:0;right:0;top:50%;margin-top:62px;text-align:center;' +
      "font:600 15px/1.2 Fraunces,Georgia,serif;letter-spacing:.08em;color:#cfe9dc;opacity:0;transition:opacity .4s ease}" +
      '#lpp-intro.li-show .li-logo{opacity:1;transform:scale(1)}' +
      '#lpp-intro.li-show .li-name{opacity:.85}' +
      '#lpp-intro.li-move .li-name{opacity:0}' +
      '#lpp-intro.li-move .li-logo{left:' + CX + 'px;top:' + CY + 'px;transform:scale(.42)}' +
      '#lpp-intro.li-out .li-logo{opacity:0}' +
      '#lpp-intro.li-diam .li-logo,#lpp-intro.li-diam .li-name{transition:none}' +
      '#lpp-intro .li-logo.li-pulse{animation:lppPulse 1.6s ease-in-out infinite}' +
      '@keyframes lppPulse{50%{filter:drop-shadow(0 0 34px rgba(167,243,208,.85))}}'
    ;(document.head || document.documentElement).appendChild(css)
  }

  // Lapisan: latar, logo, nama. kelas = keadaan permulaan (tanpa peralihan).
  function bina(kelas) {
    pasangCss()
    var el = document.createElement('div')
    el.id = 'lpp-intro'
    el.className = 'li-diam ' + kelas
    el.setAttribute('aria-hidden', 'true')
    var bg = document.createElement('div')
    bg.className = 'li-bg'
    var img = document.createElement('img')
    img.className = 'li-logo'
    img.alt = ''
    img.src = logoSrc
    var name = document.createElement('div')
    name.className = 'li-name'
    name.textContent = 'PORTAL LPP'
    el.appendChild(bg)
    el.appendChild(img)
    el.appendChild(name)
    ;(document.body || document.documentElement).appendChild(el)
    // Hidupkan semula peralihan selepas keadaan permulaan dilukis.
    requestAnimationFrame(function () {
      requestAnimationFrame(function () { el.classList.remove('li-diam') })
    })
    return { el: el, bg: bg, img: img }
  }

  var adaMask = (function () {
    var s = document.createElement('div').style
    return 'maskImage' in s || 'webkitMaskImage' in s
  })()

  // Bulatan "lubang" di (CX, CY): jejari dari 'dari' ke 'ke' (0..1 skrin).
  function lubang(bg, dari, ke, dur, siap) {
    var max = Math.hypot(innerWidth, innerHeight) + 60
    var start = performance.now()
    function frame(now) {
      var t = Math.min(1, (now - start) / dur)
      var e = t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
      var r = (dari + (ke - dari) * e) * max
      var m = 'radial-gradient(circle at ' + CX + 'px ' + CY + 'px,transparent ' + r + 'px,#000 ' + (r + 1) + 'px)'
      bg.style.webkitMaskImage = m
      bg.style.maskImage = m
      if (t < 1) requestAnimationFrame(frame)
      else if (siap) siap()
    }
    requestAnimationFrame(frame)
  }

  // Batalkan peralihan halaman pelayar (janji yang ditolak bukan ralat).
  function langkau(vt) {
    if (!vt) return
    var diam = function () {}
    if (vt.ready) vt.ready.catch(diam)
    if (vt.finished) vt.finished.catch(diam)
    if (vt.updateCallbackDone) vt.updateCallbackDone.catch(diam)
    vt.skipTransition()
  }

  // ---------- Animasi terbalik (Portal → app) ----------
  var sedangMasuk = false
  window.lppMasuk = function (href) {
    if (kurang || !adaMask) { location.href = href; return }
    if (sedangMasuk) return
    sedangMasuk = true
    try { sessionStorage.setItem(KEY, '2') } catch (e) { location.href = href; return }
    var L = bina('li-show li-move')
    var m = 'radial-gradient(circle at ' + CX + 'px ' + CY + 'px,transparent 9999px,#000 10000px)'
    L.bg.style.webkitMaskImage = m
    L.bg.style.maskImage = m
    lubang(L.bg, 1, 0, 600, function () {
      L.el.classList.remove('li-move') // logo ke tengah, nama muncul
      setTimeout(function () {
        L.img.classList.add('li-pulse')
        location.href = href
      }, 600)
    })
    // Peralihan halaman pelayar (kemas.css) tidak perlu: lapisan ini sudah menutup skrin.
    addEventListener('pageswap', function (e) { langkau(e.viewTransition) }, { once: true })
    // Butang Kembali pelayar memulihkan halaman ini: buang lapisan.
    addEventListener('pageshow', function (e) {
      if (!e.persisted) return
      sedangMasuk = false
      L.el.remove()
      try { sessionStorage.removeItem(KEY) } catch (er) {}
    }, { once: true })
  }

  // ---------- Animasi pembukaan ----------
  var mod
  try {
    mod = sessionStorage.getItem(KEY)
    if (mod) sessionStorage.removeItem(KEY)
    if (!mod && me && me.hasAttribute('data-awal') && !location.hash) mod = '1'
  } catch (e) { return }
  if (mod !== '1' && mod !== '2') return
  if (kurang) return
  // Portal yang terus menghantar ke satu-satunya app menyerahkan animasi
  // kepada halaman app itu (lihat portal.html).
  window.lppIntro = true

  // Animasi LPP menggantikan peralihan halaman pelayar (elak kelipan kelabu).
  addEventListener('pagereveal', function (e) { langkau(e.viewTransition) }, { once: true })

  var sambung = mod === '2'
  var L = bina(sambung ? 'li-show' : '')
  if (sambung) L.img.classList.add('li-pulse')
  else {
    requestAnimationFrame(function () {
      requestAnimationFrame(function () { L.el.classList.add('li-show'); L.img.classList.add('li-pulse') })
    })
  }

  var removed = false
  function remove() {
    if (removed) return
    removed = true
    L.el.remove()
  }
  // Jaminan: walau apa berlaku, lapisan hilang selepas 7 saat.
  setTimeout(remove, 7000)

  var mula = false
  function keluar() {
    if (mula || removed) return
    mula = true
    L.img.classList.remove('li-pulse')
    L.el.classList.add('li-move')
    setTimeout(function () {
      if (removed) return
      L.el.classList.add('li-out')
      if (!adaMask) { // pelayar tanpa sokongan mask: pudar sahaja
        L.el.style.transition = 'opacity .5s ease'
        L.el.style.opacity = '0'
        setTimeout(remove, 550)
        return
      }
      lubang(L.bg, 0, 1, 750, remove)
    }, 550)
  }

  // Tunggu app siap (sekurang-kurangnya masa minimum), atau masa tamat.
  var minimum = sambung ? 350 : 1200
  var t0 = Date.now(), siap = false
  window.lppIntroSiap = function () {
    if (siap) return
    siap = true
    setTimeout(keluar, Math.max(0, minimum - (Date.now() - t0)))
  }
  setTimeout(window.lppIntroSiap, 3500)
})()
