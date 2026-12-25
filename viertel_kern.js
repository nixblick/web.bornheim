import { disposeHierarchy } from './dispose.js';
// Vorzeigeviertel (André 14.12.2026: „das Uhrtürmchen und anderes richtig gut aussieht“): der Platz am Uhrtürmchen in
// Bornheim Mitte, 75 m im Umkreis, ab „Hoch“. Dieses Modul sucht die Hausfronten am Platz, sammelt Geometrie nach
// Material (wenige Draw-Calls) und baut die vier Teile nacheinander auf, je Bild höchstens einen. Beim Weggehen und
// beim Wechsel der Grafikstufe wird alles abgebaut. Die Teile liegen als Verkleidung VOR den Häusern aus game.js.

export const MITTE = { x: -196, z: 427 }, RADIUS = 75;
const NAH = 260, WEG = 340;

/** Fester Zufall: gleicher Platz nach jedem Neuaufbau. */
export function zufall(seed) { let s = (Math.abs(Math.round(seed)) % 2147483646) + 1; return () => (s = s * 16807 % 2147483647) / 2147483647; }

/** Häuser, Straßen und Läden der Kacheln um den Platz. X.CITY ist nur während des Kachelbaus gefüllt, danach leer. */
export function kartendaten(X, m = MITTE) {
  const D = { buildings: [], roads: [], pois: [], trees: [] };
  for (const [, t] of X.TILES) if (t.built && t.data && Math.abs((t.tx + 0.5) * 500 - m.x) < 400 && Math.abs((t.tz + 0.5) * 500 - m.z) < 400) for (const k in D) D[k].push(...(t.data[k] || []));
  return D;
}

/** Hausfronten am Platz: Kanten mit freiem Vorfeld. u läuft von außen gesehen nach rechts, n zeigt nach außen. */
export function hausfronten(X, mitte = MITTE, R = RADIUS) {
  const { TH, solidAt } = X, CITY = kartendaten(X, mitte), out = [];
  const flaeche = p => { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return a / 2; };
  for (const b of CITY.buildings) {
    if (!b || !b.p || b.lm || b.mh >= 2.2 || b.h < 6 || b.base === undefined) continue;
    const sgn = flaeche(b.p) > 0 ? 1 : -1;
    b.p.forEach((P, i) => { let a = P, c = b.p[(i + 1) % b.p.length]; const l = Math.hypot(c[0] - a[0], c[1] - a[1]); if (l < 2.5) return;
      const nx = (c[1] - a[1]) / l * sgn, nz = -(c[0] - a[0]) / l * sgn, ux = nz, uz = -nx;
      if ((c[0] - a[0]) * ux + (c[1] - a[1]) * uz < 0) [a, c] = [c, a];
      const mx = (a[0] + c[0]) / 2, mz = (a[1] + c[1]) / 2, d = Math.hypot(mx - mitte.x, mz - mitte.z); if (d > R) return;
      let frei = 0; for (const t of [0.2, 0.5, 0.8]) for (const o of [1.5, 4, 7]) if (solidAt(a[0] + ux * l * t + nx * o, a[1] + uz * l * t + nz * o) < 0) frei++;
      if (frei < 8) return;
      // Straßenseite: freie Sicht von der Wand zu einer Straße, die vor der Front liegt (Höfe und Rückseiten fallen weg)
      let strasse = false; for (const r of CITY.roads) { for (let j = 0; j < r.p.length - 1 && !strasse; j++) { const [x0, z0] = r.p[j], [x1, z1] = r.p[j + 1], dx = x1 - x0, dz = z1 - z0, t = Math.max(0, Math.min(1, ((mx - x0) * dx + (mz - z0) * dz) / (dx * dx + dz * dz || 1))), px = x0 + dx * t - mx, pz = z0 + dz * t - mz, e = Math.hypot(px, pz);
        if (e > 17 || (px * nx + pz * nz) < e * 0.5) continue; strasse = true; for (let q = 0.6; q < e; q += 0.8) if (solidAt(mx + px / e * q, mz + pz / e * q) >= 0) { strasse = false; break; } } if (strasse) break; }
      if (!strasse) return;
      out.push({ ax: a[0], az: a[1], bx: c[0], bz: c[1], ux, uz, nx, nz, l, d, base: b.base, boden: Math.min(TH(a[0], a[1]), TH(c[0], c[1])), top: b.base + b.h, h: b.h, haus: b, seed: Math.abs(Math.round(b.p[0][0] * 31 + b.p[0][1] * 17)), laeden: [] }); });
  }
  // Läden aus OSM an die nächste Front (Art, keine Markennamen: das Schild bekommt eine allgemeine Bezeichnung)
  for (const p of CITY.pois || []) { let best = null; for (const f of out) { const s = (p.x - f.ax) * f.ux + (p.z - f.az) * f.uz, q = Math.max(0, Math.min(f.l, s)), e = Math.hypot(p.x - f.ax - f.ux * q, p.z - f.az - f.uz * q); if (e < 9 && (!best || e < best.e)) best = { f, s: q, e }; } if (best) best.f.laeden.push({ s: best.s, k: p.k || '' }); }
  return out.sort((a, b) => a.d - b.d);
}

