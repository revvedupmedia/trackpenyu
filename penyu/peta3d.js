// Peta 3D kawasan tiga pulau (Mod Pembentangan, halaman "Pilih pulau").
// Data sebenar (lihat assets/peta/SUMBER.md):
//   - gambar satelit Copernicus Sentinel-2 (21 Julai 2025), 10 m sekitar pulau
//   - ketinggian Copernicus DEM GLO-30 (30 m), digandakan 3x supaya bukit jelas
// Dipanggil oleh laut3d.js; THREE dan renderer dikongsi. Hanya hiasan: tiada
// data pengguna atau database.

const KAWASAN = { W: 109.62, S: 1.62, E: 110.38, N: 2.00 }
const TAMPAL = {
  tt: { W: 109.748, S: 1.878, E: 109.798, N: 1.934 }, // Talang-Talang Besar & Kecil
  st: { W: 110.140, S: 1.752, E: 110.188, N: 1.806 }, // Satang Besar & Kecil
}
const PUSAT = { lon: 110.0, lat: 1.81 }
const KM_LON = 111.32 * Math.cos(PUSAT.lat * Math.PI / 180), KM_LAT = 110.57
const GANDA = 3                       // gandaan ketinggian
const KM = (m) => m / 1000 * GANDA     // meter -> unit adegan (1 unit = 1 km mendatar)
// Pusat pulau (dari data ketinggian) dan puncaknya.
export const PULAU = {
  PTB: { lon: 109.7775, lat: 1.9170, tinggi: 109 },
  PTK: { lon: 109.7689, lat: 1.8949, tinggi: 64 },
  PSB: { lon: 110.1635, lat: 1.7845, tinggi: 220 },
}
const xz = (lon, lat) => [(lon - PUSAT.lon) * KM_LON, -(lat - PUSAT.lat) * KM_LAT]

const muatGambar = (url) => new Promise((ok, gagal) => {
  const im = new Image(); im.decoding = 'async'
  im.onload = () => ok(im); im.onerror = () => gagal(new Error('gagal muat ' + url)); im.src = url
})
// Ketinggian dikod sqrt dalam PNG kelabu 8-bit: 0 = laut.
async function muatTinggi(url, maks) {
  const im = await muatGambar(url)
  const c = document.createElement('canvas'); c.width = im.width; c.height = im.height
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0)
  const d = x.getImageData(0, 0, c.width, c.height).data
  const h = new Float32Array(c.width * c.height)
  for (let i = 0; i < h.length; i++) { const v = d[i * 4]; h[i] = v ? Math.pow((v - 1) / 254, 2) * maks : 0 }
  return { w: c.width, h: c.height, data: h }
}
const sampel = (t, u, v) => { // u,v 0..1 (v=0 utara), dwilinear
  const x = Math.min(t.w - 1.001, Math.max(0, u * (t.w - 1))), y = Math.min(t.h - 1.001, Math.max(0, v * (t.h - 1)))
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, i = y0 * t.w + x0
  return (t.data[i] * (1 - fx) + t.data[i + 1] * fx) * (1 - fy) + (t.data[i + t.w] * (1 - fx) + t.data[i + t.w + 1] * fx) * fy
}

const SHADER_V = `
  varying vec2 vUv; varying vec3 vW; varying vec3 vN; varying float vH;
  void main() {
    vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vH = position.y;
    vN = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * w;
  }`
