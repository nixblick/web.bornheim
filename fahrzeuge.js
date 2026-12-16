// Fahrzeuge bauen (#273, aus game.js ausgelagert, Verhalten unverändert): Modell-Autos samt eigenem E-Auto, Taxi,
// Streife, Kommandowagen und Stadtbus, Lack (autolack), Ersatz-Kastenauto, Fahrrad, Motorrad und Rettungswagen.
// Fahren, KI, Fahrradständer, Voi und Straßenbahn bleiben in game.js. QUALITY liest das Modul nur einmal beim Start.
/** @param {any} X Objekte aus game.js */
export function initFahrzeuge(X) {
  const { CAR_FILES, LOW_GFX, QUALITY, THREE, autolack, canvasTex, gCars, mergeGeometries, pick } = X;
  const CARCOL = [0xc0392b, 0x2980b9, 0xf1c40f, 0xecf0f1, 0x2c3e50, 0x27ae60, 0x8e44ad, 0xe67e22, 0x95a5a6, 0x111111];
  const CAR_TYPES = {
    compact: { w: 1.72, h: 0.52, l: 3.6, cabW: 1.55, cabH: 0.52, cabL: 1.9, cabZ: -0.05, y: 0.5 },
    sedan:   { w: 1.84, h: 0.55, l: 4.5, cabW: 1.64, cabH: 0.5, cabL: 2.1, cabZ: -0.35, y: 0.52 },
    sport:   { w: 1.9,  h: 0.42, l: 4.3, cabW: 1.6, cabH: 0.38, cabL: 1.7, cabZ: -0.45, y: 0.45 },
    van:     { w: 1.95, h: 0.75, l: 4.9, cabW: 1.9, cabH: 0.85, cabL: 3.6, cabZ: -0.45, y: 0.62 },
    suv:     { w: 1.92, h: 0.7, l: 4.6, cabW: 1.75, cabH: 0.62, cabL: 2.5, cabZ: -0.3, y: 0.62 },
  };
  const glassMat = new THREE.MeshLambertMaterial({ color: 0x0e1420, emissive: 0x1a2436 });
  const headGlowTex = canvasTex(64, 64, (ctx, w, h) => { const gr = ctx.createRadialGradient(32, 32, 2, 32, 32, 32); gr.addColorStop(0, 'rgba(255,245,210,0.9)'); gr.addColorStop(1, 'rgba(255,245,210,0)'); ctx.fillStyle = gr; ctx.fillRect(0, 0, w, h); });
  const headGlowMat = new THREE.SpriteMaterial({ map: headGlowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
  const coneTex = canvasTex(64, 128, (ctx, w, h) => { const gr = ctx.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,240,200,0.35)'); gr.addColorStop(1, 'rgba(255,240,200,0)'); ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(22, 0); ctx.lineTo(42, 0); ctx.lineTo(64, h); ctx.lineTo(0, h); ctx.fill(); });
  // --- Modell-Autos (Quaternius, Kay Lousberg, CC0) ---
  const CAR_TPL = {}; const BODY_MATS = ['Blue', 'LightBlue', 'White', 'Yellow', 'Main', 'Red', 'Green'];
  const CAR_LEN = { sedan: 4.5, small: 3.8, suv: 4.7, taxi: 4.6, police: 4.7, hatchback: 4.1, wagon: 4.7 };
  CAR_FILES.forEach((name, i) => { const g = gCars[i]; if (!g) return; const s = g.scene; s.updateMatrixWorld(true);
    // Räder um ihre eigene Mitte drehbar machen
    const wheels = [];
    s.traverse(o => { if (/wheel/i.test(o.name) && (o.isMesh || o.isGroup || o.type === 'Object3D') && !wheels.some(w => { let p = o.parent; while (p) { if (p === w) return true; p = p.parent; } return false; })) wheels.push(o); });
    for (const w of wheels) { const b = new THREE.Box3().setFromObject(w); if (b.isEmpty()) continue; const c = b.getCenter(new THREE.Vector3());
      const piv = new THREE.Object3D(); piv.position.copy(c); piv.userData.wheel = true; s.add(piv); piv.attach(w); }
    const root = new THREE.Group(); const inner = new THREE.Group(); inner.add(s); root.add(inner); s.updateMatrixWorld(true);
    let box = new THREE.Box3().setFromObject(s); let sz = box.getSize(new THREE.Vector3()); if (sz.x > sz.z) { inner.rotation.y = Math.PI / 2; }
    // Vorne finden: Scheinwerfer-Material oder hellere Seite
    inner.updateMatrixWorld(true); box = new THREE.Box3().setFromObject(inner); const cz = (box.min.z + box.max.z) / 2; let hz = null, tz = null;
    inner.traverse(o => { if (!o.isMesh) return; const nm = o.material.name; if (nm !== 'Headlights' && nm !== 'TailLights') return; const hb = new THREE.Box3().setFromObject(o); const z = (hb.min.z + hb.max.z) / 2; if (nm === 'Headlights') hz = z; else tz = z; });
    // @ts-ignore hz und tz setzt der traverse-Rückruf
    if (hz !== null && tz !== null ? hz < tz : (hz !== null ? hz < cz : (tz !== null && tz > cz))) inner.rotation.y += Math.PI;
    inner.updateMatrixWorld(true); box = new THREE.Box3().setFromObject(inner); sz = box.getSize(new THREE.Vector3()); const k = (CAR_LEN[name] || 4.4) / sz.z;
    inner.scale.setScalar(k);
    inner.updateMatrixWorld(true); box = new THREE.Box3().setFromObject(inner); const c = box.getCenter(new THREE.Vector3());
    inner.position.set(-c.x, -box.min.y, -c.z); root.updateMatrixWorld(true);
    box = new THREE.Box3().setFromObject(root); sz = box.getSize(new THREE.Vector3());
    CAR_TPL[name] = { root, dims: { w: sz.x, h: sz.y, l: sz.z } }; });
  // --- Eigenes E-Auto (12.11.2026): markenfrei, im Code gezeichnet, rund 3.000 Dreiecke ---
  // Crossover mit langer Motorhaube-Kurzform, Fastback, durchgehenden LED-Leisten vorn und hinten, Aero-Felgen.
  // Seitenprofil als Form (Länge x Höhe), zur Breite extrudiert; Radhäuser als Bögen im Profil. Vorn = +z.
  (() => {
    const root = new THREE.Group(); const inner = new THREE.Group(); root.add(inner);
    const lam = (name, col, em = 0, emCol = col) => { const m = new THREE.MeshLambertMaterial({ color: col, emissive: em ? emCol : 0x000000, emissiveIntensity: em });
      m.name = name; return m; };
    const main = lam('Main', 0xffffff), glas = lam('Glass', 0x10161f, 0.25, 0x1c2735), schwarz = lam('Black', 0x16181b), felge = lam('Rim', 0x9aa1a8), felgeD = lam('RimDark', 0x2a2e33);
    const head = lam('Headlights', 0xf2f4f6, 0.4), tail = lam('TailLights', 0x8a1010, 0.3, 0x500808);
    const ext = (pts, depth, mat, bevel = 0.05) => { const s = new THREE.Shape(); pts.forEach(([u, v], i) => i ? s.lineTo(u, v) : s.moveTo(u, v));
      return ext2(s, depth, mat, bevel); };
    const ext2 = (shape, depth, mat, bevel) => { const g = new THREE.ExtrudeGeometry(shape, { depth: depth - bevel * 2, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 10 });
      g.translate(0, 0, -(depth - bevel * 2) / 2); g.rotateY(-Math.PI / 2); const m = new THREE.Mesh(g, mat); m.castShadow = true; m.receiveShadow = true;
      return m; };
    // Karosserie bis zur Gürtellinie, mit zwei Radhäusern
    const AV = 1.45, AH = -1.42, R = 0.43, Y0 = 0.3;
    const k = new THREE.Shape(); k.moveTo(-2.33, Y0); k.lineTo(AH - R, Y0); k.absarc(AH, 0.37, R, Math.PI, 0, true); k.lineTo(AV - R, Y0);
    k.absarc(AV, 0.37, R, Math.PI, 0, true);
    [[2.3, Y0], [2.42, 0.42], [2.42, 0.6], [2.25, 0.72], [1.5, 0.84], [0.9, 0.92], [-0.8, 0.95], [-1.95, 0.97], [-2.33, 0.93], [-2.42, 0.7], [-2.4, 0.42]].forEach(([u, v]) => k.lineTo(u, v));
    inner.add(ext2(k, 1.9, main, 0.1));
    // Glashaus (dunkel), etwas schmaler; darauf ein Dach in Wagenfarbe mit schwarzer Abrisskante
    inner.add(ext([[0.9, 0.9], [0.05, 1.42], [-1.0, 1.47], [-1.9, 1.2], [-2.2, 0.94], [-0.8, 0.93]], 1.6, glas, 0.06));
    inner.add(ext([[0.0, 1.43], [-1.0, 1.48], [-1.82, 1.22], [-1.82, 1.26], [-1.0, 1.52], [0.0, 1.47]], 1.34, main, 0.02));
    inner.add(ext([[-1.86, 1.2], [-2.0, 1.12], [-1.98, 1.17], [-1.84, 1.25]], 1.5, schwarz, 0.01)); /* Dachspoiler */
    { const d = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.16, 0.12), schwarz); d.position.set(0, 0.42, -2.5); inner.add(d); } /* Diffusor */
    // Schweller und Radlaufverkleidung schwarz
    const sill = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.12, 1.9), schwarz); sill.position.set(0, 0.36, 0); inner.add(sill);
    // LED-Leisten über die ganze Breite
    const leiste = (z, y, mat, w = 1.62) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.045, 0.05), mat); m.position.set(0, y, z); inner.add(m); };
    leiste(2.53, 0.64, head); leiste(-2.53, 0.8, tail, 1.6); leiste(2.53, 0.47, schwarz, 1.2);
    // Räder: Reifen, Aero-Felge mit fünf Speichen, Drehpunkt in der Radmitte
    const reifenG = new THREE.CylinderGeometry(0.37, 0.37, 0.25, 22); reifenG.rotateZ(Math.PI / 2);
    const felgeG = new THREE.CylinderGeometry(0.27, 0.27, 0.26, 18); felgeG.rotateZ(Math.PI / 2);
    const nabeG = new THREE.CylinderGeometry(0.07, 0.07, 0.27, 8); nabeG.rotateZ(Math.PI / 2);
    const speicheG = new THREE.BoxGeometry(0.265, 0.05, 0.2);
    for (const z of [AV, AH]) for (const sx of [-1, 1]) {
      const piv = new THREE.Object3D(); piv.position.set(sx * 0.82, 0.37, z); piv.userData.wheel = true; piv.name = 'wheel';
      piv.add(new THREE.Mesh(reifenG, schwarz)); piv.add(new THREE.Mesh(felgeG, felgeD)); piv.add(new THREE.Mesh(nabeG, felge));
      for (let i = 0; i < 5; i++) { const s = new THREE.Mesh(speicheG, felge);
        s.position.set(0, Math.cos(i / 5 * Math.PI * 2) * 0.13, Math.sin(i / 5 * Math.PI * 2) * 0.13); s.rotation.x = i / 5 * Math.PI * 2 - Math.PI / 2;
        piv.add(s); }
      inner.add(piv); }
    root.updateMatrixWorld(true); const box = new THREE.Box3().setFromObject(root); const sz = box.getSize(new THREE.Vector3());
    inner.position.y = -box.min.y; root.updateMatrixWorld(true);
    CAR_TPL.ev = { root, dims: { w: sz.x, h: sz.y, l: sz.z } };
  })();
  if (CAR_TPL.ev) { // 12.11.2026: E-Auto auch als Frankfurter Taxi (hellelfenbein, Dachschild) und als Streifenwagen (blau-silber)
    const D0 = CAR_TPL.ev.dims;
    const ab = (zusatz) => { const root = CAR_TPL.ev.root.clone(true); for (const m of zusatz) root.children[0].add(m); root.updateMatrixWorld(true);
      const b = new THREE.Box3().setFromObject(root); const s = b.getSize(new THREE.Vector3()); return { root, dims: { w: s.x, h: D0.h, l: s.z } }; };
    const schild = new THREE.MeshLambertMaterial({ color: 0xf6d34a, emissive: 0xf6d34a, emissiveIntensity: 0.35 }); schild.name = 'TaxiSign';
    const ts = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.16, 0.2), schild); ts.position.set(0, D0.h + 0.08, -0.45);
    CAR_TPL.evtaxi = ab([ts]);
    const blau = new THREE.MeshLambertMaterial({ color: 0x1d4f9e }); blau.name = 'PoliceBlue';
    const gelb = new THREE.MeshLambertMaterial({ color: 0xd8f020, emissive: 0xb8d010, emissiveIntensity: 0.25 }); gelb.name = 'PoliceYellow';
    const streifen = []; for (const sx of [-1, 1]) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.3, 3.3), blau);
      s.position.set(sx * 1.05, 0.62, 0.35); streifen.push(s); const y = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.42, 0.95), gelb);
      y.position.set(sx * 1.04, 0.62, -1.95); streifen.push(y); }
    { const y = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.3, 0.03), gelb); y.position.set(0, 0.6, -2.55); streifen.push(y); } /* Heckklappe neongelb */
    { const hb = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.12, 0.03), blau); hb.position.set(0, 0.86, 2.4); streifen.push(hb); }
    CAR_TPL.evpolice = ab(streifen);
    // Kommandowagen der Feuerwehr (12.11.2026, nach Andrés Foto): Lack rot, weiße Flanke, Warnschrägen vorn/hinten, Blaulichtbalken mit Dachschild
    const weiss = new THREE.MeshLambertMaterial({ color: 0xf2f2f0 }); weiss.name = 'KdowWhite';
    const schraeg = canvasTex(128, 64, (c, w, h) => { c.fillStyle = '#e8281e'; c.fillRect(0, 0, w, h); c.fillStyle = '#e9ecef'; for (let x = -h; x < w + h; x += 32) { c.beginPath(); c.moveTo(x, h); c.lineTo(x + 14, h); c.lineTo(x + 14 + h, 0); c.lineTo(x + h, 0); c.fill(); } }, 1, 1);
    const schraegM = new THREE.MeshLambertMaterial({ map: schraeg }); schraegM.name = 'KdowChevron';
    const schildTex = canvasTex(256, 48, (c, w, h) => { c.fillStyle = '#f4f4f2'; c.fillRect(0, 0, w, h); c.fillStyle = '#111'; c.font = 'bold 26px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('FEUERWEHR', w / 2, h / 2 + 1); }, 1, 1);
    const schildM = new THREE.MeshLambertMaterial({ map: schildTex }); schildM.name = 'KdowSign';
    const blauL = new THREE.MeshLambertMaterial({ color: 0x2a5cff, emissive: 0x2a5cff, emissiveIntensity: 0.6 }); blauL.name = 'KdowBlue';
    const kd = [];
    for (const sx of [-1, 1]) { const fl = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.34, 1.5), weiss);
      { const pl = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.3), schildM); pl.position.set(sx * 1.068, 0.68, -0.1); pl.rotation.y = sx * Math.PI / 2;
        kd.push(pl); } /* Schriftzug FEUERWEHR seitlich, je ein Mesh (Materiallisten brachen withColor) */ fl.position.set(sx * 1.05, 0.68, -0.1); kd.push(fl);
      const sv = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.2, 0.9), schraegM); sv.position.set(sx * 1.05, 0.5, 1.9); kd.push(sv); }
    for (const z of [2.54, -2.54]) { const s = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.18, 0.03), schraegM); s.position.set(0, 0.5, z); kd.push(s); }
    { const bb = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.1, 0.3), blauL); bb.position.set(0, D0.h + 0.05, 0.1); kd.push(bb);
      const sg = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.16, 0.05), weiss);
      for (const s of [1, -1]) { const pl = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.15), schildM); pl.position.set(0, D0.h + 0.17, 0.25 + s * 0.027);
        if (s < 0) pl.rotation.y = Math.PI; kd.push(pl); } sg.position.set(0, D0.h + 0.17, 0.25); kd.push(sg); }
    CAR_TPL.evkdow = ab(kd); CAR_TPL.evkdow.root.traverse(o => { if (o.isMesh && o.material.name === 'KdowBlue') o.material.name = 'BlueLights'; });
  }
  { // Stadtbus 12 m, türkis (Foto 12.11.2026): Kasten mit Fensterband, Leuchtanzeige vorn, rote Rückleuchten, drei Achsen nicht nötig: zwei
    const root = new THREE.Group(), inner = new THREE.Group(); root.add(inner);
    const lam = (n, c, e = 0) => { const m = new THREE.MeshLambertMaterial({ color: c, emissive: e ? c : 0, emissiveIntensity: e }); m.name = n; return m; };
    const lack = lam('Main', 0xffffff), glas = lam('Glass', 0x141c26, 0.2), schw = lam('Black', 0x16181b), anz = lam('Display', 0xffa020, 0.9), tl = lam('TailLights', 0x8a1010, 0.3), hl = lam('Headlights', 0xf2f4f6, 0.4);
    const bx = (w, h, d, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = true;
      inner.add(o); };
    bx(2.5, 2.6, 12, lack, 0, 1.65, 0); bx(2.52, 1.0, 10.6, glas, 0, 2.1, -0.4); bx(2.3, 1.3, 0.04, glas, 0, 2.0, 6.01);
    bx(1.6, 0.22, 0.05, anz, 0, 2.78, 6.02); bx(2.52, 0.3, 12.02, schw, 0, 0.5, 0);
    for (const sx of [-0.9, 0.9]) { bx(0.3, 0.14, 0.05, hl, sx, 0.75, 6.02); bx(0.25, 0.4, 0.05, tl, sx, 0.9, -6.02); }
    for (const z of [3.9, -3.2]) for (const sx of [-1, 1]) { const piv = new THREE.Object3D(); piv.position.set(sx * 1.1, 0.5, z); piv.userData.wheel = true;
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.3, 16), schw); w.rotation.z = Math.PI / 2; piv.add(w); inner.add(piv); }
    root.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(root), s = b.getSize(new THREE.Vector3()); inner.position.y = -b.min.y;
    CAR_TPL.bus = { root, dims: { w: s.x, h: s.y, l: s.z } }; }
  const LACK = autolack(THREE, CAR_TPL, QUALITY, LOW_GFX); // Sunset-Optik: Klarlack, Glas, Felgen (#152)
  const CAR_PICK = ['ev', 'ev', 'ev', 'evtaxi', 'sedan', 'sedan', 'small', 'small', 'suv', 'hatchback', 'hatchback', 'wagon', 'wagon', 'taxi'].filter(n => CAR_TPL[n]); /* eigenes E-Auto am häufigsten (12.11.2026) */
  function carBodyColor(name) { if (name === 'bus') return 0x19a7b8;
    return name === 'taxi' || name === 'evtaxi' ? 0xf0e3b8 : name === 'evpolice' ? 0xf3f5f7 : name === 'evkdow' ? 0xe8281e : name === 'police' ? 0xd5dbe2 : pick(CARCOL);
    }
  function setCarColor(c, col) { c.userData.col = col; for (const m of c.userData.bodyMats || []) m.color.setHex(col).convertSRGBToLinear();
    if (!c.userData.bodyMats) c.traverse(o => { if (o.isMesh && o.material?.color && o === c.children[0]) o.material.color.setHex(col); }); }
  const CONE_MAT = new THREE.MeshBasicMaterial({ map: coneTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  CONE_MAT.userData.shared = true;
  const POLICE_BAR_G = new THREE.BoxGeometry(1.0, 0.14, 0.28); POLICE_BAR_G.userData.shared = true;
  const POLICE_BAR_M = new THREE.MeshBasicMaterial({ color: 0x3b7bff }); POLICE_BAR_M.userData.shared = true;
  function makeCar(police = false, typeName = null) {
    if (typeName === 'bike') return makeBike(); // Spielstand und Story bauen Räder über denselben Weg
    if (typeName === 'moto') return makeMoto();
    if (typeName === 'ambulance') return makeAmbulance();
    const name = police ? (typeName && /police/.test(typeName) && CAR_TPL[typeName] ? typeName : (CAR_TPL.evpolice && Math.random() < 0.5 ? 'evpolice' : 'police')) : (typeName && CAR_TPL[typeName] ? typeName : pick(CAR_PICK));
    const T = CAR_TPL[name];
    if (!T) return makeCarBox(police);
    const g = new THREE.Group(); const m = T.root.clone(true); g.add(m); const D = T.dims;
    const bodyMats = [], heads = []; let tlMat = null, bar = null; const wheels = [];
    const inWheel = o => { let p = o; while (p) { if (p.userData.wheel) return true; p = p.parent; } return false; };
    m.traverse(o => { if (o.userData.wheel) wheels.push(o); if (!o.isMesh) return; const mn = o.material.name; const isBody = BODY_MATS.includes(mn); o.castShadow = isBody || mn === 'Black'; o.receiveShadow = isBody;
      if (police && mn === 'Black' && !inWheel(o)) { o.material = o.material.clone(); o.material.userData.own = true;
        o.material.color.setHex(0x1d4f9e).convertSRGBToLinear(); return; }
      if (isBody) { o.material = o.material.clone(); o.material.userData.own = true; bodyMats.push(o.material); }
      else if (mn === 'TailLights') { o.material = o.material.clone(); o.material.userData.own = true; tlMat = o.material; }
      else if (mn === 'Headlights' || mn === 'WhiteLights') { o.material = o.material.clone(); o.material.userData.own = true; heads.push(o.material); }
      else if (mn === 'BlueLights') { o.material = new THREE.MeshBasicMaterial({ color: 0x3b7bff }); o.material.userData.own = true; bar = o; } });
    if (!tlMat) { tlMat = new THREE.MeshBasicMaterial({ color: 0x8a1010 }); tlMat.userData.own = true; }
    if (police && !bar) { const bm = POLICE_BAR_M.clone(); bm.userData.own = true; bar = new THREE.Mesh(POLICE_BAR_G, bm);
      bar.position.set(0, D.h + 0.05, -0.2); g.add(bar); }
    if (!T.blinkGeoL) {
      /* Blinker an die Außenkante der echten Scheinwerfer und Rückleuchten (vorher Außenmaß des ganzen Modells samt Spiegel:
         Blinker schwebten neben dem Auto, André 12.11.2026). Ohne Leuchten-Meshes: 25 cm eingerückt */
      m.updateMatrixWorld(true); const fb = new THREE.Box3(), rb = new THREE.Box3();
      m.traverse(o => { if (!o.isMesh) return; const mn = o.material && o.material.name; if (mn === 'Headlights' || mn === 'WhiteLights') fb.expandByObject(o); else if (mn === 'TailLights') rb.expandByObject(o); });
      const side = (bx, front) => bx.isEmpty() ? { x: D.w / 2 - 0.25, y: D.h * 0.45, z: (front ? 1 : -1) * (D.l / 2 - 0.15) } : { x: Math.max(Math.abs(bx.min.x), Math.abs(bx.max.x)) - 0.04, y: (bx.min.y + bx.max.y) / 2, z: front ? bx.max.z - 0.03 : bx.min.z + 0.03 };
      const F = side(fb, true), R = side(rb, false);
      const mkB = sg => { const g1 = new THREE.BoxGeometry(0.1, 0.07, 0.08), g2 = new THREE.BoxGeometry(0.1, 0.07, 0.08); g1.translate(sg * F.x, F.y, F.z);
        g2.translate(sg * R.x, R.y, R.z); const mg = mergeGeometries([g1, g2]); g1.dispose(); g2.dispose(); mg.userData.shared = true; return mg; };
      T.blinkGeoL = mkB(-1); T.blinkGeoR = mkB(1);
      T.coneGeo = new THREE.PlaneGeometry(D.w + 2.5, 9); T.coneGeo.userData.shared = true;
    }
    const blMat = [new THREE.MeshBasicMaterial({ color: 0x553300 }), new THREE.MeshBasicMaterial({ color: 0x553300 })];
    blMat[0].userData.own = blMat[1].userData.own = true;
    g.add(new THREE.Mesh(T.blinkGeoL, blMat[0]), new THREE.Mesh(T.blinkGeoR, blMat[1]));
    const cone = new THREE.Mesh(T.coneGeo, CONE_MAT); cone.rotation.x = -Math.PI / 2; cone.position.set(0, 0.08, D.l / 2 + 4.6); cone.visible = false;
    g.add(cone);
    g.userData = { speed: 0, heading: 0, hp: 100, police, driver: null, mode: 'parked', bar, wheels, tlMat, cone, type: name, blMat, blink: 0, blinkT: 0, heads, bodyMats, dims: D };
    setCarColor(g, carBodyColor(name)); return g;
  }
  function makeCarBox(police = false) {
    const g = new THREE.Group();
    const T = CAR_TYPES[police ? 'sedan' : pick(['compact', 'compact', 'sedan', 'sedan', 'sport', 'van', 'suv'])];
    const col = police ? 0xf2f2f2 : pick(CARCOL);
    const paint = new THREE.MeshLambertMaterial({ color: col });
    const body = new THREE.Mesh(new THREE.BoxGeometry(T.w, T.h, T.l), paint); body.position.y = T.y; body.castShadow = true;
    const cab = new THREE.Mesh(new THREE.BoxGeometry(T.cabW, T.cabH, T.cabL), paint); cab.position.set(0, T.y + T.h / 2 + T.cabH / 2, T.cabZ);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(T.cabW + 0.02, T.cabH * 0.55, T.cabL + 0.02), glassMat);
    glass.position.set(0, cab.position.y + T.cabH * 0.05, T.cabZ);
    const pillarF = new THREE.Mesh(new THREE.BoxGeometry(T.cabW * 0.9, T.cabH * 0.55, 0.06), paint);
    pillarF.position.set(0, glass.position.y, T.cabZ + T.cabL / 2 - 0.2); pillarF.visible = false;
    g.add(body, cab, glass);
    const dark = new THREE.MeshLambertMaterial({ color: 0x222222 });
    for (const z of [T.l / 2 + 0.05, -T.l / 2 - 0.05]) { const b = new THREE.Mesh(new THREE.BoxGeometry(T.w + 0.04, 0.18, 0.12), dark);
      b.position.set(0, T.y - T.h / 2 + 0.12, z); g.add(b); } // Stoßstangen
    for (const x of [-(T.cabW / 2 + 0.08), T.cabW / 2 + 0.08]) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.1), paint);
      m.position.set(x, T.y + T.h / 2 + 0.2, T.cabZ + T.cabL / 2 - 0.15); g.add(m); } // Spiegel
    const plate = new THREE.MeshLambertMaterial({ color: 0xeeeeee });
    for (const z of [T.l / 2 + 0.12, -T.l / 2 - 0.12]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.11, 0.02), plate);
      p.position.set(0, T.y - T.h / 2 + 0.3, z); g.add(p); }
    let bar = null;
    if (police) { bar = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.16, 0.3), new THREE.MeshBasicMaterial({ color: 0x3b7bff }));
      bar.position.set(0, cab.position.y + T.cabH / 2 + 0.08, T.cabZ); g.add(bar);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(T.w + 0.02, 0.18, T.l - 0.3), new THREE.MeshLambertMaterial({ color: 0x2a55c9 }));
      stripe.position.y = T.y + 0.05; g.add(stripe); }
    // Räder mit Felgen
    const wg = new THREE.CylinderGeometry(0.34, 0.34, 0.24, 12); wg.rotateZ(Math.PI / 2); const wm = new THREE.MeshLambertMaterial({ color: 0x151515 });
    const rg = new THREE.CylinderGeometry(0.2, 0.2, 0.26, 8); rg.rotateZ(Math.PI / 2); const rm = new THREE.MeshLambertMaterial({ color: 0x9a9a9a });
    const wheels = [];
    for (const [x, z] of [[-T.w / 2, T.l / 2 - 0.75], [T.w / 2, T.l / 2 - 0.75], [-T.w / 2, -T.l / 2 + 0.75], [T.w / 2, -T.l / 2 + 0.75]]) { const w = new THREE.Group();
      w.position.set(x, 0.34, z); w.add(new THREE.Mesh(wg, wm), new THREE.Mesh(rg, rm)); g.add(w); wheels.push(w); }
    // Scheinwerfer + Lichtkegel, Rücklichter
    const hl = new THREE.MeshBasicMaterial({ color: 0xfff6d0 });
    for (const x of [-T.w / 2 + 0.35, T.w / 2 - 0.35]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.05), hl);
      l.position.set(x, T.y + 0.08, T.l / 2 + 0.01); g.add(l); const sp = new THREE.Sprite(headGlowMat); sp.position.set(x, T.y + 0.08, T.l / 2 + 0.1);
      sp.scale.set(0.8, 0.8, 1); g.add(sp); }
    const cone = new THREE.Mesh(new THREE.PlaneGeometry(T.w + 2.5, 9), new THREE.MeshBasicMaterial({ map: coneTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    cone.geometry.userData.own = cone.material.userData.own = true; cone.rotation.x = -Math.PI / 2; cone.position.set(0, 0.08, T.l / 2 + 4.6); g.add(cone);
    const tlMat = new THREE.MeshBasicMaterial({ color: 0x8a1010 });
    for (const x of [-T.w / 2 + 0.3, T.w / 2 - 0.3]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.12, 0.05), tlMat);
      l.position.set(x, T.y + 0.1, -T.l / 2 - 0.01); g.add(l); }
    const blMat = [new THREE.MeshBasicMaterial({ color: 0x553300 }), new THREE.MeshBasicMaterial({ color: 0x553300 })];
    blMat[0].userData.own = blMat[1].userData.own = true;
    for (const [i, x] of [[0, -T.w / 2 + 0.08], [1, T.w / 2 - 0.08]]) for (const z of [T.l / 2 - 0.02, -T.l / 2 + 0.02]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.1), blMat[i]);
      b.position.set(x, T.y + 0.1, z); g.add(b); }
    g.userData = { speed: 0, heading: 0, hp: 100, police, driver: null, mode: 'parked', bar, wheels, tlMat, cone, type: T, blMat, blink: 0, blinkT: 0 };
    return g;
  }
  const BIKE_COLS = [0x2d6fd8, 0xd8402d, 0x3aa35a, 0xf0c030, 0x222222, 0xe8e8e8, 0x8a3dff, 0xff8c3a];
  const BIKE_TIRE = new THREE.MeshLambertMaterial({ color: 0x181818 }), BIKE_RIM = new THREE.MeshLambertMaterial({ color: 0xb8b8b8 }), BIKE_BLACK = new THREE.MeshLambertMaterial({ color: 0x222222 });
  const BIKE_R = 0.34; // Radradius, passt zur Drehung in carFx
  function makeBike(col) {
    const g = new THREE.Group(), body = new THREE.Group(); g.add(body); const frame = new THREE.MeshLambertMaterial({ color: col ?? pick(BIKE_COLS) });
    const wheels = [];
    for (const z of [0.55, -0.55]) { const piv = new THREE.Object3D(); piv.position.set(0, BIKE_R, z);
      const tire = new THREE.Mesh(new THREE.TorusGeometry(BIKE_R, 0.035, 6, 18), BIKE_TIRE); tire.rotation.y = Math.PI / 2;
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(BIKE_R - 0.04, BIKE_R - 0.04, 0.012, 14), BIKE_RIM); rim.rotation.z = Math.PI / 2;
      piv.add(tire, rim); piv.userData.wheel = true; body.add(piv); wheels.push(piv); }
    const tube = (a, b, r = 0.022, mat = frame) => { const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 6), mat); m.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); body.add(m); return m; };
    const BB = [0, 0.3, -0.05], SEAT = [0, 0.93, -0.25], HEAD = [0, 0.9, 0.33], RA = [0, BIKE_R, -0.55], FA = [0, BIKE_R, 0.55];
    tube(BB, SEAT); tube(SEAT, HEAD); tube(HEAD, BB); tube(BB, RA, 0.014); tube(SEAT, RA, 0.014); tube(HEAD, FA, 0.016);
    tube([0, 0.9, 0.33], [0, 1.0, 0.3], 0.016);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.52, 6), BIKE_BLACK); bar.rotation.z = Math.PI / 2; bar.position.set(0, 1.0, 0.3);
    body.add(bar);
    const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, 0.26), BIKE_BLACK); saddle.position.set(0, 0.97, -0.26); body.add(saddle);
    const crank = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.03, 0.03), BIKE_BLACK); crank.position.set(0, 0.3, -0.05); crank.rotation.x = 0.6;
    body.add(crank);
    body.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; o.geometry.userData.own = true; } }); frame.userData.own = true;
    g.userData = { speed: 0, heading: 0, hp: 40, police: false, driver: null, mode: 'parked', bar: null, wheels, tlMat: {}, cone: Object.assign(new THREE.Object3D(), { visible: false }), type: 'bike', blMat: null, blink: 0, blinkT: 0, heads: [], bodyMats: [frame], dims: { w: 0.6, h: 1.1, l: 1.8 }, bike: true, maxS: 9, accel: 5 };
    return g;
  }
  // Motorrad: im Fahrzeugsystem ein „Rad“ (bike: true: Fahrer sitzt sichtbar, kippt statt zu explodieren), aber mit Motor (moto: true)
  const MOTO_COLS = [0xc0392b, 0x1f1f1f, 0x2d6fd8, 0xf2c418, 0x27ae60, 0xe8e8e8, 0x8e44ad];
  function makeMoto(col) {
    const g = new THREE.Group(), body = new THREE.Group(); g.add(body); const paint = new THREE.MeshLambertMaterial({ color: col ?? pick(MOTO_COLS) });
    const dark = BIKE_BLACK, metal = BIKE_RIM; const wheels = []; const R = 0.33;
    for (const z of [0.72, -0.68]) { const piv = new THREE.Object3D(); piv.position.set(0, R, z);
      const tire = new THREE.Mesh(new THREE.TorusGeometry(R - 0.05, 0.075, 8, 20), BIKE_TIRE); tire.rotation.y = Math.PI / 2;
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(R - 0.1, R - 0.1, 0.05, 14), metal); rim.rotation.z = Math.PI / 2; piv.add(tire, rim);
      piv.userData.wheel = true; body.add(piv); wheels.push(piv); }
    const box = (w, h, l, x, y, z, m, rx = 0) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), m); b.position.set(x, y, z); b.rotation.x = rx;
      body.add(b); return b; };
    box(0.34, 0.24, 0.52, 0, 0.86, 0.2, paint, -0.12); /* Tank */ box(0.3, 0.09, 0.62, 0, 0.84, -0.3, dark); /* Sitzbank */ box(0.32, 0.32, 0.46, 0, 0.5, 0.02, metal); /* Motor */
    box(0.26, 0.16, 0.4, 0, 0.66, -0.62, paint, 0.15); /* Heck */ box(0.05, 0.62, 0.05, 0.1, 0.62, 0.62, metal, -0.35); box(0.05, 0.62, 0.05, -0.1, 0.62, 0.62, metal, -0.35); /* Gabel */
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.66, 6), dark); bar.rotation.z = Math.PI / 2; bar.position.set(0, 1.04, 0.5);
    body.add(bar);
    const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.7, 8), metal); ex.rotation.x = Math.PI / 2 - 0.12; ex.position.set(0.2, 0.36, -0.36);
    body.add(ex);
    const lampMat = new THREE.MeshLambertMaterial({ color: 0xfff6d8, emissive: 0xfff2c0, emissiveIntensity: 0.25 });
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), lampMat); lamp.position.set(0, 0.96, 0.66); body.add(lamp);
    body.traverse(o => { if (o.isMesh) { o.castShadow = true; o.geometry.userData.own = true; } }); paint.userData.own = true; lampMat.userData.own = true;
    g.userData = { speed: 0, heading: 0, hp: 90, police: false, driver: null, mode: 'parked', bar: null, wheels, tlMat: {}, cone: Object.assign(new THREE.Object3D(), { visible: false }), type: 'moto', blMat: null, blink: 0, blinkT: 0, heads: [lampMat], bodyMats: [paint], dims: { w: 0.8, h: 1.2, l: 2.1 }, bike: true, moto: true, maxS: 36, accel: 11 };
    return g;
  }
  const rtwSideTex = canvasTex(512, 128, (ctx, w, h) => { ctx.fillStyle = '#f4f6f8'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#e62420'; ctx.fillRect(0, 68, w, 44); ctx.fillStyle = '#ffe135'; ctx.fillRect(0, 56, w, 12); ctx.fillStyle = '#e62420'; ctx.font = '900 38px system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('✚ RETTUNGSDIENST 112', w / 2, 30); ctx.fillStyle = '#ffffff'; ctx.font = '900 28px system-ui,sans-serif'; ctx.fillText('NOTFALLRETTUNG FRANKFURT', w / 2, 90); });
  const rtwBackTex = canvasTex(256, 128, (ctx, w, h) => { ctx.fillStyle = '#e62420'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#ffe135'; ctx.fillRect(0, h - 18, w, 18); ctx.fillStyle = '#ffffff'; ctx.font = '900 44px system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('✚ RTW 112', w / 2, h / 2 - 6); });
  const RTW_SIDE_MAT = new THREE.MeshLambertMaterial({ map: rtwSideTex }); RTW_SIDE_MAT.userData.shared = true;
  const RTW_BACK_MAT = new THREE.MeshLambertMaterial({ map: rtwBackTex }); RTW_BACK_MAT.userData.shared = true;
  const RTW_WHITE = new THREE.MeshLambertMaterial({ color: 0xf4f6f8 }); RTW_WHITE.userData.shared = true;
  const RTW_RED = new THREE.MeshLambertMaterial({ color: 0xe62420 }); RTW_RED.userData.shared = true;
  const RTW_YEL = new THREE.MeshLambertMaterial({ color: 0xffe135 }); RTW_YEL.userData.shared = true;
  function makeAmbulance() {
    const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
    const bx = (w, h, d, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = true;
      o.receiveShadow = true; o.geometry.userData.own = true; body.add(o); return o; };
    bx(2.1, 0.38, 5.7, BIKE_BLACK, 0, 0.55, 0); // Fahrgestell
    bx(2.05, 1.35, 1.65, RTW_WHITE, 0, 1.35, 1.85); // Fahrerkabine
    bx(2.02, 0.42, 0.9, RTW_RED, 0, 1.05, 2.38); // Motorhaube rot
    bx(1.92, 0.58, 0.08, glassMat, 0, 1.62, 2.66); // Frontscheibe
    bx(2.07, 0.52, 0.95, glassMat, 0, 1.62, 1.9); // Seitenscheiben
    bx(2.2, 2.05, 3.85, RTW_WHITE, 0, 1.72, -0.88); // Kofferaufbau
    bx(2.22, 0.52, 3.87, RTW_RED, 0, 1.18, -0.88); // Leuchtrote Bauchbinde
    bx(2.23, 0.12, 5.5, RTW_YEL, 0, 1.48, -0.05); // Gelber Reflexstreifen
    bx(2.16, 0.22, 3.82, RTW_RED, 0, 2.68, -0.88); // Dachkante rot
    for (const sx of [-1, 1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(3.5, 0.95), RTW_SIDE_MAT); p.geometry.userData.own = true;
      p.position.set(sx * 1.115, 1.95, -0.88); p.rotation.y = sx * Math.PI / 2; body.add(p); }
    { const p = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.95), RTW_BACK_MAT); p.geometry.userData.own = true; p.position.set(0, 1.95, -2.82);
      p.rotation.y = Math.PI; body.add(p); }
    const barMat = POLICE_BAR_M.clone(); barMat.userData.own = true;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.14, 0.28), barMat); bar.geometry.userData.own = true; bar.position.set(0, 2.82, 0.75);
    body.add(bar);
    const bar2 = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.12, 0.22), barMat); bar2.geometry.userData.own = true; bar2.position.set(0, 2.82, -2.65);
    body.add(bar2);
    const headMat = new THREE.MeshLambertMaterial({ color: 0xfff6dd, emissive: 0x000000 }); headMat.userData.own = true;
    bx(0.34, 0.18, 0.05, headMat, -0.72, 0.95, 2.84); bx(0.34, 0.18, 0.05, headMat, 0.72, 0.95, 2.84);
    const tlMat = new THREE.MeshBasicMaterial({ color: 0x8a1010 }); tlMat.userData.own = true;
    bx(0.28, 0.18, 0.05, tlMat, -0.85, 0.95, -2.82); bx(0.28, 0.18, 0.05, tlMat, 0.85, 0.95, -2.82);
    const blMat = [new THREE.MeshBasicMaterial({ color: 0x553300 }), new THREE.MeshBasicMaterial({ color: 0x553300 })];
    blMat[0].userData.own = blMat[1].userData.own = true;
    for (const [i, x] of [[0, -1.02], [1, 1.02]]) for (const z of [2.78, -2.78]) bx(0.12, 0.1, 0.08, blMat[i], x, 0.95, z);
    const wheels = []; const wg = new THREE.CylinderGeometry(0.42, 0.42, 0.3, 14); wg.rotateZ(Math.PI / 2); wg.userData.own = true;
    for (const z of [1.85, -1.75]) for (const x of [-0.96, 0.96]) { const piv = new THREE.Group(); piv.position.set(x, 0.42, z); piv.userData.wheel = true;
      const w = new THREE.Mesh(wg, BIKE_TIRE); piv.add(w); body.add(piv); wheels.push(piv); }
    const cg = new THREE.PlaneGeometry(4.2, 9); cg.userData.own = true;
    const cone = new THREE.Mesh(cg, CONE_MAT); cone.rotation.x = -Math.PI / 2; cone.position.set(0, 0.08, 7.4); cone.visible = false; g.add(cone);
    g.userData = { speed: 0, heading: 0, hp: 260, police: false, ambulance: true, brigade: true, driver: null, mode: 'parked', bar, wheels, tlMat, cone, type: 'ambulance', blMat, blink: 0, blinkT: 0, heads: [headMat], bodyMats: [], dims: { w: 2.2, h: 2.75, l: 5.8 }, maxS: 26, accel: 11 };
    return g;
  }
  return { BODY_MATS, coneTex, CAR_TPL, LACK, CAR_PICK, carBodyColor, setCarColor, makeCar, BIKE_R, makeBike, makeMoto, makeAmbulance };
}
