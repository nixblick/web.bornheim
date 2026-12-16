// Schiffe auf dem Main (#319, André 14.12.2026: „Der Main ist leer“). Ein Frachtschiff, ein Ausflugsschiff und ein
// Ruderboot fahren auf einer festen Linie (data/mainlinie.json, tools/mainlinie.py: Flussmitte aus den Wasserflächen
// der Kacheln, Osthafen bis Griesheim), je Richtung auf der rechten Flussseite. Kielwasser als heller Streifen auf
// dem Wasser, nachts Positionslichter (Backbord rot, Steuerbord grün, Topplicht weiß).
// Brücken: game.js meldet jeden Pfeiler im Wasser (X.pfeilerNass). Vor einer Brücke rückt das Schiff seitlich in die
// nächste freie Durchfahrt auf seiner Seite; ist die Brücke niedrig, fährt das Steuerhaus des Frachters ein.
// Zweiter Schritt: Am Anleger am Eisernen Steg (Nordufer) öffnet F die Rundfahrt. Wie Bus und Taxi wird die Fahrt nicht
// simuliert: Abblende, Uhr vor, zurück am Anleger.

const SCHRITT_DEF = 15, NAH = 1800, RAMPE = 90;
const ANLEGER = [-1961, 2282]; // Fahrkartenhäuschen am Nordufer beim Eisernen Steg (OSM, Kachel -4_4)
const RUNDFAHRT_EUR = 14, RUNDFAHRT_MIN = 50;

