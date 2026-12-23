// © 2026 GMRSHK. Hak cipta terpelihara. Lihat HAK-CIPTA.md.
// Babak hidupan laut dalam latar 3D Mod Pembentangan (dipanggil dari laut3d.js).
// Lima "cerita" kecil penyu hijau, semuanya dibina dalam kod (tiada fail model luar):
//   1. Tidur di bawah batu karang      4. Stesen pembersihan (ikan kecil membersihkan tempurung)
//   2. Makan rumpai laut               5. Anak penyu berenang ke laut lepas
//   3. Naik ke permukaan untuk bernafas
// THREE dihantar oleh pemanggil (sama seperti peta3d.js), jadi fail ini tiada import.
// Babak dasar diletakkan di atas terumbu supaya kelihatan dari kamera skrin pembukaan.

export function binaBabak(THREE, scene, { telefon, simpan, buatPenyu, kayuhPenyu, sembur, GLSL_KABUS, uKabus, masa }) {
  const kx = telefon ? 0.7 : 1 // skrin tegak lebih sempit
  const V = (x, y, z) => new THREE.Vector3(x * kx, y, z)
  const rawak = (() => { let s = 11; return () => (s = (s * 16807) % 2147483647) / 2147483647 })()
  const licin = (a, b, x) => { const f = Math.min(1, Math.max(0, (x - a) / (b - a))); return f * f * (3 - 2 * f) }
  const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3()
  const kemaskini = []

  // ---------- Batu & karang ----------
  const matBatu = simpan(new THREE.MeshStandardMaterial({ color: 0x55695f, roughness: 1, emissive: 0x0a1715, emissiveIntensity: 1 }))
  function batu(x, y, z, sx, sy, sz, ry = 0) {
    const g = simpan(new THREE.IcosahedronGeometry(1, 2))
    const p = g.attributes.position, a = rawak() * 10
    for (let i = 0; i < p.count; i++) {
      tmp.fromBufferAttribute(p, i)
      const n = 1 + 0.2 * Math.sin(tmp.x * 3.1 + a) * Math.sin(tmp.y * 2.7 + a * 1.3) * Math.sin(tmp.z * 3.3 - a) + 0.07 * Math.sin(tmp.x * 7 + tmp.z * 5 + a)
      p.setXYZ(i, tmp.x * n, tmp.y * n, tmp.z * n)
    }
    g.computeVertexNormals()
    const m = new THREE.Mesh(g, matBatu)
    m.position.copy(V(x, y, z)); m.scale.set(sx, sy, sz); m.rotation.y = ry
    scene.add(m); return m
  }
  const matKarang = (c, e) => simpan(new THREE.MeshStandardMaterial({ color: c, roughness: 0.75, emissive: e, emissiveIntensity: 1 }))
  const KARANG = [matKarang(0xe8806a, 0x2c0e08), matKarang(0xf4c766, 0x2c1f06), matKarang(0xbb76d0, 0x1f0b29), matKarang(0x72dcbc, 0x08261e)]
  const geoDahan = simpan(new THREE.CylinderGeometry(0.045, 0.085, 1, 6).translate(0, 0.5, 0))
  function karangTanduk(x, y, z, s, mat) { // karang bercabang (seperti tanduk rusa)
    const g = new THREE.Group(); g.position.copy(V(x, y, z)); g.scale.setScalar(s)
    for (let i = 0; i < 7; i++) {
      const pj = 0.7 + rawak() * 0.7
      const piv = new THREE.Group(); piv.rotation.set((rawak() - 0.5) * 1.3, rawak() * 6.28, (rawak() - 0.5) * 1.3)
      const d = new THREE.Mesh(geoDahan, mat); d.scale.set(1, pj, 1); piv.add(d)
      for (let k = 0; k < 2; k++) {
        const c = new THREE.Group(); c.position.y = pj * (0.55 + k * 0.3); c.rotation.set((rawak() - 0.5) * 1.6, rawak() * 6.28, 0.6 + rawak() * 0.4)
        const d2 = new THREE.Mesh(geoDahan, mat); d2.scale.set(0.7, pj * 0.45, 0.7); c.add(d2); piv.add(c)
      }
      g.add(piv)
    }
    scene.add(g); return g
  }
  function karangOtak(x, y, z, s, mat) { // karang otak (kubah beralur)
    const geo = simpan(new THREE.SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2))
    const p = geo.attributes.position
    for (let i = 0; i < p.count; i++) {
      tmp.fromBufferAttribute(p, i)
      const n = 1 + 0.05 * Math.sin(tmp.x * 14 + Math.sin(tmp.z * 9) * 2)
      p.setXYZ(i, tmp.x * n, tmp.y * n * 0.75, tmp.z * n)
    }
    geo.computeVertexNormals()
    const m = new THREE.Mesh(geo, mat); m.position.copy(V(x, y, z)); m.scale.setScalar(s); scene.add(m); return m
  }
  // Kipas laut: satah nipis bercorak jaring, melambai perlahan.
  const teksturKipas = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128
    const x = c.getContext('2d'); x.strokeStyle = '#fff'; x.lineCap = 'round'
    const cabang = (px, py, sd, pj, w) => {
      if (pj < 6) return
      const qx = px + Math.cos(sd) * pj, qy = py - Math.sin(sd) * pj
      x.lineWidth = w; x.beginPath(); x.moveTo(px, py); x.lineTo(qx, qy); x.stroke()
      cabang(qx, qy, sd + 0.35 + rawak() * 0.2, pj * 0.72, w * 0.75); cabang(qx, qy, sd - 0.35 - rawak() * 0.2, pj * 0.72, w * 0.75)
    }
    cabang(64, 128, Math.PI / 2, 34, 5)
    const t = simpan(new THREE.CanvasTexture(c)); return t
  })()
  const geoKipas = simpan(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0))
  function kipasLaut(x, y, z, s, warna) {
    const m = new THREE.Mesh(geoKipas, simpan(new THREE.MeshStandardMaterial({ color: warna, alphaMap: teksturKipas, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.9, emissive: warna, emissiveIntensity: 0.18 })))
    m.position.copy(V(x, y, z)); m.scale.set(s * 1.3, s, s); m.rotation.y = rawak() * 3
    const fasa = rawak() * 6
    kemaskini.push((t) => { m.rotation.x = Math.sin(t * 0.7 + fasa) * 0.12 })
    scene.add(m); return m
  }

  // ---------- Rumpai laut (untuk babak makan) ----------
  // Shader sama seperti rumpai latar, tambah "gigitan": hujung helai berdekatan mulut penyu ditarik ke mulut.
  const gigit = { value: new THREE.Vector4(0, -100, 0, 0) }
  function padangRumpai(x, y, z, n, jejari) {
    const geo = simpan(new THREE.PlaneGeometry(1, 1, 1, 8).translate(0, 0.5, 0))
    const fasa = new Float32Array(n)
    const im = new THREE.InstancedMesh(geo, simpan(new THREE.ShaderMaterial({
      uniforms: { uMasa: masa, uGigit: gigit, ...uKabus() }, side: THREE.DoubleSide,
      vertexShader: `attribute float aFasa; uniform float uMasa; uniform vec4 uGigit; varying float vH; varying float vD;
        void main() {
          vec3 p = position; float h = p.y; vH = h;
          p.x *= 1.0 - h * 0.6;
          vec4 w = modelMatrix * instanceMatrix * vec4(p, 1.0);
          w.x += sin(uMasa * 1.1 + aFasa + h * 2.0) * 0.18 * h * h;
          w.z += cos(uMasa * 0.9 + aFasa) * 0.08 * h * h;
          vec3 d = uGigit.xyz - w.xyz;
          w.xyz += d * uGigit.w * smoothstep(1.3, 0.0, length(d)) * h * 0.55;
          vec4 mv = viewMatrix * w; vD = -mv.z; gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `varying float vH; varying float vD; ${GLSL_KABUS}
        void main() { vec3 c = mix(vec3(0.04, 0.16, 0.06), vec3(0.32, 0.62, 0.25), vH); gl_FragColor = vec4(kabus(c, vD), 1.0); }`,
    })), n)
    const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), sk = new THREE.Vector3(), ps = new THREE.Vector3()
    const pusat = V(x, y, z)
    for (let i = 0; i < n; i++) {
      const sd = rawak() * 6.28, r = Math.sqrt(rawak()) * jejari
      ps.set(pusat.x + Math.cos(sd) * r, pusat.y - 0.05, pusat.z + Math.sin(sd) * r * 0.8)
      q.setFromAxisAngle(tmp.set(0, 1, 0), rawak() * Math.PI)
      sk.set(0.16 + rawak() * 0.1, 0.9 + rawak() * 1.1, 1)
      im.setMatrixAt(i, mtx.compose(ps, q, sk)); fasa[i] = rawak() * 6.28
    }
    geo.setAttribute('aFasa', new THREE.InstancedBufferAttribute(fasa, 1))
    im.frustumCulled = false; scene.add(im); return im
  }

  // Kedudukan kepala (dunia) untuk gelembung nafas / gigitan.
  const kepala = (p, maju = 1.85) => { p.updateMatrixWorld(); return p.localToWorld(tmp2.set(0, 0.05, maju)) }
  // Postur rehat: sirip depan dilipat ke belakang di sisi badan.
  function siripRehat(p, kembang = 0) {
    const [kd, kr, bd, br] = p.userData.sirip
    kd.rotation.set(0, -0.95 + kembang, -0.08 + kembang * 0.5); kr.rotation.set(0, 0.95 - kembang, 0.08 - kembang * 0.5)
    bd.rotation.set(0, 0, 0.05); br.rotation.set(0, 0, -0.05)
  }

  // ===== 1. Tidur di bawah batu karang (kiri) =====
  {
    const X = -10, Z = -11, LANTAI = -6.75
    batu(X - 0.4, -8.85, Z - 0.6, 3.4, 2.0, 2.6, 0.3)  // tapak terumbu (atas ~ LANTAI)
    batu(X - 2.2, -5.9, Z - 0.9, 0.9, 1.4, 1.1)         // tiang kiri
    batu(X + 2.0, -6.0, Z - 1.1, 0.8, 1.2, 0.9)         // tiang kanan
    batu(X - 0.1, -4.55, Z - 0.8, 3.2, 0.5, 1.8, 0.15)  // bumbung batu (tempat berteduh)
    karangOtak(X - 1.4, -4.15, Z - 0.9, 0.75, KARANG[1])
    karangTanduk(X + 1.2, -4.2, Z - 1.0, 0.9, KARANG[0])
    kipasLaut(X - 2.6, -6.6, Z - 1.4, 1.8, 0xb070d6)
    karangTanduk(X + 2.7, -7.2, Z + 0.4, 0.8, KARANG[3])
    const p = buatPenyu(); p.scale.setScalar(0.78)
    p.position.copy(V(X + 0.1, LANTAI + 0.35, Z - 0.3)); p.rotation.y = 1.35 // menghadap ke tengah skrin
    siripRehat(p); p.userData.badan.rotation.x = 0.06
    scene.add(p)
    let nafas = 3
    kemaskini.push((t) => {
      p.userData.badan.scale.set(1, 1 + Math.sin(t * 0.9) * 0.035, 1) // bernafas perlahan
      if (t > nafas) { nafas = t + 6 + rawak() * 3; sembur(3, kepala(p), { x: 0.08, y: 0.08, z: 0.08, lambat: 0.6 }, 0.45) }
    })
  }

  // ===== 2. Makan rumpai laut (kanan) =====
  {
    const X = 12.5, Z = -12, ATAS = -6.7
    batu(X, -8.5, Z, 3.6, 2.0, 2.4, 0.8)
    batu(X + 2.2, -7.6, Z - 1.2, 1.3, 1.2, 1.1)
    karangOtak(X + 2.3, -6.7, Z - 1.1, 0.6, KARANG[0])
    karangTanduk(X - 2.4, -7.6, Z + 0.6, 0.85, KARANG[2])
    kipasLaut(X + 3.4, -8.4, Z - 1.6, 1.9, 0xe8806a)
    padangRumpai(X - 0.2, ATAS, Z + 0.1, telefon ? 26 : 44, 1.7)
    const p = buatPenyu(); p.scale.setScalar(0.66); scene.add(p)
    const asas = V(X + 1.7, ATAS + 1.55, Z + 0.4)
    const sasar = V(X - 0.3, ATAS + 0.6, Z + 0.1) // muncung ke rumpai
    let gigitan = 0
    kemaskini.push((t) => {
      const f = (t % 2.6) / 2.6, gigit1 = f < 0.32 ? Math.sin(f / 0.32 * Math.PI) : 0
      tmp.subVectors(sasar, asas).normalize()
      p.position.copy(asas).addScaledVector(tmp, gigit1 * 0.32); p.position.y += Math.sin(t * 0.8) * 0.06
      p.lookAt(sasar); p.rotateZ(Math.sin(t * 0.5) * 0.06)
      kayuhPenyu(p, t * 0.45, 1, 2)                       // kayuhan perlahan untuk kekal di tempat
      p.userData.badan.rotation.x = gigit1 * 0.12          // kepala menunduk ketika menggigit
      const m = kepala(p); gigit.value.set(m.x, m.y, m.z, gigit1)
      if (gigit1 > 0.95 && t > gigitan) { gigitan = t + 1.5; sembur(2, m, { x: 0.1, y: 0.1, z: 0.1, lambat: 0.2 }, 0.5) }
    })
  }

  // ===== 3. Stesen pembersihan: ikan kecil membersihkan tempurung (tengah, belakang) =====
  {
    const X = 6.5, Z = -13
    batu(X, -8.7, Z, 2.6, 2.6, 2.2, 1.1)
    batu(X - 1.8, -8.4, Z + 0.8, 1.2, 1.3, 1.0)
    karangOtak(X + 0.5, -6.3, Z - 0.2, 0.7, KARANG[3])
    karangTanduk(X - 1.4, -7.3, Z - 0.3, 0.8, KARANG[1])
    kipasLaut(X + 1.8, -7.6, Z - 0.9, 1.6, 0xf4c766)
    const p = buatPenyu(); p.scale.setScalar(0.72); scene.add(p)
    const asas = V(X + 0.2, -4.75, Z + 0.2)
    p.position.copy(asas); p.rotation.set(0.12, -0.9, 0.32) // condong: tempurung didedahkan kepada ikan
    siripRehat(p, 1.15)                                         // sirip terbuka, diam
    // Ikan pembersih kuning (seperti ikan tang): badan nipis + ekor.
    const matIkan = simpan(new THREE.MeshStandardMaterial({ color: 0xffd23f, roughness: 0.5, emissive: 0x5a3c00, emissiveIntensity: 0.6 }))
    const matMataIkan = simpan(new THREE.MeshBasicMaterial({ color: 0x050505 }))
    const geoBadanIkan = simpan(new THREE.SphereGeometry(1, 12, 8))
    const geoEkor = simpan(new THREE.ConeGeometry(0.5, 1, 3).rotateX(-Math.PI / 2))
    const ikan = []
    for (let i = 0; i < (telefon ? 6 : 9); i++) {
      const g = new THREE.Group(); g.scale.setScalar(1.5)
      const b = new THREE.Mesh(geoBadanIkan, matIkan); b.scale.set(0.035, 0.11, 0.13); g.add(b)
      const e = new THREE.Mesh(geoEkor, matIkan); e.scale.set(0.02, 0.13, 0.1); e.position.z = -0.16; g.add(e)
      for (const sg of [1, -1]) { const m = new THREE.Mesh(geoBadanIkan, matMataIkan); m.scale.setScalar(0.014); m.position.set(sg * 0.03, 0.03, 0.08); g.add(m) }
      g.position.copy(asas).add(tmp.set((rawak() - 0.5) * 3, rawak() * 1.5, (rawak() - 0.5) * 3))
      scene.add(g)
      ikan.push({ g, ekor: e, dari: g.position.clone(), ke: g.position.clone(), lihat: new THREE.Vector3(), mula: 0, tempoh: 0.01, rehat: 0, fasa: rawak() * 6 })
    }
    const titikTempurung = (out) => {
      // titik rawak di atas tempurung (koordinat setempat penyu), sedikit di luar permukaan
      const u = (rawak() - 0.5) * 1.5, w = (rawak() - 0.5) * 2.1
      return p.localToWorld(out.set(u, 0.48 * (1 - u * u * 0.8) * (1 - w * w * 0.12) + 0.13, w))
    }
    kemaskini.push((t, dt) => {
      p.position.y = asas.y + Math.sin(t * 0.6) * 0.05
      p.updateMatrixWorld()
      for (const k of ikan) {
        const f = Math.min(1, (t - k.mula) / k.tempoh), e = f * f * (3 - 2 * f)
        if (f < 1) {
          tmp.lerpVectors(k.dari, k.ke, e); tmp.y += Math.sin(f * Math.PI) * 0.15
          k.g.lookAt(tmp2.copy(tmp).add(tmp).sub(k.g.position)); k.g.position.copy(tmp)
          k.ekor.rotation.y = Math.sin(t * 28 + k.fasa) * 0.6
        } else if (t < k.rehat) {
          // mematuk: gerak kecil ke arah tempurung
          k.g.position.copy(k.ke).addScaledVector(tmp.subVectors(k.lihat, k.ke).normalize(), Math.max(0, Math.sin(t * 14 + k.fasa)) * 0.05)
          k.g.lookAt(k.lihat); k.ekor.rotation.y = Math.sin(t * 10 + k.fasa) * 0.25
        } else {
          k.dari.copy(k.g.position); k.mula = t
          if (rawak() < 0.18) { k.ke.copy(p.position).add(tmp.set((rawak() - 0.5) * 3.4, 0.6 + rawak() * 1.4, (rawak() - 0.5) * 3.4)); k.lihat.copy(p.position); k.rehat = t + 0.6 + rawak() }
          else { titikTempurung(k.ke); k.lihat.copy(k.ke).lerp(p.position, 0.5); k.lihat.y -= 0.3; k.rehat = t + 0.9 + rawak() * 1.6 }
          k.tempoh = 0.35 + k.dari.distanceTo(k.ke) * 0.35
          k.rehat += k.tempoh
        }
      }
    })
  }

  // ===== 4. Naik ke permukaan untuk bernafas (kiri tengah) =====
  {
    const Z = -12
    const titik = [V(-9, 0, Z), V(-6.5, 8, Z), V(-4.2, 13.7, Z), V(-2.6, 13.75, Z), V(0.2, 8, Z - 0.5), V(2.5, 1.5, Z - 1.5), V(0, -0.5, Z - 6), V(-6.5, -0.8, Z - 4.5)]
    const lengkung = new THREE.CatmullRomCurve3(titik, true, 'centripetal')
    const TEMPOH = [3.6, 3.2, 3.6, 3.0, 3.2, 4.4, 4.4, 4.2], JUMLAH = TEMPOH.reduce((a, b) => a + b, 0)
    const p = buatPenyu(); p.scale.setScalar(0.8); scene.add(p)
    // Riak di permukaan bila kepala timbul.
    const geoRiak = simpan(new THREE.RingGeometry(0.85, 1, 48))
    const riak = [0, 1].map(() => {
      const m = new THREE.Mesh(geoRiak, simpan(new THREE.MeshBasicMaterial({ color: 0xc8fbff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })))
      m.rotation.x = Math.PI / 2; m.position.y = 14.93; scene.add(m); return m
    })
    let riakMula = -99, segLama = -1
    const segmen = (t) => {
      let s = (t % JUMLAH), i = 0
      while (s > TEMPOH[i]) { s -= TEMPOH[i]; i++ }
      return [i, s / TEMPOH[i]]
    }
    kemaskini.push((t) => {
      const [i, f] = segmen(t + 2)
      const e = i === 2 ? f : f * f * (3 - 2 * f) * 0.5 + f * 0.5
      lengkung.getPoint((i + e) / titik.length, tmp)
      const [i2, f2] = segmen(t + 2.25)
      lengkung.getPoint((i2 + f2) / titik.length, tmp2)
      p.position.copy(tmp); p.lookAt(tmp2)
      if (i === 2) {
        p.rotateX(-0.62 * Math.sin(f * Math.PI)) // kepala mendongak keluar dari air
        kayuhPenyu(p, t * 0.5, 2, 2)
        if (segLama !== 2) { riakMula = t; riak.forEach(r => r.position.set(0, 14.93, 0)) }
      } else kayuhPenyu(p, t, 2, i === 1 || i === 5 ? 2.4 : 1.8)
      segLama = i
      // riak: dua gelang mengembang dari titik kepala
      const k = kepala(p, 1.8)
      riak.forEach((r, j) => {
        const u = (t - riakMula - j * 0.6) / 2.6
        if (u < 0 || u > 1) { r.material.opacity = 0; return }
        if (u < 0.05) r.position.set(k.x, 14.93, k.z)
        r.scale.setScalar(0.3 + u * 3.2); r.material.opacity = 0.55 * (1 - u)
      })
      if (i === 2 && f > 0.15 && f < 0.2 && !p.userData.hembus) { p.userData.hembus = true; sembur(6, tmp.copy(k).setY(14.2), { x: 0.3, y: 0.2, z: 0.3, lambat: 0.2 }, 0.8) }
      if (i !== 2) p.userData.hembus = false
    })
  }

  // ===== 5. Anak penyu berenang ke laut lepas (merentas skrin) =====
  {
    const n = telefon ? 5 : 7, LEBAR = telefon ? 17 : 26, LAJU = 2.6, KITAR = (LEBAR * 2) / LAJU + 5
    const anak = []
    for (let i = 0; i < n; i++) {
      const p = buatPenyu(); p.scale.setScalar(0.2); scene.add(p)
      anak.push({ p, dx: i * 0.75 + rawak() * 0.4, dy: (rawak() - 0.5) * 0.9, dz: (rawak() - 0.5) * 1.6, fasa: rawak() * 6 })
    }
    kemaskini.push((t) => {
      const s = (t + 6) % KITAR
      for (const a of anak) {
        const x = LEBAR - s * LAJU + a.dx
        const y = 6.2 + a.dy + Math.sin(x * 0.25 + a.fasa) * 0.35, z = -8 + a.dz
        a.p.position.set(x, y, z)
        a.p.lookAt(tmp.set(x - 1, y + Math.cos(x * 0.25 + a.fasa) * 0.09, z))
        kayuhPenyu(a.p, t, a.fasa, 7) // anak penyu mengayuh laju
      }
    })
  }

  // ===== 6. Rumusan: kawanan anak penyu berenang dekat permukaan, menuju laut lepas =====
  // Hanya kelihatan pada slaid Rumusan (laut3d.js memanggil kawanan(true)).
  let kawananOn = false
  {
    const n = telefon ? 12 : 18, PANJANG = 26
    const kawanan = []
    for (let i = 0; i < n; i++) {
      const p = buatPenyu(); p.scale.setScalar(0.3); p.visible = false; scene.add(p)
      const sisi = i % 2 ? 1 : -1
      kawanan.push({ p, x0: sisi * (0.5 + rawak() * (telefon ? 1.3 : 3.2)), y0: 12 + rawak() * 2.2, laju: 1.7 + rawak() * 0.8, fasa: i / n + rawak() * 0.03, f: rawak() * 6 })
    }
    let nampak = false
    kemaskini.push((t) => {
      if (!kawananOn) { if (nampak) { for (const a of kawanan) a.p.visible = false; nampak = false } return }
      nampak = true
      for (const a of kawanan) {
        const u = (t * a.laju / PANJANG + a.fasa) % 1
        const z = 4.5 - u * PANJANG, x = a.x0 * (1 + u * 0.6) + Math.sin(u * 7 + a.f) * 0.5, y = a.y0 + Math.sin(t * 1.3 + a.f) * 0.15
        a.p.position.set(x, y, z)
        a.p.lookAt(tmp.set(x + Math.cos(u * 7 + a.f) * 0.12 + a.x0 * 0.02, y + Math.cos(t * 1.3 + a.f) * 0.05, z - 1))
        kayuhPenyu(a.p, t, a.f, 7)
        a.p.scale.setScalar(0.3 * Math.min(1, u * 16)) // muncul perlahan (tidak tiba-tiba)
        a.p.visible = true
      }
    })
  }

  return { kemas(t, dt) { for (const f of kemaskini) f(t, dt) }, kawanan(on) { kawananOn = !!on } }
}
