// © 2026 GMRSHK. Hak cipta terpelihara. Lihat HAK-CIPTA.md.
// Latar laut 3D untuk Mod Pembentangan (three.js, WebGL).
// Hanya hiasan: tiada data, tiada teks dari pengguna atau database.
//
//   const laut = await mulaLaut3D(canvas, { telefon, gagal })
//   laut.setAras('intro' | 'prelude' | 'islands' | 'years' | 'report' | 'closing')
//   laut.henti()
//
// Keselamatan pembentangan: jika WebGL tiada, konteks hilang, ralat semasa
// melukis, atau peranti terlalu perlahan walaupun resolusi sudah diturunkan,
// gagal() dipanggil dan pemanggil kembali ke latar 2D yang sedia ada.
import * as THREE from '../vendor/three-0.187.0/three.module.min.js'
import { binaBabak } from './babak3d.js'

// Warna kabus = warna latar di ufuk. Shader sendiri menulis warna terus ke
// skrin (tanpa tukar ruang warna), jadi nilai mentah sRGB digunakan di sana;
// bahan three (penyu) guna scene.fog dengan warna hex yang sama.
const KABUS_HEX = 0x06303b
const KABUS = new THREE.Vector3(0x06 / 255, 0x30 / 255, 0x3b / 255)
const KABUS_TUMPAT = 0.042

// Pecahan GLSL: kabus ikut jarak (bahan shader sendiri tidak guna kabus three).
const GLSL_KABUS = `
  uniform vec3 uKabusWarna;
  uniform float uKabus;
  vec3 kabus(vec3 c, float d) { float f = 1.0 - exp(-uKabus * uKabus * d * d); return mix(c, uKabusWarna, clamp(f, 0.0, 1.0)); }
`
const uKabus = () => ({ uKabusWarna: { value: KABUS }, uKabus: { value: KABUS_TUMPAT } })

// Kedudukan kamera bagi setiap bahagian pembentangan: [kedudukan, pandang ke].
const ARAS = {
  intro: [[0, 1.2, 12], [0, 3, -10]], // pandang sedikit ke bawah: babak di terumbu & permukaan kedua-dua kelihatan
  prelude: [[0, 0.6, 11], [0, 3, -10]],
  islands: [[0, 0, 10], [0, 1, -10]],
  years: [[0, -2.2, 9], [0, -3, -10]],
  report: [[1.5, -4, 8], [0, -5, -10]],
  closing: [[0, 3, 10], [0, 9, -10]],
  rumusan: [[0.4, 10.2, 7], [0, 13.6, -6]], // dekat permukaan: anak penyu berenang ke laut lepas
}
const RUMUSAN = 6 // indeks slaid Rumusan dalam laporan
const MALAP = { intro: 1, prelude: .9, islands: .95, years: .8, report: .55, closing: 1 }