/** @param {import('./types').Ctx} X */
export function initSchiffe(X) {
  const A = /** @type {any} */ (X);
  const { THREE, scene, player } = A;
  /** @type {number[][]} */ let P = [];
  let SCHRITT = SCHRITT_DEF, LANG = 0, pfeilerN = -1, pfeilerT = 0;
  /** Brücken entlang der Linie: { s, halb, sperr: [[l0, l1], …] } */
  /** @type {any[]} */ let bruecken = [];
  const schiffe = [];
  let faehrt = false, el = null;

  // ---------- Linie ----------
  function punkt(s) {
    const n = P.length; const f = Math.max(0, Math.min(n - 1.001, s / SCHRITT)); const i = Math.floor(f), t = f - i;
    const a = P[i], b = P[i + 1], a0 = P[Math.max(0, i - 1)], b1 = P[Math.min(n - 1, i + 2)];
    const x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t;
    const tx = (b[0] - a0[0]) * (1 - t) + (b1[0] - a[0]) * t, tz = (b[1] - a0[1]) * (1 - t) + (b1[1] - a[1]) * t, l = Math.hypot(tx, tz) || 1;
    return { x, z, tx: tx / l, tz: tz / l, nx: -tz / l, nz: tx / l, li: a[2] + (b[2] - a[2]) * t, re: a[3] + (b[3] - a[3]) * t };
  }
  /** Linienkoordinaten (s, l) des Punkts (x, z) */
  function aufLinie(x, z) {
    let bi = 0, bd = 1e18; for (let i = 0; i < P.length; i++) { const d = (P[i][0] - x) ** 2 + (P[i][1] - z) ** 2; if (d < bd) { bd = d; bi = i; } }
    const q = punkt(bi * SCHRITT); const dx = x - q.x, dz = z - q.z;
    return { s: bi * SCHRITT + dx * q.tx + dz * q.tz, l: dx * q.nx + dz * q.nz };
  }

  // ---------- Brückenpfeiler ----------
  function brueckenNeu() {
    const M = A.pfeilerNass; if (!M || !P.length) return;
    /** @type {any[]} */ const pf = [];
    for (const [px, pz, ux, uz, rx, rz] of M.values()) {
      const o = aufLinie(px, pz); if (o.s < -50 || o.s > LANG + 50) continue;
      const q = punkt(o.s); if (o.l > q.li + 15 || o.l < -q.re - 15) continue;
      const vx = -uz, vz = ux; // Querachse der Pfeilerscheibe
      const eL = Math.hypot(rx * (ux * q.nx + uz * q.nz), rz * (vx * q.nx + vz * q.nz)), eS = Math.hypot(rx * (ux * q.tx + uz * q.tz), rz * (vx * q.tx + vz * q.tz));
      pf.push({ s: o.s, l: o.l, eL, eS });
    }
    pf.sort((a, b) => a.s - b.s);
    /** @type {{ p: any[], ende: number }[]} */ const neu = []; /** @type {any} */ let g = null;
    for (const p of pf) { if (!g || p.s - g.ende > 30) { g = { p: [], ende: p.s }; neu.push(g); } g.p.push(p); g.ende = p.s; }
    bruecken = neu.map(g => { const s = g.p.reduce((m, p) => m + p.s, 0) / g.p.length; return { s, halb: Math.max(...g.p.map(p => Math.abs(p.s - s) + p.eS)), sperr: g.p.map(p => [p.l - p.eL, p.l + p.eL]).sort((a, b) => a[0] - b[0]), klar: null }; });
    for (const sch of schiffe) knotenNeu(sch);
  }
  /** Seitlicher Platz an Brücke b für ein Schiff mit Wunschversatz o und halber Breite hb */
  function durchfahrt(b, o, hb) {
    const q = punkt(b.s), lo = -q.re + 3, hi = q.li - 3, rand = hb + 1.5;
    const luecken = []; let a = lo;
    for (const [s0, s1] of b.sperr) { if (s1 < a) continue; if (s0 > a) luecken.push([a, Math.min(s0, hi)]); a = Math.max(a, s1); if (a >= hi) break; }
    if (a < hi) luecken.push([a, hi]);
    let best = null, bd = 1e9;
    for (const [g0, g1] of luecken) { if (g1 - g0 < 2 * rand) continue; const t = Math.max(g0 + rand, Math.min(g1 - rand, o)); const d = Math.abs(t - o) + (Math.sign(t) !== Math.sign(o) ? 200 : 0); if (d < bd) { bd = d; best = t; } }
    return best === null ? o : best;
  }
  /** Stützstellen des Versatzes über s: an jeder Brücke die Durchfahrt, dazwischen weich zurück auf die Fahrspur */
  function knotenNeu(sch) {
    const Z = sch.L / 2 + 8, o = sch.ab * sch.dir, K = []; let vor = null;
    for (const br of bruecken) {
      const z = Z + br.halb, a = br.s - z, b = br.s + z; let t = durchfahrt(br, o, sch.B / 2);
      if (vor && a <= vor.b + 2) t = vor.t; // Zonen zweier Brücken überlappen: eine Durchfahrt für beide
      if (!vor || a - RAMPE > vor.b + RAMPE) { if (vor) K.push([vor.b + RAMPE, o]); K.push([a - RAMPE, o]); }
      K.push([Math.max(a, vor ? vor.b + 0.5 : -1e9), t], [b, t]); vor = { b, t };
    }
    if (vor) K.push([vor.b + RAMPE, o]);
    sch.K = K; sch.o = o;
  }
  function versatz(sch, s) {
    const K = sch.K; if (!K || !K.length) return sch.ab * sch.dir;
    if (s <= K[0][0]) return K[0][1]; if (s >= K[K.length - 1][0]) return K[K.length - 1][1];
    let i = 0; while (K[i + 1][0] < s) i++;
    const t = (s - K[i][0]) / ((K[i + 1][0] - K[i][0]) || 1), w = t * t * (3 - 2 * t);
    return K[i][1] + (K[i + 1][1] - K[i][1]) * w;
  }
  /** Mitte und Richtung des Schiffs bei s (Richtung dir), mit Versatz */
  function lage(sch, s, dir = sch.dir) {
    const q = punkt(s), o = versatz(sch, s);
    const v = punkt(s + 4 * dir), w = punkt(s - 4 * dir), ov = versatz(sch, s + 4 * dir), ow = versatz(sch, s - 4 * dir);
    const hx = v.x + v.nx * ov - (w.x + w.nx * ow), hz = v.z + v.nz * ov - (w.z + w.nz * ow), hl = Math.hypot(hx, hz) || 1;
    return { x: q.x + q.nx * o, z: q.z + q.nz * o, hx: hx / hl, hz: hz / hl };
  }

  // ---------- Modelle ----------
  const MAT = {};
  const mat = (k, c, e) => MAT[k] || (MAT[k] = Object.assign(new THREE.MeshLambertMaterial(Object.assign({ color: c }, e || {})), { userData: { shared: true } }));
  function box(g, m, w, h, l, x, y, z) { const geo = new THREE.BoxGeometry(w, h, l); const me = new THREE.Mesh(geo, m); me.position.set(x, y, z); me.castShadow = true; g.add(me); return me; }
  /** Rumpf mit spitzem Bug: Quader, vorn zur Mitte gezogen */
  function rumpf(g, m, B, H, L, y0, spitz) {
    const geo = new THREE.BoxGeometry(B, H, L, 1, 1, 10); const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { const z = p.getZ(i); const f = (z - (L / 2 - spitz)) / spitz; if (f > 0) p.setX(i, p.getX(i) * (1 - 0.75 * Math.min(1, f) ** 1.5)); }
    geo.computeVertexNormals(); const me = new THREE.Mesh(geo, m); me.position.y = y0 + H / 2; me.castShadow = true; g.add(me); return me;
  }
  let kielTex = null;
  function kielwasser(g, B, L) {
    if (!kielTex) {
      const c = document.createElement('canvas'); c.width = 64; c.height = 256; const x = c.getContext('2d');
      for (let y = 0; y < 256; y++) { const f = y / 255, a = (1 - f) ** 1.6 * 0.75; // y = 0 am Heck
        const gr = x.createLinearGradient(0, 0, 64, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.18 + f * 0.1, `rgba(235,245,250,${a * 0.9})`); gr.addColorStop(0.5, `rgba(235,245,250,${a * 0.45})`); gr.addColorStop(0.82 - f * 0.1, `rgba(235,245,250,${a * 0.9})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
        x.fillStyle = gr; x.fillRect(0, y, 64, 1); }
      kielTex = new THREE.CanvasTexture(c); kielTex.userData.shared = true;
    }
    const m = MAT.kiel || (MAT.kiel = Object.assign(new THREE.MeshBasicMaterial({ map: kielTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), { userData: { shared: true } }));
    const len = L * 1.6, geo = new THREE.PlaneGeometry(B * 2.4, len); geo.rotateX(-Math.PI / 2);
    const me = new THREE.Mesh(geo, m); me.position.set(0, 0.06, -L / 2 - len / 2 + 3); me.renderOrder = 2; g.add(me); return me;
  }
  let glimmTex = null;
  function lichter(g, B, L, yS, yT) {
    if (!glimmTex) { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); glimmTex = new THREE.CanvasTexture(c); glimmTex.userData.shared = true; }
    const mk = (c, x, y, z) => { const m = new THREE.Sprite(MAT['l' + c] || (MAT['l' + c] = Object.assign(new THREE.SpriteMaterial({ map: glimmTex, color: c, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), { userData: { shared: true } }))); m.scale.set(1.6, 1.6, 1); m.position.set(x, y, z); m.visible = false; g.add(m); return m; };
    return [mk(0xff2a2a, B / 2 - 0.2, yS, L * 0.1), mk(0x2aff5a, -B / 2 + 0.2, yS, L * 0.1), mk(0xfff6dc, 0, yT, L * 0.35)]; // Backbord ist links in Fahrtrichtung = +x (Vorwärts = +z)
  }
  function frachter() {
    const g = new THREE.Group(), L = 80, B = 9.5;
    rumpf(g, mat('fr_rumpf', 0x34404c), B, 3.4, L, -1.4, 10);
    box(g, mat('fr_streif', 0x9a2a22), B + 0.04, 0.35, L - 16, 0, 0.35, -3);
    box(g, mat('fr_gang', 0x7a1f1f), B - 0.2, 0.35, L - 12, 0, 2.15, -1);
    for (let i = 0; i < 6; i++) box(g, mat('fr_luke', 0x56705e), B - 2.2, 1.0, 8.6, 0, 2.6, -21 + i * 9.2); // Lukendeckel
    box(g, mat('fr_haus', 0xe8e6df), 6.5, 1.0, 6, 0, 2.5, -L / 2 + 5);
    const steuer = new THREE.Group(); steuer.position.set(0, 3.0, -L / 2 + 6); g.add(steuer);
    box(steuer, mat('fr_haus', 0xe8e6df), 5, 1.8, 3.2, 0, 0.9, 0); box(steuer, mat('fenster', 0x1d2a36), 5.05, 0.7, 3.25, 0, 1.25, 0);
    const lt = lichter(steuer, 5, 3.2, 1.0, 2.3); lt[2].position.set(0, 2.3, 0);
    return { g, L, B, steuer, hoch: 4.8 + 0.3, tief: 3.0, licht: lt, kiel: kielwasser(g, B, L) };
  }
  function ausflug() {
    const g = new THREE.Group(), L = 46, B = 8.4;
    rumpf(g, mat('au_rumpf', 0xf2f2ee), B, 2.2, L, -1.0, 8);
    box(g, mat('au_band', 0x1f4e8c), B + 0.05, 0.3, L - 6, 0, 0.6, -1);
    box(g, mat('au_deck', 0xf2f2ee), B - 0.8, 2.0, L - 14, 0, 2.2, -2);
    box(g, mat('fenster', 0x1d2a36), B - 0.75, 0.9, L - 15, 0, 2.4, -2);
    box(g, mat('au_dach', 0xd6d3cc), B - 0.6, 0.15, L - 13, 0, 3.28, -2);
    box(g, mat('fenster', 0x1d2a36), B - 2.6, 0.5, 2.6, 0, 3.6, L / 2 - 11); // flacher Steuerstand: die Mainbrücken lassen nur gut 4,4 m
    const lt = lichter(g, B, L, 1.5, 3.85);
    return { g, L, B, steuer: null, hoch: 3.95, tief: 3.95, licht: lt, kiel: kielwasser(g, B, L), fenster: MAT.fenster };
  }
  function ruderboot() {
    const g = new THREE.Group(), L = 10, B = 0.9;
    rumpf(g, mat('rb_rumpf', 0xd8c49a), B, 0.45, L, -0.15, 3);
    const riemen = [];
    for (const z of [-2.2, 1.0]) {
      box(g, mat('rb_leute', 0x3d5f8a), 0.5, 0.75, 0.4, 0, 0.65, z); box(g, mat('rb_kopf', 0xc9a27e), 0.24, 0.26, 0.24, 0, 1.17, z);
      const r = new THREE.Group(); r.position.set(0, 0.55, z + 0.4); g.add(r); box(r, mat('rb_riemen', 0xe7e1d4), 5.6, 0.05, 0.08, 0, 0, 0); riemen.push(r);
    }
    return { g, L, B, steuer: null, hoch: 1.4, tief: 1.4, licht: [], kiel: kielwasser(g, B * 2.5, L), riemen };
  }

  // ---------- Schiffe ----------
  function neu(bau, v, ab, s0, s1, dir) {
    const m = bau(); m.g.visible = false; scene.add(m.g);
    const sch = Object.assign(m, { v, ab, s0, s1, dir, s: 0, pause: 0, y: null, yT: 0, haus: 1, K: null, x: 0, z: 0, t: Math.random() * 10 });
    schiffe.push(sch); return sch;
  }
  function start() {
    // Ausflugsschiff pendelt um den Anleger (rund 1,6 km je Seite), der Frachter fährt die ganze Linie, das Ruderboot dazwischen
    const sa = aufLinie(ANLEGER[0], ANLEGER[1]).s;
    neu(frachter, 3.4, 20, 60, LANG - 60, 1);
    neu(ausflug, 2.8, 20, Math.max(60, sa - 1600), Math.min(LANG - 60, sa + 1600), -1);
    neu(ruderboot, 2.2, 32, Math.max(60, sa - 900), Math.min(LANG - 60, sa + 900), 1);
    // Startpunkte nah am Spieler, damit man nicht eine Stunde auf das erste Schiff wartet
    const ps = Math.max(0, Math.min(LANG, aufLinie(player.pos.x, player.pos.z).s));
    schiffe.forEach((sch, i) => { sch.s = Math.max(sch.s0, Math.min(sch.s1, ps + [-700, 500, 250][i])); knotenNeu(sch); });
  }
  const nacht = () => { const h = A.world ? A.world.hour : 12; return h < 6.8 || h > 19.5; };
  function update(dt) {
    if (!P.length || faehrt) return;
    const now = performance.now();
    if (A.pfeilerNass && A.pfeilerNass.size !== pfeilerN && now - pfeilerT > 1500) { pfeilerT = now; pfeilerN = A.pfeilerNass.size; brueckenNeu(); }
    const cam = A.camera ? A.camera.position : player.pos, ist = nacht();
    for (const sch of schiffe) {
      if (sch.pause > 0) { sch.pause -= dt; sch.g.visible = false; continue; }
      if (sch.o !== sch.ab * sch.dir) knotenNeu(sch); // Richtung von außen geändert (Proben)
      sch.s += sch.v * sch.dir * dt;
      if (sch.s > sch.s1 || sch.s < sch.s0) { sch.dir = -sch.dir; sch.s = Math.max(sch.s0, Math.min(sch.s1, sch.s)); sch.pause = 40; sch.g.visible = false; knotenNeu(sch); continue; } // Wende hinter der Sichtweite
      const p = lage(sch, sch.s); sch.x = p.x; sch.z = p.z;
      const nah = Math.hypot(p.x - cam.x, p.z - cam.z) < NAH;
      if (!nah) { sch.g.visible = false; continue; }
      sch.yT -= dt; if (sch.yT <= 0 || sch.y === null) { sch.yT = 0.5; sch.y = A.wasserSpiegel ? A.wasserSpiegel(p.x, p.z) : null; }
      if (sch.y === null) { sch.g.visible = false; continue; } // Wasser hier nicht geladen
      sch.t += dt;
      sch.g.visible = true; sch.g.position.set(p.x, sch.y + Math.sin(sch.t * 0.9) * 0.04, p.z); sch.g.rotation.set(Math.sin(sch.t * 0.7) * 0.004, Math.atan2(p.hx, p.hz), Math.sin(sch.t * 0.5) * 0.006);
      if (sch.steuer) { const b = brueckeNah(sch); const ziel = b && b.klar !== null && b.klar < sch.hoch + 0.4 ? 0 : 1; sch.haus += Math.max(-dt * 0.15, Math.min(dt * 0.15, ziel - sch.haus)); sch.steuer.position.y = 3.0 - (1 - sch.haus) * (sch.hoch - sch.tief); }
      for (const l of sch.licht) l.visible = ist;
      if (MAT.fenster && MAT.fenster.userData.nacht !== ist) { MAT.fenster.userData.nacht = ist; MAT.fenster.emissive.setHex(ist ? 0xffd890 : 0x000000); MAT.fenster.emissiveIntensity = ist ? 0.55 : 0; }
      if (sch.riemen) { const a = Math.sin(sch.t * 3.2) * 0.45; for (const r of sch.riemen) r.rotation.y = a; }
    }
  }
  /** Brücke, unter der das Schiff gerade ist oder gleich ist (bis 70 m voraus); misst ihre lichte Höhe einmal */
  function brueckeNah(sch) {
    for (const b of bruecken) { const d = (b.s - sch.s) * sch.dir; if (d > -sch.L / 2 - b.halb && d < 70 + sch.L / 2) { if (b.klar === null) b.klar = klar(b, sch); return b; } }
    return null;
  }
  /** lichte Höhe über dem Wasser an der Durchfahrt (Deckunterkante: Deck minus 1,2 m Deckdicke) */
  function klar(b, sch) {
    if (!A.deckAt || !A.wasserSpiegel) return null;
    const q = punkt(b.s), o = versatz(sch, b.s); let m = 1e9;
    for (const ds of [-b.halb - 4, 0, b.halb + 4]) for (const dl of [-sch.B / 2, 0, sch.B / 2]) { const x = q.x + q.nx * (o + dl) + q.tx * ds, z = q.z + q.nz * (o + dl) + q.tz * ds; const d = A.deckAt(x, z, 1e9, 0), w = A.wasserSpiegel(x, z); if (d !== null && w !== null) m = Math.min(m, d - 1.2 - w); }
    return m === 1e9 ? null : m;
  }

  // ---------- Probe: ganze Strecke im gerade gebauten Ausschnitt prüfen ----------
  /** Prüft für jedes Schiff und beide Richtungen alle 5 m zwischen s0 und s1: Rumpfecken im Wasser, Abstand zu Pfeilern, lichte Höhe */
  function pruefen(s0, s1) {
    brueckenNeu(); for (const b of bruecken) b.klar = null;
    const r = { proben: 0, ufer: 0, pfeiler: 0, hoehe: 0, ohneWasser: 0, minKlar: 1e9, fehler: [] };
    const pf = [...(A.pfeilerNass ? A.pfeilerNass.values() : [])];
    for (const sch of schiffe) for (const dir of [1, -1]) {
      const d0 = sch.dir; sch.dir = dir; knotenNeu(sch);
      for (let s = Math.max(s0, sch.s0); s <= Math.min(s1, sch.s1); s += 5) {
        const p = lage(sch, s), sx = -p.hz, sz = p.hx; // quer
        if (A.wasserSpiegel(p.x, p.z) === null) { r.ohneWasser++; continue; }
        r.proben++;
        for (const [fl, fq] of [[0.5, 0.35], [0.5, -0.35], [-0.5, 1], [-0.5, -1], [0, 1], [0, -1]]) {
          const x = p.x + p.hx * sch.L * fl + sx * sch.B / 2 * fq, z = p.z + p.hz * sch.L * fl + sz * sch.B / 2 * fq;
          if (!A.imWasser(x + 0.01, z + 0.01)) { r.ufer++; if (r.fehler.length < 6) r.fehler.push(`Ufer ${sch.L}m s=${s} (${Math.round(x)},${Math.round(z)})`); break; }
        }
        for (const [px, pz, ux, uz, rx, rz] of pf) {
          const dx = px - p.x, dz = pz - p.z; if (dx * dx + dz * dz > (sch.L / 2 + 20) ** 2) continue;
          const lz = dx * p.hx + dz * p.hz, lx = dx * sx + dz * sz; if (Math.abs(lz) > sch.L / 2 + 1) continue;
          const vx = -uz, vz = ux, e = Math.hypot(rx * (ux * sx + uz * sz), rz * (vx * sx + vz * sz)); // Ausdehnung quer zum Schiff
          if (Math.abs(lx) < sch.B / 2 + e + 0.3) { r.pfeiler++; if (r.fehler.length < 6) r.fehler.push(`Pfeiler ${sch.L}m s=${s} (${Math.round(px)},${Math.round(pz)})`); break; }
        }
      }
      for (const b of bruecken) { if (b.s < Math.max(s0, sch.s0) || b.s > Math.min(s1, sch.s1)) continue; const k = klar(b, sch); if (k === null) continue; r.minKlar = Math.min(r.minKlar, k); if (k < sch.tief + 0.3) { r.hoehe++; if (r.fehler.length < 6) r.fehler.push(`Höhe ${sch.L}m s=${Math.round(b.s)} lichte Höhe ${k.toFixed(1)} m`); } }
      sch.dir = d0; knotenNeu(sch);
    }
    return r;
  }

  // ---------- Rundfahrt am Eisernen Steg ----------
  const amAnleger = () => !player.car && !player.dead && !faehrt && Math.hypot(player.pos.x - ANLEGER[0], player.pos.z - ANLEGER[1]) < 10;
  const eur = v => v.toFixed(2).replace('.', ',') + ' €';
  function zu() { if (el) el.remove(); el = null; A.shopOpen = false; /** @type {any} */ (window).__noAutoMenu = false; }
  function anbieten() {
    if (!amAnleger()) return false;
    if ((player.wanted || 0) > 0) { try { A.showMsg('MIT FAHNDUNG KEINE RUNDFAHRT', 2000); } catch (e) { /* ohne HUD */ } return false; }
    zu(); el = document.createElement('div'); el.id = 'schiffmenu';
    el.style.cssText = 'position:fixed;inset:0;background:#000b;display:flex;align-items:center;justify-content:center;z-index:45;font-family:system-ui,sans-serif';
    el.innerHTML = `<div style="background:#16181d;color:#eee;border:1px solid #333;border-radius:12px;padding:16px 18px;width:min(440px,92vw)"><h3 style="margin:0 0 4px">⛴ Anleger Eiserner Steg</h3><div style="color:#aaa;font-size:13px;margin-bottom:10px">Rundfahrt auf dem Main, rund ${RUNDFAHRT_MIN} Minuten · du hast ${eur(player.money || 0)}</div><button data-a="fahren" style="display:block;width:100%;margin:6px 0;background:#232730;color:#eee;border:1px solid #3a3f4a;border-radius:8px;padding:9px 12px;font:600 15px system-ui;cursor:pointer">1 · Rundfahrt für ${eur(RUNDFAHRT_EUR)}</button><button data-a="zu" style="display:block;width:100%;margin:6px 0;background:#2a2d35;color:#bbb;border:1px solid #3a3f4a;border-radius:8px;padding:9px 12px;font:600 15px system-ui;cursor:pointer">Abbrechen</button></div>`;
    document.body.appendChild(el); A.shopOpen = true; /** @type {any} */ (window).__noAutoMenu = true; if (document.pointerLockElement) document.exitPointerLock(); for (const k in A.keys) A.keys[k] = false;
    /** @type {HTMLElement} */ (el.querySelector('[data-a=fahren]')).onclick = e => { e.stopPropagation(); rundfahrt(); };
    /** @type {HTMLElement} */ (el.querySelector('[data-a=zu]')).onclick = e => { e.stopPropagation(); zu(); };
    return true;
  }
  addEventListener('keydown', e => { if (!el) return; if (e.code === 'Escape') zu(); else if (e.code === 'Digit1' && !e.repeat) rundfahrt(); else return; e.preventDefault(); e.stopImmediatePropagation(); }, true);
  async function rundfahrt() {
    if (faehrt) return false;
    if ((player.money || 0) < RUNDFAHRT_EUR) { try { A.showMsg('ZU WENIG GELD FÜR DIE RUNDFAHRT (' + eur(RUNDFAHRT_EUR) + ')', 2000); } catch (e) { /* ohne HUD */ } return false; }
    zu(); faehrt = true; player.money -= RUNDFAHRT_EUR;
    const x0 = player.pos.x, z0 = player.pos.z;
    const ov = document.createElement('div'); ov.id = 'schifffahrt';
    ov.style.cssText = 'position:fixed;inset:0;background:#000;color:#fff;display:flex;flex-direction:column;gap:10px;align-items:center;justify-content:center;z-index:72;font:700 22px system-ui,sans-serif;opacity:0;transition:opacity .4s;text-align:center;padding:0 16px';
    document.body.appendChild(ov); requestAnimationFrame(() => { ov.style.opacity = '1'; });
    const stationen = ['Ablegen am Eisernen Steg', 'Alte Brücke und Dom', 'Osthafen', 'Wende, zurück mit der Strömung', 'Museumsufer', 'Westhafen', 'Anlegen am Eisernen Steg'];
    try {
      for (const k in A.keys) A.keys[k] = false;
      for (const t of stationen) { ov.textContent = '⛴ ' + t; await new Promise(r => setTimeout(r, 650)); }
      try { if (A.zeitVor) A.zeitVor(RUNDFAHRT_MIN / 60); } catch (e) { /* Uhr bleibt */ }
      player.pos.set(x0, A.TH(x0, z0), z0); player.vy = 0; if (player.mesh) player.mesh.position.copy(player.pos);
      try { A.card('⛴ Rundfahrt', `${RUNDFAHRT_MIN} Minuten auf dem Main · −${eur(RUNDFAHRT_EUR)}`, 4); } catch (e) { /* ohne Karte */ }
    } finally { ov.style.opacity = '0'; setTimeout(() => ov.remove(), 450); faehrt = false; }
    return true;
  }
  A.fHooks = A.fHooks || [];
  A.fHooks.push(() => (el || !amAnleger() ? null : { label: `F · Anleger Eiserner Steg: Rundfahrt ${eur(RUNDFAHRT_EUR)}`, act: () => { anbieten(); } }));

  fetch('data/mainlinie.json').then(r => r.ok ? r.json() : null).then(d => {
    if (!d || !Array.isArray(d.p) || d.p.length < 3) return;
    P = d.p; SCHRITT = d.schritt || SCHRITT_DEF; LANG = (P.length - 1) * SCHRITT; start();
  }).catch(() => { /* ohne Linie keine Schiffe */ });

  const api = { update, pruefen, lage, punkt, aufLinie, anbieten, rundfahrt, zu, ANLEGER,
    get schiffe() { return schiffe; }, get bruecken() { return bruecken; }, get lang() { return LANG; }, get faehrt() { return faehrt; }, get offen() { return !!el; } };
  /** @type {any} */ (window).SCHIFFE = api;
  return api;
}
