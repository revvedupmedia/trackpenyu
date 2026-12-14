// Babak pantai 3D (Mod Pembentangan): selepas pulau dipilih, kamera turun ke pantai.
//   Pilih tahun: penyu merangkak naik dari laut (meninggalkan jejak), penyu bertelur.
//   Laporan bahagian 1-3: lubang sarang, telur jatuh satu demi satu.
//   Laporan bahagian 4 (Penetasan): tapak penetasan berpagar net, telur menetas dalam sangkar net.
//   Laporan bahagian 5-7: anak penyu merangkak ke laut.
// Pokok kelapa, batu & semak: model CC0 (assets/pantai/SUMBER.md). Selebihnya dibina dalam kod.
// Unit: meter. Laut ke arah -z, pantai naik ke arah +z. Garis pantai sekitar z = 0.

// Ketinggian pasir. MESTI sama dengan GLSL_TINGGI di bawah (air guna formula sama untuk buih).
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
const tinggi = (x, z) => 0.075 * z + 0.06 * Math.sin(0.35 * x + 0.21 * z) + 0.04 * Math.sin(0.9 * x - 0.55 * z + 1.3) +
  ss(13, 22, z) * (1.4 + 0.3 * Math.sin(0.5 * x))
const GLSL_TINGGI = `
  float tinggi(vec2 p) {
    return 0.075 * p.y + 0.06 * sin(0.35 * p.x + 0.21 * p.y) + 0.04 * sin(0.9 * p.x - 0.55 * p.y + 1.3) +
      smoothstep(13.0, 22.0, p.y) * (1.4 + 0.3 * sin(0.5 * p.x));
  }`
// Paras air: ombak naik-turun perlahan di pantai (swash).
const paras = (t) => 0.03 + 0.06 * Math.sin(t * 0.55) + 0.025 * Math.sin(t * 1.37 + 1)
const BUNDEL = null // diganti oleh bina-demo.mjs
const GLSL_PARAS = `float paras(float t) { return 0.03 + 0.06 * sin(t * 0.55) + 0.025 * sin(t * 1.37 + 1.0); }`

// Warna langit senja (nilai sRGB terus, seperti shader lain).
const UFUK = [0.96, 0.66, 0.5], TENGAH = [0.45, 0.45, 0.66], ATAS = [0.1, 0.15, 0.32]

// Pemuat GLB ringkas: hanya mesh statik (kedudukan, normal, indeks, warna bahan).
// Cukup untuk model CC0 dalam assets/pantai; tiada tekstur, tiada skrip, tiada sambungan.
function bacaGLB(THREE, buf, simpan) {
  const dv = new DataView(buf)
  if (dv.getUint32(0, true) !== 0x46546c67) throw new Error('Bukan fail GLB')
  const panjangJ = dv.getUint32(12, true)
  const j = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, panjangJ)))
  const binMula = 20 + panjangJ + 8
  const JENIS = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }
  const BIL = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }
  const aksesor = (i) => {
    const a = j.accessors[i], bv = j.bufferViews[a.bufferView], T = JENIS[a.componentType]
    if (!T || bv.byteStride) throw new Error('Format GLB tidak disokong')
    const n = a.count * BIL[a.type], mula = binMula + (bv.byteOffset || 0) + (a.byteOffset || 0)
    return new T(buf.slice(mula, mula + n * T.BYTES_PER_ELEMENT))
  }
  const bahan = (j.materials || []).map(m => {
    const c = m.pbrMetallicRoughness?.baseColorFactor || [1, 1, 1, 1]
    // Warna glTF linear: setRGB tanpa ruang warna = ruang kerja (linear) three.js.
    return simpan(new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(c[0], c[1], c[2]), roughness: m.pbrMetallicRoughness?.roughnessFactor ?? 0.9, metalness: 0, flatShading: false }))
  })
  const kumpulan = new THREE.Group()
  const nod = (ni, ibu) => {
    const n = j.nodes[ni], o = new THREE.Group()
    if (n.translation) o.position.fromArray(n.translation)
    if (n.rotation) o.quaternion.fromArray(n.rotation)
    if (n.scale) o.scale.fromArray(n.scale)
    if (n.mesh != null) for (const p of j.meshes[n.mesh].primitives) {
      const g = simpan(new THREE.BufferGeometry())
      g.setAttribute('position', new THREE.BufferAttribute(aksesor(p.attributes.POSITION), 3))
      if (p.attributes.NORMAL != null) g.setAttribute('normal', new THREE.BufferAttribute(aksesor(p.attributes.NORMAL), 3))
      else g.computeVertexNormals()
      if (p.indices != null) g.setIndex(new THREE.BufferAttribute(aksesor(p.indices), 1))
      o.add(new THREE.Mesh(g, bahan[p.material] || bahan[0] || simpan(new THREE.MeshStandardMaterial())))
    }
    for (const c of n.children || []) nod(c, o)
    ibu.add(o)
  }
  for (const ni of j.scenes[j.scene || 0].nodes) nod(ni, kumpulan)
  return kumpulan
}