const SHADER_F = `
  uniform sampler2D uPeta; uniform float uMasa; uniform vec3 uMatahari; uniform vec3 uKabus; uniform float uTampal; uniform float uLuar;
  const vec3 LUAR = vec3(0.06, 0.15, 0.24);
  varying vec2 vUv; varying vec3 vW; varying vec3 vN; varying float vH;
  void main() {
    vec3 c = uLuar > 0.5 ? LUAR : texture2D(uPeta, vUv).rgb;
    vec2 e = min(vUv, 1.0 - vUv);
    if (uTampal < 0.5 && uLuar < 0.5) c = mix(LUAR, c, smoothstep(0.0, 0.05, min(e.x, e.y)));
    float laut = 1.0 - smoothstep(0.0005, 0.012, vH);
    // darat: cahaya matahari ikut cerun bukit
    float lam = max(dot(normalize(vN), uMatahari), 0.0);
    c *= mix(0.62 + 0.62 * lam, 1.0, laut);
    // laut: riak cahaya halus yang bergerak
    vec2 p = vW.xz * 2.2;
    float riak = sin(p.x * 1.7 + uMasa * 1.1) * sin(p.y * 2.1 - uMasa * 0.8) + sin((p.x + p.y) * 1.2 + uMasa * 0.6) * 0.5;
    float dekat = 1.0 - smoothstep(4.0, 14.0, length(cameraPosition - vW));
    c *= 1.0 + laut * riak * 0.03 * dekat;
    // jerebu jauh
    float d = length(cameraPosition - vW);
    c = mix(c, uKabus, clamp(1.0 - exp(-d * 0.0065), 0.0, 0.95));
    float a = uTampal > 0.5 ? smoothstep(0.0, 0.1, min(e.x, e.y)) : 1.0;
    gl_FragColor = vec4(c, a);
  }`

