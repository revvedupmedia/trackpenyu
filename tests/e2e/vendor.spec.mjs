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
