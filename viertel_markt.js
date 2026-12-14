// Vorzeigeviertel, Teil markt (André 14.12.2026): Bornheimer Wochenmarkt und Straßencafés am Uhrtürmchen.
// Sieben Stände in der Fußgängerzone (Berger Straße, abwechselnd links und rechts der Linie), zwei auf dem Platz
// südwestlich des Turms, dazu zwei Cafés vor Café-/Bäckerfronten. Platzsuche zur Laufzeit gegen Häuser, Straßen und die
// Liste des Freizuhaltenden. Ein Textur-Atlas (Streifenstoffe oben, handgeschriebene Preisschilder unten) für alle Stoffe.
// Markt 7 bis 18 Uhr, Café 7 bis 23 Uhr (ab 18:30 und nachts Lichterkette und Tischlichter). Alles in acht Draw-Calls: Sammler je Material,
// Kleinteile (Früchte, Blüten, Tassen) als ein InstancedMesh. Das Café wird zuerst gesammelt, dann der Markt: so lässt sich
// der Markt über den Zeichenbereich (drawRange) und über Nullmatrizen ausblenden, ohne Draw-Calls zu verdoppeln.

const PI = Math.PI, TAU = PI * 2;
/** Freizuhalten (x, z, Radius): Turm, Brunnen, Story-Punkt, Bäume, Laternen, Automaten, Briefkasten, Fahrradständer */
const FREI = [[-196, 427, 2.5], [-180, 411, 3], [-193, 425, 2], [-191.4, 442.4, 1.1], [-172.9, 426.6, 1.1], [-174.2, 417.1, 1.1], [-183, 448.4, 1.1],
  [-171.6, 413.8, 1.1], [-169.1, 411.1, 1.1], [-166.8, 408.5, 1.1], [-188.7, 431.9, .7], [-201, 419.8, .7], [-177.1, 420.6, .7], [-185.7, 408, .7],
  [-181.8, 451.7, .7], [-170.9, 411.6, .7], [-161.8, 439.3, .7], [-203.2, 441.6, 1], [-205, 442.9, 1], [-184.7, 450.8, .8],
  [-187.6, 445.3, 1.6], [-220.8, 441, 1.6], [-163.4, 432.6, 1.6], [-231, 422.9, 1.6]];
/** Blickachse vom Startplatz zum Turm (3 m breiter Streifen) */
const ACHSE = [-179, 422, -196, 427];
/** Fußgängerzone Berger Straße als Linie */
const BERGER = [[-220.6, 433], [-205.6, 438], [-194, 427.7], [-142.5, 370], [-125.7, 349.8]];
/** Stände in Aufbaureihenfolge: Art, Stoffzeile im Atlas (0 rot, 1 orange, 2 grün, 3 blau, 5 gelb, 6 braun, 7 bordeaux) */
const LINIE = [['obst', 0], ['gemuese', 2], ['kaese', 5], ['brot', 6], ['wurst', 0], ['wein', 7], ['kraeuter', 2]];
const PLATZ = [{ art: 'blumen', row: 1, grad: 150, r: 15 }, { art: 'apfelwein', row: 3, grad: 105, r: 21 }]; // Wunschlage: Winkel ab Turm (90 = Süd, 180 = West) und Abstand
/** Preisschilder im Atlas (4 x 4 Zellen, Zeilen je Schild) */
const SCHILD = [['Frische', 'Freiland-Rosen', 'Strauß 5,–'], ['Tulpen', '10 Stück', '6,50 €'], ['Äpfel Boskoop', '2,80 €/kg'], ['Orangen süß', '3,20 €/kg'],
  ['Birnen 3,50', 'Trauben 4,90'], ['Tomaten', '4,50 €/kg'], ['Möhren 1,80', 'Salat 1,20'], ['Kürbis', '1,90 €/kg'], ['Handkäs', 'mit Musik 2,–'],
  ['Bergkäse', '100 g 2,10 €'], ['Bauernbrot', '4,20 €'], ['Bratwurst', '4,– €'], ['Riesling', 'Schoppen 3,50'], ['Grie Soß', 'Kräuter 3,– €'],
  ['Äppler', 'Bembel 14,– €'], ['Café', 'Kaffee 2,80', 'Kuchen 3,90']];
const STOFFE = [['#b3392f', '#eee6d4'], ['#d8782c', '#eee6d4'], ['#53803f', '#eee6d4'], ['#4d6c8e', '#eee6d4'], ['#ece3cb', '#e3d9bd'], ['#d8b543', '#eee6d4'], ['#8c6c4a', '#e8dbc0'], ['#7b303b', '#eee6d4']];
const BLUETEN = [0xc7506a, 0xdc7b93, 0xe8b24a, 0xe9e4d4, 0xd9772f, 0x9c5aa0, 0xb8332f, 0xefb7c2, 0xe3d06a];
const KISTEN = [0xb99c70, 0xa98a5e, 0xc2a67a, 0x9d805a], PLASTIK = [0x587f5c, 0x56718f, 0xa9524a, 0xc9a54a];

function dSeg(px, pz, ax, az, bx, bz) { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(px - ax - dx * t, pz - az - dz * t); }
const dLinie = (x, z, L) => { let m = 1e9; for (let i = 0; i < L.length - 1; i++) m = Math.min(m, dSeg(x, z, L[i][0], L[i][1], L[i + 1][0], L[i + 1][1])); return m; };

/** Atlas: oben acht Streifenstoffe (je 64 px hoch, Periode 128 px = 0,5 m), unten 16 Schilder (256 x 128 px) */
function zeichneAtlas(c, w) {
  STOFFE.forEach(([a, b], r) => { for (let p = 0; p < 8; p++) { c.fillStyle = a; c.fillRect(p * 128, r * 64, 64, 64); c.fillStyle = b; c.fillRect(p * 128 + 64, r * 64, 64, 64); if (r === 4) { c.fillStyle = 'rgba(120,100,60,.22)'; c.fillRect(p * 128, r * 64, 2, 64); } } });
  for (let x = 0; x < w; x += 2) { c.fillStyle = x % 4 ? 'rgba(0,0,0,.05)' : 'rgba(255,255,255,.06)'; c.fillRect(x, 0, 1, 512); }
  for (let y = 0; y < 512; y += 3) { c.fillStyle = y % 6 ? 'rgba(0,0,0,.04)' : 'rgba(255,255,255,.05)'; c.fillRect(0, y, w, 1); }
  SCHILD.forEach((z, i) => { const cx = (i % 4) * 256, cy = 512 + ((i / 4) | 0) * 128, tafel = i === 15;
    c.fillStyle = tafel ? '#2a2f2c' : '#e7cb5e'; c.fillRect(cx + 3, cy + 3, 250, 122); c.fillStyle = tafel ? 'rgba(255,255,255,.05)' : 'rgba(255,244,170,.38)'; c.fillRect(cx + 9, cy + 8, 238, 56);
    c.strokeStyle = tafel ? '#6b5338' : 'rgba(120,90,20,.55)'; c.lineWidth = tafel ? 5 : 2; c.strokeRect(cx + 3, cy + 3, 250, 122);
    c.save(); c.translate(cx + 128, cy + 66); c.rotate(((i % 3) - 1) * 0.02); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = tafel ? '#ece8dc' : i % 2 ? '#262a44' : '#2a2318';
    let g = z.length > 2 ? 34 : 42; const font = () => (c.font = `italic bold ${g}px "Segoe Print","Bradley Hand","Comic Sans MS",cursive`); font();
    while (g > 14 && Math.max(...z.map(t => c.measureText(t).width)) > 226) { g -= 2; font(); }
    const lh = g * 1.16; z.forEach((t, k) => c.fillText(t, 0, (k - (z.length - 1) / 2) * lh)); c.restore(); });
}