export async function binaPeta(THREE, renderer, { telefon = false, buatPenyu, kayuhPenyu, asas } = {}) {
  const fail = (n) => new URL('../assets/peta/' + n, asas).href
  const [tinggi, imSat, tt, st, imTT, imST] = await Promise.all([
    muatTinggi(fail('tinggi.png'), 1600), muatGambar(fail(telefon ? 'satelit-kecil.jpg' : 'satelit.jpg')),
    muatTinggi(fail('tt-tinggi.png'), 300), muatTinggi(fail('st-tinggi.png'), 300),
    muatGambar(fail('tt-satelit.jpg')), muatGambar(fail('st-satelit.jpg')),
  ])
  const buang = []
  const simpan = (x) => { buang.push(x); return x }
  const tekstur = (im) => {
    const t = simpan(new THREE.Texture(im)); t.needsUpdate = true
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
    t.colorSpace = THREE.NoColorSpace // shader menulis warna terus (seperti latar laut)
    return t
  }
  const scene = new THREE.Scene()
  scene.background = new THREE.Color().setRGB(0.62, 0.74, 0.8, THREE.SRGBColorSpace)
  const camera = new THREE.PerspectiveCamera(42, 1, 0.05, 600)
  const masa = { value: 0 }
  const matahari = new THREE.Vector3(-0.45, 0.8, 0.35).normalize()
  const kabus = new THREE.Vector3(0.62, 0.74, 0.8)

  const bahan = (peta, tampal, luar = false) => simpan(new THREE.ShaderMaterial({
    uniforms: { uPeta: { value: peta }, uMasa: masa, uMatahari: { value: matahari }, uKabus: { value: kabus }, uTampal: { value: tampal ? 1 : 0 }, uLuar: { value: luar ? 1 : 0 } },
    vertexShader: SHADER_V, fragmentShader: SHADER_F, transparent: tampal,
    polygonOffset: tampal, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  }))
  // Bina satah bentuk muka bumi bagi kotak lon/lat dengan peta tinggi t.
  function bentuk(k, t, seg, bhn) {
    const [x0, z0] = xz(k.W, k.N), [x1, z1] = xz(k.E, k.S)
    const g = simpan(new THREE.PlaneGeometry(x1 - x0, z1 - z0, seg[0], seg[1]))
    g.rotateX(-Math.PI / 2)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const u = (p.getX(i) + (x1 - x0) / 2) / (x1 - x0), v = (p.getZ(i) + (z1 - z0) / 2) / (z1 - z0)
      p.setY(i, KM(sampel(t, u, v)))
    }
    g.computeVertexNormals()
    const m = new THREE.Mesh(g, bhn)
    m.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2)
    scene.add(m)
    return m
  }
  bentuk(KAWASAN, tinggi, telefon ? [384, 192] : [640, 320], bahan(tekstur(imSat), false))
  const ttM = bentuk(TAMPAL.tt, tt, [160, 160], bahan(tekstur(imTT), true)); ttM.position.y = 0.002
  const stM = bentuk(TAMPAL.st, st, [160, 160], bahan(tekstur(imST), true)); stM.position.y = 0.002
  // Laut di luar kawasan peta
  const luar = new THREE.Mesh(simpan(new THREE.PlaneGeometry(900, 900)), bahan(null, false, true))
  luar.rotation.x = -Math.PI / 2; luar.position.y = -0.05
  // Dilukis dahulu tanpa menulis kedalaman: tidak 'bergaduh' dengan laut peta di jarak jauh (elak berkelip).
  luar.material.depthWrite = false; luar.renderOrder = -1
  scene.add(luar)

  // Kedudukan pulau di dunia (puncak) untuk zum & penanda.
  const titik = {}
  for (const [k, p] of Object.entries(PULAU)) { const [x, z] = xz(p.lon, p.lat); titik[k] = new THREE.Vector3(x, KM(p.tinggi), z) }
  const tengahPulau = new THREE.Vector3().addVectors(titik.PTB, titik.PSB).multiplyScalar(0.5).setY(0)

  // Penyu yang berenang ke tiga pulau ("Ketiga-tiga Pulau").
  const cahaya = new THREE.DirectionalLight(0xfff6e0, 2.2); cahaya.position.copy(matahari).multiplyScalar(50); scene.add(cahaya)
  scene.add(new THREE.HemisphereLight(0xcfeeff, 0x1d3a3a, 1.2))
  const penyu = buatPenyu(); penyu.scale.setScalar(0.16); penyu.visible = false; scene.add(penyu)
  const [ax, az] = xz(109.83, 1.955), [bx, bz] = xz(110.02, 1.87), [cx, cz] = xz(110.21, 1.80)
  const laluan = new THREE.CatmullRomCurve3([
    new THREE.Vector3(ax, 0, az),
    titik.PTB.clone().setY(0).add(new THREE.Vector3(0.9, 0, -0.6)),
    titik.PTB.clone().setY(0).add(new THREE.Vector3(0.7, 0, 0.9)),
    titik.PTK.clone().setY(0).add(new THREE.Vector3(0.7, 0, 0.5)),
    new THREE.Vector3(bx, 0, bz),
    titik.PSB.clone().setY(0).add(new THREE.Vector3(-0.2, 0, -1.2)),
    titik.PSB.clone().setY(0).add(new THREE.Vector3(1.1, 0, 0.2)),
    new THREE.Vector3(cx, 0, cz),
  ], false, 'centripetal')

  // ---------- Kamera ----------
  const kam = { pos: new THREE.Vector3(), sasar: new THREE.Vector3() }
  let gerak = null // { dari, ke, mula, tempoh, ok, jalan }
  let ikutPenyu = null
  const lancar = (x) => x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2
  function poseAtas() {
    // Muatkan ketiga-tiga pulau dalam skrin (lebar atau tinggi, ikut nisbah skrin).
    const lebar = titik.PSB.x - titik.PTB.x + 14, dalam = 22
    const vf = camera.fov * Math.PI / 180, hf = 2 * Math.atan(Math.tan(vf / 2) * camera.aspect)
    const d = Math.max(lebar / 2 / Math.tan(hf / 2), dalam / 2 / Math.tan(vf / 2)) * 1.05
    const sasar = tengahPulau.clone().add(new THREE.Vector3(0, 0, camera.aspect < 0.8 ? 0 : 1.5))
    return { pos: sasar.clone().add(new THREE.Vector3(0, d * 0.78, d * 0.62)), sasar }
  }
  function posePulau(k) {
    const t = titik[k].clone(), jarak = k === 'PSB' ? 2.6 : 2.1
    const tiny = camera.aspect < 0.8 ? 1.45 : 1
    return { pos: t.clone().add(new THREE.Vector3(jarak * 0.55 * tiny, jarak * 0.75 * tiny, jarak * 0.95 * tiny)), sasar: t.clone().setY(t.y * 0.45) }
  }
  function terbang(ke, tempoh, lengkung = 0) {
    return new Promise((ok) => {
      gerak = { dariPos: kam.pos.clone(), dariSasar: kam.sasar.clone(), ke, mula: masa.value, tempoh, ok, lengkung }
    })
  }

  let idle = 0
  function kemas(dt, t, ndc) {
    masa.value = t
    if (gerak) {
      const f = Math.min(1, (t - gerak.mula) / gerak.tempoh), e = lancar(f)
      kam.pos.lerpVectors(gerak.dariPos, gerak.ke.pos, e)
      kam.pos.y += Math.sin(f * Math.PI) * gerak.lengkung
      kam.sasar.lerpVectors(gerak.dariSasar, gerak.ke.sasar, e)
      if (f >= 1) { const ok = gerak.ok; gerak = null; ok() }
    }
    if (ikutPenyu) {
      const f = Math.min(1, (t - ikutPenyu.mula) / ikutPenyu.tempoh), u = lancar(f) * 0.985 + 0.0075
      const p = laluan.getPointAt(u), d = laluan.getTangentAt(u)
      penyu.position.copy(p).setY(0.012)
      penyu.lookAt(p.clone().add(d))
      kayuhPenyu(penyu, t * 1.4, 0)
      const ingin = p.clone().add(d.clone().multiplyScalar(-3.6)).add(new THREE.Vector3(0.8, 2.6, 0))
      kam.pos.lerp(ingin, 1 - Math.exp(-dt * 2.5)); kam.sasar.lerp(p.clone().add(d.clone().multiplyScalar(2.5)), 1 - Math.exp(-dt * 3))
      if (f >= 1) { const ok = ikutPenyu.ok; ikutPenyu = null; ok() }
    }
    idle += dt
    camera.position.copy(kam.pos)
    if (!gerak && !ikutPenyu) camera.position.x += Math.sin(idle * 0.12) * 0.25 + ndc.x * 0.5
    camera.lookAt(kam.sasar.x + ndc.x * 0.3, kam.sasar.y + ndc.y * 0.2, kam.sasar.z)
    // Satah hampir ikut ketinggian kamera: ketepatan kedalaman lebih baik (elak berkelip).
    const hampir = Math.min(2, Math.max(0.05, camera.position.y * 0.02))
    if (Math.abs(hampir - camera.near) > 0.005) { camera.near = hampir; camera.updateProjectionMatrix() }
  }
  function ubahSaiz(w, h) { camera.aspect = w / h; camera.fov = w / h < 0.8 ? 55 : 42; camera.updateProjectionMatrix() }

  const v = new THREE.Vector3()
  return {
    scene, camera, kemas, ubahSaiz,
    // Masuk dari laut: kamera dari tinggi turun ke pandangan tiga pulau.
    masuk() {
      penyu.visible = false; ikutPenyu = null
      const a = poseAtas()
      kam.pos.copy(a.pos).add(new THREE.Vector3(0, a.pos.y * 0.9, -a.pos.z * 0.4)); kam.sasar.copy(a.sasar)
      return terbang(a, 2.4)
    },
    keAtas() { penyu.visible = false; ikutPenyu = null; return terbang(poseAtas(), 1.6) },
    async pilih(k) {
      if (k === 'ALL') {
        penyu.visible = true
        await new Promise((ok) => { ikutPenyu = { mula: masa.value, tempoh: telefon ? 7.5 : 8.5, ok } })
        return terbang(poseAtas(), 1.4)
      }
      return terbang(posePulau(k), 2.4, 1.2)
    },
    // Terjun ke laut: kamera merendah ke permukaan air.
    terjun() {
      const s = kam.sasar.clone().setY(0)
      return terbang({ pos: s.clone().add(new THREE.Vector3(0, 0.15, 0.4)), sasar: s.clone().add(new THREE.Vector3(0, -0.5, -0.6)) }, 0.7)
    },
    // Kedudukan skrin (piksel) puncak pulau, untuk penanda HTML.
    projek(k, w, h) {
      v.copy(titik[k]); v.y = k === 'PTK' ? 0 : v.y + 0.12; v.project(camera)
      return { x: (v.x + 1) / 2 * w, y: (1 - v.y) / 2 * h, nampak: v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1 }
    },
    henti() { for (const x of buang) x.dispose?.() },
  }
}