export async function binaPantai(THREE, renderer, { telefon = false, buatPenyu, kayuhPenyu, asas } = {}) {
  const buang = []
  const simpan = (x) => { buang.push(x); return x }
  const fail = (n) => new URL('../assets/pantai/' + n, asas).href
  const NAMA = ['palm_tree_1', 'palm_tree_2', 'palm_tree_3', 'stone_1', 'stone_3', 'bush_1', 'bush_3', 'grass_3']
  const ambil = async (url) => { const r = await fetch(url); if (!r.ok) throw new Error(`Gagal muat ${url}: ${r.status}`); return r }
  let fail64 = null
  // BUNDEL: demo (artifact) tidak boleh menghidang .glb, jadi alat/demo/bina-demo.mjs menggabungkan
  // semua model ke satu fail JSON (base64). App sebenar memuat fail .glb terus.
  if (BUNDEL) fail64 = await (await ambil(fail(BUNDEL))).json()
  const binari = async (n) => {
    if (!fail64) return (await ambil(fail(n + '.glb'))).arrayBuffer()
    const b = atob(fail64[n]), u = new Uint8Array(b.length)
    for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i)
    return u.buffer
  }
  const model = Object.fromEntries(await Promise.all(NAMA.map(async n => [n, bacaGLB(THREE, await binari(n), simpan)])))

  const scene = new THREE.Scene()
  scene.fog = new THREE.Fog(new THREE.Color().setRGB(...UFUK, THREE.SRGBColorSpace), 40, 170)
  const camera = new THREE.PerspectiveCamera(50, 1, 0.03, 600)
  const masa = { value: 0 }
  const matahari = new THREE.Vector3(-0.62, 0.13, -1).normalize() // matahari terbenam di atas laut
  const v3 = (x, y, z) => new THREE.Vector3(x, y, z)
  const diTanah = (x, z, naik = 0) => v3(x, tinggi(x, z) + naik, z)
  const rawak = (() => { let s = 11; return () => (s = (s * 16807) % 2147483647) / 2147483647 })()

  // ---------- Cahaya senja ----------
  scene.add(new THREE.HemisphereLight(new THREE.Color().setRGB(0.62, 0.66, 0.9, THREE.SRGBColorSpace), new THREE.Color().setRGB(0.85, 0.68, 0.5, THREE.SRGBColorSpace), 1.5))
  const mentari = new THREE.DirectionalLight(new THREE.Color().setRGB(1, 0.76, 0.56, THREE.SRGBColorSpace), 1.7)
  mentari.position.copy(matahari).multiplyScalar(50); scene.add(mentari)
  const isi = new THREE.DirectionalLight(new THREE.Color().setRGB(0.75, 0.8, 1, THREE.SRGBColorSpace), 0.7)
  isi.position.set(4, 6, 12); scene.add(isi) // cahaya isi dari arah kamera: penyu tidak gelap (cahaya belakang)

  // ---------- Langit ----------
  scene.add(new THREE.Mesh(simpan(new THREE.SphereGeometry(400, 32, 16)), simpan(new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uMatahari: { value: matahari }, uMasa: masa },
    vertexShader: `varying vec3 vD; void main() { vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      varying vec3 vD; uniform vec3 uMatahari; uniform float uMasa;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main() {
        float y = max(vD.y, 0.0);
        vec3 c = mix(vec3(${UFUK.join(',')}), vec3(${TENGAH.join(',')}), smoothstep(0.0, 0.18, y));
        c = mix(c, vec3(${ATAS.join(',')}), smoothstep(0.15, 0.7, y));
        float m = max(dot(vD, uMatahari), 0.0);
        c += vec3(1.0, 0.62, 0.32) * (pow(m, 14.0) * 0.28 + pow(m, 160.0) * 0.45);
        c += vec3(1.0, 0.95, 0.85) * smoothstep(0.9993, 0.9996, m); // cakera matahari
        // bintang malap di langit atas
        vec2 g = floor(vD.xz / max(vD.y, 0.05) * 60.0);
        float b = step(0.996, hash(g)) * smoothstep(0.35, 0.8, y) * (0.6 + 0.4 * sin(uMasa * 2.0 + hash(g + 3.0) * 6.28));
        c += vec3(b * 0.7);
        gl_FragColor = vec4(c, 1.0);
      }`,
  }))))

  // ---------- Jejak di pasir (kanvas dilukis semasa penyu bergerak) ----------
  const JK = { x0: -22, z0: -4, w: 44, d: 22 } // kawasan jejak (meter)
  const jc = document.createElement('canvas'); jc.width = telefon ? 512 : 1024; jc.height = telefon ? 256 : 512
  const jx = jc.getContext('2d')
  const jejakTeks = simpan(new THREE.CanvasTexture(jc)); jejakTeks.colorSpace = THREE.NoColorSpace; jejakTeks.flipY = false // baris atas kanvas = z0
  const kePx = (x, z) => [(x - JK.x0) / JK.w * jc.width, (z - JK.z0) / JK.d * jc.height]
  let jejakKotor = false
  // Satu set kesan: dua sirip depan (serentak, seperti penyu agar) + seretan plastron di tengah.
  function cop(x, z, sudut, s) {
    const [px, py] = kePx(x, z), k = jc.width / JK.w * s
    jx.save(); jx.translate(px, py); jx.rotate(-sudut)
    jx.fillStyle = 'rgba(0,0,0,0.55)'
    for (const sg of [1, -1]) {
      jx.beginPath(); jx.ellipse(sg * 0.95 * k, 0, 0.32 * k, 0.09 * k, sg * 0.5, 0, Math.PI * 2); jx.fill()
    }
    jx.fillStyle = 'rgba(0,0,0,0.25)'; jx.fillRect(-0.32 * k, -0.18 * k, 0.64 * k, 0.36 * k)
    jx.restore(); jejakKotor = true
  }

  // ---------- Pasir ----------
  const LUBANG = v3(2.6, 0, 6.5); LUBANG.y = tinggi(LUBANG.x, LUBANG.z) // sarang (bahagian 1-3)
  const R_LUBANG = 0.32, DALAM = 0.42
  const tanahG = simpan(new THREE.PlaneGeometry(90, 70, telefon ? 110 : 190, telefon ? 90 : 150))
  tanahG.rotateX(-Math.PI / 2); tanahG.translate(0, 0, 25 - 35 + 6)
  {
    const p = tanahG.attributes.position
    for (let i = 0; i < p.count; i++) p.setY(i, tinggi(p.getX(i), p.getZ(i)))
    tanahG.computeVertexNormals()
  }
  const uTanah = {
    uMasa: masa, uMatahari: { value: matahari }, uJejak: { value: jejakTeks },
    uJK: { value: new THREE.Vector4(JK.x0, JK.z0, JK.w, JK.d) }, uLubang: { value: new THREE.Vector4(LUBANG.x, LUBANG.z, R_LUBANG, 1) }, uGelap: { value: 1 },
  }
  const GLSL_UFUK = `vec3 jerebu(vec3 c, vec3 w) { float d = length(cameraPosition - w); return mix(c, vec3(${UFUK.join(',')}), clamp((d - 30.0) / 150.0, 0.0, 0.85)); }`
  const matTanah = simpan(new THREE.ShaderMaterial({
    uniforms: uTanah,
    vertexShader: `varying vec3 vW; varying vec3 vN;
      void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normal; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `
      varying vec3 vW; varying vec3 vN;
      uniform float uMasa; uniform vec3 uMatahari; uniform sampler2D uJejak; uniform vec4 uJK; uniform vec4 uLubang; uniform float uGelap;
      ${GLSL_PARAS}
      ${GLSL_UFUK}
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float hingar(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
      void main() {
        if (uLubang.w > 0.5 && length(vW.xz - uLubang.xy) < uLubang.z) discard; // lubang sarang
        float jauh = smoothstep(2.0, 12.0, length(cameraPosition - vW));
        float bijian = mix(hingar(vW.xz * 60.0) * 0.07 + hingar(vW.xz * 9.0) * 0.05, 0.06, jauh) + hingar(vW.xz * 0.8) * 0.06;
        vec3 kering = vec3(0.9, 0.79, 0.62), basah = vec3(0.56, 0.47, 0.37);
        float b = 1.0 - smoothstep(0.02, 0.32, vW.y - paras(uMasa)); // basah dekat air
        b = max(b, (1.0 - smoothstep(0.0, 0.2, vW.y)) * 0.7);
        vec3 c = mix(kering, basah, b) * (0.95 + bijian);
        // jejak penyu
        vec2 uv = (vW.xz - uJK.xy) / uJK.zw;
        if (uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0) {
          float j = texture2D(uJejak, uv).a;
          float j2 = texture2D(uJejak, uv + vec2(0.0012, 0.0024)).a;
          c *= 1.0 - j * 0.32; c *= 1.0 + max(j2 - j, 0.0) * 0.25; // tepi cerah: rasa timbul
        }
        float lam = max(dot(normalize(vN), uMatahari), 0.0);
        c *= 0.78 + 0.35 * lam;
        // pantulan matahari pada pasir basah
        vec3 v = normalize(cameraPosition - vW), h = normalize(v + uMatahari);
        c += vec3(1.0, 0.75, 0.5) * pow(max(dot(vec3(0.0, 1.0, 0.0), h), 0.0), 60.0) * b * 0.5;
        gl_FragColor = vec4(jerebu(c * uGelap, vW), 1.0);
      }`,
  }))
  scene.add(new THREE.Mesh(tanahG, matTanah))
  // Bahan pasir sama untuk dinding lubang & gundukan (warna dan cahaya sepadan dengan pantai)
  const matPasir = (gelap, sisi = THREE.FrontSide) => {
    const m = simpan(matTanah.clone()); m.side = sisi
    m.uniforms = { ...uTanah, uLubang: { value: new THREE.Vector4(0, 0, 0, 0) }, uGelap: { value: gelap } }
    return m
  }

  // ---------- Laut ----------
  const airG = simpan(new THREE.PlaneGeometry(700, 360, 1, 1)); airG.rotateX(-Math.PI / 2); airG.translate(0, 0, -170)
  const air = new THREE.Mesh(airG, simpan(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uMasa: masa, uMatahari: { value: matahari } },
    vertexShader: `uniform float uMasa; varying vec3 vW; ${GLSL_PARAS}
      void main() { vec4 w = modelMatrix * vec4(position, 1.0); w.y = paras(uMasa); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `
      varying vec3 vW; uniform float uMasa; uniform vec3 uMatahari;
      ${GLSL_TINGGI}
      ${GLSL_UFUK}
      void main() {
        float dalam = vW.y - tinggi(vW.xz);
        if (dalam < 0.0) discard;
        float t = uMasa;
        // ombak bergerak ke pantai (+z) + riak silang
        float o = sin(vW.z * 1.6 - t * 1.4 + sin(vW.x * 0.25) * 1.5) * 0.5 + sin(vW.x * 0.9 + vW.z * 0.7 + t * 0.8) * 0.3 + sin(vW.x * 2.3 - vW.z * 2.9 + t * 1.9) * 0.2;
        vec3 n = normalize(vec3(o * 0.09, 1.0, cos(vW.z * 1.6 - t * 1.4) * 0.12));
        vec3 cetek = vec3(0.32, 0.72, 0.7), dalamW = vec3(0.07, 0.27, 0.38);
        vec3 c = mix(cetek, dalamW, smoothstep(0.05, 1.6, dalam));
        // langit terpantul + kilauan matahari
        vec3 v = normalize(cameraPosition - vW);
        float fres = pow(1.0 - max(dot(v, n), 0.0), 3.0);
        c = mix(c, vec3(${UFUK.join(',')}) * 0.95, fres * 0.75);
        vec3 r = reflect(-v, n);
        float kilau = pow(max(dot(r, uMatahari), 0.0), 220.0);
        c += vec3(1.0, 0.78, 0.5) * kilau * 2.5;
        // buih di gigi air + barisan ombak pecah dekat pantai
        float buih = 1.0 - smoothstep(0.0, 0.06 + o * 0.02, dalam);
        float pecah = smoothstep(0.75, 0.95, sin(vW.z * 1.6 - t * 1.4 + sin(vW.x * 0.25) * 1.5)) * (1.0 - smoothstep(0.1, 0.55, dalam));
        c = mix(c, vec3(0.97, 0.95, 0.9), clamp(buih + pecah * 0.6, 0.0, 1.0));
        float a = clamp(0.55 + smoothstep(0.0, 0.5, dalam) * 0.42 + buih * 0.3, 0.0, 0.97);
        gl_FragColor = vec4(jerebu(c, vW), a);
      }`,
  })))
  air.renderOrder = 2; scene.add(air)

  // ---------- Pokok, semak, batu (model CC0) ----------
  const tanam = (nama, x, z, s, ry = rawak() * 6.28, turun = 0.05) => {
    const o = model[nama].clone(); o.position.copy(diTanah(x, z, -turun)); o.scale.setScalar(s); o.rotation.y = ry; scene.add(o); return o
  }
  const kelapa = []
  for (const [x, z, s, n] of [[-12.5, 1.4, 1.15, 1], [13, 0.8, 1.05, 3], [-14, 9.5, 1.25, 3], [11, 5.5, 1.2, 2], [13.5, 9, 1.1, 1], [-10, 16, 1.0, 2], [12, 15, 1.3, 3],
    [-3, 21, 1.2, 1], [4, 22, 1.1, 2], [-17, 13, 1.2, 2], [18, 12, 1.1, 3], [0.5, 24, 1.3, 3]]) {
    kelapa.push(tanam('palm_tree_' + n, x * (telefon ? 0.8 : 1), z, s))
  }
  for (const [x, z] of [[-5.6, 13.2], [6.2, 12.8], [-3.9, 13.6]]) tanam('grass_3', x, z, 0.9 + rawak() * 0.4) // rumput pantai di kaki pemandangan
  for (let i = 0; i < (telefon ? 14 : 26); i++) {
    const x = (rawak() - 0.5) * 40, z = 16.5 + rawak() * 7 + (Math.abs(x) > 10 ? -5 : 0)
    tanam(rawak() < 0.5 ? 'bush_1' : 'bush_3', x, z, 0.9 + rawak() * 0.9)
    tanam('grass_3', x + (rawak() - 0.5) * 3, z - 1 - rawak() * 2, 1.2 + rawak())
  }
  for (const [x, z, s] of [[-4.6, 12.6, 0.7], [5.4, 12.2, 0.5], [-15, 3, 1.6], [-14, 4.2, 1.0], [16, 2.5, 2.0], [15, 4, 1.1], [-7, -0.5, 0.8], [9, 0.5, 0.9]]) tanam(rawak() < 0.5 ? 'stone_1' : 'stone_3', x, z, s, undefined, 0.12)

  // ---------- Bayang lembut di bawah penyu ----------
  const bayangT = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64
    const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 2, 32, 32, 31)
    g.addColorStop(0, 'rgba(40,25,10,0.55)'); g.addColorStop(1, 'rgba(40,25,10,0)')
    x.fillStyle = g; x.fillRect(0, 0, 64, 64)
    const t = simpan(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; return t
  })()
  const bayangM = simpan(new THREE.MeshBasicMaterial({ map: bayangT, transparent: true, depthWrite: false, fog: false }))
  const bayangG = simpan(new THREE.PlaneGeometry(1, 1)); bayangG.rotateX(-Math.PI / 2)
  const bayang = (p, w, d) => { const m = new THREE.Mesh(bayangG, bayangM); m.scale.set(w, 1, d); m.renderOrder = 1; scene.add(m); p.userData.bayang = m; return m }

  // ---------- Butiran pasir terpercik (penyu menggali) ----------
  const NB = telefon ? 90 : 180
  const butirPos = new Float32Array(NB * 3), butir = Array.from({ length: NB }, () => ({ v: v3(0, 0, 0), hidup: 0 }))
  const butirG = simpan(new THREE.BufferGeometry()); butirG.setAttribute('position', new THREE.BufferAttribute(butirPos, 3))
  for (let i = 0; i < NB; i++) butirPos[i * 3 + 1] = -50
  scene.add(new THREE.Points(butirG, simpan(new THREE.PointsMaterial({ color: new THREE.Color().setRGB(0.86, 0.74, 0.56, THREE.SRGBColorSpace), size: telefon ? 0.05 : 0.04 }))))
  let butirI = 0
  const percik = (asal, arah, n, laju = 1.6) => {
    for (let k = 0; k < n; k++) {
      const b = butir[butirI = (butirI + 1) % NB]
      b.hidup = 1; butirPos.set([asal.x + (rawak() - 0.5) * 0.1, asal.y, asal.z + (rawak() - 0.5) * 0.1], butirI * 3)
      b.v.set(arah.x + (rawak() - 0.5) * 0.9, 1.2 + rawak() * 1.2, arah.z + (rawak() - 0.5) * 0.9).multiplyScalar(laju * (0.5 + rawak() * 0.6))
    }
  }
  function kemasButir(dt) {
    for (let i = 0; i < NB; i++) {
      const b = butir[i]; if (!b.hidup) continue
      b.v.y -= 9.8 * dt
      let x = butirPos[i * 3] + b.v.x * dt, y = butirPos[i * 3 + 1] + b.v.y * dt, z = butirPos[i * 3 + 2] + b.v.z * dt
      if (y < tinggi(x, z)) { b.hidup = 0; y = -50 }
      butirPos[i * 3] = x; butirPos[i * 3 + 1] = y; butirPos[i * 3 + 2] = z
    }
    butirG.attributes.position.needsUpdate = true
  }

  // ---------- Gerak penyu di darat: sirip depan menolak serentak, badan maju sedikit-sedikit ----------
  function rangkak(p, ph) {
    const [kd, kr, bd, br] = p.userData.sirip
    const tolak = Math.sin(ph), angkat = Math.max(0, Math.cos(ph))
    kd.rotation.y = 0.1 + tolak * 0.55; kr.rotation.y = -0.1 - tolak * 0.55 // sapu ke belakang
    kd.rotation.z = -0.25 + angkat * 0.35; kr.rotation.z = 0.25 - angkat * 0.35 // hujung sirip pada pasir
    kd.rotation.x = 0; kr.rotation.x = 0
    bd.rotation.z = -0.15 + Math.sin(ph + 2) * 0.12; br.rotation.z = 0.15 - Math.sin(ph + 2) * 0.12
    bd.rotation.y = -0.3; br.rotation.y = 0.3
    const b = p.userData.badan
    b.position.y = angkat * 0.07; b.rotation.x = -angkat * 0.06
  }
  // kemajuan sepanjang kitaran rangkak: laju ketika menolak, hampir berhenti ketika mengangkat sirip
  const maju = (ph) => ph / (Math.PI * 2) - Math.sin(ph) * 0.13

  // Penyu dewasa merangkak: laluan berbentuk U (naik dari laut, berpatah balik), jejak ditinggalkan.
  const SK = 0.52 // skala penyu dewasa (~1 m tempurung)
  const perangkak = []
  const laluanU = (x0, x1, puncak, cond) => new THREE.CatmullRomCurve3([
    v3(x0, 0, -3), v3(x0 + cond * 0.3, 0, 1), v3(x0 + cond, 0, puncak - 2), v3((x0 + x1) / 2 + cond, 0, puncak), v3(x1 + cond, 0, puncak - 2.2), v3(x1, 0, 1), v3(x1, 0, -3),
  ])
  for (const [x0, x1, puncak, cond, fasa] of telefon
    ? [[0.2, 1.4, 8.0, -0.3, 0.18], [3.3, 4.1, 5.0, 0.3, 0.62]]
    : [[-1.5, 0.2, 10, -0.8, 0.18], [5.5, 7.5, 9, 0.6, 0.62], [9, 11, 8.5, 0.5, 0.4]]) {
    const p = buatPenyu(); p.scale.setScalar(SK); scene.add(p); bayang(p, 1.5, 2.1)
    const lengkung = laluanU(x0, x1, puncak, cond), panjang = lengkung.getLength()
    perangkak.push({ p, lengkung, panjang, fasa, ph: 0, langkahLepas: -1 })
  }
  // 0.21 m setiap kitaran 1.4 s (dipercepat untuk pembentangan)
  const KITAR = 1.4, LANGKAH = 0.21
  const tmp = v3(0, 0, 0), tmp2 = v3(0, 0, 0)
  function kemasPerangkak(t) {
    for (const r of perangkak) {
      const jumlahKitar = r.panjang / LANGKAH
      const kitarKe = (t / KITAR) + r.fasa * jumlahKitar
      const ph = (kitarKe % 1) * Math.PI * 2
      const u = ((Math.floor(kitarKe) + maju(ph)) % jumlahKitar) / jumlahKitar
      r.lengkung.getPointAt(u, tmp); r.lengkung.getPointAt(Math.min(0.999, u + 0.004), tmp2)
      const sudut = Math.atan2(tmp2.x - tmp.x, tmp2.z - tmp.z)
      const p = r.p
      p.position.set(tmp.x, tinggi(tmp.x, tmp.z) + 0.2 * SK, tmp.z); p.rotation.set(0, sudut, 0)
      rangkak(p, ph)
      // kecondongan ikut cerun pantai
      p.rotation.x = -Math.atan(0.075) * Math.cos(sudut)
      p.userData.bayang.position.set(tmp.x, tinggi(tmp.x, tmp.z) + 0.02, tmp.z); p.userData.bayang.rotation.y = sudut
      // cop jejak sekali setiap kitaran, ketika sirip menolak
      const k = Math.floor(kitarKe)
      if (k !== r.langkahLepas && ph > 1.2) {
        r.langkahLepas = k
        if (tinggi(tmp.x, tmp.z) > paras(t) + 0.02) cop(tmp.x, tmp.z, sudut, SK)
      }
      // tenggelam di dalam air (laluan bermula & berakhir di laut)
      const dalam = paras(t) - tinggi(tmp.x, tmp.z)
      if (dalam > 0) { p.position.y -= dalam * 0.6 }
    }
  }
  // Jejak awal: supaya pantai tidak kosong pada saat pertama.
  for (const r of perangkak) for (let u = 0; u < r.fasa; u += 0.006) { r.lengkung.getPointAt(u, tmp); r.lengkung.getPointAt(Math.min(0.999, u + 0.004), tmp2); if (tinggi(tmp.x, tmp.z) > 0.05) cop(tmp.x, tmp.z, Math.atan2(tmp2.x - tmp.x, tmp2.z - tmp.z), SK) }

  // ---------- Penyu bertelur di lubang sarang ----------
  // Ibu menghadap darat (+z), bahagian belakang di atas lubang. Sirip belakang bergilir menggali.
  const ibu = buatPenyu(); ibu.scale.setScalar(SK); scene.add(ibu)
  ibu.position.set(LUBANG.x, LUBANG.y + 0.2 * SK, LUBANG.z + 1.4 * SK); ibu.rotation.x = -0.14
  bayang(ibu, 1.5, 1.5).position.set(LUBANG.x, LUBANG.y + 0.1, LUBANG.z + 1.0)
  // jejak ibu dari laut ke sarang
  for (let z = -0.5; z < LUBANG.z; z += LANGKAH) cop(LUBANG.x + Math.sin(z * 0.4) * 0.4, z, Math.cos(z * 0.4) * 0.16, SK)
  // Lubang: dinding pasir (lathe) di bawah pasir yang dibuang (discard) dalam shader.
  const dinding = simpan(new THREE.LatheGeometry([
    new THREE.Vector2(0.001, -DALAM), new THREE.Vector2(0.17, -DALAM), new THREE.Vector2(0.22, -DALAM + 0.05), new THREE.Vector2(0.24, -DALAM + 0.15),
    new THREE.Vector2(0.21, -0.2), new THREE.Vector2(0.24, -0.1), new THREE.Vector2(0.3, -0.03), new THREE.Vector2(R_LUBANG + 0.005, 0.0),
  ], 28))
  const lubang = new THREE.Mesh(dinding, matPasir(0.6, THREE.DoubleSide)); lubang.position.copy(LUBANG); scene.add(lubang)
  // Gundukan pasir di sekeliling lubang (hasil galian): cincin lembut, bukan torus berkilat
  const gunduk = new THREE.Mesh(simpan(new THREE.LatheGeometry([
    new THREE.Vector2(R_LUBANG, -0.02), new THREE.Vector2(R_LUBANG + 0.04, 0.05), new THREE.Vector2(R_LUBANG + 0.12, 0.08), new THREE.Vector2(R_LUBANG + 0.25, 0.04), new THREE.Vector2(R_LUBANG + 0.42, -0.06),
  ], 32)), matPasir(0.97))
  gunduk.position.copy(LUBANG); scene.add(gunduk)
  // Telur: jatuh satu demi satu, berlonggok di dasar lubang.
  const geoTelur = simpan(new THREE.SphereGeometry(1, 16, 12))
  const matTelur = simpan(new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(0.96, 0.94, 0.88, THREE.SRGBColorSpace), roughness: 0.35, emissive: 0x2a2620, emissiveIntensity: 0.5 }))
  const RT = 0.036 // jejari telur (dibesarkan sedikit supaya jelas)
  const NT = telefon ? 26 : 40
  const longgok = []
  for (let i = 0; i < NT; i++) {
    // susunan berlapis: bulatan dalam dasar yang mengecil ke atas
    const lapis = Math.floor(i / 9), dlm = i % 9, r = dlm === 0 ? 0 : 0.085 + (dlm % 2) * 0.02, s = dlm * 0.83 + lapis * 0.5
    longgok.push(v3(LUBANG.x + Math.cos(s) * r * (1 - lapis * 0.12), LUBANG.y - DALAM + RT + lapis * RT * 1.6, LUBANG.z + Math.sin(s) * r * (1 - lapis * 0.12)))
  }
  const telur = longgok.map(() => { const m = new THREE.Mesh(geoTelur, matTelur); m.scale.setScalar(RT); m.visible = false; scene.add(m); return m })
  let telurMula = null, telurTunda = null // masa mula bertelur (bila kamera tiba di sarang)
  const SELANG_TELUR = 0.11 // cepat: babak hanya 4 s sebelum data
  function kemasIbu(t) {
    // sirip belakang bergilir (menggali / menutup), sirip depan rehat
    const [kd, kr, bd, br] = ibu.userData.sirip
    kd.rotation.set(0, 0.35, -0.3); kr.rotation.set(0, -0.35, 0.3)
    const sedangBertelur = telurMula != null
    const g = sedangBertelur ? 0.35 : 1, ph = t * 1.6
    bd.rotation.y = -0.6 + Math.sin(ph) * 0.5 * g; br.rotation.y = 0.6 + Math.sin(ph + Math.PI) * 0.5 * g
    bd.rotation.z = -0.3 + Math.max(0, Math.sin(ph)) * 0.5 * g; br.rotation.z = 0.3 - Math.max(0, Math.sin(ph + Math.PI)) * 0.5 * g
    ibu.userData.badan.position.y = Math.sin(t * 0.9) * 0.015 // bernafas
    if (!sedangBertelur && Math.sin(ph) > 0.97 && rawak() < 0.3) percik(v3(LUBANG.x + 0.25, LUBANG.y + 0.05, LUBANG.z), v3(0.6, 0, -0.3), 3, 1)
    // telur jatuh
    for (let i = 0; i < NT; i++) {
      const m = telur[i]
      if (!sedangBertelur) { m.visible = i < 6; if (m.visible) m.position.copy(longgok[i]); continue }
      const tm = t - telurMula - i * SELANG_TELUR
      if (i < 6 || tm > 0.5) { m.visible = true; m.position.copy(longgok[i]); continue }
      if (tm < 0) { m.visible = false; continue }
      m.visible = true
      const f = tm / 0.5, a = longgok[i]
      m.position.set(LUBANG.x + (a.x - LUBANG.x) * f, LUBANG.y + 0.06 + (a.y - LUBANG.y - 0.06) * f * f, LUBANG.z + 0.2 + (a.z - LUBANG.z - 0.2) * f)
    }
  }

  // ---------- Penyu kedua: menggali lubang badan (pasir terpercik dari sirip depan) ----------
  const penggali = buatPenyu(); penggali.scale.setScalar(SK * 1.05); scene.add(penggali)
  const PG = telefon ? v3(-1.0, 0, 11.5) : v3(-4.2, 0, 10.4)
  penggali.position.set(PG.x, tinggi(PG.x, PG.z) + 0.05, PG.z); penggali.rotation.y = 0.5
  bayang(penggali, 1.7, 2.3).position.set(PG.x, tinggi(PG.x, PG.z) + 0.02, PG.z)
  for (let z = -0.5; z < PG.z - 1; z += LANGKAH) cop(PG.x - (PG.z - z) * 0.4, z, 0.38, SK)
  function kemasPenggali(t) {
    const ph = t * 2.2, [kd, kr, bd, br] = penggali.userData.sirip
    const s = Math.sin(ph)
    kd.rotation.set(0, 0.2 + s * 0.7, -0.2 + Math.max(0, s) * 0.4); kr.rotation.set(0, -0.2 - s * 0.7, 0.2 - Math.max(0, s) * 0.4)
    bd.rotation.set(0, -0.3, -0.15); br.rotation.set(0, 0.3, 0.15)
    penggali.userData.badan.position.y = Math.max(0, s) * 0.03
    if (s > 0.9 && Math.floor(ph / (Math.PI * 2)) !== penggali.userData.k) {
      penggali.userData.k = Math.floor(ph / (Math.PI * 2))
      const ke = v3(Math.sin(0.5 + Math.PI), 0, Math.cos(0.5 + Math.PI))
      for (const sg of [1, -1]) {
        const tepi = v3(Math.cos(0.5) * sg * 0.55, 0.1, -Math.sin(0.5) * sg * 0.55)
        percik(penggali.position.clone().add(tepi), ke.clone().add(tepi.clone().multiplyScalar(1.2)), telefon ? 6 : 10, 1.3)
      }
    }
  }

  // ---------- Tapak penetasan (hatchery) berpagar net ----------
  const TP = telefon ? v3(-3.6, 0, 7.6) : v3(-7.2, 0, 7.4) // pusat tapak
  TP.y = tinggi(TP.x, TP.z)
  const netT = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64
    const x = c.getContext('2d'); x.strokeStyle = 'rgba(40,75,55,1)'; x.lineWidth = 5
    x.beginPath(); x.moveTo(0, 0); x.lineTo(64, 64); x.moveTo(64, 0); x.lineTo(0, 64); x.stroke()
    const t = simpan(new THREE.CanvasTexture(c)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4
    return t
  })()
  const matNet = (rx, ry) => { const t = netT.clone(); t.needsUpdate = true; t.repeat.set(rx, ry); simpan(t); return simpan(new THREE.MeshStandardMaterial({ map: t, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, roughness: 1, color: 0x9fd6b0, opacity: 0.85 })) }
  const matTiang = simpan(new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(0.45, 0.32, 0.2, THREE.SRGBColorSpace), roughness: 0.9 }))
  const geoTiang = simpan(new THREE.CylinderGeometry(0.035, 0.04, 1, 6))
  const LBR = 3.6, PJG = 2.8, TG = 0.95
  const tapak = new THREE.Group(); tapak.position.copy(TP); tapak.rotation.y = 0.12; scene.add(tapak)
  const sisi = [[0, -PJG / 2, LBR, 0], [0, PJG / 2, LBR, 0], [-LBR / 2, 0, PJG, Math.PI / 2], [LBR / 2, 0, PJG, Math.PI / 2]]
  for (const [x, z, w, ry] of sisi) {
    const m = new THREE.Mesh(simpan(new THREE.PlaneGeometry(w, TG)), matNet(w * 14, TG * 14)); m.position.set(x, TG / 2, z); m.rotation.y = ry; tapak.add(m)
  }
  for (const sx of [-1, 0, 1]) for (const sz of [-1, 1]) {
    const t = new THREE.Mesh(geoTiang, matTiang); t.scale.y = TG + 0.15; t.position.set(sx * LBR / 2, (TG + 0.15) / 2 - 0.05, sz * PJG / 2); tapak.add(t)
  }
  // Papan tanda
  {
    const c = document.createElement('canvas'); c.width = 256; c.height = 96
    const x = c.getContext('2d'); x.fillStyle = '#f3ead6'; x.fillRect(0, 0, 256, 96); x.strokeStyle = '#6b4a2b'; x.lineWidth = 8; x.strokeRect(4, 4, 248, 88)
    x.fillStyle = '#21463a'; x.font = 'bold 26px sans-serif'; x.textAlign = 'center'; x.fillText('TAPAK', 128, 40); x.fillText('PENETASAN', 128, 72)
    const t = simpan(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace
    const papan = new THREE.Mesh(simpan(new THREE.PlaneGeometry(0.75, 0.28)), simpan(new THREE.MeshStandardMaterial({ map: t, roughness: 0.9, side: THREE.DoubleSide })))
    papan.position.set(LBR / 2 - 0.5, TG + 0.05, PJG / 2 + 0.03); tapak.add(papan)
  }
  // Sangkar net silinder di atas setiap sarang dalam tapak (menghalang anak penyu lari & pemangsa)
  const R_SANGKAR = 0.32, T_SANGKAR = 0.42
  const geoSangkar = simpan(new THREE.CylinderGeometry(R_SANGKAR, R_SANGKAR, T_SANGKAR, 20, 1, true))
  const matSangkar = matNet(28, 6)
  const sangkar = []
  for (const [x, z] of [[-1.1, -0.6], [0, -0.6], [1.1, -0.6], [-1.1, 0.6], [0, 0.6], [1.1, 0.6]]) {
    const m = new THREE.Mesh(geoSangkar, matSangkar); m.position.set(x, T_SANGKAR / 2 - 0.03, z); tapak.add(m); sangkar.push(m)
    const k = new THREE.Mesh(geoTiang, matTiang); k.scale.set(0.5, 0.5, 0.5); k.position.set(x + 0.2, 0.55, z + 0.25); tapak.add(k) // kayu tanda sarang
  }
  // Sangkar utama (depan, tengah): telur menetas, anak penyu keluar dan merayap dalam net.
  const SU = sangkar[1], pusatSU = v3(0, 0, 0)
  const kemasPusatSU = () => { SU.updateWorldMatrix(true, false); pusatSU.set(0, 0, 0).applyMatrix4(SU.matrixWorld); pusatSU.y = tinggi(pusatSU.x, pusatSU.z) }
  kemasPusatSU()
  const geoSeparuhAtas = simpan(new THREE.SphereGeometry(1, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2))
  const geoSeparuhBawah = simpan(new THREE.SphereGeometry(1, 14, 7, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2))
  const SKA = 0.045 // skala anak penyu (~2x saiz sebenar supaya jelas)
  const NE = telefon ? 4 : 6
  const tetas = []
  for (let i = 0; i < NE; i++) {
    const sd = i / NE * Math.PI * 2 + 0.4, r = i % 2 ? 0.1 : 0.18
    const o = v3(pusatSU.x + Math.cos(sd) * r, pusatSU.y, pusatSU.z + Math.sin(sd) * r)
    const atas = new THREE.Mesh(geoSeparuhAtas, matTelur), bawah = new THREE.Mesh(geoSeparuhBawah, matTelur)
    atas.scale.setScalar(RT); bawah.scale.setScalar(RT); scene.add(atas, bawah)
    const anak = buatPenyu(); anak.scale.setScalar(SKA); scene.add(anak)
    tetas.push({ o, atas, bawah, anak, fasa: i * 1.45, arah: rawak() * 6.28, pos: o.clone(), baru: true })
  }
  const KITAR_TETAS = 8
  function kemasTetas(t, dt) {
    for (const e of tetas) {
      const k = ((t + e.fasa) % KITAR_TETAS)
      const yT = e.o.y + RT * 0.55
      e.bawah.position.set(e.o.x, yT, e.o.z)
      if (k < 2.6) { // telur bergoyang
        const g = k > 1.2 ? Math.sin(k * 30) * 0.12 * (k - 1.2) : 0
        e.atas.position.set(e.o.x, yT, e.o.z); e.atas.rotation.set(g, 0, g * 0.7); e.bawah.rotation.set(g, 0, g * 0.7)
        e.atas.visible = e.bawah.visible = true; e.anak.visible = false
        e.pos.copy(e.o); if (e.baru) { e.arah = rawak() * 6.28; e.baru = false }
      } else { // retak: separuh atas terangkat & jatuh ke tepi, anak penyu keluar dan merayap
        e.baru = true
        const f = Math.min(1, (k - 2.6) / 0.5)
        e.atas.position.set(e.o.x + f * 0.05, yT + Math.sin(f * Math.PI) * 0.05 - f * RT * 0.4, e.o.z); e.atas.rotation.set(0, 0, f * 2.2)
        const a = e.anak; a.visible = true
        const keluar = Math.min(1, (k - 2.6) / 1.2)
        a.scale.setScalar(SKA * (0.5 + 0.5 * keluar))
        if (k > 3.8) {
          // merayap rawak dalam sangkar, melantun dari dinding net
          e.arah += Math.sin(t * 1.3 + e.fasa) * 0.04
          const laju = 0.09 * (0.6 + 0.4 * Math.max(0, Math.sin(t * 9 + e.fasa)))
          e.pos.x += Math.sin(e.arah) * laju * dt; e.pos.z += Math.cos(e.arah) * laju * dt
          const dx = e.pos.x - pusatSU.x, dz = e.pos.z - pusatSU.z, d = Math.hypot(dx, dz)
          if (d > R_SANGKAR - 0.06) { e.pos.x = pusatSU.x + dx / d * (R_SANGKAR - 0.06); e.pos.z = pusatSU.z + dz / d * (R_SANGKAR - 0.06); e.arah = Math.atan2(-dx, -dz) + (rawak() - 0.5) * 1.6 }
        }
        a.position.set(e.pos.x, pusatSU.y + 0.012 + (1 - keluar) * 0.02, e.pos.z); a.rotation.set(-0.3 * (1 - keluar), e.arah, 0)
        rangkak(a, t * 9 + e.fasa)
        // menjelang hujung kitaran: anak penyu menyusup ke pasir, telur baharu muncul
        if (k > KITAR_TETAS - 0.6) a.position.y -= (k - (KITAR_TETAS - 0.6)) * 0.08
      }
    }
  }

  // ---------- Anak penyu dilepaskan ke laut (bahagian 5-7) ----------
  const NL = telefon ? 8 : 14
  const LEPAS = v3(TP.x + 2.6, 0, 4.2) // dari tepi tapak penetasan ke laut
  const lepas = Array.from({ length: NL }, (_, i) => {
    const a = buatPenyu(); a.scale.setScalar(SKA * 1.4); scene.add(a)
    return { a, x: LEPAS.x + (rawak() - 0.5) * 2.4, fasa: i / NL, laju: 0.28 + rawak() * 0.12, goyang: rawak() * 6.28 }
  })
  const JARAK_LEPAS = LEPAS.z + 1.2
  function kemasLepas(t) {
    for (const l of lepas) {
      const tempoh = JARAK_LEPAS / l.laju, u = ((t / tempoh) + l.fasa) % 1
      const z = LEPAS.z - u * JARAK_LEPAS, x = l.x + Math.sin(u * 8 + l.goyang) * 0.15
      const a = l.a, h = tinggi(x, z)
      a.position.set(x, h + 0.012, z); a.rotation.set(-0.08, Math.PI + Math.sin(u * 8 + l.goyang) * 0.25, 0)
      rangkak(a, t * 10 + l.goyang)
      const dalam = paras(t) - h
      a.visible = dalam < 0.05 // hilang ditelan ombak
      a.scale.setScalar(SKA * 1.4 * Math.min(1, u * 30)) // muncul dari tepi tapak
    }
  }

  // ---------- Kamera ----------
  const potret = () => camera.aspect < 0.8
  const kam = { pos: v3(0, 30, 30), sasar: v3(0, 0, 0) }, sasarPos = v3(0, 3.4, 14.5), sasarPandang = v3(0, 0.4, 2)
  const SN = LUBANG, ST = () => { kemasPusatSU(); return pusatSU }
  function pose(nama, i = 0) {
    const p = potret()
    if (nama === 'tahun') return p ? [v3(0, 5, 19), v3(-0.5, 0.4, 3)] : [v3(0.4, 3.4, 15.2), v3(-0.6, 0.3, 2.5)]
    if (nama === 'sarang') {
      const d = [[0.5, 0.95, -0.85], [-0.6, 1.05, -0.6], [0.15, 1.25, -0.3]][i % 3].map(x => x * (p ? 1.5 : 1))
      return [v3(SN.x + d[0], SN.y + d[1], SN.z + d[2]), v3(SN.x, SN.y - 0.25, SN.z + 0.1)]
    }
    if (nama === 'tetas') { const c = ST(), k = p ? 1.35 : 1; return [v3(c.x + 0.32 * k, c.y + 0.95 * k, c.z - 0.62 * k), v3(c.x, c.y + 0.02, c.z + 0.02)] }
    // anak penyu ke laut
    const g = [[0, 0], [1.2, 0.3], [-1, -0.2]][i % 3], k = p ? 1.5 : 1
    if (p) return [v3(LEPAS.x - 0.7 + g[0] * 0.4, 0.75 + g[1] * 0.4, LEPAS.z + 1.5), v3(LEPAS.x + 0.2, 0, LEPAS.z - 2.0)] // telefon: jauh dari laluan penyu dewasa
    return [v3(LEPAS.x + 1.2 * k + g[0], 0.75 * k + g[1] * 0.5, LEPAS.z + 1.6 * k), v3(LEPAS.x - 0.3 + g[0] * 0.5, 0, LEPAS.z - 2.2)]
  }
  let arasKini = 'tahun'
  function ke(nama, i) {
    const [a, b] = pose(nama, i); sasarPos.copy(a); sasarPandang.copy(b)
    // tiba di sarang dari pemandangan lain: telur mula jatuh satu demi satu (masa dikira pada bingkai seterusnya)
    if (nama === 'sarang') telurTunda = arasKini === 'sarang' ? 0.5 : 1.3 // setiap slaid sarang: telur jatuh semula
    if (nama === 'tahun') { telurMula = null; telurTunda = null }
    arasKini = nama
  }

  function kemas(dt, t, ndc) {
    masa.value = t
    if (telurTunda != null) { telurMula = t + telurTunda; telurTunda = null }
    kemasPerangkak(t); kemasIbu(t); kemasPenggali(t); kemasTetas(t, dt); kemasLepas(t); kemasButir(dt)
    if (jejakKotor) { jejakTeks.needsUpdate = true; jejakKotor = false }
    // pohon kelapa bergoyang ditiup angin
    for (let i = 0; i < kelapa.length; i++) kelapa[i].rotation.z = Math.sin(t * 0.7 + i) * 0.015
    const k = 1 - Math.exp(-dt * 1.3)
    kam.pos.lerp(sasarPos, k); kam.sasar.lerp(sasarPandang, k)
    const dekat = arasKini === 'sarang' || arasKini === 'tetas' ? 0.25 : 1
    camera.position.set(kam.pos.x + Math.sin(t * 0.12) * 0.25 * dekat + ndc.x * 0.4 * dekat, kam.pos.y + ndc.y * 0.15 * dekat, kam.pos.z)
    camera.lookAt(kam.sasar.x + ndc.x * 0.4 * dekat, kam.sasar.y + ndc.y * 0.2 * dekat, kam.sasar.z)
    // satah hampir ikut jarak: dekat untuk sarang/sangkar, jauh untuk pantai (elak air & pasir berkelip)
    const hampir = dekat < 1 ? 0.03 : 0.25
    if (camera.near !== hampir) { camera.near = hampir; camera.updateProjectionMatrix() }
  }
  function ubahSaiz(w, h) { camera.aspect = w / h; camera.fov = w / h < 0.8 ? 68 : 50; camera.updateProjectionMatrix() }
  const BAHAGIAN = ['sarang', 'sarang', 'sarang', 'tetas', 'laut', 'laut', 'laut']

  return {
    scene, camera, kemas, ubahSaiz,
    // Masuk dari peta/laut: kamera turun dari langit ke pantai.
    masuk(aras, sek = 0) {
      arasKini = ''
      if (aras === 'report') ke(BAHAGIAN[sek] || 'sarang', sek); else ke('tahun')
      kam.pos.copy(sasarPos).add(v3(0, 14, 10)); kam.sasar.copy(sasarPandang).add(v3(0, 2, -6))
    },
    aras(aras) { if (aras === 'years') ke('tahun'); else if (aras === 'report' && arasKini === 'tahun') ke('sarang', 0) },
    seksyen(i) { ke(BAHAGIAN[i] || 'sarang', i) },
    henti() { for (const x of buang) x.dispose?.() },
  }
}