/** Wochenmarkt und Straßencafés. @param {any} K Kontext aus viertel_kern.js */
export function baueMarkt(K) {
  const T = K.THREE, X = K.X, group = new T.Group(), R = K.zufall(14122026);
  const rnd = (a = 0, b = 1) => a + (b - a) * R(), wahl = a => a[Math.floor(R() * a.length) % a.length];
  const abw = (hex, v = .08) => { const f = 1 + (R() - .5) * 2 * v, k = ch => Math.max(0, Math.min(255, Math.round(ch * f * (1 + (R() - .5) * v * .8)))); return (k((hex >> 16) & 255) << 16) | (k((hex >> 8) & 255) << 8) | k(hex & 255); };

  // --- Texturen und Materialien (alles hier erzeugt, damit disposeHierarchy es freigibt) ---
  const M = { holz: new T.MeshStandardMaterial({ vertexColors: true, roughness: .86 }), stoff: new T.MeshStandardMaterial({ vertexColors: true, roughness: .95, side: T.DoubleSide }),
    metall: new T.MeshStandardMaterial({ vertexColors: true, roughness: .45, metalness: .5 }), glanz: new T.MeshStandardMaterial({ vertexColors: true, roughness: .3 }),
    klein: new T.MeshStandardMaterial({ roughness: .62 }), licht: new T.MeshBasicMaterial({ vertexColors: true }),
    glow: new T.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: T.AdditiveBlending, depthWrite: false, opacity: .55 }) };
  const S = K.sammler(), zaehl = new Map(), INS = [], BLT = [];
  const add = (mat, geo, farbe) => { zaehl.set(mat, (zaehl.get(mat) || 0) + (geo.index ? geo.index.count : geo.attributes.position.count)); S.add(mat, geo, farbe); };
  const glatt = g => { const n = g.attributes.position.clone(); for (let i = 0; i < n.count; i++) { const l = Math.hypot(n.getX(i), n.getY(i), n.getZ(i)); n.setXYZ(i, n.getX(i) / l, n.getY(i) / l, n.getZ(i) / l); } g.setAttribute('normal', n); return g; };
  const kug = glatt(new T.IcosahedronGeometry(1, 0)), blat = glatt(new T.OctahedronGeometry(1, 0));

  // --- Bauer: setzt Geometrie und Instanzen in einen Rahmen fm (Stand- oder Weltrahmen) ---
  const E = new T.Euler(0, 0, 0, 'YXZ'), Mq = new T.Matrix4(), Mi = new T.Matrix4(), Vp = new T.Vector3(), Vs = new T.Vector3(), Qr = new T.Quaternion();
  function bauer(fm) {
    const setz = (g, x, y, z, rx = 0, ry = 0, rz = 0) => { if (rx || ry || rz) { E.set(rx, ry, rz); g.applyMatrix4(Mq.makeRotationFromEuler(E)); } g.translate(x, y, z); g.applyMatrix4(fm); return g; };
    const B = { fm,
      geo: (mat, col, g, x = 0, y = 0, z = 0, rx, ry, rz) => add(mat, setz(g, x, y, z, rx, ry, rz), col),
      box: (mat, col, w, h, d, x, y, z, rx, ry, rz) => add(mat, setz(new T.BoxGeometry(w, h, d), x, y, z, rx, ry, rz), col),
      cyl: (mat, col, rt, rb, h, seg, x, y, z, rx, ry, rz, offen = false) => add(mat, setz(new T.CylinderGeometry(rt, rb, h, seg, 1, offen), x, y, z, rx, ry, rz), col),
      /** Kleinteil: Kugel mit Skalierung (sx, sy, sz) und Drehung, Farbe je Instanz */
      inst: (x, y, z, sx, sy, sz, col, rx = 0, ry = 0, rz = 0) => { E.set(rx, ry, rz); Mi.compose(Vp.set(x, y, z), Qr.setFromEuler(E), Vs.set(sx, sy, sz)).premultiply(fm); INS.push([Mi.clone(), col]); },
      /** Blüte oder Blatt: achtseitiger Körper (8 Dreiecke), nur für den Markt */
      bl: (x, y, z, sx, sy, sz, col, rx = 0, ry = 0, rz = 0) => { E.set(rx, ry, rz); Mi.compose(Vp.set(x, y, z), Qr.setFromEuler(E), Vs.set(sx, sy, sz)).premultiply(fm); BLT.push([Mi.clone(), col]); },
      mit: lf => bauer(fm.clone().multiply(lf)) };
    return B;
  }
  /** Netz aus (nu+1) x (nv+1) Punkten; fn(i, j) liefert [x, y, z, u, v]; soll = gewünschte Richtung der Normalen (Windung wird angepasst) */
  function netz(nu, nv, fn, soll) {
    const pos = [], uv = [], idx = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const q = fn(i, j); pos.push(q[0], q[1], q[2]); uv.push(q[3], q[4]); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const n = g.attributes.normal; let s = 0; for (let i = 0; i < n.count; i++) s += n.getX(i) * soll[0] + n.getY(i) * soll[1] + n.getZ(i) * soll[2];
    if (s < 0) { for (let k = 0; k < idx.length; k += 3) { const t = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = t; } g.setIndex(idx); g.computeVertexNormals(); }
    return g;
  }
  const dreh = (pts, seg) => new T.LatheGeometry(pts.map(p => new T.Vector2(p[0], p[1])), seg);
  const surf = (x, z) => (X.surfAt ? X.surfAt(x, z) : X.TH(x, z));
  const rahmen = (x, z, nx, nz) => new T.Matrix4().set(nz, 0, nx, x, 0, 1, 0, surf(x, z), -nx, 0, nz, z, 0, 0, 0, 1);
  const vz = row => 1 - (row * 64 + 32) / 1024;
  const zuWelt = (fm, x, z) => { const v = new T.Vector3(x, 0, z).applyMatrix4(fm); return [v.x, v.z]; };

  // --- Wiederverwendbare Einzelteile (alle im Rahmen ihres Bauers B) ---
  /** Preisschild aus dem Atlas, lehnt nach hinten (rx < 0) */
  const schild = (B, zelle, x, y, z, w, rx = -.26, rz = 0) => {
    const g = new T.PlaneGeometry(w, w / 2), c = zelle % 4, r = (zelle / 4) | 0, u0 = (c * 256 + 5) / 1024, u1 = (c * 256 + 251) / 1024, v1 = 1 - (512 + r * 128 + 4) / 1024, v0 = 1 - (512 + r * 128 + 124) / 1024;
    g.setAttribute('uv', new T.Float32BufferAttribute([u0, v1, u1, v1, u0, v0, u1, v0], 2)); B.geo(M.stoff, 0xf4f0e6, g, x, y, z, rx, 0, rz);
  };
  /** Offene Kiste, vorderer unterer Rand im Ursprung (z nach hinten negativ); liefert den Kistenrahmen */
  const kiste = (B, x, y, zf, a, w, d, h, col) => {
    const lf = new T.Matrix4().makeTranslation(x, y, zf).multiply(new T.Matrix4().makeRotationX(a)), K2 = B.mit(lf), t = .014;
    const wand = (bw, bh, bd, x2, y2, z2) => { const g = new T.BoxGeometry(bw, bh, bd), ix = Array.from(g.index.array); g.setIndex([...ix.slice(0, 18), ...ix.slice(24)]); K2.geo(M.holz, abw(col, .06), g, x2, y2, z2); };
    K2.box(M.holz, abw(col, .06), w, t, d, 0, t / 2, -d / 2); wand(w, h, t, 0, h / 2, -t / 2); wand(w, h, t, 0, h / 2, -d + t / 2);
    for (const s of [-1, 1]) wand(t, h, d - 2 * t, s * (w / 2 - t / 2), h / 2, -d / 2);
    return K2;
  };
  /** Früchte in eine Kiste: Ebenen dicht gepackt, die obere versetzt (wenige Dreiecke je Frucht) */
  const fuelle = (Kc, w, d, r, farben, sk = [1, 1, 1], ebenen = 2) => {
    const nx = Math.max(1, Math.floor((w - .05) / (2 * r))), nz = Math.max(1, Math.floor((d - .05) / (2 * r)));
    for (let l = 0; l < ebenen; l++) { const mx = nx - l, mz = nz - l; if (mx < 1 || mz < 1) break;
      for (let i = 0; i < mx; i++) for (let j = 0; j < mz; j++) Kc.inst(-w / 2 + .025 + r * (l ? 2 : 1) + i * 2 * r + rnd(-.006, .006), .014 + r * sk[1] * (.85 + l * 1.3) + rnd(0, .008), -.025 - r * (l ? 2 : 1) - j * 2 * r + rnd(-.006, .006), r * sk[0], r * sk[1], r * sk[2], abw(wahl(farben), .07), 0, rnd(0, TAU), 0); }
  };
  /** Stapel Kisten (geschlossene Quader) für die Rückwand */
  const stapel = (B, x, z, n, ry) => { for (let l = 0; l < n; l++) { const c = R() < .5 ? wahl(KISTEN) : wahl(PLASTIK), dx = rnd(-.03, .03), r2 = ry + rnd(-.06, .06);
    B.box(M.holz, abw(c, .07), .5, .3, .36, x + dx, .15 + l * .3, z, 0, r2, 0); B.box(M.holz, abw(0x3c3a34, .1), .22, .035, .014, x + dx, .22 + l * .3, z + .185 * Math.cos(r2), 0, r2, 0); } };
  const eimer = (B, x, y, z, col = 0x3b3f40) => B.cyl(M.holz, abw(col, .1), .14, .115, .28, 10, x, y + .14, z);
  const waage = (B, x, z, y = .87) => { B.box(M.metall, 0x3f4a43, .2, .05, .26, x, y + .025, z); B.cyl(M.metall, 0x3f4a43, .018, .018, .27, 6, x, y + .18, z - .08); B.cyl(M.metall, 0xb3b7b8, .16, .16, .012, 14, x, y + .07, z + .02);
    B.cyl(M.metall, 0xe6e0d0, .065, .065, .02, 12, x, y + .3, z - .08, PI / 2); };
  const strauss = (B, x, y, z, hoch = .5, r = .17) => { eimer(B, x, y, z, wahl([0x3b3f40, 0x84908f, 0x3b3f40])); B.cyl(M.holz, abw(0x56764a, .12), r * .85, .05, hoch - .28, 7, x, y + .28 + (hoch - .28) / 2, z);
    const c1 = wahl(BLUETEN), c2 = wahl(BLUETEN), c3 = wahl(BLUETEN), n = Math.round(18 + r * 70);
    for (let k = 0; k < n; k++) { const rr = r * Math.sqrt(rnd(0, 1)), a = rnd(0, TAU), q = R(); B.bl(x + Math.cos(a) * rr, y + hoch + .02 + Math.sqrt(Math.max(0, r * r - rr * rr)) * .5, z + Math.sin(a) * rr, .052, .034, .052, abw(q < .6 ? c1 : q < .85 ? c2 : c3, .08), Math.sin(a) * rr * 2, a, -Math.cos(a) * rr * 2); }
    for (let k = 0; k < 7; k++) { const a = k * TAU / 7 + rnd(0, .5), rr = r * .95; B.bl(x + Math.cos(a) * rr, y + hoch - .05, z + Math.sin(a) * rr, .085, .02, .045, abw(0x4f7040, .15), 0, -a, rnd(-.4, .4)); } };
  const korb = (B, x, y, z, r, h, col = 0xa57a4a) => { B.cyl(M.holz, abw(col, .08), r, r * .88, h, 12, x, y + h / 2, z, 0, 0, 0, true); B.cyl(M.holz, 0x5a4026, r * .88, r * .88, .012, 12, x, y + .008, z); B.cyl(M.holz, abw(col, .05), r + .006, r + .006, .02, 12, x, y + h, z); };
  const vase = (B, x, y, z, col = 0xe6dfd0) => B.geo(M.glanz, col, dreh([[0, 0], [.07, 0], [.1, .08], [.115, .22], [.09, .36], [.065, .44], [.075, .48], [0, .48]], 10), x, y, z);
  const flasche = (B, x, y, z, col = 0x2d3d2c) => B.geo(M.glanz, abw(col, .15), dreh([[0, 0], [.037, 0], [.037, .2], [.014, .28], [.014, .34], [0, .34]], 6), x, y, z);
  const bembel = (B, x, y, z, s = 1) => { const c = 0x7b8ba2; B.geo(M.glanz, abw(c, .06), dreh([[0, 0], [.08 * s, 0], [.116 * s, .08 * s], [.122 * s, .17 * s], [.09 * s, .26 * s], [.05 * s, .32 * s], [.056 * s, .375 * s], [0, .375 * s]], 9), x, y, z);
    for (const hh of [.07, .16]) B.cyl(M.glanz, 0x35507f, .117 * s, .117 * s, .012 * s, 9, x, y + hh * s + .006, z); B.geo(M.glanz, abw(c, .06), new T.TorusGeometry(.06 * s, .012 * s, 4, 6, PI), x + .1 * s, y + .27 * s, z, 0, 0, -PI / 2); };
  const kaesrad = (B, x, y, z, r, h, rind, innen, schnitt) => { const L = schnitt ? 4.9 : TAU; B.geo(M.holz, abw(rind, .05), new T.CylinderGeometry(r, r, h, 18, 1, false, 0, L), x, y + h / 2, z);
    if (schnitt) for (const [d, flip] of [[0, 0], [L, PI]]) B.geo(M.holz, innen, new T.PlaneGeometry(r, h), x + Math.sin(d) * r / 2, y + h / 2, z + Math.cos(d) * r / 2, 0, d - PI / 2 + flip, 0); };

  // --- Markt: Platzsuche ---
  const strassen = []; for (const r of X.CITY.roads || []) if (!r.ped && r.p && Math.hypot(r.p[0][0] - K.mitte.x, r.p[0][1] - K.mitte.z) < 200) for (let j = 0; j < r.p.length - 1; j++) strassen.push([r.p[j][0], r.p[j][1], r.p[j + 1][0], r.p[j + 1][1], (r.w || 6.5) / 2]);
  const frei = (x, z, r) => FREI.every(([fx, fz, fr]) => Math.hypot(x - fx, z - fz) > fr + r) && dSeg(x, z, ...ACHSE) > 1.5 + r && strassen.every(([ax, az, bx, bz, hb]) => dSeg(x, z, ax, az, bx, bz) > hb + r + .3);
  const solid = (x, z) => X.solidAt(x, z) >= 0, besetzt = [];
  /** Rechteck (hw x hd) am Punkt, Vorderseite nx,nz: innen frei, rundum 2,5 m ohne Haus, keine Straße */
  const platzOk = (x, z, nx, nz, hw, hd, rand = 2.5) => { const ux = nz, uz = -nx, P = (a, b) => [x + ux * a + nx * b, z + uz * a + nz * b];
    if (FREI.slice(3, 10).some(([bx, bz]) => Math.hypot(x - bx, z - bz) < 3.7)) return false; // Baumkronen: Dach nicht in die Äste
    for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) { const [px, pz] = P(a * hw, b * hd); if (solid(px, pz) || !frei(px, pz, .35)) return false; }
    for (let t = -1; t <= 1; t += .25) for (const s of [-1, 1]) for (const [a, b] of [[t * (hw + rand), s * (hd + rand)], [s * (hw + rand), t * (hd + rand)]]) { const [px, pz] = P(a, b); if (solid(px, pz)) return false; }
    return true; };
  const Ab = (BERGER[3][0] - BERGER[2][0]), Bb = (BERGER[3][1] - BERGER[2][1]), Lb = Math.hypot(Ab, Bb), dx = Ab / Lb, dz = Bb / Lb, lx = -dz, lz = dx;
  const orte = [];
  LINIE.forEach(([art, row], i) => { const seite = i % 2 ? 1 : -1, t0 = 12 + i * 4.7; let ok = null;
    for (const dt of [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5]) { for (const sd of [seite, -seite]) for (const lat of [3.2, 3.9]) { const t = t0 + dt, x = BERGER[2][0] + dx * t + lx * sd * lat, z = BERGER[2][1] + dz * t + lz * sd * lat, nx = -lx * sd, nz = -lz * sd;
      if (Math.hypot(x - K.mitte.x, z - K.mitte.z) < 12.5 || Math.hypot(x - K.mitte.x, z - K.mitte.z) > 45) continue;
      if (platzOk(x, z, nx, nz, 1.9, 1.55) && besetzt.every(([bx, bz]) => Math.hypot(x - bx, z - bz) >= 6.2)) { ok = [x, z, nx, nz]; break; } } if (ok) break; }
    if (ok) { besetzt.push(ok); orte.push({ art, row, x: ok[0], z: ok[1], nx: ok[2], nz: ok[3] }); } });
  PLATZ.forEach(({ art, row, grad: grad0, r: r0 }) => { const cand = []; for (let r = 12.5; r <= 32; r += 1.5) for (let g = 60; g <= 215; g += 5) cand.push([r, g, Math.abs(r - r0) + Math.abs(g - grad0) * .25]); cand.sort((a, b) => a[2] - b[2]);
    for (const [r, g] of cand) { const a = g * PI / 180, x = K.mitte.x + Math.cos(a) * r, z = K.mitte.z + Math.sin(a) * r, l = Math.hypot(K.mitte.x - x, K.mitte.z - z), nx = (K.mitte.x - x) / l, nz = (K.mitte.z - z) / l;
      if (dLinie(x, z, BERGER) < 4.9 || !platzOk(x, z, nx, nz, 1.9, 1.55) || !besetzt.every(([bx, bz]) => Math.hypot(x - bx, z - bz) >= 6.2)) continue;
      besetzt.push([x, z]); orte.push({ art, row, x, z, nx, nz }); break; } });

  // --- Café: Schirme, Tische, Stühle, Lichter (Weltkoordinaten, Rahmen = Einheit) ---
  const W = bauer(new T.Matrix4()), sperrSegs = [], Vy = new T.Vector3(0, 1, 0);
  const quadrat = (x, z, h, y = 1) => { sperrSegs.push([x - h, z - h, x + h, z - h, y], [x + h, z - h, x + h, z + h, y], [x + h, z + h, x - h, z + h, y], [x - h, z + h, x - h, z - h, y]); };
  /** dünner Stab zwischen zwei Weltpunkten */
  const stab = (p, q, rad, mat, col, seg = 3) => { const d = new T.Vector3(q[0] - p[0], q[1] - p[1], q[2] - p[2]), g = new T.CylinderGeometry(rad, rad, d.length(), seg, 1, true);
    g.applyQuaternion(Qr.setFromUnitVectors(Vy, d.normalize())); g.translate((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2); add(mat, g, col); };
  /** Lichtpunkt: leuchtende Perle plus weicher Schein (kreuzförmige additive Flächen, nur nachts sichtbar) */
  const lampe = (x, y, z, s, farbe = 0xffc77a) => { W.geo(M.licht, 0xfff0cc, new T.OctahedronGeometry(s * .35, 0), x, y, z);
    for (const [rx, ry] of [[0, 0], [0, PI / 2], [PI / 2, 0]]) W.geo(M.glow, farbe, new T.PlaneGeometry(s * 3.2, s * 3.2), x, y, z, rx, ry, 0); };
  const kette = (p, q, sag, abst, mitLampen = true) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]), n = Math.max(2, Math.round(l / abst)); let v = null;
    for (let i = 0; i <= n; i++) { const t = i / n, w = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t - sag * 4 * t * (1 - t), p[2] + (q[2] - p[2]) * t];
      if (v) stab(v, w, .004, M.metall, 0x262626); if (mitLampen && i > 0 && i < n) lampe(w[0], w[1] - .03, w[2], .1); v = w; } };
  const schirm = (cx, cz, row) => { const y0 = surf(cx, cz), r = 1.3, yt = y0 + 2.72, yr = y0 + 2.1, N = 8, rim = [];
    for (let k = 0; k < N; k++) { const a0 = k * TAU / N + .2, hohe = (rho, f) => yt - (yt - yr) * Math.pow(rho, 1.5) - .045 * f * rho * rho, am = a0 + TAU / N / 2;
      add(M.stoff, netz(2, 2, (i, j) => { const rho = j / 2, a = a0 + i * TAU / N / 2, rr = rho * r * (i === 1 ? .985 : 1); return [cx + Math.cos(a) * rr, hohe(rho, i === 1 ? 1 : 0), cz + Math.sin(a) * rr, i / 2 * .125, vz(row)]; }, [0, 1, 0]), abw(0xf6f2e8, .03));
      add(M.stoff, netz(4, 1, (i, j) => { const t = i / 4, a = a0 + t * TAU / N, rr = r * (.985 + .015 * Math.abs(2 * t - 1)) + .02 * j; return [cx + Math.cos(a) * rr, hohe(1, Math.sin(PI * t)) - j * [.09, .15, .17, .15, .09][i], cz + Math.sin(a) * rr, t * .125, vz(row)]; }, [Math.cos(am), 0, Math.sin(am)]), abw(0xf6f2e8, .03));
      stab([cx, yt - .02, cz], [cx + Math.cos(a0) * r, yr - .02, cz + Math.sin(a0) * r], .009, M.metall, 0xbfc0bc); rim.push([cx + Math.cos(a0) * r, yr - .06, cz + Math.sin(a0) * r]); }
    W.cyl(M.metall, 0xd2d3cf, .022, .022, yt - y0 + .08, 6, cx, (yt + y0) / 2 + .04, cz); W.cyl(M.holz, 0x73747a, .3, .33, .07, 12, cx, y0 + .035, cz); W.cyl(M.metall, 0xd2d3cf, .035, .035, .05, 6, cx, yt + .06, cz);
    return rim; };
  const bistroTisch = (x, z) => { const y = surf(x, z); W.cyl(M.holz, abw(0xdcd8cc, .04), .34, .34, .028, 16, x, y + .735, z); W.cyl(M.metall, 0x38453d, .025, .025, .7, 6, x, y + .36, z); W.cyl(M.metall, 0x38453d, .21, .22, .03, 12, x, y + .015, z);
    quadrat(x, z, .34, 1); const n = Math.floor(rnd(0, 3)); for (let k = 0; k < n; k++) { const a = rnd(0, TAU), rr = rnd(.08, .2); if (R() < .6) { W.inst(x + Math.cos(a) * rr, y + .78, z + Math.sin(a) * rr, .045, .03, .045, 0xf1ede2); W.inst(x + Math.cos(a) * rr, y + .752, z + Math.sin(a) * rr, .07, .007, .07, 0xece7da); } else W.inst(x + Math.cos(a) * rr, y + .8, z + Math.sin(a) * rr, .028, .05, .028, 0xc3d2d4); }
    lampe(x, y + .8, z, .12, 0xffbf6a); };
  const stuhl = (x, z, fx, fz, rahmenFarbe, sitzFarbe) => { const y = surf(x, z), ry = Math.atan2(fx, fz), A = bauer(new T.Matrix4().makeRotationY(ry).setPosition(x, y, z));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) A.box(M.metall, rahmenFarbe, .022, .45, .022, sx * .17, .225, sz * .17);
    A.cyl(M.holz, abw(sitzFarbe, .06), .21, .2, .03, 10, 0, .465, 0); for (const sx of [-1, 1]) A.box(M.metall, rahmenFarbe, .02, .4, .02, sx * .17, .66, -.185, -.08);
    A.box(M.metall, rahmenFarbe, .36, .04, .018, 0, .85, -.2); A.box(M.metall, rahmenFarbe, .3, .025, .016, 0, .66, -.195); };
  let nCafe = new Map(), nKleinCafe = 0;
  const cafeBauen = () => { const kandidaten = K.fronten.filter(f => f.laeden.some(l => l.k === 'cafe' || l.k === 'bakery')).sort((a, b) => a.d - b.d), gewaehlt = [];
    for (const f of kandidaten) { if (gewaehlt.length >= 2) break; const mx = f.ax + f.ux * f.l / 2, mz = f.az + f.uz * f.l / 2; if (f.d > 45 || gewaehlt.some(g => Math.hypot(g.mx - mx, g.mz - mz) < 12)) continue; gewaehlt.push({ f, mx, mz }); }
    gewaehlt.forEach(({ f }, ci) => { const l0 = f.laeden.find(l => l.k === 'cafe' || l.k === 'bakery'), s0 = Math.max(3.2, Math.min(f.l - 3.2, l0.s + 2)), farben = ci ? [0x4a4742, 0x9a6f4a] : [0x39503f, 0xa88c62], rims = [], mitte = [];
      const P = (s, o) => [f.ax + f.ux * s + f.nx * o, f.az + f.uz * s + f.nz * o];
      for (const sw of [-3.6, 0, 3.6]) { let ok = null; for (const ds of [0, .5, -.5, 1, -1, 1.6, -1.6]) { for (const o of [3.5, 4.2, 4.9]) { const s = s0 + sw + ds, [x, z] = P(s, o);
        if (![[0, 0], [1.1, 0], [-1.1, 0], [0, 1.1], [0, -1.1], [.8, .8], [-.8, -.8], [.8, -.8], [-.8, .8]].every(([a, b]) => { const qx = x + f.ux * a + f.nx * b, qz = z + f.uz * a + f.nz * b; return !solid(qx, qz) && frei(qx, qz, .45); })) continue;
        if (besetzt.some(([bx, bz]) => Math.hypot(x - bx, z - bz) < 4.5) || mitte.some(([bx, bz]) => Math.hypot(x - bx, z - bz) < 2.9)) continue; ok = [x, z, s, o]; break; } if (ok) break; }
        if (ok) { mitte.push(ok); } }
      for (const [x, z] of mitte) { const rim = schirm(x, z, 4); rims.push([x, z, rim]);
        for (const sg of [-1, 1]) { const tx = x + f.ux * .72 * sg, tz = z + f.uz * .72 * sg; bistroTisch(tx, tz); for (const so of [-1, 1]) { const cx = tx + f.nx * .62 * so + rnd(-.04, .04), cz = tz + f.nz * .62 * so + rnd(-.04, .04); stuhl(cx, cz, tx - cx + rnd(-.1, .1), tz - cz + rnd(-.1, .1), farben[0], farben[1]); } } }
      for (const [, , rim] of rims) for (let k = 0; k < rim.length; k++) { const a = rim[k], b = rim[(k + 1) % rim.length]; lampe(a[0], a[1] - .02, a[2], .11); kette(a, b, .07, .5, false); lampe((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - .06, (a[2] + b[2]) / 2, .1); }
      for (let i = 0; i < rims.length - 1; i++) { const [x0, z0, r0] = rims[i], [x1, z1, r1] = rims[i + 1]; if (Math.hypot(x1 - x0, z1 - z0) > 5) continue;
        let a = r0[0], b = r1[0], bd = 1e9; for (const p of r0) for (const q of r1) { const d = Math.hypot(p[0] - q[0], p[2] - q[2]); if (d < bd) { bd = d; a = p; b = q; } } kette(a, b, .22, .34); }
      // Kreidetafel an der Hauswand-Seite des Cafés
      const [ex, ez] = P(Math.max(.8, s0 - 3.6 - 1.4), 2.0), ey = surf(ex, ez), ang = Math.atan2(f.nx, f.nz); if (frei(ex, ez, .5) && !solid(ex, ez)) { const E2 = bauer(new T.Matrix4().makeRotationY(ang).setPosition(ex, ey, ez));
        const Q = E2.mit(new T.Matrix4().makeRotationX(-.12)); // Staffelei: Pfosten, Tafel und Schienen in einer nach hinten geneigten Ebene, dazu eine Stütze
        for (const s2 of [-1, 1]) Q.box(M.holz, 0x6b5232, .035, .9, .035, s2 * .37, .45, 0); Q.box(M.holz, 0x6b5232, .78, .04, .04, 0, .9, 0); Q.box(M.holz, 0x6b5232, .78, .03, .045, 0, .28, 0); schild(Q, 15, 0, .6, .025, .68, 0);
        E2.cyl(M.holz, 0x6b5232, .014, .014, .95, 5, 0, .435, -.304, .42, 0, 0); }
      });
    nCafe = new Map(zaehl); nKleinCafe = INS.length; };

  // --- Marktstände ---
  const sperrStand = [];
  const standBauen = a => {
    const fm = rahmen(a.x, a.z, a.nx, a.nz), B = bauer(fm), row = a.row, vc = vz(row), hw = 1.875, hz = 1.45, hr = 2.78, he = 2.16, tint = abw(0xf2eee4, .05);
    const tuch = { obst: 0xe8e1ce, gemuese: 0xc9d1b4, kaese: 0xefe9d6, brot: 0xe7dcc2, wurst: 0xd9d4c6, wein: 0xdad2c4, kraeuter: 0xd2dcc0, blumen: 0xeeeadc, apfelwein: 0xcfd6dc }[a.art];
    // Stoffdach: Satteldach mit sanftem Durchhang, Volant mit Bogenkante
    const ye = x => he - .03 * (1 - (x / hw) ** 2);
    for (const sg of [1, -1]) {
      B.geo(M.stoff, tint, netz(8, 4, (i, j) => { const x = -hw + 2 * hw * i / 8, k = j / 4, bog = 1 - (x / hw) ** 2; return [x, hr - (hr - he) * k - .055 * Math.sin(PI * k) * bog - .03 * bog * k, sg * hz * k, (x + hw) * .25, vc]; }, [0, 1, 0]));
      for (let s = 0; s < 15; s++) { const x0 = -hw + s * .25; B.geo(M.stoff, tint, netz(4, 1, (i, j) => { const x = x0 + i * .0625; return [x, ye(x) - j * [.08, .15, .17, .15, .08][i], sg * (hz + .02 * j), (x + hw) * .25, vc]; }, [0, 0, sg])); } }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.cyl(M.metall, 0xaeb4b6, .022, .022, 2.34, 6, sx * 1.5, 1.09, sz * 1.15);
    for (const sx of [-1, 1]) B.cyl(M.metall, 0xaeb4b6, .022, .022, 2.83, 6, sx * 1.5, 1.335, 0);
    B.cyl(M.metall, 0xaeb4b6, .018, .018, 3.5, 6, 0, 2.755, 0, 0, 0, PI / 2); for (const sz of [-1, 1]) B.cyl(M.metall, 0xaeb4b6, .016, .016, 3, 6, 0, 2.21, sz * 1.15, 0, 0, PI / 2);
    // Tisch mit Tuch: Platte, Gestell, Falten vorn und an den Seiten
    B.box(M.holz, abw(0xa88c62, .05), 3.0, .04, .92, 0, .85, .62); for (const sx of [-1.3, 1.3]) for (const sz of [.3, .94]) B.box(M.holz, 0x7b6240, .05, .89, .05, sx, .385, sz);
    B.box(M.holz, tuch, 3.06, .012, .96, 0, .876, .62);
    B.geo(M.holz, tuch, netz(30, 3, (i, j) => { const x = -1.53 + 3.06 * i / 30, k = j / 3; return [x, .876 - .66 * k, 1.1 + .022 * Math.sin(x * PI / .13) * (.3 + .7 * k), 0, 0]; }, [0, 0, 1]));
    for (const sx of [-1, 1]) B.geo(M.holz, tuch, netz(6, 3, (i, j) => { const k = j / 3; return [sx * (1.53 + .012 * Math.sin(i * 2.1) * (.3 + k)), .876 - .66 * k, 1.1 - .96 * i / 6, 0, 0]; }, [sx, 0, 0]));
    stapel(B, -1.15, -.85, 3, .15); stapel(B, 1.1, -.85, 4, -.12); if (R() < .6) stapel(B, .1, -.95, 2, .05);
    const nachRiser = () => B.box(M.holz, 0x8a6d4a, 3.0, .17, .42, 0, .955, .47);
    const rot = [0xb5383a, 0xc2453a, 0xa83a30, 0x9aa84a], gruen = [0xb4b955, 0xc9c26a, 0x9cac4c], orange = [0xd8832a, 0xe09a35, 0xcf7a28], birne = [0xc6c25a, 0xb5b04c, 0xcdbf55];
    const XS = [-.9, -.3, .3, .9];
    const zwei = (vorn, hinten) => { nachRiser(); XS.forEach((x, i) => { vorn[i](kiste(B, x, .87, 1.0, .28, .56, .36, .13, wahl(KISTEN))); hinten[i](kiste(B, x, 1.04, .68, .28, .56, .36, .13, wahl(KISTEN))); }); };
    let waageX = 1.3, bigSchild = 0, kleine = [];
    switch (a.art) {
      case 'obst': {
        const F = (r, f, sk, e) => Kc2 => fuelle(Kc2, .56, .36, r, f, sk, e), tr = Kc2 => fuelle(Kc2, .56, .36, .026, [0x5a3a63, 0x6b4a73, 0x4a3355, 0xa5b45a], [1, 1, 1], 2);
        zwei([F(.044, rot, [1, .95, 1]), F(.047, orange, [1, 1, 1]), F(.044, gruen, [1, .95, 1]), F(.04, birne, [.9, 1.25, .9])], [F(.044, rot, [1, .95, 1]), tr, F(.047, orange, [1, 1, 1]), F(.04, birne, [.9, 1.25, .9])]);
        bigSchild = 2; kleine = [[3, -.9], [4, .3]]; break; }
      case 'gemuese': {
        const salat = Kc2 => fuelle(Kc2, .56, .36, .065, [0x8fb350, 0x6e9a3c, 0xa6c262], [1, .8, 1], 2);
        const moehren = Kc2 => { for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) { Kc2.inst(-.22 + i * .11 + rnd(-.01, .01), .035 + (j % 2) * .02, -.1 - j * .05, .022, .022, .1, abw(0xd56f25, .08), rnd(-.1, .1), rnd(-.12, .12), 0); Kc2.inst(-.22 + i * .11, .045, .015 - j * .0, .035, .02, .05, abw(0x5b8a3a, .1)); } };
        const tom = Kc2 => fuelle(Kc2, .56, .36, .036, [0xc23b2a, 0xd24a30, 0xb8352a, 0xdc8a2e], [1, .92, 1], 2);
        const zuc = Kc2 => { for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) Kc2.inst(-.2 + i * .13, .035 + (j % 2) * .05, -.07 - j * .1, .028, .028, .13, abw(wahl([0x3f6a2e, 0x587a38]), .1), 0, rnd(-.2, .2), 0); };
        const kuerbis = Kc2 => fuelle(Kc2, .56, .36, .1, [0xd98a2c, 0xcf5a22, 0xd9b273], [1, .8, 1], 1), kohl = Kc2 => fuelle(Kc2, .56, .36, .085, [0x6c3f6d, 0x7a4a78, 0xe3dcc2], [1, .9, 1], 2), kart = Kc2 => fuelle(Kc2, .56, .36, .035, [0xa98a5c, 0x9a7d50], [1.2, .9, 1], 2);
        zwei([salat, moehren, tom, zuc], [kuerbis, kohl, tom, kart]); bigSchild = 5; kleine = [[6, -.3], [7, .9]]; break; }
      case 'kaese': {
        const gelb = [0xe0b95a, 0xd8a94a, 0xe5c570];
        kaesrad(B, -.95, .87, .6, .21, .085, gelb[0], 0xf3dc98, false); kaesrad(B, -.95, .955, .6, .2, .085, gelb[1], 0xf3dc98, false); kaesrad(B, -.95, 1.04, .6, .19, .085, gelb[2], 0xf3dc98, true);
        kaesrad(B, -.25, .87, .58, .17, .1, 0xa94e3c, 0xefd58a, false); kaesrad(B, -.25, .97, .58, .165, .1, 0xe6cf8a, 0xf3dc98, true);
        kaesrad(B, .5, .87, .6, .23, .13, 0xc89a52, 0xf2d684, true); for (let k = 0; k < 3; k++) B.box(M.holz, k % 2 ? 0xe9cf86 : 0xdcb55e, .17, .07, .1, .92 + (k % 2) * .02, .905 + k * .07, .45, 0, .2 * k, 0);
        B.box(M.holz, 0x8a6d4a, .72, .025, .46, 1.0, .88, .9, 0, .1, 0); for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) B.inst(.8 + i * .1, .93, .82 + j * .09, .04, .022, .04, abw(0xeadfb2, .05));
        B.box(M.holz, 0x8a6d4a, .4, .02, .36, -.62, .88, .95, 0, -.08, 0); for (let i = 0; i < 6; i++) B.inst(-.74 + (i % 3) * .12, .91 + (i > 2 ? .03 : 0), .88 + (i > 2 ? .1 : 0), .05, .022, .05, abw(0xf0ead2, .04), 0, rnd(0, TAU), 0);
        for (let i = 0; i < 8; i++) B.cyl(M.holz, abw(wahl([0xe9d9a2, 0xd9b25f, 0xcf8f4a, 0xf0ead2]), .05), .09, .09, .05, 10, -1.2 + i * .34, .895, .28 + rnd(-.02, .02));
        for (const y of [.5, 1.0]) B.box(M.holz, 0x8a6d4a, 2.6, .03, .38, 0, y, -.85); for (const x of [-1.25, 1.25]) B.box(M.holz, 0x8a6d4a, .04, 1.1, .38, x, .55, -.85);
        for (let i = 0; i < 4; i++) kaesrad(B, -.9 + i * .6, .515, -.85, .22 + rnd(0, .04), .12, wahl([0xd9b25f, 0xc9803b, 0xe8d8a0]), 0xf2dc96, i % 2 === 0); for (let i = 0; i < 3; i++) kaesrad(B, -.6 + i * .6, 1.015, -.85, .2, .1, wahl([0xd9b25f, 0xa94e3c, 0xe8d8a0]), 0xf2dc96, i === 1);
        bigSchild = 8; kleine = [[9, -.45]]; break; }
      case 'brot': {
        const laib = Kc2 => { for (let l = 0; l < 2; l++) for (let i = 0; i < 3; i++) for (let j = 0; j < (l ? 1 : 2); j++) Kc2.inst(-.17 + i * .17 + (l ? .085 : 0), .04 + l * .05, -.1 - j * .15 - (l ? .07 : 0), .075, .045, .06, abw(wahl([0xb9772f, 0xa56a2b, 0xc88a3e, 0x8f5a28]), .08), 0, rnd(-.3, .3), 0); };
        const broetchen = Kc2 => fuelle(Kc2, .56, .36, .042, [0xc08a45, 0xb67a38, 0xcf9a52], [1.3, .85, 1], 2);
        const brezel = Kc2 => fuelle(Kc2, .56, .36, .045, [0xa0642f, 0x8f5726], [1.2, .6, 1.2], 2);
        zwei([laib, broetchen, laib, broetchen], [broetchen, laib, brezel, laib]); korb(B, 1.2, .87, .55, .17, .4);
        for (let k = 0; k < 8; k++) B.cyl(M.holz, abw(0xc28a42, .08), .028, .03, .72, 6, 1.2 + rnd(-.1, .1), 1.2 + rnd(-.06, .06), .55 + rnd(-.1, .1), rnd(-.18, .18), 0, rnd(-.25, .25));
        for (const y of [.55, 1.0]) B.box(M.holz, 0x8a6d4a, 2.4, .03, .4, 0, y, -.85); for (const x of [-1.2, 1.2]) B.box(M.holz, 0x8a6d4a, .04, 1.1, .4, x, .55, -.85);
        for (let i = 0; i < 3; i++) korb(B, -.8 + i * .8, .565, -.85, .24, .15); for (let i = 0; i < 3; i++) for (let j = 0; j < 5; j++) B.inst(-.8 + i * .8 + rnd(-.1, .1), .75, -.85 + rnd(-.1, .1), .075, .045, .06, abw(0xb9772f, .1), 0, rnd(0, TAU), 0);
        bigSchild = 10; kleine = [[10, .3]]; break; }
      case 'wurst': {
        B.box(M.metall, 0x4f5555, .95, .3, .55, -.7, 1.02, .5); B.box(M.metall, 0x2d3130, .9, .015, .5, -.7, 1.18, .5); for (let i = 0; i < 12; i++) B.cyl(M.metall, 0x30343a, .004, .004, .5, 3, -1.12 + i * .075, 1.195, .5, PI / 2);
        for (let i = 0; i < 9; i++) B.cyl(M.holz, abw(wahl([0xa4552e, 0x9b4a2a, 0xb2693a]), .08), .02, .02, .2, 6, -1.05 + i * .11, 1.215, .45 + (i % 3) * .08, PI / 2, rnd(-.3, .3));
        B.cyl(M.metall, 0x969a9a, .05, .36, .24, 10, -.7, 1.62, .5); B.cyl(M.metall, 0x969a9a, .055, .055, .75, 8, -.7, 2.1, .5);
        B.box(M.holz, 0x7b6240, .5, .02, .4, .35, .88, .55); korb(B, .35, .87, .55, .18, .14, 0xb88a50); for (let i = 0; i < 12; i++) B.inst(.35 + rnd(-.12, .12), 1.0, .55 + rnd(-.12, .12), .07, .04, .045, abw(0xd6a45e, .08), 0, rnd(0, TAU), 0);
        B.cyl(M.holz, 0xd2a52e, .025, .025, .12, 6, 1.0, .93, .8); B.cyl(M.holz, 0xb8352a, .025, .025, .12, 6, 1.08, .93, .8);
        B.cyl(M.metall, 0x969a9a, .014, .014, 2.7, 6, 0, 1.85, -.7, 0, 0, PI / 2); for (let i = 0; i < 9; i++) { const x = -1.2 + i * .3; for (const s of [-1, 1]) B.cyl(M.holz, abw(wahl([0xa2452b, 0x93402a, 0xb35c33]), .08), .024, .024, .26, 6, x + s * .03, 1.68, -.7 + rnd(-.02, .02), rnd(-.05, .05), 0, 0); }
        for (const x of [-1.3, 1.3]) B.cyl(M.metall, 0x969a9a, .02, .02, 1.9, 6, x, .95, -.7);
        waageX = 1.35; bigSchild = 11; kleine = []; break; }
      case 'wein': {
        const wk = (x, zf, n) => { const Kw = kiste(B, x, .87, zf, 0, .56, .36, .2, wahl(KISTEN)); for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) if (n > j * 4 + i) Kw.geo(M.glanz, abw(wahl([0x2d3d2c, 0x33432f, 0x2a3a30, 0x4a3b24]), .12), dreh([[0, 0], [.037, 0], [.037, .2], [.014, .28], [.014, .34], [0, .34]], 6), -.2 + i * .13, .02, -.07 - j * .105); };
        for (const x of [-.9, -.3, .3, .9]) wk(x, 1.0, 8);
        for (const x of [-1.2, 1.2]) { B.geo(M.holz, abw(0x7a5430, .06), dreh([[0, 0], [.26, 0], [.3, .15], [.33, .42], [.3, .7], [.26, .85], [0, .85]], 14), x, 0, -.5); for (const y of [.12, .7]) B.cyl(M.metall, 0x4d5252, .3 + .002, .3 + .002, .03, 14, x, y, -.5); B.cyl(M.holz, 0xa88c62, .31, .31, .03, 14, x, .86, -.5); }
        for (let i = 0; i < 6; i++) B.inst(-.9 + i * .36, .9, .25 + rnd(-.05, .05), .03, .045, .03, 0xdfe6e4); B.box(M.holz, 0x8a6d4a, 2.4, .03, .34, 0, .55, -.9); B.box(M.holz, 0x8a6d4a, 2.4, .03, .34, 0, 1.05, -.9);
        for (const y of [.57, 1.07]) for (let i = 0; i < 10; i++) flasche(B, -.95 + i * .21, y, -.9 + rnd(-.04, .04), wahl([0x2d3d2c, 0x7c8a4a, 0x33432f]));
        bigSchild = 12; kleine = [[12, -.3]]; break; }
      case 'kraeuter': {
        const paket = Kc2 => { for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { const x = -.2 + i * .13, z = -.1 - j * .15; Kc2.box(M.holz, abw(0xcdb893, .06), .1, .13, .05, x, .09, z, 0, rnd(-.15, .15), 0); Kc2.box(M.holz, 0x6b8f3f, .1, .02, .052, x, .12, z); for (let k = 0; k < 3; k++) Kc2.bl(x + rnd(-.03, .03), .2 + k * .01, z + rnd(-.02, .02), .045, .05, .03, abw(wahl([0x5d8a3c, 0x7aa346, 0x4a7a38]), .12), 0, rnd(0, TAU), 0); } };
        const buendel = Kc2 => { for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) for (let k = 0; k < 4; k++) Kc2.bl(-.2 + i * .13 + rnd(-.03, .03), .06 + k * .02, -.1 - j * .15 + rnd(-.03, .03), .07, .035, .055, abw(wahl([0x5d8a3c, 0x7aa346, 0x4a7a38, 0x86a84a, 0x3f6e34]), .1), 0, rnd(0, TAU), rnd(-.2, .2)); };
        zwei([paket, buendel, paket, buendel], [buendel, paket, buendel, paket]);
        for (let i = 0; i < 4; i++) { const x = -.45 + i * .6; eimer(B, x, 0, 1.4, 0x84908f); for (let k = 0; k < 9; k++) { const a = rnd(0, TAU), rr = rnd(0, .1); B.bl(x + Math.cos(a) * rr, .38 + rnd(0, .08), 1.4 + Math.sin(a) * rr, .08, .05, .07, abw(wahl([0x5d8a3c, 0x7aa346, 0x4a7a38, 0x86a84a]), .1), 0, a, rnd(-.3, .3)); } }
        bigSchild = 13; kleine = [[13, .3]]; break; }
      case 'blumen': {
        B.box(M.holz, 0x8a6d4a, 3.0, .2, .5, 0, .97, .2);
        for (let i = 0; i < 4; i++) strauss(B, -1.05 + i * .7, 1.07, .2, .62 + rnd(0, .08), .2);
        for (let i = 0; i < 5; i++) strauss(B, -1.1 + i * .55, .87, .76 + (i % 2) * .06, .46 + rnd(0, .06), .17); vase(B, 1.35, 1.07, .2);
        for (let i = 0; i < 3; i++) B.bl(1.35 + rnd(-.05, .05), 1.07 + .5 + i * .03, .2 + rnd(-.05, .05), .05, .035, .05, abw(wahl(BLUETEN), .08));
        for (let i = 0; i < 6; i++) strauss(B, -1.25 + i * .5 + (i % 2) * .04, 0, 1.4 + (i % 2) * .06, .5, .18);
        schild(B, 0, 0, 1.76, 1.18, .72, 0); for (const sx of [-.3, .3]) B.cyl(M.metall, 0x4d5252, .005, .005, .33, 4, sx, 2.05, 1.16); // Hängeschild an der Vorderschiene, die Eimer verdecken sonst den Boden
        waageX = 99; bigSchild = -1; kleine = [[1, -.3]]; break; }
      case 'apfelwein': {
        nachRiser(); for (let i = 0; i < 5; i++) bembel(B, -1.2 + i * .62, .87, .78 + (i % 2) * .12, .9 + rnd(0, .25));
        for (let i = 0; i < 4; i++) bembel(B, -.9 + i * .6, 1.04, .35, 1.1);
        for (let i = 0; i < 6; i++) B.geo(M.glanz, abw(0xdfe8e0, .05), new T.CylinderGeometry(.04, .032, .1, 8, 1, true), 1.2 + (i % 3) * .1, 1.09, .55 - ((i / 3) | 0) * .1);
        const wk = (x, zf) => { const Kw = kiste(B, x, 0, zf, 0, .56, .36, .2, wahl(KISTEN)); for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) Kw.geo(M.glanz, abw(0x6a4a2a, .15), dreh([[0, 0], [.035, 0], [.035, .17], [.012, .26], [.012, .3], [0, .3]], 6), -.2 + i * .13, .02, -.07 - j * .105); };
        wk(-.4, 1.55); wk(.25, 1.55); B.geo(M.holz, abw(0x7a5430, .06), dreh([[0, 0], [.26, 0], [.3, .15], [.33, .42], [.3, .7], [.26, .85], [0, .85]], 14), 1.25, 0, -.5); B.cyl(M.metall, 0x4d5252, .31, .31, .03, 14, 1.25, .12, -.5);
        stapel(B, -.1, -.95, 2, .08); waageX = 99; bigSchild = 14; kleine = [[14, .3]]; break; }
    }
    if (waageX < 50) waage(B, waageX, .78);
    if (bigSchild >= 0) schild(B, bigSchild, -1.05, .17, 1.17, .62, -.2); for (const [zelle, x] of kleine) schild(B, zelle, x, .94, 1.04, .24, -.3);
    // Sperre: Standfläche samt Tisch
    const ecken = [[-1.6, -1.2], [1.6, -1.2], [1.6, 1.15], [-1.6, 1.15]].map(([x, z]) => zuWelt(fm, x, z)); sperrStand.push(...ecken.map((p, i) => [p[0], p[1], ecken[(i + 1) % 4][0], ecken[(i + 1) % 4][1], 1.1]));
  };
  // --- Abschluss: Sammler-Meshes (Café zuerst gesammelt, darum Zeichenbereich), Kleinteile, Sperren ---
  let teile = [], kleinMesh = null, blMesh = null, zust = ''; const orig = [], nullM = new T.Matrix4().makeScale(0, 0, 0);
  const instMesh = (geo, L) => { if (!L.length) return null; const m = new T.InstancedMesh(geo, M.klein, L.length); m.castShadow = true; m.receiveShadow = true;
    L.forEach(([mat, c], i) => { m.setMatrixAt(i, mat); m.setColorAt(i, new T.Color(c)); }); m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; m.computeBoundingSphere(); group.add(m); return m; }; // Kugel über alle Teile, bevor ein Ausblenden sie auf Nullmatrizen legt
  const abschluss = () => {
    // Texturen erst hier: vorher hängt nichts an der Gruppe, ein vorzeitiger Abbau fände sie nicht
    M.stoff.map = X.canvasTex(1024, 1024, zeichneAtlas, 1, 1); M.stoff.map.wrapT = T.ClampToEdgeWrapping;
    M.glow.map = X.canvasTex(64, 64, (c, w, h) => { const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.35, 'rgba(255,255,255,.32)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h); });
    K.sperre(sperrStand); K.sperre(sperrSegs); S.fertig(group);
    teile = group.children.map(m => ({ m, nc: nCafe.get(m.material) || 0, n: m.geometry.attributes.position.count }));
    for (const t of teile) if (t.m.material === M.licht) t.m.castShadow = false;
    kleinMesh = instMesh(kug, INS); blMesh = instMesh(blat, BLT); INS.forEach(([m]) => orig.push(m)); zust = '';
  };
  const anwenden = (markt, cafe, nacht) => {
    for (const t of teile) { if (t.m.material === M.licht || t.m.material === M.glow) { t.m.visible = cafe && (t.m.material === M.licht || nacht); continue; }
      const von = cafe ? 0 : t.nc, bis = markt ? t.n : t.nc; t.m.geometry.setDrawRange(von, Math.max(0, bis - von)); t.m.visible = bis > von; }
    if (kleinMesh) { for (let i = 0; i < INS.length; i++) kleinMesh.setMatrixAt(i, (i < nKleinCafe ? cafe : markt) ? orig[i] : nullM); kleinMesh.instanceMatrix.needsUpdate = true; kleinMesh.visible = markt || cafe; }
    if (blMesh) blMesh.visible = markt;
    M.licht.color.setScalar(nacht ? 1 : .6);
  };
  // Aufbau in Schritten (je Bild einer: Café, jeder Stand, Abschluss), damit es nicht ruckelt
  const schritte = [cafeBauen, ...orte.map(a => () => standBauen(a)), abschluss];
  const update = (dt, st) => {
    if (schritte.length) { schritte.shift()(); return; }
    const nass = Math.min(1, st.nass || 0); M.stoff.color.setScalar(1 - .2 * nass); M.holz.color.setScalar(1 - .12 * nass); M.glanz.roughness = .3 - .12 * nass;
    const h = Number.isFinite(st.stunde) ? st.stunde : 12, markt = h >= 7 && h < 18, cafe = h >= 7 && h < 23, nacht = (!!st.nacht || h >= 18.5) && cafe, z = `${+markt}${+cafe}${+nacht}`;
    if (z !== zust) { zust = z; anwenden(markt, cafe, nacht); }
  };
  return { group, update };
}
