# Sumber data peta 3D (Mod Pembentangan)

Fail dalam folder ini dijana sekali oleh pembangun daripada data terbuka dan
disimpan dalam repo (tiada muat turun semasa app berjalan).

| Fail | Sumber | Lesen / atribusi |
|---|---|---|
| `satelit.jpg`, `satelit-kecil.jpg`, `tt-satelit.jpg`, `st-satelit.jpg` | Copernicus Sentinel-2 L2A, imej warna sebenar (TCI), 21 Julai 2025 (awan kecil ditampal dengan 24 & 29 Julai 2025), dari arkib terbuka AWS `sentinel-cogs` | Percuma untuk apa-apa kegunaan. Atribusi: "Contains modified Copernicus Sentinel data 2025" |
| `tinggi.png`, `tt-tinggi.png`, `st-tinggi.png` | Copernicus DEM GLO-30 (30 m), arkib terbuka AWS `copernicus-dem-30m`, jubin N01 E109 & N01 E110 | Percuma. Atribusi: "© DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved" |

Kawasan: lon 109.62–110.38 E, lat 1.62–2.00 N. Tampalan 10 m: Talang-Talang
(109.748–109.798 E, 1.878–1.934 N) dan Satang (110.140–110.188 E, 1.752–1.806 N).

Ketinggian dikod dalam PNG kelabu 8-bit: 0 = laut; selain itu
`tinggi_m = ((nilai - 1) / 254)^2 * maks` dengan maks 1600 m (`tinggi.png`) atau
300 m (tampalan). Kawasan tampalan diratakan dalam `tinggi.png`.

Kedudukan pulau (pusat, dari data ketinggian): PTB 1.9170 N 109.7775 E (puncak
~109 m), PTK 1.8949 N 109.7689 E (~64 m), PSB 1.7845 N 110.1635 E (~220 m).
