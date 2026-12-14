// Library pihak ketiga dalam vendor/ yang belum dipasang pada mana-mana halaman:
// pastikan fail dimuat dan berfungsi dalam pelayar sebelum digunakan.
import { test, expect } from '@playwright/test'

test('GSAP: teras dan plugin Flip, SplitText, DrawSVG dari vendor/ berfungsi', async ({ page }) => {
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('vendor/README.md')
  await page.setContent('<div id="box" style="width:10px;height:10px"></div><h1 id="t">Tiga pulau satu misi</h1><svg><path id="p" d="M0 0 L100 0"/></svg>')
  for (const f of ['gsap.min.js', 'Flip.min.js', 'SplitText.min.js', 'DrawSVGPlugin.min.js'])
    await page.addScriptTag({ url: `/vendor/gsap-3.15.1/${f}` })
  const r = await page.evaluate(async () => {
    gsap.registerPlugin(Flip, SplitText, DrawSVGPlugin)
    const box = document.getElementById('box')
    const st = Flip.getState(box)
    box.style.width = '50px'
    await Flip.from(st, { duration: 0.05 })
    const words = SplitText.create('#t', { type: 'words' }).words.length
    await gsap.fromTo('#p', { drawSVG: '0%' }, { drawSVG: '100%', duration: 0.05 })
    return { v: gsap.version, words, w: box.getBoundingClientRect().width }
  })
  expect(r).toEqual({ v: '3.15.1', words: 4, w: 50 })
  expect(errors).toEqual([])
})

test('three.js: modul dari vendor/ dimuat dan boleh melukis', async ({ page }) => {
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('vendor/README.md')
  await page.setContent('<canvas id="c" width="64" height="64"></canvas>')
  const r = await page.evaluate(async () => {
    const T = await import('/vendor/three-0.187.0/three.module.min.js')
    const scene = new T.Scene()
    const cam = new T.PerspectiveCamera(50, 1, 0.1, 10); cam.position.z = 3
    scene.add(new T.Mesh(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial({ color: 0x17604a })))
    const c = document.getElementById('c')
    const webgl = !!(c.getContext('webgl2') || c.getContext('webgl'))
    let lukis = null
    if (webgl) {
      const c2 = document.createElement('canvas'); c2.width = c2.height = 64
      const ren = new T.WebGLRenderer({ canvas: c2, preserveDrawingBuffer: true })
      ren.render(scene, cam)
      const gl = ren.getContext(), px = new Uint8Array(4)
      gl.readPixels(32, 32, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px)
      lukis = px[1] > px[0] // tengah kotak berwarna hijau
      ren.dispose()
    }
    return { rev: T.REVISION, objek: scene.children.length, webgl, lukis }
  })
  expect(r.rev).toBe('187')
  expect(r.objek).toBe(1)
  if (r.webgl) expect(r.lukis).toBe(true)
  expect(errors).toEqual([])
})
