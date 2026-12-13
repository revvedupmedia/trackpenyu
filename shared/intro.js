// Animasi pembukaan selepas log masuk (sekali setiap log masuk).
// login.html menanda sessionStorage 'lpp-intro' sebelum ke portal/app; halaman
// destinasi memuatkan fail ini (skrip biasa, bukan module, supaya lapisan
// muncul serta-merta sebelum halaman dilukis):
//   1. Logo LPP bercahaya di tengah latar hijau gelap
//   2. Logo bergerak ke penjuru kiri atas
//   3. Bulatan membesar dari logo, mendedahkan halaman di bawahnya
// Hanya hiasan: tiada data, tiada teks dari pengguna. Lapisan tidak menyekat
// klik (pointer-events: none). Dilangkau jika peranti minta kurang animasi.
;(function () {
  var KEY = 'lpp-intro'
  try {
    if (sessionStorage.getItem(KEY) !== '1') return
    sessionStorage.removeItem(KEY)
  } catch (e) { return }
  if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return
  // Portal yang terus menghantar ke satu-satunya app menyerahkan animasi
  // kepada halaman app itu (lihat portal.html).
  window.lppIntro = true

  var me = document.currentScript
  var logoSrc = new URL('../assets/logo.png', me ? me.src : location.href).href

  var css = document.createElement('style')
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
    '#lpp-intro.li-move .li-logo{left:44px;top:44px;transform:scale(.42)}' +
    '#lpp-intro.li-out .li-logo{opacity:0}' +
    '#lpp-intro .li-logo.li-pulse{animation:lppPulse 1.6s ease-in-out infinite}' +
    '@keyframes lppPulse{50%{filter:drop-shadow(0 0 34px rgba(167,243,208,.85))}}'
  ;(document.head || document.documentElement).appendChild(css)

  var el = document.createElement('div')
  el.id = 'lpp-intro'
  el.setAttribute('aria-hidden', 'true')
  var bg = document.createElement('div')
  bg.className = 'li-bg'
  var img = document.createElement('img')
  img.className = 'li-logo li-pulse'
  img.alt = ''
  img.src = logoSrc
  var name = document.createElement('div')
  name.className = 'li-name'
  name.textContent = 'PORTAL LPP'
  el.appendChild(bg)
  el.appendChild(img)
  el.appendChild(name)
  ;(document.body || document.documentElement).appendChild(el)

  var removed = false
  function remove() {
    if (removed) return
    removed = true
    el.remove(); css.remove()
  }
  // Jaminan: walau apa berlaku, lapisan hilang selepas 4 saat.
  setTimeout(remove, 4000)

  // Bulatan "lubang" yang membesar dari kedudukan logo (44px, 44px).
  function reveal() {
    var cx = 44, cy = 44
    var max = Math.hypot(innerWidth, innerHeight) + 60
    el.classList.add('li-out')
    var start = performance.now(), dur = 750
    function frame(now) {
      if (removed) return
      var t = Math.min(1, (now - start) / dur)
      var e = t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
      var r = e * max
      var m = 'radial-gradient(circle at ' + cx + 'px ' + cy + 'px,transparent ' + r + 'px,#000 ' + (r + 1) + 'px)'
      bg.style.webkitMaskImage = m
      bg.style.maskImage = m
      if (t < 1) requestAnimationFrame(frame)
      else remove()
    }
    // Pelayar tanpa sokongan mask: pudar sahaja.
    var probe = document.createElement('div').style
    if (!('maskImage' in probe) && !('webkitMaskImage' in probe)) {
      el.style.transition = 'opacity .5s ease'
      el.style.opacity = '0'
      setTimeout(remove, 550)
      return
    }
    requestAnimationFrame(frame)
  }

  requestAnimationFrame(function () {
    requestAnimationFrame(function () { el.classList.add('li-show') })
  })
  setTimeout(function () { img.classList.remove('li-pulse'); el.classList.add('li-move') }, 1200)
  setTimeout(reveal, 1750)
})()