export async function mulaLaut3D(canvas, { telefon = false, gagal = () => {} } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !telefon, alpha: false, powerPreference: 'high-performance' })
  renderer.setClearColor(KABUS_HEX)
  const prPenuh = Math.min(window.devicePixelRatio || 1, telefon ? 1.5 : 1.75)
  const prTangga = [prPenuh, Math.min(prPenuh, 1), 0.75]
  let prI = 0
  renderer.setPixelRatio(prTangga[prI])

  const scene = new THREE.Scene()
  scene.fog = new THREE.FogExp2(KABUS_HEX, KABUS_TUMPAT * 0.8)
  const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 220)
  camera.position.set(0, 1.2, 12)
  const pandang = new THREE.Vector3(0, 3, -10)
  const sasarPos = camera.position.clone(), sasarPandang = pandang.clone()
  const buang = [] // geometri, bahan, tekstur untuk dispose()
  const simpan = (x) => { buang.push(x); return x }
  const masa = { value: 0 }
  let peta = null, petaJanji = null, adegan = 'laut', arasKini = 'intro', urutan = 0 // peta 3D pulau (lihat bawah)
  let pantai = null, pantaiJanji = null, seksyenKini = 0, pulauKini = null // babak pantai: pilih tahun & laporan (pantai3d.js)

  // ---------- Latar: kecerunan dari permukaan (cerah) ke dasar (gelap) ----------
  scene.add(new THREE.Mesh(simpan(new THREE.SphereGeometry(150, 24, 16)), simpan(new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    vertexShader: `varying vec3 vP; void main() { vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    uniforms: { uKabusWarna: { value: KABUS } },
    fragmentShader: `varying vec3 vP; uniform vec3 uKabusWarna;
      void main() {
        // Hanya kelihatan di ufuk (permukaan & dasar menutup selebihnya): warna kabus
        // rata supaya tepi permukaan dan dasar lebur tanpa garis.
        gl_FragColor = vec4(uKabusWarna, 1.0);
      }`,
  }))))

  // ---------- Permukaan air dilihat dari bawah ----------
  // Seperti di bawah air sebenar: "tingkap Snell" (bulatan terang di atas kepala,
  // langit & matahari dibiaskan melalui riak) dan di luarnya pantulan dalaman
  // penuh (permukaan menjadi cermin gelap air di bawahnya).
  const permukaan = new THREE.Mesh(simpan(new THREE.PlaneGeometry(260, 260, 1, 1)), simpan(new THREE.ShaderMaterial({
    uniforms: { uMasa: masa, ...uKabus() }, side: THREE.DoubleSide, transparent: true, depthWrite: false,
    vertexShader: `varying vec3 vW; varying float vD;
      void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 mv = viewMatrix * w; vD = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uMasa; varying vec3 vW; varying float vD; ${GLSL_KABUS}
      // cerun riak (terbitan analitik gelombang sinus) -> normal permukaan
      vec2 cerun(vec2 p, float t) {
        float a = p.x * 1.3 + t * 0.9, b = p.y * 1.7 - t * 1.1, c = (p.x + p.y) * 0.9 + t * 0.6, d = (p.x - p.y) * 2.3 - t * 1.4;
        float cd = cos(d) * 1.15;
        return vec2(1.3 * cos(a) + 0.9 * cos(c) + cd, 1.7 * cos(b) + 0.9 * cos(c) - cd);
      }
      void main() {
        vec2 p = vW.xz * 0.22;
        float n = sin(p.x * 1.3 + uMasa * 0.9) + sin(p.y * 1.7 - uMasa * 1.1) + sin((p.x + p.y) * 0.9 + uMasa * 0.6) + sin((p.x - p.y) * 2.3 - uMasa * 1.4) * 0.5;
        float b = pow(0.5 + 0.5 * n / 3.5, 5.0);
        vec2 g = cerun(p, uMasa) * 0.05 + cerun(vW.xz * 0.9 + 3.0, uMasa * 1.6) * 0.018;
        vec3 N = normalize(vec3(g.x, -1.0, g.y));              // menghadap ke bawah (ke arah kita)
        vec3 I = normalize(vW - cameraPosition);
        float kos = max(-dot(I, N), 0.0);
        vec3 r = refract(I, N, 1.1);                           // air -> udara (dilebarkan sedikit supaya kelihatan dalam bingkai kamera)
        float tingkap = smoothstep(0.40, 0.48, kos);
        // Di dalam tingkap: langit cerah + matahari dibiaskan.
        vec3 langit = mix(vec3(0.42, 0.80, 0.88), vec3(0.80, 1.0, 1.0), clamp(r.y, 0.0, 1.0));
        langit += vec3(1.0, 0.97, 0.85) * pow(max(dot(normalize(r + vec3(0.0001)), normalize(vec3(-0.25, 0.9, -0.35))), 0.0), 40.0) * 0.9;
        // Di luar tingkap: cermin air dalam (pantulan dalaman penuh) + kilau riak.
        vec3 R = reflect(I, N);
        vec3 cermin = mix(vec3(0.06, 0.24, 0.29), vec3(0.15, 0.45, 0.49), smoothstep(-0.9, 0.0, R.y)) + vec3(0.40, 0.75, 0.78) * b * 0.85;
        float matahari = exp(-dot(vW.xz - vec2(-6.0, -30.0), vW.xz - vec2(-6.0, -30.0)) * 0.0016);
        cermin += vec3(0.35, 0.55, 0.55) * matahari * 0.5;
        // Tepi tingkap: cincin terang (ufuk dimampatkan), seperti dalam gambar bawah air sebenar.
        float cincin = exp(-pow((kos - 0.44) * 22.0, 2.0)) * 0.4;
        vec3 c = mix(cermin, langit, tingkap) + vec3(0.6, 0.95, 1.0) * cincin;
        gl_FragColor = vec4(mix(kabus(c, vD * 0.55), uKabusWarna, smoothstep(70.0, 125.0, length(vW.xz))), 1.0);
      }`,
  })))
  permukaan.rotation.x = Math.PI / 2
  permukaan.position.y = 15
  scene.add(permukaan)

  // ---------- Dasar laut dengan corak cahaya (caustics) ----------
  const dasar = new THREE.Mesh(simpan(new THREE.PlaneGeometry(220, 220, 1, 1)), simpan(new THREE.ShaderMaterial({
    uniforms: { uMasa: masa, ...uKabus() }, defines: telefon ? {} : { PELANGI: '' },
    vertexShader: `varying vec3 vW; varying float vD;
      void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 mv = viewMatrix * w; vD = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uMasa; varying vec3 vW; varying float vD; ${GLSL_KABUS}
      float kaustik(vec2 p) {
        float c = 0.0; vec2 q = p;
        for (int i = 0; i < 3; i++) {
          float fi = float(i);
          q += vec2(sin(q.y * 1.2 + uMasa * 0.55 + fi), cos(q.x * 1.1 - uMasa * 0.45 + fi * 1.7));
          c += 1.0 / (1.0 + 8.0 * abs(sin(q.x) * sin(q.y)));
        }
        return c / 3.0;
      }
      void main() {
        // Corak cahaya berpecah warna sedikit (merah/biru teranjak), seperti cahaya dibiaskan riak.
        vec2 kp = vW.xz * 0.32;
        float kg = kaustik(kp);
        #ifdef PELANGI
        vec3 k = pow(vec3(kaustik(kp + vec2(0.035, 0.02)), kg, kaustik(kp - vec2(0.035, 0.02))), vec3(3.0));
        #else
        vec3 k = vec3(pow(kg, 3.0));
        #endif
        float riak = 0.5 + 0.5 * sin(vW.x * 0.35 + sin(vW.z * 0.2) * 2.0);
        vec3 pasir = mix(vec3(0.035, 0.11, 0.12), vec3(0.06, 0.16, 0.16), riak);
        vec3 c = pasir + vec3(0.34, 0.74, 0.76) * k * 0.5;
        gl_FragColor = vec4(mix(kabus(c, vD), uKabusWarna, smoothstep(60.0, 105.0, length(vW.xz))), 1.0);
      }`,
  })))
  dasar.rotation.x = -Math.PI / 2
  dasar.position.y = -9
  scene.add(dasar)

  // ---------- Sinar cahaya dari permukaan ----------
  const sinarMat = (fasa) => simpan(new THREE.ShaderMaterial({
    uniforms: { uMasa: masa, uFasa: { value: fasa } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float uMasa; uniform float uFasa; varying vec2 vUv;
      void main() {
        float tepi = 1.0 - abs(vUv.x - 0.5) * 2.0;
        // jalur halus yang berkelip & bergerak, seperti cahaya melalui riak yang berubah
        float jalur = 0.55 + 0.45 * sin(vUv.x * 19.0 + uMasa * 0.9 + uFasa * 3.0) * sin(vUv.x * 7.0 - uMasa * 0.55 + uFasa);
        float a = pow(vUv.y, 1.6) * tepi * tepi * (0.12 + 0.06 * sin(uMasa * 0.6 + uFasa)) * (0.55 + 0.75 * jalur);
        gl_FragColor = vec4(vec3(0.70, 0.98, 0.95) * a, a);
      }`,
  }))
  const sinarGeo = simpan(new THREE.PlaneGeometry(1, 1))
  const sinar = []
  for (let i = 0; i < (telefon ? 7 : 11); i++) {
    const m = new THREE.Mesh(sinarGeo, sinarMat(i * 1.7))
    const lebar = 1.6 + Math.random() * 3.2, panjang = 26 + Math.random() * 10
    m.scale.set(lebar, panjang, 1)
    m.position.set(-22 + i * (44 / (telefon ? 7 : 11)) + Math.random() * 3, 15 - panjang / 2, -8 - Math.random() * 22)
    m.rotation.z = 0.22 + Math.random() * 0.12
    m.userData = { x0: m.position.x, fasa: Math.random() * 6 }
    scene.add(m); sinar.push(m)
  }

  // ---------- Rumpai laut melambai (InstancedMesh) ----------
  const bilRumpai = telefon ? 72 : 150
  const rumpaiGeo = simpan(new THREE.PlaneGeometry(1, 1, 1, 14))
  const fasaRumpai = new Float32Array(bilRumpai)
  const rumpai = new THREE.InstancedMesh(rumpaiGeo, simpan(new THREE.ShaderMaterial({
    uniforms: { uMasa: masa, ...uKabus() }, side: THREE.DoubleSide,
    vertexShader: `attribute float aFasa; uniform float uMasa; varying float vH; varying float vD; varying float vF; varying float vX;
      void main() {
        vec3 p = position; float h = p.y + 0.5; vH = h; vF = aFasa; vX = p.x * 2.0;
        p.x *= 1.0 - h * 0.65;
        p.x += sin(uMasa * 0.8 + aFasa + h * 2.2) * 0.5 * h * h + sin(uMasa * 1.7 + aFasa * 2.0) * 0.12 * h;
        vec4 w = modelMatrix * instanceMatrix * vec4(p, 1.0); vec4 mv = viewMatrix * w; vD = -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `uniform float uMasa; varying float vH; varying float vD; varying float vF; varying float vX; ${GLSL_KABUS}
      void main() {
        // pangkal gelap -> hujung hijau keemasan (cahaya permukaan menembusi daun nipis)
        vec3 c = mix(vec3(0.012, 0.06, 0.05), vec3(0.09, 0.34, 0.22), vH);
        c += vec3(0.30, 0.42, 0.10) * pow(vH, 3.0) * 0.55;
        c *= 0.82 + 0.18 * cos(vX * 3.1416);                     // urat tengah daun
        // kilau kecil bergerak di sepanjang daun (seperti cahaya riak mengenai daun)
        float k = pow(max(sin(vH * 70.0 + vF * 13.0 - uMasa * 1.7) * sin(vX * 9.0 + vF * 5.0 + uMasa * 0.8), 0.0), 24.0);
        c += vec3(0.55, 0.95, 0.80) * k * (0.25 + vH * 0.9);
        gl_FragColor = vec4(kabus(c, vD), 1.0);
      }`,
  })), bilRumpai)
  const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), sk = new THREE.Vector3(), ps = new THREE.Vector3()
  for (let i = 0; i < bilRumpai; i++) {
    const tinggi = 5 + Math.random() * 10
    const kelompok = Math.floor(i / 6), sudut = kelompok * 2.39
    const jarak = 12 + (kelompok % 5) * 6 + Math.random() * 4
    ps.set(Math.sin(sudut) * jarak * 1.3 + (Math.random() - .5) * 3, -9 + tinggi / 2, -Math.abs(Math.cos(sudut)) * jarak - 6 + (Math.random() - .5) * 3)
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * Math.PI)
    sk.set(0.5 + Math.random() * 0.5, tinggi, 1)
    rumpai.setMatrixAt(i, mtx.compose(ps, q, sk))
    fasaRumpai[i] = Math.random() * 6.28
  }
  rumpaiGeo.setAttribute('aFasa', new THREE.InstancedBufferAttribute(fasaRumpai, 1))
  rumpai.frustumCulled = false
  scene.add(rumpai)

  // ---------- Plankton bercahaya (bertindak balas pada tetikus / jari) ----------
  const bilZarah = telefon ? 650 : 1500
  const pos = new Float32Array(bilZarah * 3), saiz = new Float32Array(bilZarah), fasa = new Float32Array(bilZarah)
  for (let i = 0; i < bilZarah; i++) {
    pos[i * 3] = (Math.random() - .5) * 50
    pos[i * 3 + 1] = -9 + Math.random() * 23
    pos[i * 3 + 2] = -40 + Math.random() * 50
    saiz[i] = 0.6 + Math.pow(Math.random(), 3) * 2.6
    fasa[i] = Math.random()
  }
  const zarahGeo = simpan(new THREE.BufferGeometry())
  zarahGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  zarahGeo.setAttribute('aSaiz', new THREE.BufferAttribute(saiz, 1))
  zarahGeo.setAttribute('aFasa', new THREE.BufferAttribute(fasa, 1))
  const tuding = { value: new THREE.Vector3(0, 0, -100) }
  const zarahPr = { value: renderer.getPixelRatio() }
  const zarah = new THREE.Points(zarahGeo, simpan(new THREE.ShaderMaterial({
    uniforms: { uMasa: masa, uTuding: tuding, uPr: zarahPr }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute float aSaiz; attribute float aFasa; uniform float uMasa; uniform vec3 uTuding; uniform float uPr;
      varying float vCahaya; varying float vD;
      void main() {
        vec3 p = position;
        p.y = mod(p.y + 9.0 + uMasa * (0.12 + aFasa * 0.12), 23.0) - 9.0;
        p.x += sin(uMasa * 0.3 + aFasa * 6.28) * 0.7;
        p.z += cos(uMasa * 0.25 + aFasa * 5.0) * 0.7;
        vec3 d = p - uTuding; float k = smoothstep(3.6, 0.0, length(d));
        p += normalize(d + vec3(0.0001)) * k * 1.3;
        vCahaya = 0.32 + k * 1.6 + 0.22 * sin(uMasa * 2.0 + aFasa * 40.0);
        vec4 mv = modelViewMatrix * vec4(p, 1.0); vD = -mv.z;
        gl_PointSize = aSaiz * uPr * (150.0 / max(vD, 0.5));
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `varying float vCahaya; varying float vD;
      void main() {
        float a = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5));
        a *= vCahaya * exp(-0.0009 * vD * vD);
        gl_FragColor = vec4(vec3(0.50, 0.95, 1.0) * a, a);
      }`,
  })))
  zarah.frustumCulled = false
  scene.add(zarah)

  // ---------- Gelembung udara (terjun ke halaman tahun, pilih tahun) ----------
  // Kolam tetap: gelembung "hidup" naik ke permukaan, bergoyang, kemudian hilang.
  const GB = telefon ? 110 : 180
  const gbPos = new Float32Array(GB * 3), gbSaiz = new Float32Array(GB), gbA = new Float32Array(GB)
  const gb = Array.from({ length: GB }, () => ({ hidup: false, x: 0, y: 0, z: 0, vy: 0, umur: 0, hayat: 1, s: 1, f: 0 }))
  const gbGeo = simpan(new THREE.BufferGeometry())
  gbGeo.setAttribute('position', new THREE.BufferAttribute(gbPos, 3))
  gbGeo.setAttribute('aSaiz', new THREE.BufferAttribute(gbSaiz, 1))
  gbGeo.setAttribute('aA', new THREE.BufferAttribute(gbA, 1))
  const gelembung = new THREE.Points(gbGeo, simpan(new THREE.ShaderMaterial({
    uniforms: { uPr: zarahPr }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute float aSaiz; attribute float aA; uniform float uPr; varying float vA;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0); float d = max(-mv.z, 0.3);
        vA = aA * exp(-0.0012 * d * d);
        gl_PointSize = aSaiz * uPr * (260.0 / d);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `varying float vA;
      void main() {
        vec2 q = gl_PointCoord - 0.5; float r = length(q) * 2.0;
        if (r > 1.0) discard;
        float cincin = smoothstep(0.68, 0.9, r) * smoothstep(1.0, 0.9, r);
        float kilau = smoothstep(0.2, 0.0, length(q - vec2(-0.16, -0.18)));
        float a = (cincin * 0.85 + (1.0 - r) * 0.10 + kilau * 0.9) * vA;
        gl_FragColor = vec4(vec3(0.70, 1.0, 1.0) * a, a);
      }`,
  })))
  gelembung.frustumCulled = false
  scene.add(gelembung)
  let gbAda = false
  function sembur(n, pusat, sebar, laju = 1) {
    let k = 0
    for (const b of gb) {
      if (k >= n) break
      if (b.hidup) continue
      k++
      b.hidup = true; b.umur = -Math.random() * 0.5 * sebar.lambat
      b.x = pusat.x + (Math.random() - 0.5) * sebar.x; b.y = pusat.y + (Math.random() - 0.5) * sebar.y; b.z = pusat.z + (Math.random() - 0.5) * sebar.z
      b.s = 0.5 + Math.pow(Math.random(), 2.5) * 3.2; b.vy = (0.8 + Math.random() * 0.6 + b.s * 0.35) * laju
      b.hayat = 3 + Math.random() * 2.5; b.f = Math.random() * 6.28
    }
    gbAda = true
  }
  function kemasGelembung(dt, t) {
    if (!gbAda) return
    let ada = false
    for (let i = 0; i < GB; i++) {
      const b = gb[i]
      if (!b.hidup) { gbA[i] = 0; continue }
      ada = true
      b.umur += dt
      if (b.umur < 0) { gbA[i] = 0; continue }
      b.y += b.vy * dt; b.x += Math.sin(t * 5 + b.f) * 0.25 * dt * b.s
      const f = b.umur / b.hayat
      if (f >= 1 || b.y > 14) { b.hidup = false; gbA[i] = 0; continue }
      gbPos[i * 3] = b.x; gbPos[i * 3 + 1] = b.y; gbPos[i * 3 + 2] = b.z
      gbSaiz[i] = b.s * (1 + Math.sin(t * 9 + b.f) * 0.06)
      gbA[i] = Math.min(1, b.umur * 4) * (1 - Math.pow(f, 3))
    }
    gbGeo.attributes.position.needsUpdate = gbGeo.attributes.aSaiz.needsUpdate = gbGeo.attributes.aA.needsUpdate = true
    gbAda = ada
  }
  const gbTitik = new THREE.Vector3()
  // Terjun: tirai gelembung di hadapan kamera, naik melepasi kamera yang menyelam.
  const semburTerjun = () => sembur(telefon ? 55 : 130, gbTitik.set(0, -2, 2), { x: telefon ? 9 : 15, y: 14, z: 6, lambat: 1.4 }, 1.4)
  // Pilih tahun: gelembung dari titik skrin (ndc) yang ditekan.
  function semburDi(nx, ny) {
    pancar.setFromCamera(new THREE.Vector2(nx, ny), camera)
    pancar.ray.at(6, gbTitik)
    sembur(telefon ? 36 : 55, gbTitik, { x: 0.9, y: 0.6, z: 0.9, lambat: 0.3 }, 1.2)
  }

  // ---------- Penyu hijau (Chelonia mydas) ----------
  // Model dibina sendiri dalam kod (tiada fail model luar): tempurung bersisik
  // ikut corak penyu hijau, perut kuning pucat, kepala bersisik, sirip dayung
  // panjang yang "terbang" seperti penyu hijau sebenar berenang.
  scene.add(new THREE.HemisphereLight(0xaef0ff, 0x08202a, 1.5))
  const cahaya = new THREE.DirectionalLight(0xd8fbff, 1.9)
  cahaya.position.set(-4, 20, 6)
  scene.add(cahaya)

  // Bentuk tempurung dari atas: lebar di hadapan, tirus ke belakang.
  const lebarT = (t) => t < 0 ? 1 - 0.3 * Math.pow(-t, 1.6) : 1 - 0.1 * t * t
  const kanvas = (n, lukis) => {
    const c = document.createElement('canvas'); c.width = c.height = n
    lukis(c.getContext('2d'), n)
    const t = simpan(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4
    return t
  }
  // Corak sisik tempurung dalam ruang UV (u = melintang, v = membujur; v=1 kepala).
  const teksturTempurung = kanvas(512, (x, n) => {
    const uv = (sx, t) => [(0.5 + 0.5 * sx * lebarT(t)) * n, (1 - (0.5 + 0.5 * t)) * n]
    const poli = (titik, warna) => {
      const jalur = new Path2D()
      for (let i = 0; i < titik.length; i++) {
        const [a0, b0] = titik[i], [a1, b1] = titik[(i + 1) % titik.length]
        for (let k = 0; k < 6; k++) { const f = k / 6; jalur.lineTo(...uv(a0 + (a1 - a0) * f, b0 + (b1 - b0) * f)) }
      }
      jalur.closePath()
      const [cx, cy] = uv(titik.reduce((s, p) => s + p[0], 0) / titik.length, titik.reduce((s, p) => s + p[1], 0) / titik.length)
      const g = x.createRadialGradient(cx, cy, 2, cx, cy, n * 0.16)
      g.addColorStop(0, warna[0]); g.addColorStop(0.55, warna[1]); g.addColorStop(1, warna[2])
      x.fillStyle = g; x.fill(jalur)
      // jalur memancar khas penyu hijau
      x.save(); x.clip(jalur)
      for (let j = 0; j < 22; j++) {
        const sd = j / 22 * Math.PI * 2 + Math.random() * 0.25, r0 = n * (0.02 + Math.random() * 0.03)
        x.strokeStyle = `rgba(${Math.random() < .65 ? '30,20,8' : '150,120,60'},${0.06 + Math.random() * 0.1})`
        x.lineWidth = 1.5 + Math.random() * 4
        x.beginPath(); x.moveTo(cx + Math.cos(sd) * r0, cy + Math.sin(sd) * r0); x.lineTo(cx + Math.cos(sd) * n * 0.17, cy + Math.sin(sd) * n * 0.17); x.stroke()
      }
      // bintik gelap halus
      for (let j = 0; j < 10; j++) { x.fillStyle = `rgba(25,16,6,${0.1 + Math.random() * 0.15})`; x.beginPath(); x.arc(cx + (Math.random() - .5) * n * 0.2, cy + (Math.random() - .5) * n * 0.2, 2 + Math.random() * 6, 0, 7); x.fill() }
      x.restore()
      x.strokeStyle = 'rgba(200,180,125,.7)'; x.lineWidth = 3; x.stroke(jalur)
    }
    x.fillStyle = '#3d3218'; x.fillRect(0, 0, n, n)
    const W = [['#8a6a34', '#5c4520', '#34260f'], ['#7d6330', '#51401c', '#2f230e'], ['#94753f', '#664f26', '#3a2c14']]
    const vt = [0.86, 0.5, 0.16, -0.18, -0.52, -0.84]
    for (let i = 0; i < 5; i++) {
      const t0 = vt[i], t1 = vt[i + 1], m = (t0 + t1) / 2, w = i === 0 ? 0.22 : 0.3
      poli([[-w * 0.8, t0], [w * 0.8, t0], [w, m], [w * 0.8, t1], [-w * 0.8, t1], [-w, m]], W[i % 3])
    }
    const ct = [0.78, 0.34, -0.06, -0.44, -0.8]
    for (const sg of [1, -1]) for (let i = 0; i < 4; i++) {
      const t0 = ct[i], t1 = ct[i + 1], m = (vt[i + 1] + vt[i + 1]) / 2
      poli([[sg * 0.26, t0 - 0.06], [sg * 0.87, t0], [sg * 0.87, t1], [sg * 0.26, t1 - 0.04], [sg * 0.31, m]], W[(i + 1) % 3])
    }
    // sisik tepi (marginal)
    for (const sg of [1, -1]) for (let i = 0; i < 12; i++) {
      const t0 = 0.95 - i * 0.16, t1 = t0 - 0.16
      poli([[sg * 0.87, t0], [sg * 1.02, t0], [sg * 1.02, t1], [sg * 0.87, t1]], W[i % 3])
    }
  })
  // Sisik kecil kepala & sirip: gelap berbingkai kuning pucat.
  const teksturSisik = kanvas(256, (x, n) => {
    x.fillStyle = '#cdbb8a'; x.fillRect(0, 0, n, n)
    for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) {
      const cx = (c + (r % 2) * 0.5) * n / 8, cy = r * n / 8
      x.fillStyle = `rgb(${62 + Math.random() * 30},${50 + Math.random() * 22},${24 + Math.random() * 14})`
      x.beginPath()
      for (let s = 0; s < 6; s++) { const a = s / 6 * Math.PI * 2 + 0.5; x.lineTo(cx + Math.cos(a) * n / 15.2, cy + Math.sin(a) * n / 15.2) }
      x.closePath(); x.fill()
    }
  })
  teksturSisik.wrapS = teksturSisik.wrapT = THREE.RepeatWrapping
  const matTempurung = simpan(new THREE.MeshStandardMaterial({ map: teksturTempurung, roughness: 0.55, metalness: 0.05, emissive: 0x1a1206, emissiveIntensity: 0.5 }))
  const matPerut = simpan(new THREE.MeshStandardMaterial({ color: 0xe2d39a, roughness: 0.8, emissive: 0x2a2410, emissiveIntensity: 0.4 }))
  const matSisik = simpan(new THREE.MeshStandardMaterial({ map: teksturSisik, roughness: 0.7, emissive: 0x15100a, emissiveIntensity: 0.5 }))
  const matKulit = simpan(new THREE.MeshStandardMaterial({ color: 0xb8ad80, roughness: 0.85, emissive: 0x1c1a10, emissiveIntensity: 0.4 }))
  const matMata = simpan(new THREE.MeshStandardMaterial({ color: 0x050403, roughness: 0.2 }))

  // Tempurung (separuh sfera atas) dan perut (separuh bawah), dibentuk ikut lebarT.
  const bentukCangkerang = (geo, tinggi) => {
    const p = geo.attributes.position, uvA = geo.attributes.uv
    for (let i = 0; i < p.count; i++) {
      const t = p.getZ(i), lx = p.getX(i) * lebarT(t)
      const bonggol = 1 + 0.18 * Math.max(0, 1 - Math.abs(t + 0.05) * 1.4) // tinggi di tengah
      uvA.setXY(i, 0.5 + 0.5 * lx, 0.5 + 0.5 * t)
      p.setXYZ(i, lx * 1.0, p.getY(i) * tinggi * bonggol, t * 1.3)
    }
    geo.computeVertexNormals()
    return geo
  }
  const geoTempurung = simpan(bentukCangkerang(new THREE.SphereGeometry(1, 48, 20, 0, Math.PI * 2, 0, Math.PI / 2), 0.42))
  const geoPerut = simpan(bentukCangkerang(new THREE.SphereGeometry(0.97, 32, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), 0.2))
  const sfera = simpan(new THREE.SphereGeometry(1, 24, 16))
  const sferaSisi = simpan(new THREE.SphereGeometry(1, 24, 16).rotateZ(Math.PI / 2)) // kutub ke sisi: tiada corak 'bintang' di atas kepala
  // Sirip: bentuk dayung diekstrud nipis. Titik [x keluar, y ke depan].
  const geoSirip = (titik, tebal) => {
    const sh = new THREE.Shape(); sh.moveTo(...titik[0])
    sh.splineThru(titik.slice(1).map(([a, c]) => new THREE.Vector2(a, c))); sh.closePath()
    const g = new THREE.ExtrudeGeometry(sh, { depth: tebal, bevelEnabled: true, bevelThickness: tebal * 0.6, bevelSize: 0.03, bevelSegments: 2, curveSegments: 24 })
    g.translate(0, 0, -tebal / 2); g.rotateX(Math.PI / 2)
    const uvA = g.attributes.uv; for (let i = 0; i < uvA.count; i++) uvA.setXY(i, uvA.getX(i) * 1.3, uvA.getY(i) * 1.3)
    g.computeVertexNormals()
    return simpan(g)
  }
  const geoSiripDepan = geoSirip([[0, 0.2], [0.55, 0.22], [1.15, 0.05], [1.7, -0.32], [2.0, -0.62], [1.78, -0.6], [1.2, -0.38], [0.6, -0.22], [0, -0.17]], 0.05)
  const geoSiripBelakang = geoSirip([[0, 0.12], [0.3, 0.08], [0.52, -0.1], [0.62, -0.42], [0.36, -0.3], [0, -0.1]], 0.04)

  function buatPenyu() {
    const g = new THREE.Group()
    const badan = new THREE.Group(); g.add(badan)
    const m = (geo, mat, [sx, sy, sz], [px, py, pz], rx = 0) => {
      const o = new THREE.Mesh(geo, mat); o.scale.set(sx, sy, sz); o.position.set(px, py, pz); o.rotation.x = rx; badan.add(o); return o
    }
    m(geoTempurung, matTempurung, [1, 1, 1], [0, 0, 0])
    m(geoPerut, matPerut, [1, 1, 1], [0, 0.01, 0])
    m(sfera, matKulit, [0.26, 0.2, 0.3], [0, -0.02, 1.2])          // leher
    m(sferaSisi, matSisik, [0.27, 0.23, 0.36], [0, 0.04, 1.5], -0.12)  // kepala
    m(sferaSisi, matSisik, [0.17, 0.14, 0.17], [0, 0.0, 1.8])          // muncung
    for (const sg of [1, -1]) m(sfera, matMata, [0.045, 0.05, 0.05], [sg * 0.2, 0.1, 1.62])
    const sirip = (geo, x, z, cerminan, sudutY) => {
      const pangsi = new THREE.Group(); pangsi.position.set(x, -0.03, z); pangsi.rotation.order = 'YZX'
      const o = new THREE.Mesh(geo, matSisik); if (cerminan) o.scale.x = -1
      o.rotation.y = sudutY
      pangsi.add(o); badan.add(pangsi)
      return pangsi
    }
    g.userData.sirip = [
      sirip(geoSiripDepan, 0.66, 0.62, false, 0), sirip(geoSiripDepan, -0.66, 0.62, true, 0),
      sirip(geoSiripBelakang, 0.5, -0.95, false, -0.6), sirip(geoSiripBelakang, -0.5, -0.95, true, 0.6),
    ]
    g.userData.badan = badan
    return g
  }
  // Laluan elips: [pusat x, y, z, jejari x, jejari z, kelajuan (rad/s), fasa, saiz]
  const rawak = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647 })()
  const sempit = telefon ? 0.55 : 1
  const laluan = [
    [0, 2.2, -4, 12 * sempit, 6, 0.06, 0, 1.0],        // penyu utama, lalu dekat kamera
    [5 * sempit, -3.5, -14, 15 * sempit, 7, -0.045, 2, 1.1],
    [-7 * sempit, 6, -19, 15 * sempit, 7, 0.035, 4, 1.3],
  ]
  // Penyu lain: cukup dekat supaya tidak hilang dalam kabus, dan (skrin tegak) laluan lebih sempit
  // supaya tidak berenang keluar dari tepi skrin.
  for (let i = laluan.length; i < (telefon ? 8 : 14); i++) {
    laluan.push([(rawak() - 0.5) * 22 * sempit, -3.5 + rawak() * 10.5, -3 - rawak() * 17, (6 + rawak() * 12) * sempit, 3 + rawak() * 6,
      (rawak() < 0.5 ? -1 : 1) * (0.03 + rawak() * 0.04), rawak() * 6.28, 0.6 + rawak() * 0.7])
  }
  const penyu = laluan.map(([x, y, z, rx, rz, w, f, s]) => {
    const p = buatPenyu(); p.scale.setScalar(s)
    p.userData.l = { x, y, z, rx, rz, w, f, kayuh: 1.6 + rawak() * 0.8 }
    scene.add(p)
    return p
  })
  const kini = new THREE.Vector3(), depan = new THREE.Vector3()
  // Kayuhan "terbang": sirip depan turun-naik, sapu ke belakang & berpusing.
  function kayuhPenyu(p, t, f, kadar = 2) {
    const ph = t * kadar + f, kuasa = Math.sin(ph), sapu = Math.cos(ph)
    const [kd, kr, bd, br] = p.userData.sirip
    kd.rotation.z = 0.15 + kuasa * 0.75; kr.rotation.z = -0.15 - kuasa * 0.75
    kd.rotation.y = -0.15 + sapu * 0.35; kr.rotation.y = 0.15 - sapu * 0.35
    kd.rotation.x = sapu * 0.45; kr.rotation.x = sapu * 0.45
    bd.rotation.z = 0.1 + Math.sin(ph + 1.2) * 0.18; br.rotation.z = -0.1 - Math.sin(ph + 1.2) * 0.18
    const b = p.userData.badan
    b.position.y = -kuasa * 0.06; b.rotation.x = sapu * 0.05
  }
  const kedudukan = (l, t, out) => out.set(l.x + Math.sin(l.w * t + l.f) * l.rx, l.y + Math.sin(l.w * t * 2.3 + l.f) * 1.4, l.z + Math.cos(l.w * t + l.f) * l.rz)
  // ---------- Kawanan ikan kecil (InstancedMesh) ----------
  // Badan perak, belakang biru gelap; ekor dilibas dalam shader. Setiap kawanan
  // mengikut laluan Lissajous; ikan berpusar perlahan di sekeliling pusat kawanan.
  const geoIkan = (() => {
    const badan = new THREE.SphereGeometry(0.5, 10, 6).toNonIndexed()
    badan.scale(0.22, 0.42, 1)
    const ekor = new THREE.BufferGeometry()
    ekor.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.42, 0, 0.2, -0.78, 0, -0.2, -0.78], 3))
    ekor.computeVertexNormals()
    const gabung = (a) => { const out = []; for (const g of [badan, ekor]) out.push(...g.attributes[a].array); return new THREE.Float32BufferAttribute(out, 3) }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', gabung('position')); g.setAttribute('normal', gabung('normal'))
    const p = g.attributes.position, warna = []
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i), w = THREE.MathUtils.smoothstep(y, -0.04, 0.12)
      warna.push(0.86 - w * 0.74, 0.92 - w * 0.62, 0.95 - w * 0.47) // perut perak -> belakang biru
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(warna, 3))
    badan.dispose(); ekor.dispose()
    return simpan(g)
  })()
  const matIkan = simpan(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.35, roughness: 0.32, side: THREE.DoubleSide }))
  matIkan.userData.kunci = 'ikan'
  matIkan.onBeforeCompile = (sh) => {
    sh.uniforms.uMasaI = masa
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uMasaI;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float lib = sin(uMasaI * 11.0 + float(gl_InstanceID) * 1.7);
        transformed.x += lib * 0.16 * pow(max(-transformed.z + 0.1, 0.0), 1.6);`)
  }
  const kawanan = [
    { n: telefon ? 70 : 110, pusat: [-4, 5.5, -15], j: [13 * sempit, 2.2, 6], w: 0.075, f: 0, sebar: [2.6, 0.9, 1.8], s: 0.42 },
    ...(telefon ? [] : [{ n: 90, pusat: [7, -1.5, -24], j: [16, 1.6, 7], w: -0.055, f: 2.4, sebar: [3.2, 1.1, 2.2], s: 0.5 }]),
  ].map(k => {
    const m = new THREE.InstancedMesh(geoIkan, matIkan, k.n)
    m.frustumCulled = false
    k.m = m
    k.ikan = Array.from({ length: k.n }, () => ({
      o: new THREE.Vector3((rawak() - .5) * 2, (rawak() - .5) * 2, (rawak() - .5) * 2).multiply(new THREE.Vector3(...k.sebar)),
      f: rawak() * 6.28, s: k.s * (0.75 + rawak() * 0.5), l: rawak() * 0.5,
    }))
    scene.add(m)
    return k
  })
  const ikP = new THREE.Vector3(), ikD = new THREE.Vector3(), ikM = new THREE.Matrix4(), ikS = new THREE.Vector3(), ikQ = new THREE.Quaternion(), ATAS = new THREE.Vector3(0, 1, 0)
  const laluanKawanan = (k, t, out) => out.set(
    k.pusat[0] + Math.sin(k.w * t + k.f) * k.j[0],
    k.pusat[1] + Math.sin(k.w * t * 2.1 + k.f) * k.j[1],
    k.pusat[2] + Math.sin(k.w * t * 2 + k.f * 1.3) * k.j[2])
  function kemasKawanan(t) {
    for (const k of kawanan) {
      for (let i = 0; i < k.n; i++) {
        const ik = k.ikan[i], tt = t - ik.l, a = tt * 0.25 + ik.f
        // pusaran kecil di sekeliling pusat kawanan
        const ox = ik.o.x * Math.cos(a * 0.3) - ik.o.z * Math.sin(a * 0.3), oz = ik.o.x * Math.sin(a * 0.3) + ik.o.z * Math.cos(a * 0.3)
        laluanKawanan(k, tt, ikP).add(ikS.set(ox + Math.sin(a * 1.3) * 0.25, ik.o.y + Math.sin(a * 1.7) * 0.18, oz))
        laluanKawanan(k, tt + 0.35, ikD).add(ikS.set(ox + Math.sin((a + 0.09) * 1.3) * 0.25, ik.o.y + Math.sin((a + 0.09) * 1.7) * 0.18, oz))
        ikM.lookAt(ikD, ikP, ATAS) // paksi +z ke arah gerak
        ikQ.setFromRotationMatrix(ikM)
        k.m.setMatrixAt(i, ikM.compose(ikP, ikQ, ikS.setScalar(ik.s)))
      }
      k.m.instanceMatrix.needsUpdate = true
    }
  }
  kemasKawanan(0)
  // Lima babak penyu (tidur, makan, bernafas, stesen pembersihan, anak penyu): babak3d.js
  const babak = binaBabak(THREE, scene, { telefon, simpan, buatPenyu, kayuhPenyu, sembur, GLSL_KABUS, uKabus, masa })

  // ---------- Corak cahaya (caustics) pada penyu, batu & karang ----------
  // Riak permukaan memfokus cahaya matahari: jaring cahaya bergerak jatuh pada
  // bahagian atas setiap objek, lebih kuat dekat permukaan. Bahan penyu dikongsi
  // dengan babak pantai & peta: uKaustik = 0 semasa melukis babak darat itu.
  const kaustikKuat = { value: 1 }
  // Pasca-proses: laut dilukis ke sasaran (linear). Shader sendiri menulis nilai sRGB terus,
  // jadi bahan three ditukar ke sRGB juga (uKeSRGB = 1 hanya semasa lukisan itu) supaya
  // hasilnya sama seperti melukis terus ke skrin.
  const keSRGB = { value: 0 }
  const GLSL_SRGB = `#include <colorspace_fragment>
    if (uKeSRGB > 0.5) {
      // Sasaran apungan menyimpan nilai melampau (Inf/NaN dari sorotan spekular) yang
      // skrin biasa potong sendiri: bersihkan di sini supaya kilauan tidak menyebarkannya.
      gl_FragColor.rgb = any(isnan(gl_FragColor.rgb)) ? vec3(0.0) : clamp(gl_FragColor.rgb, 0.0, 16.0);
      gl_FragColor = sRGBTransferOETF(gl_FragColor);
    }`
  const tambahSRGB = (mat) => {
    mat.customProgramCacheKey = () => 'srgb'
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uKeSRGB = keSRGB
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uKeSRGB;').replace('#include <colorspace_fragment>', GLSL_SRGB)
    }
  }
  const tambahKaustik = (mat) => {
    const asal = mat.onBeforeCompile, kunci = 'kaustik' + (mat.userData.kunci || '')
    mat.customProgramCacheKey = () => kunci
    mat.onBeforeCompile = (sh, r) => {
      asal.call(mat, sh, r)
      sh.uniforms.uMasaK = masa; sh.uniforms.uKaustik = kaustikKuat; sh.uniforms.uKeSRGB = keSRGB
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vKW;')
        .replace('#include <project_vertex>', `#include <project_vertex>
          vec4 kw = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
          kw = instanceMatrix * kw;
          #endif
          vKW = (modelMatrix * kw).xyz;`)
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
          uniform float uMasaK; uniform float uKaustik; uniform float uKeSRGB; varying vec3 vKW;
          float kaustikK(vec2 p) {
            float c = 0.0; vec2 q = p;
            for (int i = 0; i < 3; i++) {
              float fi = float(i);
              q += vec2(sin(q.y * 1.2 + uMasaK * 0.55 + fi), cos(q.x * 1.1 - uMasaK * 0.45 + fi * 1.7));
              c += 1.0 / (1.0 + 8.0 * abs(sin(q.x) * sin(q.y)));
            }
            return c / 3.0;
          }`)
        .replace('#include <opaque_fragment>', `if (uKaustik > 0.0) {
            vec3 nW = inverseTransformDirection(normal, viewMatrix);
            float atas = clamp(nW.y * 0.75 + 0.25, 0.0, 1.0);
            float k = pow(kaustikK((vKW.xz + vKW.y * 0.3) * 1.5), 3.0);
            float cetek = 0.45 + 0.9 * smoothstep(-9.0, 15.0, vKW.y);
            outgoingLight += (diffuseColor.rgb * vec3(3.0, 5.0, 5.0) + vec3(0.06, 0.16, 0.16)) * k * atas * cetek * uKaustik;
          }
          #include <opaque_fragment>`)
        .replace('#include <colorspace_fragment>', GLSL_SRGB)
    }
  }
  {
    const dah = new Set()
    scene.traverse(o => {
      for (const m of [o.material].flat()) {
        if (!m || dah.has(m) || m.isShaderMaterial) continue
        dah.add(m); m.isMeshStandardMaterial ? tambahKaustik(m) : tambahSRGB(m)
      }
    })
  }

  // ---------- Tetikus / jari ----------
  const ndc = new THREE.Vector2(0, 0), ndcSasar = new THREE.Vector2(0, 0)
  const pancar = new THREE.Raycaster(), satah = new THREE.Plane(new THREE.Vector3(0, 0, 1), 2)
  const onGerak = (e) => {
    const r = canvas.getBoundingClientRect()
    ndcSasar.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
  }
  window.addEventListener('pointermove', onGerak, { passive: true })
  window.addEventListener('pointerdown', onGerak, { passive: true })

  // ---------- Pasca-proses: warna air ikut arah, kilauan (bloom), vignet ----------
  // Teknik diilhamkan oleh Abyssal Garden (github.com/Noniv/abyssal-garden, lesen MIT,
  // © 2026 Maksymilian Dendura): kabus serap ikut saluran warna (merah hilang dahulu),
  // cahaya terserak ke arah matahari, kilauan, bahu nada lembut, vignet dan dither.
  // Kod ditulis semula untuk three.js / WebGL.
  const apungan = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float')
  const jenisRT = apungan ? THREE.HalfFloatType : THREE.UnsignedByteType
  const rtDalam = simpan(new THREE.DepthTexture(1, 1))
  const rtUtama = simpan(new THREE.WebGLRenderTarget(1, 1, { type: jenisRT, samples: telefon ? 0 : 4, depthTexture: rtDalam }))
  const rtKilau = [0, 1, 2, 3].map(() => simpan(new THREE.WebGLRenderTarget(1, 1, { type: jenisRT, depthBuffer: false })))
  const pCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), pScene = new THREE.Scene()
  const pQuad = new THREE.Mesh(simpan(new THREE.PlaneGeometry(2, 2)))
  pQuad.frustumCulled = false; pScene.add(pQuad)
  const V_PENUH = `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`
  // Nilai tidak sah (NaN/Inf) dibuang; nilai terlalu tinggi dihadkan.
  const GLSL_BERSIH = `vec3 bersih(vec3 c) { return any(isnan(c)) ? vec3(0.0) : clamp(c, 0.0, 16.0); }`
  const matTerang = simpan(new THREE.ShaderMaterial({
    uniforms: { tSumber: { value: null }, uLangkah: { value: new THREE.Vector2() } }, vertexShader: V_PENUH, depthTest: false, depthWrite: false,
    fragmentShader: `uniform sampler2D tSumber; uniform vec2 uLangkah; varying vec2 vUv; ${GLSL_BERSIH}
      void main() {
        vec3 c = (bersih(texture2D(tSumber, vUv + uLangkah * vec2(-1.0, -1.0)).rgb) + bersih(texture2D(tSumber, vUv + uLangkah * vec2(1.0, -1.0)).rgb)
                + bersih(texture2D(tSumber, vUv + uLangkah * vec2(-1.0, 1.0)).rgb) + bersih(texture2D(tSumber, vUv + uLangkah * vec2(1.0, 1.0)).rgb)) * 0.25;
        c = min(c, vec3(4.0)); // satu piksel sangat terang tidak boleh menjadi tompok besar
        float l = max(c.r, max(c.g, c.b));
        gl_FragColor = vec4(c * smoothstep(0.68, 1.05, l), 1.0);
      }`,
  }))
  const matKabur = simpan(new THREE.ShaderMaterial({
    uniforms: { tSumber: { value: null }, uArah: { value: new THREE.Vector2() } }, vertexShader: V_PENUH, depthTest: false, depthWrite: false,
    fragmentShader: `uniform sampler2D tSumber; uniform vec2 uArah; varying vec2 vUv;
      void main() {
        // Gaussian 9 ketuk melalui 5 bacaan (penapis linear)
        vec3 c = texture2D(tSumber, vUv).rgb * 0.227027;
        c += (texture2D(tSumber, vUv + uArah * 1.384615).rgb + texture2D(tSumber, vUv - uArah * 1.384615).rgb) * 0.316216;
        c += (texture2D(tSumber, vUv + uArah * 3.230769).rgb + texture2D(tSumber, vUv - uArah * 3.230769).rgb) * 0.070270;
        gl_FragColor = vec4(c, 1.0);
      }`,
  }))
  const matGabung = simpan(new THREE.ShaderMaterial({
    uniforms: {
      tWarna: { value: rtUtama.texture }, tDalam: { value: rtDalam }, tK1: { value: rtKilau[1].texture }, tK2: { value: rtKilau[3].texture },
      uProjSongsang: { value: camera.projectionMatrixInverse }, uKamDunia: { value: camera.matrixWorld },
      uKabusAsal: { value: KABUS }, uTumpat: { value: KABUS_TUMPAT * 0.9 }, uKilau: { value: 1 },
      uMatahari: { value: new THREE.Vector3(-0.25, 0.9, -0.35).normalize() },
    },
    vertexShader: V_PENUH, depthTest: false, depthWrite: false,
    fragmentShader: `uniform sampler2D tWarna; uniform sampler2D tDalam; uniform sampler2D tK1; uniform sampler2D tK2;
      uniform mat4 uProjSongsang; uniform mat4 uKamDunia; uniform vec3 uKabusAsal; uniform float uTumpat; uniform float uKilau; uniform vec3 uMatahari;
      varying vec2 vUv; ${GLSL_BERSIH}
      void main() {
        vec3 c = bersih(texture2D(tWarna, vUv).rgb);
        // jarak & arah pandangan setiap piksel (dari penimbal kedalaman)
        float z = texture2D(tDalam, vUv).x;
        vec4 v = uProjSongsang * vec4(vUv * 2.0 - 1.0, z * 2.0 - 1.0, 1.0); v.xyz /= v.w;
        float d = length(v.xyz);
        vec3 arah = normalize((uKamDunia * vec4(v.xyz, 0.0)).xyz);
        // Warna air ikut arah: ke bawah biru nila pekat, ke ufuk hijau-biru, ke atas firus terang,
        // ditambah cahaya terserak ke arah matahari (serakan ke depan).
        vec3 air = mix(vec3(0.008, 0.050, 0.115), uKabusAsal, smoothstep(-0.45, 0.04, arah.y));
        air = mix(air, vec3(0.07, 0.36, 0.44), smoothstep(0.0, 0.85, arah.y));
        float mu = max(dot(arah, uMatahari), 0.0);
        air += vec3(0.30, 0.55, 0.52) * (pow(mu, 4.0) * 0.16 + pow(mu, 20.0) * 0.22);
        // Kabus bahan sedia ada dianggar semula; warna ratanya diganti warna ikut arah.
        // Merah diserap lebih cepat dari hijau & biru: objek jauh menjadi lebih biru.
        float dd = uTumpat * uTumpat * d * d;
        float F = 1.0 - exp(-dd);
        c += (air - uKabusAsal) * F;
        c *= mix(vec3(1.0), vec3(0.72, 0.96, 1.04), clamp(1.0 - exp(-dd * 2.2), 0.0, 1.0) * (1.0 - F));
        // kilauan
        c += (bersih(texture2D(tK1, vUv).rgb) * 0.45 + bersih(texture2D(tK2, vUv).rgb) * 0.7) * uKilau;
        // bahu nada lembut: tiada potongan keras pada sorotan
        vec3 b = max(c - 0.8, 0.0); c = min(c, 0.8) + 0.2 * (1.0 - exp(-b * 5.0));
        // kontras & ketepuan sedikit, vignet
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c = max(mix(vec3(l), c, 1.1), 0.0);
        c = mix(c, c * c * (3.0 - 2.0 * c), 0.18);
        vec2 q = vUv - 0.5; c *= 1.0 - dot(q, q) * 0.62;
        // dither (elak jalur warna pada projektor)
        float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        c = any(isnan(c)) ? vec3(0.0) : clamp(c, 0.0, 1.0);
        gl_FragColor = vec4(c + (n - 0.5) / 255.0, 1.0);
      }`,
  }))
  let pasca = true
  const laluan2 = (mat, sasar) => { pQuad.material = mat; renderer.setRenderTarget(sasar); renderer.render(pScene, pCam) }
  function lukisLaut() {
    if (!pasca) { renderer.render(scene, camera); return }
    keSRGB.value = 1
    renderer.setRenderTarget(rtUtama); renderer.render(scene, camera)
    keSRGB.value = 0
    const [k0, k1, k2, k3] = rtKilau
    matTerang.uniforms.tSumber.value = rtUtama.texture; matTerang.uniforms.uLangkah.value.set(1 / rtUtama.width, 1 / rtUtama.height)
    laluan2(matTerang, k0)
    const kabur = (dari, ke, x, y) => { matKabur.uniforms.tSumber.value = dari.texture; matKabur.uniforms.uArah.value.set(x / dari.width, y / dari.height); laluan2(matKabur, ke) }
    kabur(k0, k1, 1, 0); kabur(k1, k0, 0, 1); kabur(k0, k1, 1.6, 0) // k1: kilau dekat (1/4)
    kabur(k1, k2, 0, 1.6)
    kabur(k2, k3, 1, 0); kabur(k3, k2, 0, 1); kabur(k2, k3, 1.5, 0.5) // k3: kilau lebar (1/8)
    laluan2(matGabung, null)
  }
  const ukur = new THREE.Vector2()
  const saizPasca = () => {
    renderer.getDrawingBufferSize(ukur)
    const w = Math.max(1, ukur.x), h = Math.max(1, ukur.y)
    rtUtama.setSize(w, h)
    rtKilau[0].setSize(Math.ceil(w / 4), Math.ceil(h / 4)); rtKilau[1].setSize(Math.ceil(w / 4), Math.ceil(h / 4))
    rtKilau[2].setSize(Math.ceil(w / 8), Math.ceil(h / 8)); rtKilau[3].setSize(Math.ceil(w / 8), Math.ceil(h / 8))
  }

  // ---------- Saiz ----------
  const ubahSaiz = () => {
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    // Skrin potret (telefon): undur sedikit supaya pemandangan tidak terlalu sempit.
    camera.fov = w / h < 0.8 ? 72 : 55
    camera.updateProjectionMatrix()
    saizPasca()
    peta?.ubahSaiz(w, h)
    pantai?.ubahSaiz(w, h)
  }
  const ro = new ResizeObserver(ubahSaiz); ro.observe(canvas); ubahSaiz()

  // ---------- Gelung lukis + pengawal prestasi ----------
  let raf = 0, berhenti = false, akhir = performance.now(), mulaT = akhir
  let malap = 1, malapSasar = 1, kilat = 0, kilatAnim = null, tapisLama = ''
  let jumlahDt = 0, bilBingkai = 0, lambatBerturut = 0
  const paksa = !!window.__laut3dPaksa // ujian sahaja: jangan jatuh ke 2D kerana pelayar ujian perlahan
  const tamat = (sebab) => { if (berhenti) return; henti(); gagal(sebab) }
  const onHilang = (e) => { e.preventDefault(); tamat('konteks WebGL hilang') }
  canvas.addEventListener('webglcontextlost', onHilang)

  function bingkai(now) {
    if (berhenti) return
    raf = requestAnimationFrame(bingkai)
    if (document.hidden) { akhir = now; return }
    const dt = Math.min(0.1, (now - akhir) / 1000); akhir = now
    try {
      masa.value += dt
      const t = masa.value
      // kamera menuju sasaran aras + hanyut perlahan + paralaks tetikus
      ndc.lerp(ndcSasar, 1 - Math.exp(-dt * 3))
      const k = 1 - Math.exp(-dt * 1.1)
      camera.position.lerp(sasarPos, k)
      pandang.lerp(sasarPandang, k)
      camera.position.x += (Math.sin(t * 0.13) * 0.6 + ndc.x * 0.8 - (camera.position.x - sasarPos.x)) * 0.02
      camera.lookAt(pandang.x + ndc.x * 1.5, pandang.y + ndc.y * 1.0 + Math.sin(t * 0.21) * 0.3, pandang.z)
      // titik tuding dalam dunia (untuk plankton)
      pancar.setFromCamera(ndc, camera)
      pancar.ray.intersectPlane(satah, tuding.value)
      for (const s of sinar) s.position.x = s.userData.x0 + Math.sin(t * 0.15 + s.userData.fasa) * 1.2
      for (const p of penyu) {
        const l = p.userData.l
        kedudukan(l, t, kini); kedudukan(l, t + 0.6, depan)
        p.position.copy(kini); p.lookAt(depan)
        // condong ketika membelok (arah pusingan laluan)
        p.rotateZ(-Math.sign(l.w) * 0.22)
        kayuhPenyu(p, t, l.f, l.kayuh)
      }
      babak.kemas(t, dt)
      // Kilat peralihan (naik ke permukaan / terjun) + kecerahan ikut aras.
      kemasGelembung(dt, t)
      malap += (malapSasar - malap) * (1 - Math.exp(-dt * 2.5))
      if (kilatAnim) {
        const f = Math.min(1, (t - kilatAnim.mula) / kilatAnim.tempoh)
        kilat = kilatAnim.dari + (kilatAnim.ke - kilatAnim.dari) * f
        if (f >= 1) { const ok = kilatAnim.ok; kilatAnim = null; ok() }
      }
      const tapis = `brightness(${(malap * (1 + kilat * 1.8)).toFixed(3)}) saturate(${(1 - kilat * 0.5).toFixed(3)})`
      if (tapis !== tapisLama) { canvas.style.filter = tapis; tapisLama = tapis }
      if (adegan === 'peta' && peta) { kaustikKuat.value = 0; peta.kemas(dt, t, ndc); renderer.render(peta.scene, peta.camera) }
      else if (adegan === 'pantai' && pantai) { kaustikKuat.value = 0; pantai.kemas(dt, t, ndc); renderer.render(pantai.scene, pantai.camera) }
      else { kaustikKuat.value = 1; kemasKawanan(t); lukisLaut() }
    } catch (err) { tamat(err?.message || 'ralat melukis'); return }

    // Prestasi: selepas 2 s, purata setiap ~2 s. Lambat (< ~24 fps) => resolusi
    // turun; masih lambat pada tangga terendah => kembali ke 2D.
    if (paksa || now - mulaT < 2000) return
    jumlahDt += dt; bilBingkai++
    if (jumlahDt < 2) return
    const purata = jumlahDt / bilBingkai; jumlahDt = 0; bilBingkai = 0
    if (purata <= 1 / 24) { lambatBerturut = 0; return }
    if (prI < prTangga.length - 1) { prI++; renderer.setPixelRatio(prTangga[prI]); zarahPr.value = renderer.getPixelRatio(); ubahSaiz(); return }
    if (pasca) { pasca = false; return } // sebelum menyerah: matikan pasca-proses dahulu
    if (++lambatBerturut >= 2) tamat('peranti terlalu perlahan')
  }
  raf = requestAnimationFrame(bingkai)

  // ---------- Peta 3D pulau (peta3d.js) ----------
  // Halaman "Pilih pulau": kamera naik ke permukaan, kilat, peta satelit 3D.
  // Keluar: kamera terjun ke laut, kilat, kembali ke bawah air.
  function sediakanPeta() {
    petaJanji ||= import('./peta3d.js')
      .then(m => m.binaPeta(THREE, renderer, { telefon, buatPenyu, kayuhPenyu, asas: import.meta.url }))
      .then(p => {
        if (berhenti) { p.henti(); return false }
        peta = p; peta.ubahSaiz(canvas.clientWidth || innerWidth, canvas.clientHeight || innerHeight)
        if (arasKini === 'islands' && adegan === 'laut') setAras('islands')
        sediakanPantai() // pantai dimuat selepas peta (tidak berebut rangkaian)
        return true
      })
      .catch(err => { console.warn('Peta 3D tidak dapat dimuat:', err?.message || err); sediakanPantai(); return false })
    return petaJanji
  }
  // Babak pantai: dimuat di latar belakang; jika gagal, tahun & laporan kekal di bawah laut.
  function sediakanPantai() {
    pantaiJanji ||= import('./pantai3d.js')
      .then(m => m.binaPantai(THREE, renderer, { telefon, buatPenyu, kayuhPenyu, asas: import.meta.url }))
      .then(p => {
        if (berhenti) { p.henti(); return false }
        pantai = p; pantai.ubahSaiz(canvas.clientWidth || innerWidth, canvas.clientHeight || innerHeight)
        return true
      })
      .catch(err => { console.warn('Babak pantai tidak dapat dimuat:', err?.message || err); return false })
    return pantaiJanji
  }
  // Skrin memuat Mod Pembentangan: muat peta & pantai, kemudian sediakan semua shader dan
  // tekstur di GPU (termasuk objek tersembunyi) supaya tiada sentakan semasa pembentangan.
  async function sediakanSemua(lapor = () => {}) {
    lapor(0.45, 'Peta tiga pulau')
    await sediakanPeta()
    lapor(0.65, 'Pantai & model')
    await sediakanPantai()
    if (berhenti) return
    lapor(0.82, 'Menyediakan grafik')
    const rt = new THREE.WebGLRenderTarget(64, 64)
    const babakSemua = [[scene, camera]]
    if (peta) babakSemua.push([peta.scene, peta.camera])
    if (pantai) babakSemua.push([pantai.scene, pantai.camera])
    for (const [i, [sc, cam]] of babakSemua.entries()) {
      const sorok = []
      sc.traverse(o => { if (!o.visible) { sorok.push(o); o.visible = true } })
      try {
        if (renderer.extensions.has('KHR_parallel_shader_compile')) await renderer.compileAsync(sc, cam)
        else renderer.compile(sc, cam)
        renderer.setRenderTarget(rt); renderer.render(sc, cam) // muat naik tekstur & penimbal
      } catch (e) { console.warn('Pra-kompil 3D:', e?.message || e) }
      finally { renderer.setRenderTarget(null); for (const o of sorok) o.visible = false }
      lapor(0.82 + 0.18 * (i + 1) / babakSemua.length, 'Menyediakan grafik')
      await new Promise(r => requestAnimationFrame(r))
    }
    rt.dispose()
  }
  const kilatKe = (ke, tempoh) => new Promise(ok => {
    if (kilatAnim) kilatAnim.ok()
    kilatAnim = { dari: kilat, ke, mula: masa.value, tempoh, ok }
  })
  async function masukPeta(n) {
    sasarPos.set(0, 13.6, 4); sasarPandang.set(0, 17, -8) // naik ke permukaan
    await kilatKe(1, 0.85)
    if (n !== urutan) return
    adegan = 'peta'
    const siap = peta.masuk()
    await kilatKe(0, 0.8)
    await siap
  }
  async function keluarPeta(n, aras) {
    await Promise.all([peta.terjun(), kilatKe(1, 0.7)])
    if (n !== urutan) return
    adegan = 'laut'
    const a = ARAS[aras] || ARAS.islands
    if (aras === 'years') semburTerjun()
    camera.position.set(a[0][0], 12.5, a[0][2] + 2); pandang.set(a[1][0], 6, a[1][2]) // mula dekat permukaan, terjun ke bawah
    sasarPos.set(...a[0]); sasarPandang.set(...a[1])
    await kilatKe(0, 0.9)
  }
  // Ke pantai (dari peta: kilat semasa zum ke pulau; dari laut: naik ke permukaan dahulu).
  // Kilat putih, atau gelap bagi pulau yang babaknya waktu malam (seperti senja jatuh).
  async function masukPantai(n, aras) {
    const k = pantai.kilatUntuk(pulauKini)
    if (adegan === 'laut') { sasarPos.set(0, 13.6, 4); sasarPandang.set(0, 17, -8); await kilatKe(k, 0.85) }
    else await kilatKe(k, 0.6)
    if (n !== urutan) return
    adegan = 'pantai'
    pantai.masuk(aras, seksyenKini, pulauKini)
    await kilatKe(0, 1.1)
  }
  // Penutup: kamera naik dari Rumusan menembusi permukaan, muncul di laut lepas waktu fajar.
  async function naikKePenutup(n) {
    sasarPos.set(0, 14.4, 6); sasarPandang.set(0, 19, -4)
    await new Promise(ok => setTimeout(ok, 1300))
    if (n !== urutan) return
    await kilatKe(1, 0.7)
    if (n !== urutan) return
    adegan = 'pantai'
    pantai.masuk('penutup')
    await kilatKe(0, 1.6)
  }
  async function pantaiKePeta(n) {
    await kilatKe(pantai.kilatUntuk(pulauKini), 0.55)
    if (n !== urutan) return
    adegan = 'peta'
    const siap = peta.masuk()
    await kilatKe(0, 0.8)
    await siap
  }
  async function pantaiKeLaut(n, aras) {
    await kilatKe(1, 0.6)
    if (n !== urutan) return
    adegan = 'laut'
    const a = ARAS[aras] || ARAS.intro
    semburTerjun()
    camera.position.set(a[0][0], Math.max(12.5, a[0][1] + 2), a[0][2] + 2); pandang.set(a[1][0], Math.min(6, a[1][1]), a[1][2])
    sasarPos.set(...a[0]); sasarPandang.set(...a[1])
    await kilatKe(0, 0.9)
  }
  function setAras(aras, sek) {
    if (sek != null) seksyenKini = sek
    const lama = arasKini
    // Slaid Rumusan: kembali ke dalam laut (kawanan anak penyu), walaupun babak pantai ada.
    const rumusan = aras === 'report' && seksyenKini === RUMUSAN, kunci = rumusan ? 'rumusan' : aras
    arasKini = aras
    malapSasar = MALAP[aras] ?? 1
    babak.kawanan(rumusan)
    // Di pantai: aras sama dipanggil semula setiap bahagian laporan, jangan ganggu peralihan.
    if (adegan === 'pantai' && (aras === 'years' || aras === 'report') && !rumusan && aras === lama) return
    const n = ++urutan
    if (aras === 'islands' && peta) {
      if (adegan === 'peta') { peta.keAtas(); return }
      if (adegan === 'pantai') { pantaiKePeta(n); return }
      masukPeta(n)
      return
    }
    if (aras === 'closing' && pantai) {
      if (adegan === 'pantai') { pantai.masuk('penutup'); if (kilat !== 0 || kilatAnim) kilatKe(0, 0.8); return }
      if (adegan === 'peta') { keluarPeta(n, 'rumusan').then(() => n === urutan && naikKePenutup(n)); return }
      naikKePenutup(n)
      return
    }
    if ((aras === 'years' || aras === 'report') && pantai && !rumusan) {
      if (adegan === 'pantai') { if (kilat !== 0 || kilatAnim) kilatKe(0, 0.6); pantai.aras(aras); return }
      masukPantai(n, aras)
      return
    }
    if (adegan === 'pantai') { pantaiKeLaut(n, kunci); return }
    if (adegan === 'peta') { keluarPeta(n, kunci); return }
    if (kilat !== 0 || kilatAnim) kilatKe(0, 0.6)
    if (aras === 'years' && lama === 'islands') semburTerjun()
    const a = ARAS[kunci] || ARAS.islands
    sasarPos.set(...a[0]); sasarPandang.set(...a[1])
  }
  // Zum ke pulau (atau penyu berenang ke tiga pulau). Selesai = boleh ke halaman tahun.
  const pilihPulau = (kod) => adegan === 'peta' && peta ? peta.pilih(kod) : Promise.resolve()
  const projek = (kod) => adegan === 'peta' && peta && !kilatAnim ? peta.projek(kod, canvas.clientWidth, canvas.clientHeight) : null
  function henti() {
    if (berhenti) return
    berhenti = true
    cancelAnimationFrame(raf)
    ro.disconnect()
    window.removeEventListener('pointermove', onGerak)
    window.removeEventListener('pointerdown', onGerak)
    canvas.removeEventListener('webglcontextlost', onHilang)
    for (const x of buang) x.dispose?.()
    rumpai.dispose()
    peta?.henti()
    pantai?.henti()
    renderer.dispose()
  }
  // Bahagian laporan (Peringkat 4): kamera beralih sedikit ke tepi ikut bahagian, seperti bergerak dalam laut.
  function seksyen(i, n) {
    seksyenKini = i
    if (arasKini !== 'report' || i === RUMUSAN) return // Rumusan: kedudukan kamera diurus oleh setAras
    if (pantai && (adegan === 'pantai' || kilatAnim)) { pantai.seksyen(i); return }
    if (adegan !== 'laut') return
    const a = ARAS.report, g = (i - (n - 1) / 2) * (telefon ? 0.9 : 1.6)
    sasarPos.set(a[0][0] + g, a[0][1] + Math.sin(i * 1.3) * 0.5, a[0][2]); sasarPandang.set(a[1][0] + g * 1.4, a[1][1], a[1][2])
  }
  // Babak dimainkan sebelum data slaid: latar terang sepenuhnya; selepas itu kembali malap (kad mudah dibaca).
  const terang = (on) => { malapSasar = on ? 1 : (MALAP[arasKini] ?? 1) }
  // Pulau dipilih (kod PTB/PTK/PSB/ALL): babak pantai ikut rupa & waktu pulau itu.
  const pulau = (kod) => { pulauKini = kod || null }
  // Gelembung pada titik skrin (piksel) - dipanggil bila tahun dipilih.
  const gelembungDi = (x, y) => { if (adegan !== 'laut' || berhenti) return; const r = canvas.getBoundingClientRect(); semburDi((x - r.left) / r.width * 2 - 1, -((y - r.top) / r.height) * 2 + 1) }
  return { setAras, seksyen, terang, pulau, henti, sediakanPeta, sediakanSemua, pilihPulau, projek, gelembungDi, get petaAktif() { return adegan === 'peta' }, get petaSedia() { return !!peta }, get pantaiSedia() { return !!pantai }, get adegan() { return adegan }, get aktif() { return !berhenti }, get resolusi() { return renderer.getPixelRatio() } }
}
