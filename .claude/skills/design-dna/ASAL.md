# Design DNA (skill pihak ketiga)

- Sumber: https://github.com/zanwei/design-dna
- Commit: `593e39bc9e3652734653bd75544a333d7d43615e` (28 Ogos 2026), lesen MIT (`LICENSE`)
- Disemak: 13 Dis 2026. Fail disalin tanpa ubah kecuali `scripts/package.json`
  (versi `sharp` ditetapkan `0.33.5`, bukan `^0.33.5`). Ujian & README asal tidak disalin.
- Skrip `scripts/` hanya alat semasa reka bentuk (ukur warna dari gambar),
  bukan sebahagian laman. `node_modules` tidak di-commit.

## Peraturan LPP mengatasi skill ini

`references/generation-guide.md` mencadangkan library dari CDN (`@latest`).
Dalam repo ini **jangan**: library mesti versi tetap dalam `vendor/` selepas
semakan CVE, tiada skrip dari CDN luar (lihat `CLAUDE.md` → Keselamatan).
Naik taraf skill: salin commit baharu, semak diff penuh, kemas kini fail ini.
