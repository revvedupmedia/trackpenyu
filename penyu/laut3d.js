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
  intro: [[0, 1.2, 12], [0, 4.5, -10]],
  prelude: [[0, 0.6, 11], [0, 3, -10]],
  islands: [[0, 0, 10], [0, 1, -10]],
  years: [[0, -2.2, 9], [0, -3, -10]],
  report: [[1.5, -4, 8], [0, -5, -10]],
  closing: [[0, 3, 10], [0, 9, -10]],
}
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
  const pandang = new THREE.Vector3(0, 4.5, -10)
  const sasarPos = camera.position.clone(), sasarPandang = pandang.clone()
  const buang = [] // geometri, bahan, tekstur untuk dispose()
  const simpan = (x) => { buang.push(x); return x }
  const masa = { value: 0 }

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
  const permukaan = new THREE.Mesh(simpan(new THREE.PlaneGeometry(260, 260, 1, 1)), simpan(new THREE.ShaderMaterial({
    uniforms: { uMasa: masa, ...uKabus() }, side: THREE.DoubleSide, transparent: true, depthWrite: false,
    vertexShader: `varying vec3 vW; varying float vD;
      void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 mv = viewMatrix * w; vD = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uMasa; varying vec3 vW; varying float vD; ${GLSL_KABUS}
      void main() {
        vec2 p = vW.xz * 0.22;
        float n = sin(p.x * 1.3 + uMasa * 0.9) + sin(p.y * 1.7 - uMasa * 1.1) + sin((p.x + p.y) * 0.9 + uMasa * 0.6) + sin((p.x - p.y) * 2.3 - uMasa * 1.4) * 0.5;
        float b = pow(0.5 + 0.5 * n / 3.5, 5.0);
        float matahari = exp(-dot(vW.xz - vec2(-6.0, -30.0), vW.xz - vec2(-6.0, -30.0)) * 0.0016);
        vec3 c = mix(vec3(0.10, 0.42, 0.48), vec3(0.75, 1.0, 1.0), b * 0.8 + matahari * 0.7);
        gl_FragColor = vec4(mix(kabus(c, vD * 0.55), uKabusWarna, smoothstep(70.0, 125.0, length(vW.xz))), 1.0);
      }`,
  })))
  permukaan.rotation.x = Math.PI / 2
  permukaan.position.y = 15
  scene.add(permukaan)

  // ---------- Dasar laut dengan corak cahaya (caustics) ----------
  const dasar = new THREE.Mesh(simpan(new THREE.PlaneGeometry(220, 220, 1, 1)), simpan(new THREE.ShaderMaterial({
    uniforms: { uMasa: masa, ...uKabus() },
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
        float k = pow(kaustik(vW.xz * 0.32), 3.0);
        float riak = 0.5 + 0.5 * sin(vW.x * 0.35 + sin(vW.z * 0.2) * 2.0);
        vec3 pasir = mix(vec3(0.035, 0.11, 0.12), vec3(0.06, 0.16, 0.16), riak);
        vec3 c = pasir + vec3(0.30, 0.70, 0.72) * k * 0.45;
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
        float a = pow(vUv.y, 1.6) * tepi * tepi * (0.075 + 0.045 * sin(uMasa * 0.6 + uFasa));
        gl_FragColor = vec4(vec3(0.62, 0.96, 1.0) * a, a);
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
  const bilRumpai = telefon ? 36 : 72
  const rumpaiGeo = simpan(new THREE.PlaneGeometry(1, 1, 1, 14))
  const fasaRumpai = new Float32Array(bilRumpai)
  const rumpai = new THREE.InstancedMesh(rumpaiGeo, simpan(new THREE.ShaderMaterial({
    uniforms: { uMasa: masa, ...uKabus() }, side: THREE.DoubleSide,
    vertexShader: `attribute float aFasa; uniform float uMasa; varying float vH; varying float vD;
      void main() {
        vec3 p = position; float h = p.y + 0.5; vH = h;
        p.x *= 1.0 - h * 0.65;
        p.x += sin(uMasa * 0.8 + aFasa + h * 2.2) * 0.5 * h * h + sin(uMasa * 1.7 + aFasa * 2.0) * 0.12 * h;
        vec4 w = modelMatrix * instanceMatrix * vec4(p, 1.0); vec4 mv = viewMatrix * w; vD = -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `varying float vH; varying float vD; ${GLSL_KABUS}
      void main() { vec3 c = mix(vec3(0.015, 0.07, 0.06), vec3(0.07, 0.30, 0.24), vH); gl_FragColor = vec4(kabus(c, vD), 1.0); }`,
  })), bilRumpai)
  const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), sk = new THREE.Vector3(), ps = new THREE.Vector3()
  for (let i = 0; i < bilRumpai; i++) {
    const tinggi = 5 + Math.random() * 10
    const kelompok = Math.floor(i / 6), sudut = kelompok * 2.39
    const jarak = 14 + (kelompok % 4) * 7 + Math.random() * 4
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

  // ---------- Penyu ----------
  scene.add(new THREE.HemisphereLight(0x9fe8ff, 0x03141a, 1.4))
  const cahaya = new THREE.DirectionalLight(0xc8f8ff, 1.6)
  cahaya.position.set(-4, 20, 6)
  scene.add(cahaya)

  // Corak sisik tempurung (dilukis sekali pada kanvas).
  const kt = document.createElement('canvas'); kt.width = kt.height = 256
  const kx = kt.getContext('2d')
  kx.fillStyle = '#4d6b45'; kx.fillRect(0, 0, 256, 256)
  kx.strokeStyle = 'rgba(20,35,22,.85)'; kx.lineWidth = 5
  for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) {
    const cx = c * 52 + (r % 2) * 26 + 10, cy = r * 64 + 32
    kx.fillStyle = `rgba(${110 + (c * 13 % 40)},${120 + (r * 17 % 30)},70,.35)`
    kx.beginPath()
    for (let s = 0; s < 6; s++) { const a = s / 6 * Math.PI * 2 + Math.PI / 6; kx.lineTo(cx + Math.cos(a) * 27, cy + Math.sin(a) * 30) }
    kx.closePath(); kx.fill(); kx.stroke()
  }
  const teksturTempurung = simpan(new THREE.CanvasTexture(kt))
  teksturTempurung.colorSpace = THREE.SRGBColorSpace
  const matTempurung = simpan(new THREE.MeshStandardMaterial({ map: teksturTempurung, roughness: 0.75, emissive: 0x062419, emissiveIntensity: 0.6 }))
  const matKulit = simpan(new THREE.MeshStandardMaterial({ color: 0x6f8f68, roughness: 0.85, emissive: 0x0a2a20, emissiveIntensity: 0.5 }))
  const sfera = simpan(new THREE.SphereGeometry(1, 22, 14))

  function buatPenyu() {
    const g = new THREE.Group()
    const tempurung = new THREE.Mesh(sfera, matTempurung); tempurung.scale.set(1, 0.36, 1.25); g.add(tempurung)
    const perut = new THREE.Mesh(sfera, matKulit); perut.scale.set(0.92, 0.2, 1.15); perut.position.y = -0.08; g.add(perut)
    const kepala = new THREE.Mesh(sfera, matKulit); kepala.scale.set(0.3, 0.24, 0.38); kepala.position.set(0, 0.02, 1.42); g.add(kepala)
    const sirip = (x, z, sx, sz, belakang) => {
      const pangsi = new THREE.Group(); pangsi.position.set(x, -0.02, z)
      const m = new THREE.Mesh(sfera, matKulit)
      m.scale.set(sx, 0.06, sz); m.position.x = Math.sign(x) * sx * 0.85
      m.rotation.y = Math.sign(x) * (belakang ? 0.5 : -0.55)
      pangsi.add(m); g.add(pangsi)
      return pangsi
    }
    g.userData.sirip = [sirip(0.72, 0.6, 0.8, 0.26), sirip(-0.72, 0.6, 0.8, 0.26), sirip(0.5, -0.85, 0.36, 0.18, 1), sirip(-0.5, -0.85, 0.36, 0.18, 1)]
    return g
  }
  // Laluan elips: [pusat x, y, z, jejari, kelajuan, fasa, saiz]
  const laluan = [
    [0, 2.5, -6, 13, 0.07, 0, 1.15],
    [4, -3.5, -18, 16, -0.05, 2, 1.0],
    [-6, 5.5, -28, 20, 0.04, 4, 1.3],
    [8, -6, -12, 10, 0.06, 1, 0.8],
    ...(telefon ? [] : [[-10, 0, -36, 24, -0.035, 5, 1.4]]),
  ]
  const penyu = laluan.map(([x, y, z, r, w, f, s]) => {
    const p = buatPenyu(); p.scale.setScalar(s)
    p.userData.l = { x, y, z, r, w, f }
    scene.add(p)
    return p
  })
  const kini = new THREE.Vector3(), depan = new THREE.Vector3()
  const kedudukan = (l, t, out) => out.set(l.x + Math.sin(l.w * t + l.f) * l.r, l.y + Math.sin(l.w * t * 2.3 + l.f) * 1.1, l.z + Math.cos(l.w * t + l.f) * l.r * 0.55)

  // ---------- Tetikus / jari ----------
  const ndc = new THREE.Vector2(0, 0), ndcSasar = new THREE.Vector2(0, 0)
  const pancar = new THREE.Raycaster(), satah = new THREE.Plane(new THREE.Vector3(0, 0, 1), 2)
  const onGerak = (e) => {
    const r = canvas.getBoundingClientRect()
    ndcSasar.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
  }
  window.addEventListener('pointermove', onGerak, { passive: true })
  window.addEventListener('pointerdown', onGerak, { passive: true })

  // ---------- Saiz ----------
  const ubahSaiz = () => {
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    // Skrin potret (telefon): undur sedikit supaya pemandangan tidak terlalu sempit.
    camera.fov = w / h < 0.8 ? 72 : 55
    camera.updateProjectionMatrix()
  }
  const ro = new ResizeObserver(ubahSaiz); ro.observe(canvas); ubahSaiz()

  // ---------- Gelung lukis + pengawal prestasi ----------
  let raf = 0, berhenti = false, akhir = performance.now(), mulaT = akhir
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
        kedudukan(l, t, kini); kedudukan(l, t + 0.4, depan)
        p.position.copy(kini); p.lookAt(depan)
        const kayuh = t * 2.1 + l.f, [kd, kr, bd, br] = p.userData.sirip
        kd.rotation.z = Math.sin(kayuh) * 0.55; kr.rotation.z = -Math.sin(kayuh) * 0.55
        bd.rotation.z = Math.sin(kayuh + 1) * 0.2; br.rotation.z = -Math.sin(kayuh + 1) * 0.2
        p.rotation.z += Math.sin(kayuh) * 0.05
      }
      renderer.render(scene, camera)
    } catch (err) { tamat(err?.message || 'ralat melukis'); return }

    // Prestasi: selepas 2 s, purata setiap ~2 s. Lambat (< ~24 fps) => resolusi
    // turun; masih lambat pada tangga terendah => kembali ke 2D.
    if (paksa || now - mulaT < 2000) return
    jumlahDt += dt; bilBingkai++
    if (jumlahDt < 2) return
    const purata = jumlahDt / bilBingkai; jumlahDt = 0; bilBingkai = 0
    if (purata <= 1 / 24) { lambatBerturut = 0; return }
    if (prI < prTangga.length - 1) { prI++; renderer.setPixelRatio(prTangga[prI]); zarahPr.value = renderer.getPixelRatio(); ubahSaiz(); return }
    if (++lambatBerturut >= 2) tamat('peranti terlalu perlahan')
  }
  raf = requestAnimationFrame(bingkai)

  function setAras(aras) {
    const a = ARAS[aras] || ARAS.islands
    sasarPos.set(...a[0]); sasarPandang.set(...a[1])
    canvas.style.filter = `brightness(${MALAP[aras] ?? 1})`
  }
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
    renderer.dispose()
  }
  return { setAras, henti, get aktif() { return !berhenti }, get resolusi() { return renderer.getPixelRatio() } }
}