/** Sammelt Geometrien je Material, Farbe steckt in den Eckpunkten: ein Draw-Call je Material. */
export function sammler(THREE) {
  const G = new Map(), c = new THREE.Color();
  /** geo: BufferGeometry (wird verbraucht), farbe: Hex */
  const add = (mat, geo, farbe = 0xffffff) => { const g = geo.index ? geo.toNonIndexed() : geo; if (g !== geo) geo.dispose(); c.setHex(farbe); if (!g.attributes.normal) g.computeVertexNormals(); if (!G.has(mat)) G.set(mat, []); G.get(mat).push([g, c.r, c.g, c.b]); };
  const fertig = (gruppe, { schatten = true } = {}) => { for (const [mat, L] of G) { let n = 0; for (const [g] of L) n += g.attributes.position.count;
    const P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2), C = new Float32Array(n * 3); let o = 0;
    for (const [g, r, gr, b] of L) { const k = g.attributes.position.count; P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3); if (g.attributes.uv) U.set(g.attributes.uv.array, o * 2); for (let i = 0; i < k; i++) { C[(o + i) * 3] = r; C[(o + i) * 3 + 1] = gr; C[(o + i) * 3 + 2] = b; } o += k; g.dispose(); }
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.BufferAttribute(P, 3)); q.setAttribute('normal', new THREE.BufferAttribute(N, 3)); q.setAttribute('uv', new THREE.BufferAttribute(U, 2)); q.setAttribute('color', new THREE.BufferAttribute(C, 3));
    const m = new THREE.Mesh(q, mat); m.castShadow = schatten && !mat.transparent; m.receiveShadow = true; gruppe.add(m); } G.clear(); };
  return { add, fertig };
}

/** Werkzeugkasten für die Bauteile: Fronten, Kartendaten, Sammler, Setzen an einer Front, Sperren (Lösefunktionen landen in frei). */
export function kontext(X, mitte, fronten, frei) {
  const { THREE, opts } = X;
  const K = { THREE, X, mitte, ultra: opts.quality === 'ultra', fronten, karte: kartendaten(X, mitte), zufall, sammler: () => sammler(THREE),
    /** Quader an einer Hausfront: Breite w (entlang), Höhe h, Tiefe d; Mitte bei s Metern ab a, y absolut, Abstand o vor der Wand. */
    quader(f, w, h, d, s, y, o) { return K.setze(new THREE.BoxGeometry(w, h, d), f, s, y, o); },
    /** Geometrie aus dem Frontrahmen (x nach rechts, y hoch, z nach außen) in die Welt setzen. */
    setze(g, f, s, y, o) { const m = new THREE.Matrix4().set(f.ux, 0, f.nx, f.ax + f.ux * s + f.nx * o, 0, 1, 0, y, f.uz, 0, f.nz, f.az + f.uz * s + f.nz * o, 0, 0, 0, 1); g.applyMatrix4(m); return g; },
    /** Hindernisse für Figuren und Autos: Strecken [ax, az, bx, bz, höhe]; gibt die Funktion zum vorzeitigen Entfernen zurück */
    sperre(segs) { if (!X.sperre) return () => {}; const f = X.sperre(segs); frei.push(f); return () => { const i = frei.indexOf(f); if (i >= 0) { frei.splice(i, 1); f(); } }; },
    /** Abgestelltes Rad, das man nehmen kann (kulissenrad.js): { x, y, z, h, weg() } */
    rad(r) { if (X.radDazu) frei.push(X.radDazu(r)); } };
  return K;
}

/** @param {import('./types').Ctx} X @param {[string, (K: any) => any][]} TEILE */
export function starteViertel(X, TEILE) {
  const { THREE, scene, player, opts, world, weather } = X;
  let K = null, teile = [], naechster = 0, stufe = '', warte = 0, frei = []; const zeiten = {};
  const bereit = () => { let n = 0; for (const b of kartendaten(X).buildings) if (b && b.p && b.base !== undefined && Math.hypot(b.p[0][0] - MITTE.x, b.p[0][1] - MITTE.z) < 60) n++; return n > 15; };
  function start() { stufe = opts.quality; naechster = 0; teile = []; K = kontext(X, MITTE, hausfronten(X), frei); }
  function drop() { for (const t of teile) { scene.remove(t.group); disposeHierarchy(t.group); } for (const f of frei) f(); frei = []; teile = []; K = null; naechster = 0; }
  function update(dt) {
    const d = Math.hypot(player.pos.x - MITTE.x, player.pos.z - MITTE.z), an = (opts.quality === 'hoch' || opts.quality === 'ultra') && !opts.potato && opts.viertel !== false;
    if (K && (d > WEG || !an || stufe !== opts.quality)) drop();
    if (!K) { warte -= dt; if (warte > 0 || !an || d > NAH) return; warte = 0.5; if (!bereit()) return; start(); return; }
    if (naechster < TEILE.length) { const [name, bau] = TEILE[naechster++], t0 = performance.now(); try { const t = bau(K); zeiten[name] = +(performance.now() - t0).toFixed(1); t.group.name = 'viertel_' + name; scene.add(t.group); teile.push(t); } catch (e) { console.warn('Viertel: ' + name, e); } }
    const st = { nacht: world.night ? 1 : 0, nass: weather.wet || 0, stunde: world.hour };
    for (const t of teile) if (t.update) t.update(dt, st);
  }
  return { update, /** Bauzeit je Teil in ms (für Proben, #315) */ zeiten, /** für Proben: warum (nicht) gebaut wird */ get lage() { return { stufe: opts.quality, potato: !!opts.potato, bereit: bereit(), haeuser: kartendaten(X).buildings.length, begonnen: !!K, teil: naechster, fronten: K ? K.fronten.length : 0 }; }, get fertig() { return !!K && naechster >= TEILE.length; }, get teile() { return teile.map(t => t.group.name); } };
}
