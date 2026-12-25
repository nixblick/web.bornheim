// Vorzeigeviertel, Teil platz (André 14.12.2026): Boden und Ausstattung am Uhrtürmchen. Ein durchgehender Belag (Segmentbogen-
// Kleinpflaster, Granit-Gehbahn mit Rinne entlang der Berger Straße, Kreisornament um den Turm, heller Bordstein) liegt 6 cm über
// dem Gelände und deckt die Flicken aus game.js ab. Dazu Bänke, Kübel, Poller, Litfaßsäulen, Körbe, Baumroste, Räder und Tauben.
// Bei Nässe wird der Belag dunkler und spiegelt: eine Würfelaufnahme des Platzes dient dann als envMap, box-projiziert auf eine Box um den Platz.
// Nachts legen sich warme, weiche Lichtflecken unter Laternen, vor Ladenfronten, um den Turm und in die Automaten (ein Draw-Call).
// Neun Draw-Calls: Pflaster, Gehbahn samt Bordstein, Kreis, Eisen, Holz, Stein, Laub (Blatt- und Blütenkarten), Plakate, Licht.

const PI = Math.PI, TAU = PI * 2, TURM = [-196, 427], R_BELAG = 60, BRUNNEN = [-180, 411], STEIN = 0.06;
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const hash = (a, b, c = 0) => { let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** Weiches Wertrauschen; per > 0 macht es kachelbar. */
const vn = (x, z, s, per = 0) => { const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz), w = n => per ? ((n % per) + per) % per : n;
  const a = hash(w(ix), w(iz), s), b = hash(w(ix + 1), w(iz), s), c = hash(w(ix), w(iz + 1), s), d = hash(w(ix + 1), w(iz + 1), s); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };
const dSeg = (px, pz, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(px - ax - dx * t, pz - az - dz * t); };
const imPoly = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };

// ---------------------------------------------------------------------------------------------------------------------
// Texturen: je Pixel einmal gerechnet, daraus Farbe (sRGB) und Struktur (R Höhe für bumpMap, G Rauheit für roughnessMap)
// ---------------------------------------------------------------------------------------------------------------------
/** @param {number} w @param {number} h @param {(x: number, y: number, o: number[]) => void} f */
function backe(w, h, f) {
  const C = new Uint8ClampedArray(w * h * 4), S = new Uint8ClampedArray(w * h * 4), o = [0, 0, 0, 0, 0];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { f(x, y, o); const i = (y * w + x) * 4; C[i] = o[0]; C[i + 1] = o[1]; C[i + 2] = o[2]; C[i + 3] = 255; S[i] = o[3]; S[i + 1] = o[4]; S[i + 3] = 255; }
  return { C, S };
}
/** Ein Stein: Farbe c mit Streuung, Fuge je nach Randabstand d (Meter), Höhe mit Wölbung und Kippung, Rauheit. */
function stein(o, px, py, c, h1, h2, d, tx, fuge, w0 = 0.0035, w1 = 0.0095, glatt = 0.6) {
  const k = 0.93 + 0.14 * h1, n = 0.95 + 0.1 * hash(px, py, 5), t = 1 - sm(w0, w1, d), sh = 0.9 + 0.1 * sm(w0 + 0.0005, w1 + 0.02, d), jn = 0.8 + 0.3 * hash(px >> 2, py >> 2, 9);
  o[0] = mix(c[0] * k * sh * n, fuge[0] * jn, t); o[1] = mix(c[1] * k * sh * n, fuge[1] * jn, t); o[2] = mix(c[2] * k * sh * n, fuge[2] * jn, t);
  o[3] = 255 * Math.max(0, Math.min(1, 0.18 + 0.82 * sm(w0 - 0.001, w1 + 0.015, d) + tx * 0.2 + (hash(px, py, 3) - 0.5) * 0.03));
  o[4] = 255 * mix(glatt + 0.22 * h2 + 0.12 * (1 - sm(0.005, 0.03, d)), 0.97, t);
}
const FUGE = [84, 79, 71];
const PAL = [[122, 116, 108], [131, 125, 116], [106, 102, 97], [141, 135, 124], [112, 108, 105], [98, 96, 93], [135, 120, 105], [149, 143, 132]];

/** Kleinpflaster in Segmentbögen: Bögen von 1,2 m Breite, je Bogen sechs Steinreihen, jede zweite Bogenreihe um eine halbe Breite versetzt; Kachel 4,8 m. */
function backePflaster(N) {
  const TILE = 4.8, A = 1.2, PG = 0.6, H = 0.1, WS = 0.1, RB = 1.6; let bi = 0, bu = 0;
  const fb = u => RB - Math.sqrt(RB * RB - u * u);
  const bogen = (x, g) => { const q = (x - ((g & 1) ? A / 2 : 0)) / A, i = Math.floor(q); bi = i; bu = (q - i) * A - A / 2; };
  return backe(N, N, (px, py, o) => {
    const x = (px + 0.5) / N * TILE, y = (py + 0.5) / N * TILE; let g = Math.floor(y / PG), s; bogen(x, g); s = y - fb(bu) - g * PG;
    if (s < 0) { g--; bogen(x, g); s = y - fb(bu) - g * PG; }
    const u = bu, i = bi, j = Math.floor(s / H), sl = s - j * H, cc = (u + A / 2 + (j & 1) * WS / 2) / WS, c = Math.floor(cc), fr = cc - c;
    bogen(x, g + 1); const sn = y - fb(bu) - (g + 1) * PG; // Naht zum Bogen darunter
    const id = (((g % 8) + 8) % 8) * 4 + (((i % 4) + 4) % 4), q = j * 16 + c, d = Math.min(fr * WS, (1 - fr) * WS, sl, H - sl, -sn);
    const h1 = hash(id, q, 11), h2 = hash(id, q, 12), h3 = hash(id, q, 13), h4 = hash(id, q, 14);
    stein(o, px, py, PAL[Math.floor(h1 * PAL.length)], h2, h3, d, (fr - 0.5) * (h3 - 0.5) + (sl / H - 0.5) * (h4 - 0.5), FUGE);
  });
}

/** Gehbahn: 4,4 m breit (0,4 m Rinne aus dunklen Steinen, 6 Spalten Granitplatten à 0,6 m, 0,4 m Rinne), 8,8 m lang (22 Reihen à 0,4 m); Platten im Halbverband. */
function backeGehbahn(W, H) {
  const BR = 4.4, LA = 8.8, RW = 0.4, DUNKEL = [[58, 57, 57], [66, 63, 62], [50, 50, 52], [74, 70, 66]];
  return backe(W, H, (px, py, o) => {
    const x = (px + 0.5) / W * BR, y = (py + 0.5) / H * LA;
    if (x < RW || x > BR - RW) { // Rinne: zwei Reihen à 0,2 m, Steine 0,24 m lang, leicht eingesenkt
      const w = x < RW ? 0 : 2, xx = x < RW ? x : x - (BR - RW), row = Math.min(1, Math.floor(xx / 0.2)), ly = y + (row + w) * 0.12, k = Math.floor(ly / 0.24), fl = ly / 0.24 - k;
      const d = Math.min(xx - row * 0.2, (row + 1) * 0.2 - xx, fl * 0.24, (1 - fl) * 0.24), h1 = hash(row + w, ((k % 37) + 37) % 37, 3), h2 = hash(row + w, ((k % 37) + 37) % 37, 4);
      stein(o, px, py, DUNKEL[Math.floor(h1 * 4)], h2, h1, d, h2 - 0.5, [70, 66, 60], 0.0035, 0.0095, 0.5); o[3] *= 1 - 0.3 * (1 - Math.abs(xx - 0.2) / 0.2);
    } else { // Platten
      const xs = x - RW, col = Math.floor(xs / 0.6), fx = xs / 0.6 - col, ys = y + (col & 1) * 0.2, row = Math.floor(ys / 0.4), fy = ys / 0.4 - row;
      const d = Math.min(fx * 0.6, (1 - fx) * 0.6, fy * 0.4, (1 - fy) * 0.4), id = col * 23 + (((row % 22) + 22) % 22), h1 = hash(id, 21, 1), h2 = hash(id, 22, 2), h3 = hash(id, 23, 3);
      const g0 = 160 + 18 * (h1 - 0.5) + 16 * (vn(x * 3.2, y * 3.2, 5, 14) - 0.5) + (h3 < 0.12 ? -16 : h3 > 0.9 ? 12 : 0), ns = hash(px, py, 2), fl = ns > 0.94 ? -26 : ns < 0.04 ? 18 : 0, wa = 7 * (h2 - 0.5);
      const c = [g0 + 4 + wa + fl, g0 + fl, g0 - 4 - wa + fl];
      stein(o, px, py, c, 0.5, h2, d, (h1 - 0.5) * 0.4, [96, 91, 84], 0.004, 0.011, 0.5);
      const cx = Math.floor(x / 0.5), cy = Math.floor(y / 0.5); if (hash(cx, cy, 7) < 0.06) { const dd = Math.hypot(x - (cx + hash(cx, cy, 8)) * 0.5, y - (cy + hash(cx, cy, 9)) * 0.5); if (dd < 0.014) { o[0] *= 0.45; o[1] *= 0.45; o[2] *= 0.47; } } // Kaugummi
    }
  });
}

/** Kreisornament um den Turm, 7,2 m Kantenlänge: Strahlenrosette mit 16 Sektoren in zwei Grautönen, helle Ringe, dunkler Rand. */
function backeKreis(N) {
  const SZ = 7.2, RG = 0.105, LICHT = [168, 163, 154], WARM = [122, 115, 106], KALT = [84, 84, 88], DUNK = [62, 60, 60];
  return backe(N, N, (px, py, o) => {
    const X = (px + 0.5) / N * SZ - SZ / 2, Z = (py + 0.5) / N * SZ - SZ / 2, r = Math.hypot(X, Z), th = Math.atan2(Z, X) / TAU + 0.5, k = Math.floor(r / RG);
    const nth = Math.max(5, Math.round(TAU * (k + 0.5) * RG / 0.105)), a = th * nth + ((k & 1) ? 0.5 : 0), jj = Math.floor(a), fa = a - jj, rr = r / RG - k;
    const d = Math.min(Math.min(rr, 1 - rr) * RG, Math.min(fa, 1 - fa) * TAU * r / nth), id = ((jj % nth) + nth) % nth, h1 = hash(k, id, 31), h2 = hash(k, id, 32); let c;
    if (r >= 3.3) c = DUNK; else if (r >= 3.15) c = LICHT;
    else if (r >= 2.55) { const sec = Math.floor(th * 16), fs = th * 16 - sec, dang = Math.min(fs, 1 - fs) / 16 * TAU * r; c = dang < 0.03 ? LICHT : (sec & 1) ? KALT : WARM; }
    else if (r >= 2.42) c = LICHT; else { const q = Math.floor(r / 0.21); c = (q % 4 === 3) ? LICHT : (q & 1) ? KALT : WARM; }
    stein(o, px, py, c, h1, h2, d, h2 - 0.5, FUGE);
  });
}

/** Großräumige Schwankung (R Ton, G Pfützenmaske, B Schmutz), kachelbar, 256 px für 96 m. */
function backeVar(N) {
  const D = new Uint8ClampedArray(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / N, v = y / N, i = (y * N + x) * 4;
    D[i] = 255 * (0.5 * vn(u * 6, v * 6, 1, 6) + 0.3 * vn(u * 13, v * 13, 2, 13) + 0.2 * vn(u * 29, v * 29, 3, 29));
    D[i + 1] = 255 * (0.6 * vn(u * 5, v * 5, 4, 5) + 0.4 * vn(u * 11, v * 11, 5, 11));
    D[i + 2] = 255 * (0.6 * vn(u * 17, v * 17, 6, 17) + 0.4 * vn(u * 41, v * 41, 7, 41)); D[i + 3] = 255; }
  return D;
}

// ---------------------------------------------------------------------------------------------------------------------
// ---------------------------------------------------------------------------------------------------------------------
// Plakate für die Litfaßsäulen (erfundene Veranstaltungen) und Holzmaserung
// ---------------------------------------------------------------------------------------------------------------------
/** Ein Plakat (typ 0 Straßenfest, 1 Wochenmarkt, 2 Konzert im Hof; fassung 0/1 = Farbvariante) an Stelle x, y mit Größe w x h. */
function malPlakat(c, x, y, w, h, typ, fassung, zf) {
  const PAL = [[['#f1cb62', '#9d2a22', '#2c5a86'], ['#cfe0ea', '#b3302a', '#d99a2b']], [['#e6efd2', '#2f6a3b', '#c4572b'], ['#f0d9a8', '#3a6a2f', '#b3392f']], [['#202c47', '#f3e9d0', '#e8b84a'], ['#2d3a2f', '#f1e4c4', '#d9774a']]];
  const [bg, ti, ak] = PAL[typ][fassung]; c.save(); c.translate(x + w / 2, y + h / 2); c.rotate((zf() - 0.5) * 0.035); c.translate(-w / 2, -h / 2);
  c.shadowColor = 'rgba(0,0,0,0.35)'; c.shadowBlur = 6; c.fillStyle = bg; c.fillRect(0, 0, w, h); c.shadowBlur = 0; c.shadowColor = 'rgba(0,0,0,0)';
  c.textAlign = 'center'; const text = (t, px, py, font, f) => { c.font = font; c.fillStyle = f; c.fillText(t, px, py); };
  if (typ === 0) { // Straßenfest: Wimpelkette, Sonne, Programm
    c.strokeStyle = '#3a3a3a'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, 30); c.quadraticCurveTo(w / 2, 150, w, 30); c.stroke();
    const fc = ['#c8392e', '#2c5a86', '#f6f0df', '#4d8a4a', '#e5a93a']; for (let i = 0; i < 9; i++) { const t = (i + 0.5) / 9, px = t * w, py = 30 + 120 * t * (1 - t); c.fillStyle = fc[i % 5]; c.beginPath(); c.moveTo(px - 15, py); c.lineTo(px + 15, py); c.lineTo(px, py + 36); c.closePath(); c.fill(); }
    text('STRASSEN-', w / 2, 170, 'bold 56px sans-serif', ti); text('FEST', w / 2, 232, 'bold 66px sans-serif', ti);
    c.fillStyle = ak; c.beginPath(); c.arc(w / 2, 296, 34, 0, TAU); c.fill(); for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; c.strokeStyle = ak; c.lineWidth = 4; c.beginPath(); c.moveTo(w / 2 + Math.cos(a) * 42, 296 + Math.sin(a) * 42); c.lineTo(w / 2 + Math.cos(a) * 56, 296 + Math.sin(a) * 56); c.stroke(); }
    text('Samstag, 20. Juni', w / 2, 374, 'bold 24px sans-serif', '#2b2b2b'); text('ab 14 Uhr · Berger Straße', w / 2, 402, '19px sans-serif', '#2b2b2b'); text('Musik · Essen · Kinderprogramm', w / 2, 426, '17px sans-serif', '#2b2b2b');
  } else if (typ === 1) { // Wochenmarkt: Kisten mit Obst
    text('WOCHEN-', w / 2, 80, 'bold 58px sans-serif', ti); text('MARKT', w / 2, 142, 'bold 66px sans-serif', ti);
    c.fillStyle = ak; c.fillRect(30, 156, w - 60, 5);
    const fr = [['#c4382f', '#d85a3a', '#a82f2a'], ['#6aa04a', '#8cb95a', '#5a8c3e'], ['#e08a2c', '#d0701f', '#e8a33c']];
    for (let k = 0; k < 3; k++) { const bx = 22 + k * 94, by = 232 + (k & 1) * 16; c.fillStyle = '#9a7040'; c.fillRect(bx, by, 84, 46); c.fillStyle = '#7e5a32'; for (let q = 1; q < 3; q++) c.fillRect(bx, by + q * 15, 84, 3);
      for (let i = 0; i < 7; i++) { c.fillStyle = fr[k][i % 3]; c.beginPath(); c.arc(bx + 12 + (i % 4) * 20 + (i > 3 ? 10 : 0), by - 4 - (i > 3 ? 9 : 0), 11, 0, TAU); c.fill(); } }
    text('Mittwoch + Samstag', w / 2, 370, 'bold 24px sans-serif', '#2b2b2b'); text('8 bis 14 Uhr', w / 2, 398, 'bold 22px sans-serif', ti); text('frisch · regional · saisonal', w / 2, 426, '17px sans-serif', '#2b2b2b');
  } else { // Konzert im Hof: Scheinwerfer, Mond, Note
    c.fillStyle = 'rgba(255,240,200,0.16)'; c.beginPath(); c.moveTo(20, 0); c.lineTo(110, 0); c.lineTo(230, 330); c.lineTo(60, 330); c.closePath(); c.fill(); c.beginPath(); c.moveTo(w - 20, 0); c.lineTo(w - 110, 0); c.lineTo(w - 230, 330); c.lineTo(w - 60, 330); c.closePath(); c.fill();
    c.fillStyle = ak; c.beginPath(); c.arc(w - 66, 62, 26, 0, TAU); c.fill(); c.fillStyle = bg; c.beginPath(); c.arc(w - 56, 56, 23, 0, TAU); c.fill();
    text('KONZERT', w / 2, 128, 'bold 54px sans-serif', ti); text('im Hof', w / 2, 184, 'italic bold 52px serif', ak);
    c.fillStyle = 'rgba(0,0,0,0.45)'; c.beginPath(); c.ellipse(w / 2, 318, 100, 20, 0, 0, TAU); c.fill();
    c.fillStyle = ti; c.beginPath(); c.ellipse(w / 2 - 14, 270, 15, 11, -0.4, 0, TAU); c.fill(); c.fillRect(w / 2, 208, 5, 62); c.beginPath(); c.moveTo(w / 2 + 5, 208); c.quadraticCurveTo(w / 2 + 38, 222, w / 2 + 26, 250); c.lineTo(w / 2 + 5, 228); c.fill();
    text('Trio Abendrot', w / 2, 372, 'bold 25px sans-serif', ti); text('Freitag, 12. Juli · 20 Uhr', w / 2, 402, '19px sans-serif', ti); text('Eintritt frei', w / 2, 428, '18px sans-serif', ak);
  }
  c.fillStyle = 'rgba(232,222,184,0.55)'; c.save(); c.translate(w * 0.15, 6); c.rotate(-0.4); c.fillRect(-18, -5, 36, 11); c.restore(); c.save(); c.translate(w * 0.85, 6); c.rotate(0.4); c.fillRect(-18, -5, 36, 11); c.restore();
  c.restore();
}

export function bauePlatz(K) {
  const { THREE, X } = K, CITY = K.karte, group = new THREE.Group(), rnd = K.zufall(1412), surf = (x, z) => { const y = X.surfAt ? X.surfAt(x, z) : X.TH(x, z); return Number.isFinite(y) ? y : X.TH(x, z); };
  const layout = group.userData.layout = { baenke: [], kuebel: [], poller: [], saeulen: [], koerbe: [], roste: [], raeder: [], tauben: [] };
  const mitte = (x, z) => Math.hypot(x - TURM[0], z - TURM[1]);

  // ---- Straßen, Ring, Gehbahn-Linien aus den Kacheldaten ----
  const fahr = [], ringe = [], linien = [], segs = [];
  for (const r of CITY.roads || []) { if (!r.p || r.p.length < 2 || !r.p.some(q => mitte(q[0], q[1]) < 150)) continue;
    if (!r.ped) { if (r.w >= 4 && !r.k) fahr.push(r); } else if (r.p.length >= 4 && Math.hypot(r.p[0][0] - r.p[r.p.length - 1][0], r.p[0][1] - r.p[r.p.length - 1][1]) < 1) ringe.push(r.p); else if (r.w >= 4) linien.push(r.p); }
  for (const r of fahr) for (let i = 0; i < r.p.length - 1; i++) { const [ax, az] = r.p[i], [bx, bz] = r.p[i + 1]; if (dSeg(TURM[0], TURM[1], ax, az, bx, bz) < 100) segs.push([ax, az, bx, bz, r.w / 2 + 0.35]); }
  /** Abstand zum Fahrbahnrand des Belags (Mittellinie minus halbe Breite minus 0,35): negativ = auf der Straße */
  const rand = (x, z) => { let m = 1e9; for (const s of segs) { const d = dSeg(x, z, s[0], s[1], s[2], s[3]) - s[4]; if (d < m) m = d; } return m; };
  const dLinie = (x, z) => { let m = 1e9; for (const p of linien) for (let i = 0; i < p.length - 1; i++) m = Math.min(m, dSeg(x, z, p[i][0], p[i][1], p[i + 1][0], p[i + 1][1])); return m; };
  const imRing = (x, z) => ringe.some(p => imPoly(x, z, p));
  const fronten = (K.fronten || []).filter(f => f.d <= R_BELAG + 12);
  const vorFront = (x, z) => { for (const f of fronten) { const s = (x - f.ax) * f.ux + (z - f.az) * f.uz, dn = (x - f.ax) * f.nx + (z - f.az) * f.nz; if (s >= -2.5 && s <= f.l + 2.5 && dn > 0 && dn <= 12) return true; } return false; };
  /** Gehfläche: kein Haus, nicht auf der Fahrbahn, im Ring, nahe der Fußgängerlinie oder vor den Hausfronten, nicht im Brunnen */
  const innen = (x, z) => mitte(x, z) <= R_BELAG && Math.hypot(x - BRUNNEN[0], z - BRUNNEN[1]) > 2.25 && X.solidAt(x, z) < 0 && rand(x, z) >= 0 && (imRing(x, z) || dLinie(x, z) <= 7.5 || vorFront(x, z));
  /** Randabstand m der nächsten Fahrbahn, Höhe cv, auf der der Belag das Straßenband überdeckt, und Höhe yc der Mittellinie der nächsten Fahrbahn.
   *  game.js legt neben jede Fahrbahn ein flaches Band in Höhe der Mittellinie (+2 cm, bis 2,5 m neben dem Rand); cv ist null, wenn keines in Reichweite (4,65 m) liegt. */
  const rInfo = (x, z) => { let m = 1e9, yc = null, cv = null; const sf = surf(x, z) + STEIN;
    for (const s of segs) { const dx = s[2] - s[0], dz = s[3] - s[1], t = Math.max(0, Math.min(1, ((x - s[0]) * dx + (z - s[1]) * dz) / (dx * dx + dz * dz || 1))), px = s[0] + dx * t, pz = s[1] + dz * t, mm = Math.hypot(x - px, z - pz) - s[4];
      if (mm < 4.65) { const y0 = X.TH(px, pz), c = mix(y0 + STEIN, sf, sm(2.15, 4.65, mm)); if (cv === null || c > cv) cv = c; if (mm < m) { m = mm; yc = y0; } } else if (mm < m) { m = mm; yc = null; } }
    return [m, cv, yc, sf]; };
  /** Höhe des Belags: auf Geländehöhe + 6 cm; neben Fahrbahnen über dem Straßenband (im Ring und an der Fußgängerlinie nie unter Gelände + 6 cm, dort liegen Plaza und Band auf dem Gelände);
   *  am Fahrbahnrand steigt er um 10 cm zum Bordstein an */
  /** Alte Bänder aus game.js, die der Belag überdecken muss (Probe von_weit: ihre Kanten stachen gezackt durchs Pflaster). c12: Gehwegband aller Straßen und der Platzumrandung, r.w + 5 breit
   *  (Fußwege r.w), in Höhe der Mittellinie + 2 cm, Fußwege folgen dem Gelände; c14: Granitband r.w breit, + 4,2 cm; dazu Kappen an Knicken und Enden (flach in Höhe des Knotens, sie ragen am Hang aus der Fahrbahn). */
  const baender = [], kappen = [];
  for (const r of CITY.roads || []) { if (!r.p || r.p.length < 2 || r.w === undefined || r.k || r.ry || !r.p.some(q => mitte(q[0], q[1]) < R_BELAG + 12)) continue;
    const q = !r.mw && !!r.ped, ring = r.p.length >= 4 && Math.hypot(r.p[0][0] - r.p[r.p.length - 1][0], r.p[0][1] - r.p[r.p.length - 1][1]) < 1, liste = [[(r.w + (r.mw ? 1.6 : r.fb ? 0.6 : 5)) / 2, 0.02]]; if (r.ped && !ring && r.w >= 4) liste.push([r.w / 2, 0.042]);
    for (const [hw, y] of liste) { for (let i = 0; i < r.p.length - 1; i++) baender.push([r.p[i][0], r.p[i][1], r.p[i + 1][0] - r.p[i][0], r.p[i + 1][1] - r.p[i][1], hw, y, q]);
      r.p.forEach(([px, pz], i) => { if (i && i < r.p.length - 1) { const [ax, az] = r.p[i - 1], [bx, bz] = r.p[i + 1], ux = px - ax, uz = pz - az, vx = bx - px, vz = bz - pz; if (ux * vx + uz * vz > 0.9994 * Math.hypot(ux, uz) * Math.hypot(vx, vz)) return; } kappen.push([px, pz, hw, y, q]); }); } }
  /** Höhe, auf die der Belag mindestens muss: oberstes altes Band + 3 cm; außerhalb eines Bandes fällt sie mit 12 % ab (kein Absatz im Belag) */
  const bandY = (x, z) => { let m = -1e9, t0 = null; const th = () => t0 === null ? (t0 = X.TH(x, z)) : t0;
    const hoch = (px, pz, d, y, q) => { const yf = X.TH(px, pz), h = (q && Math.abs(th() - yf) > 0.05 ? th() : yf) + y + 0.03 - 0.12 * Math.max(0, d); if (h > m) m = h; };
    for (const [ax, az, dx, dz, hw, y, q] of baender) { const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))), px = ax + dx * t, pz = az + dz * t, d = Math.hypot(x - px, z - pz) - hw; if (d <= 1.6) hoch(px, pz, d, y, q); }
    for (const [px, pz, hw, y, q] of kappen) { const d = Math.hypot(x - px, z - pz) - hw; if (d <= 1.6) hoch(px, pz, d, y, q); }
    return m; };
  const hoehe = (x, z, m, cv, sf) => Math.max((cv === null ? sf : (imRing(x, z) || dLinie(x, z) <= 2.6) ? Math.max(cv, sf) : cv) + 0.1 * (1 - sm(0, 0.85, Math.max(0, m))), bandY(x, z));
  const belagY = (x, z) => { const [m, cv, , sf] = rInfo(x, z); return hoehe(x, z, m, cv, sf); };
  const fr = (x, z, s) => vn(x, z, s);
  /** Farbton je Punkt: großräumig, warm/kalt, Rinne am Fahrbahnrand dunkler, Gehspur heller */
  const farbe = (x, z, m, hell = 1) => { const n = 0.6 * fr(x / 9, z / 9, 1) + 0.3 * fr(x / 3.1, z / 3.1, 2) + 0.1 * fr(x / 1.1, z / 1.1, 3), w = fr(x / 14, z / 14, 7) - 0.5;
    const t = hell * (0.88 + 0.24 * n) * (1 - 0.2 * (1 - sm(0, 0.7, m))) * (1 + 0.06 * (1 - sm(0, 6, dLinie(x, z)))); return [t * (1 + 0.06 * w), t, t * (1 - 0.06 * w)]; };

  // ---- Belag: Marching Squares auf 1-m-Raster (an der Fahrbahn und an Rändern 0,5 m), Randpunkte per Bisektion von innen ----
  const O0 = [Math.floor(TURM[0]) - 62, Math.floor(TURM[1]) - 62], cache = new Map();
  const lat = (a, b) => { const k = a * 512 + b; let v = cache.get(k); if (v === undefined) { v = innen(O0[0] + a * 0.5, O0[1] + b * 0.5); cache.set(k, v); } return v; };
  const bis = (A, B, aIn) => { let ia = aIn ? A : B, ou = aIn ? B : A; for (let i = 0; i < 11; i++) { const m = [(ia[0] + ou[0]) / 2, (ia[1] + ou[1]) / 2]; if (innen(m[0], m[1])) ia = m; else ou = m; } return ia; };
  const P = [], N = [], U = [], C = [], chords = [], UVL = 4.8;
  const bx = 0.746, bz = 0.666, tx = 0.666, tz = -0.746; // Richtung der Berger Straße: Bögen quer, Reihen längs
  const vert = (x, z) => { const [m, cv, , sf] = rInfo(x, z); return { x, z, y: hoehe(x, z, m, cv, sf), c: farbe(x, z, m) }; };
  const tri = (a, b, c) => { if ((b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z) < 0) [b, c] = [c, b]; for (const v of [a, b, c]) { P.push(v.x, v.y, v.z); N.push(0, 1, 0); U.push((v.x * bx + v.z * bz) / UVL, (v.x * tx + v.z * tz) / UVL); C.push(v.c[0], v.c[1], v.c[2]); } };
  const zelle = (ix, iz, st) => {
    const ks = [[ix, iz], [ix + st, iz], [ix + st, iz + st], [ix, iz + st]], ins = ks.map(k => lat(k[0], k[1])), n = ins.filter(Boolean).length; if (!n) return;
    const Q = ks.map(k => [O0[0] + k[0] * 0.5, O0[1] + k[1] * 0.5]);
    if (st === 2 && (n < 4 || Q.some(q => rand(q[0], q[1]) < 1.6))) { for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) zelle(ix + a, iz + b, 1); return; }
    const pts = []; for (let k = 0; k < 4; k++) { const k2 = (k + 1) % 4; if (ins[k]) pts.push({ v: vert(Q[k][0], Q[k][1]), b: false }); if (ins[k] !== ins[k2]) { const c = bis(Q[k], Q[k2], ins[k]); pts.push({ v: vert(c[0], c[1]), b: true }); } }
    if (n === 4) { const ys = pts.map(p => p.v.y); if (Math.max(...ys) - Math.min(...ys) > 0.9) return; }
    if (n === 2 && ins[0] === ins[2]) { // Sattel: zwei Eckdreiecke
      for (let k = 0; k < 4; k++) if (ins[k]) { const c = bis(Q[k], Q[(k + 1) % 4], true), e = bis(Q[k], Q[(k + 3) % 4], true), a = vert(Q[k][0], Q[k][1]), v1 = vert(c[0], c[1]), v2 = vert(e[0], e[1]); tri(a, v1, v2); chords.push([v1, v2]); } return; }
    for (let i = 1; i < pts.length - 1; i++) tri(pts[0].v, pts[i].v, pts[i + 1].v);
    for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; if (a.b && b.b) chords.push([a.v, b.v]); }
  };
  for (let a = 0; a < 124; a++) for (let b = 0; b < 124; b++) zelle(a * 2, b * 2, 2);
  cache.clear();

  // ---- Gehbahn (Granitplatten mit Rinne) entlang der Fußgängerlinie, dazu der Bordstein ----
  const GP = [], GN = [], GU = [], GC = [], W2 = 2.2;
  const gq = (a, b, c, d, nrm, A = [GP, GN, GU, GC]) => { // Viereck a b c d (Punkte mit x y z u v und Farbe) nach A = [Positionen, Normalen, UV, Farben], Windung nach nrm
    const ax = b.x - a.x, ay = b.y - a.y, az = b.z - a.z, cx = c.x - a.x, cy = c.y - a.y, cz = c.z - a.z, nx = ay * cz - az * cy, ny = az * cx - ax * cz, nz = ax * cy - ay * cx, f = (nx * nrm[0] + ny * nrm[1] + nz * nrm[2]) < 0;
    for (const t of f ? [[a, d, c], [a, c, b]] : [[a, b, c], [a, c, d]]) for (const v of t) { A[0].push(v.x, v.y, v.z); A[1].push(nrm[0], nrm[1], nrm[2]); A[2].push(v.u, v.v); A[3].push(v.c[0], v.c[1], v.c[2]); } };
  const gv = (x, y, z, u, v, c) => ({ x, y, z, u, v, c });
  for (const line of linien) { // Strecke mit Gehrung in den Knicken, Stützpunkte alle ~0,5 m
    const n = line.length, nrm = i => { const a = line[Math.max(0, i - 1)], b = line[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; return [-dz / l, dx / l]; };
    const smp = []; let len = 0;
    for (let i = 0; i < n - 1; i++) { const [ax, az] = line[i], [ex, ez] = line[i + 1], l = Math.hypot(ex - ax, ez - az), k = Math.max(1, Math.round(l / 1.0)), n0 = nrm(i), n1 = nrm(i + 1), sg = [ex - ax, ez - az].map(q => q / (l || 1));
      const sn = [-sg[1], sg[0]]; for (let q = 0; q < k + (i === n - 2 ? 1 : 0); q++) { const t = q / k; let m = sn; if (q === 0 && i > 0) m = n0; if (q === k) m = n1; const cs = Math.max(0.6, m[0] * sn[0] + m[1] * sn[1]); smp.push({ x: ax + (ex - ax) * t, z: az + (ez - az) * t, nx: m[0] / cs, nz: m[1] / cs, s: len + l * t }); } len += l; }
    for (let i = 0; i < smp.length - 1; i++) { const a = smp[i], b = smp[i + 1], off = (s, sd) => [s.x + s.nx * W2 * sd, s.z + s.nz * W2 * sd], ps = [off(a, -1), off(a, 1), off(b, 1), off(b, -1)]; if (!ps.every(q => innen(q[0], q[1])) || [-0.5, 0, 0.5].some(sd => [a, b].some(s => rand(s.x + s.nx * W2 * sd, s.z + s.nz * W2 * sd) < 0.9) ) || ps.some(q => rand(q[0], q[1]) < 0.9)) continue;
      const mk = (s, sd, q) => { const x = q[0], z = q[1]; return gv(x, belagY(x, z) + 0.012, z, (sd + 1) / 2, s.s / 8.8, farbe(x, z, 9, 1.0)); };
      gq(mk(a, -1, ps[0]), mk(a, 1, ps[1]), mk(b, 1, ps[2]), mk(b, -1, ps[3]), [0, 1, 0]); }
  }
  // Randstrecken: zur Fahrbahn ein Bordstein (oben bündig mit dem Belag, 25 cm breit, Vorderseite bis unter den Asphalt), sonst eine Schürze bis zum Gelände (keine Schwebekante), außer an Hauswänden
  const grad = (x, z) => { const e = 0.05, gx = rand(x + e, z) - rand(x - e, z), gz = rand(x, z + e) - rand(x, z - e), l = Math.hypot(gx, gz) || 1; return [gx / l, gz / l]; };
  const PA = [P, N, U, C];
  for (const [a, b] of chords) { const len = Math.hypot(a.x - b.x, a.z - b.z); if (len < 0.04) continue;
    if (rand(a.x, a.z) > 0.04 || rand(b.x, b.z) > 0.04) { // Schürze: außen liegt (dz, -dx) zur Laufrichtung der Randstrecke
      const nx = (b.z - a.z) / len, nz = -(b.x - a.x) / len, mx = (a.x + b.x) / 2 + nx * 0.15, mz = (a.z + b.z) / 2 + nz * 0.15; if (X.solidAt(mx, mz) >= 0) continue;
      const dk = c => c.map(q => q * 0.7), ya = Math.min(a.y - 0.04, surf(a.x, a.z) - 0.05), yb = Math.min(b.y - 0.04, surf(b.x, b.z) - 0.05), ua = (a.x * -nz + a.z * nx) / UVL, ub = (b.x * -nz + b.z * nx) / UVL;
      gq(gv(a.x, a.y, a.z, ua, a.y / UVL, dk(a.c)), gv(b.x, b.y, b.z, ub, b.y / UVL, dk(b.c)), gv(b.x, yb, b.z, ub, yb / UVL, dk(b.c)), gv(a.x, ya, a.z, ua, ya / UVL, dk(a.c)), [nx, 0, nz], PA); continue; }
    const g0 = grad(a.x, a.z), g1 = grad(b.x, b.z), nl = Math.hypot(g0[0] + g1[0], g0[1] + g1[1]), ng = nl < 0.4 ? g0 : [(g0[0] + g1[0]) / nl, (g0[1] + g1[1]) / nl], tn = [-ng[1], ng[0]], v0 = (a.x * tn[0] + a.z * tn[1]) / 8.8, v1 = (b.x * tn[0] + b.z * tn[1]) / 8.8;
    const q0 = [a.x - g0[0] * 0.3, a.z - g0[1] * 0.3], q1 = [b.x - g1[0] * 0.3, b.z - g1[1] * 0.3], c = farbe(a.x, a.z, 9, 1.12 + 0.1 * hash(Math.round(a.x * 3), Math.round(a.z * 3), 4));
    const i0 = rInfo(q0[0], q0[1]), i1 = rInfo(q1[0], q1[1]), t0 = hoehe(q0[0], q0[1], 0, i0[1], i0[3]), t1 = hoehe(q1[0], q1[1], 0, i1[1], i1[3]), r0 = (i0[2] === null ? i0[3] - STEIN : i0[2]) - 0.01, r1 = (i1[2] === null ? i1[3] - STEIN : i1[2]) - 0.01;
    const A0 = gv(a.x, a.y, a.z, 0.357, v0, c), A1 = gv(b.x, b.y, b.z, 0.357, v1, c), B0 = gv(q0[0], t0, q0[1], 0.3, v0, c), B1 = gv(q1[0], t1, q1[1], 0.3, v1, c);
    gq(A0, A1, B1, B0, [0, 1, 0]);
    const D0 = gv(q0[0], r0, q0[1], 0.2, v0, c.map(q => q * 0.9)), D1 = gv(q1[0], r1, q1[1], 0.2, v1, c.map(q => q * 0.9)), T0 = gv(B0.x, B0.y, B0.z, 0.236, v0, c.map(q => q * 0.94)), T1 = gv(B1.x, B1.y, B1.z, 0.236, v1, c.map(q => q * 0.94));
    gq(T0, T1, D1, D0, [-ng[0], 0, -ng[1]]); }

  // ---- Kreisornament um den Turm: bis 3,5 m, innen unter dem Sockel des Turms (1,4 m Kante) verschwindend ----
  const KP = [], KN = [], KU = [], KC = [], RAD = [0.6, 1.0, 1.5, 2.0, 2.45, 2.5, 2.6, 3.1, 3.2, 3.3, 3.5], SEG = 64;
  for (let i = 0; i < RAD.length - 1; i++) for (let j = 0; j < SEG; j++) { const pts = [[i, j], [i, j + 1], [i + 1, j + 1], [i + 1, j]].map(([ri, sj]) => { const an = sj / SEG * TAU, x = TURM[0] + Math.cos(an) * RAD[ri], z = TURM[1] + Math.sin(an) * RAD[ri]; return { x, z, y: belagY(x, z) + mix(0.022, 0.003, sm(3.3, 3.5, RAD[ri])), c: farbe(x, z, 9, 1.0) }; });
    for (const t of [[0, 1, 2], [0, 2, 3]]) { let [a, b, c] = t.map(k => pts[k]); if ((b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z) < 0) [b, c] = [c, b]; for (const v of [a, b, c]) { KP.push(v.x, v.y, v.z); KN.push(0, 1, 0); KU.push(0.5 + (v.x - TURM[0]) / 7.2, 0.5 + (v.z - TURM[1]) / 7.2); KC.push(v.c[0], v.c[1], v.c[2]); } } }

  // ---- Materialien und Texturen ----
  const tex = (w, h, D, srgb) => { const t = X.canvasTex(w, h, c => { const im = c.createImageData(w, h); im.data.set(D); c.putImageData(im, 0, 0); }); if (!srgb) t.colorSpace = THREE.NoColorSpace; return t; };
  const baue = (D, w, h, bump) => { const m = new THREE.MeshStandardMaterial({ vertexColors: true, map: tex(w, h, D.C, true), bumpMap: null, roughnessMap: null, bumpScale: bump, roughness: 1, metalness: 0 });
    const s = tex(w, h, D.S, false); m.bumpMap = s; m.roughnessMap = s; m.polygonOffset = true; return m; };
  // Nässe im Shader: dunklerer Belag, matter Glanz, Pfützen mit glatter Normale und klarer Spiegelung. Die Würfelaufnahme (envMap) wird auf eine Box um den Platz projiziert (Parallaxe),
  // nachts mit Kontrastkurve (blasser Himmel fällt weg, warme Fenster und Laternen bleiben als lange Reflexe) und gedämpftem diffusem Umgebungslicht.
  const CP = [-190, surf(-190, 426) + 1.8, 426], BOX = [new THREE.Vector3(CP[0] - 32, CP[1] - 1.85, CP[2] - 32), new THREE.Vector3(CP[0] + 32, CP[1] - 1.85 + 16, CP[2] + 32)];
  const nassU = { value: 0 }, varU = { value: tex(256, 256, backeVar(256), false) }, envU = { uEnvG: { value: 1 }, uEnvK: { value: 1 }, uIrr: { value: 1 }, uBoxMin: { value: BOX[0] }, uBoxMax: { value: BOX[1] }, uCubePos: { value: new THREE.Vector3(CP[0], CP[1], CP[2]) } };
  const PA1 = 'reflectVec = inverseTransformDirection( reflectVec, viewMatrix );', PA2 = 'return envMapColor.rgb * envMapIntensity;', PA3 = 'return PI * envMapColor.rgb * envMapIntensity;';
  const EP = THREE.ShaderChunk.envmap_physical_pars_fragment, boxOk = EP.includes(PA1) && EP.includes(PA2) && EP.includes(PA3);
  const BOXFN = 'vec3 boxProj( vec3 rv ) {\n  vec3 P = clamp( vWpos, uBoxMin + 0.5, uBoxMax - 0.5 );\n  vec3 d = rv;\n  d.x = abs( d.x ) < 1e-4 ? 1e-4 : d.x;\n  d.y = abs( d.y ) < 1e-4 ? 1e-4 : d.y;\n  d.z = abs( d.z ) < 1e-4 ? 1e-4 : d.z;\n  vec3 t1 = ( uBoxMax - P ) / d;\n  vec3 t2 = ( uBoxMin - P ) / d;\n  vec3 tf = max( t1, t2 );\n  float tt = clamp( min( min( tf.x, tf.y ), tf.z ), 0.0, 1000.0 );\n  vec3 r = P + d * tt - uCubePos;\n  return dot( r, r ) > 1e-6 ? normalize( r ) : rv;\n}\n';
  const EPNEU = boxOk ? BOXFN + EP.replace(PA1, PA1 + '\n\t\t\treflectVec = boxProj( reflectVec );').replace(PA2, 'vec3 ec = clamp( envMapColor.rgb, 0.0, 8.0 ); if ( any( isnan( ec ) ) ) ec = vec3( 0.0 ); return pow( ec, vec3( uEnvG ) ) * uEnvK * envMapIntensity;').replace(PA3, 'vec3 ic = clamp( envMapColor.rgb, 0.0, 8.0 ); if ( any( isnan( ic ) ) ) ic = vec3( 0.0 ); return PI * ic * envMapIntensity * uIrr;') : EP;
  const nass = (m, off) => { m.polygonOffsetFactor = off; m.polygonOffsetUnits = off;
    m.onBeforeCompile = sh => { sh.uniforms.uNass = nassU; sh.uniforms.uVar = varU; for (const k in envU) sh.uniforms[k] = envU[k];
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vWp;\nvarying vec3 vWpos;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp = position.xz;\nvWpos = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vWp;\nvarying vec3 vWpos;\nuniform float uNass;\nuniform sampler2D uVar;\nuniform float uEnvG;\nuniform float uEnvK;\nuniform float uIrr;\nuniform vec3 uBoxMin;\nuniform vec3 uBoxMax;\nuniform vec3 uCubePos;')
        .replace('#include <envmap_physical_pars_fragment>', boxOk ? EPNEU : '#include <envmap_physical_pars_fragment>')
        .replace('#include <map_fragment>', '#include <map_fragment>\n  vec3 vr = texture2D( uVar, vWp * 0.0104 ).rgb;\n  diffuseColor.rgb *= mix( 0.84, 1.16, vr.r ) * ( 1.0 - 0.14 * vr.b );\n  float pud = smoothstep( 0.56, 0.70, vr.g ) * uNass;\n  diffuseColor.rgb *= 1.0 - 0.42 * uNass - 0.3 * pud;')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix( roughnessFactor, roughnessFactor * 0.5, uNass );\n  roughnessFactor = mix( roughnessFactor, 0.03, pud );')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  vec3 nm = mix( normal, nonPerturbedNormal, pud * 0.9 ); normal = dot( nm, nm ) > 1e-6 ? normalize( nm ) : nonPerturbedNormal;'); };
    m.customProgramCacheKey = () => 'platz-belag-4'; return m; };
  const mPflaster = nass(baue(backePflaster(1024), 1024, 1024, 1.4), -1), mGehbahn = nass(baue(backeGehbahn(512, 1024), 512, 1024, 1.0), -2), mKreis = nass(baue(backeKreis(768), 768, 768, 1.2), -3);
  const flaeche = (mat, p, n, u, c) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.castShadow = false; group.add(m); return m; };
  if (P.length) flaeche(mPflaster, P, N, U, C); if (GP.length) flaeche(mGehbahn, GP, GN, GU, GC); flaeche(mKreis, KP, KN, KU, KC);


  // =====================================================================================================================
  // Ausstattung
  // =====================================================================================================================
  const sam = K.sammler(), UP = new THREE.Vector3(0, 1, 0), mM = new THREE.Matrix4(), mQ = new THREE.Quaternion(), mE = new THREE.Euler(), mV = new THREE.Vector3(), mS = new THREE.Vector3(), mD = new THREE.Vector3();
  const holzT = X.canvasTex(256, 128, (c, w, h) => { const zf = K.zufall(5); c.fillStyle = '#e2dccf'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 130; i++) { const x = zf() * w, y = zf() * h, l = 40 + zf() * 200; c.strokeStyle = `rgba(${90 + zf() * 40 | 0},${70 + zf() * 30 | 0},${50 + zf() * 20 | 0},${0.1 + zf() * 0.18})`; c.lineWidth = 0.6 + zf() * 1.4; c.beginPath(); c.moveTo(x, y); c.bezierCurveTo(x + l / 3, y + (zf() - 0.5) * 3, x + 2 * l / 3, y + (zf() - 0.5) * 3, x + l, y); c.stroke(); }
    for (let k = 0; k < 4; k++) { c.fillStyle = 'rgba(80,55,35,0.3)'; c.beginPath(); c.ellipse(zf() * w, zf() * h, 5 + zf() * 4, 2 + zf() * 2, 0, 0, TAU); c.fill(); } });
  const plakatT = X.canvasTex(1024, 1024, (c, w) => { const zf = K.zufall(77);
    for (let col = 0; col < 2; col++) { const oy = col * 512; c.fillStyle = '#d6cfbd'; c.fillRect(0, oy, w, 512);
      for (let i = 0; i < 16; i++) { c.globalAlpha = 0.85; c.fillStyle = ['#cdbf9d', '#b9c4b0', '#d9b9a0', '#c3c9d4', '#e2d6a8'][i % 5]; c.fillRect(zf() * w - 50, oy + zf() * 440, 140 + zf() * 160, 120 + zf() * 200); } c.globalAlpha = 1;
      (col ? [1, 2, 0] : [0, 1, 2]).forEach((typ, k) => malPlakat(c, 14 + k * 336, oy + 36, 320, 440, typ, col, zf)); } });
  plakatT.wrapT = THREE.ClampToEdgeWrapping;
  /** Blatt- und Blütenatlas (4 x 2 Zellen à 128 px, Grautöne, Farbe kommt aus den Eckpunkten; Wurzel unten Mitte): 0 breites Blatt, 1 schmales Blatt, 2 Ranke, 3 Gras, 4 Margerite, 5 Petunie, 6 Dolde, 7 Rispe */
  const laubT = X.canvasTex(512, 256, (c, w, h) => { const zf = K.zufall(31); c.clearRect(0, 0, w, h);
    const zelle = (i, f) => { c.save(); c.translate((i % 4) * 128, Math.floor(i / 4) * 128); c.beginPath(); c.rect(0, 0, 128, 128); c.clip(); f(); c.restore(); };
    const blatt = (hw, kopf) => { c.beginPath(); c.moveTo(64, 124); c.bezierCurveTo(64 - hw * 1.5, 98, 64 - hw * 1.3, 40, 64, 5 + kopf); c.bezierCurveTo(64 + hw * 1.3, 40, 64 + hw * 1.5, 98, 64, 124); c.closePath(); };
    zelle(0, () => { blatt(30, 0); const g = c.createLinearGradient(0, 0, 128, 0); g.addColorStop(0, '#a4a4a4'); g.addColorStop(0.5, '#e2e2e2'); g.addColorStop(1, '#b4b4b4'); c.fillStyle = g; c.fill(); c.strokeStyle = 'rgba(70,70,70,0.55)'; c.lineWidth = 2; c.stroke();
      c.strokeStyle = 'rgba(80,80,80,0.85)'; c.lineWidth = 3; c.beginPath(); c.moveTo(64, 122); c.lineTo(64, 14); c.stroke(); c.lineWidth = 1.6; c.strokeStyle = 'rgba(90,90,90,0.55)';
      for (let k = 0; k < 6; k++) { const y = 104 - k * 15, d = 32 * (1 - k * 0.12); c.beginPath(); c.moveTo(64, y); c.lineTo(64 - d, y - 20); c.moveTo(64, y); c.lineTo(64 + d, y - 20); c.stroke(); } });
    zelle(1, () => { blatt(15, 0); const g = c.createLinearGradient(40, 0, 88, 0); g.addColorStop(0, '#a0a0a0'); g.addColorStop(0.5, '#dcdcdc'); g.addColorStop(1, '#adadad'); c.fillStyle = g; c.fill(); c.strokeStyle = 'rgba(75,75,75,0.8)'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(64, 122); c.lineTo(64, 10); c.stroke(); });
    zelle(2, () => { c.strokeStyle = '#7a7a7a'; c.lineWidth = 3; c.beginPath(); c.moveTo(64, 124); c.quadraticCurveTo(52, 70, 66, 6); c.stroke();
      for (let k = 0; k < 8; k++) { const y = 112 - k * 13.5, xs = 64 - Math.sin(k * 0.55) * 7 + (k > 5 ? 3 : 0), sd = k & 1 ? 1 : -1; c.save(); c.translate(xs, y); c.rotate(sd * 1.0 - 0.2 * sd); c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(sd * 6, -13, sd * 24, -14, sd * 30, 0); c.bezierCurveTo(sd * 24, 12, sd * 6, 10, 0, 0); c.closePath(); c.fillStyle = k % 3 === 0 ? '#bcbcbc' : '#dadada'; c.fill(); c.strokeStyle = 'rgba(80,80,80,0.6)'; c.lineWidth = 1.4; c.stroke(); c.restore(); } });
    zelle(3, () => { for (let k = 0; k < 11; k++) { const bx = 40 + zf() * 48, off = (bx - 64) * 1.1 + (zf() - 0.5) * 22, top = 6 + zf() * 36, g = 150 + zf() * 90 | 0; c.fillStyle = `rgb(${g},${g},${g})`; c.beginPath(); c.moveTo(bx - 3.2, 126); c.quadraticCurveTo(bx + off * 0.1, 70, bx + off, top); c.quadraticCurveTo(bx + off * 0.1 + 4, 70, bx + 3.2, 126); c.closePath(); c.fill(); } });
    zelle(4, () => { for (let k = 0; k < 15; k++) { c.save(); c.translate(64, 64); c.rotate(k / 15 * TAU); c.beginPath(); c.ellipse(0, -36, 7.5, 25, 0, 0, TAU); c.fillStyle = k & 1 ? '#f2f2f2' : '#fbfbfb'; c.fill(); c.strokeStyle = 'rgba(120,120,120,0.35)'; c.lineWidth = 1; c.stroke(); c.restore(); } c.beginPath(); c.arc(64, 64, 15, 0, TAU); c.fillStyle = '#8e8e8e'; c.fill(); });
    zelle(5, () => { for (let k = 0; k < 5; k++) { c.save(); c.translate(64, 64); c.rotate(k / 5 * TAU + 0.3); c.beginPath(); c.ellipse(0, -30, 23, 29, 0, 0, TAU); const g = c.createRadialGradient(0, -8, 4, 0, -30, 34); g.addColorStop(0, '#9c9c9c'); g.addColorStop(0.5, '#f4f4f4'); g.addColorStop(1, '#e6e6e6'); c.fillStyle = g; c.fill(); c.strokeStyle = 'rgba(120,120,120,0.4)'; c.lineWidth = 1; c.stroke(); c.restore(); } c.beginPath(); c.arc(64, 64, 7, 0, TAU); c.fillStyle = '#e0e0e0'; c.fill(); });
    zelle(6, () => { for (let k = 0; k < 34; k++) { const a = k * 2.39996, r = 8 + 8.6 * Math.sqrt(k), x = 64 + Math.cos(a) * r * 1.02, y = 62 + Math.sin(a) * r * 0.9; if (Math.hypot(x - 64, y - 62) > 56) continue; c.beginPath(); c.arc(x, y, 9 - k * 0.07, 0, TAU); c.fillStyle = k % 3 === 0 ? '#f6f6f6' : '#e6e6e6'; c.fill(); c.strokeStyle = 'rgba(110,110,110,0.45)'; c.lineWidth = 1.2; c.stroke(); } });
    zelle(7, () => { c.strokeStyle = '#8a8a8a'; c.lineWidth = 3; c.beginPath(); c.moveTo(64, 124); c.lineTo(64, 14); c.stroke();
      for (const sd of [-1, 1]) { c.beginPath(); c.moveTo(64, 124); c.bezierCurveTo(64 + sd * 14, 96, 64 + sd * 26, 70, 64 + sd * 32, 52); c.bezierCurveTo(64 + sd * 22, 80, 64 + sd * 8, 100, 64, 124); c.fillStyle = '#b0b0b0'; c.fill(); }
      for (let k = 0; k < 24; k++) { const y = 18 + k * 3.6, sd = k & 1 ? 1 : -1, x = 64 + sd * (5.5 - k * 0.06); c.beginPath(); c.ellipse(x, y, 6.4, 4.2, sd * 0.5, 0, TAU); c.fillStyle = k % 4 === 0 ? '#ffffff' : '#e4e4e4'; c.fill(); } c.beginPath(); c.ellipse(64, 10, 4.5, 7, 0, 0, TAU); c.fillStyle = '#efefef'; c.fill(); }); });
  laubT.wrapS = laubT.wrapT = THREE.ClampToEdgeWrapping;
  const mat = o => new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
  const M = { eisen: mat({ roughness: 0.52, metalness: 0.4 }), holz: mat({ map: holzT, roughness: 0.78, metalness: 0 }), stein: mat({ roughness: 0.92, metalness: 0 }), laub: mat({ map: laubT, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.82, metalness: 0 }), plakat: new THREE.MeshStandardMaterial({ map: plakatT, roughness: 0.82, metalness: 0 }) };
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), cyl = (rt, rb, h, s = 10, open = false) => new THREE.CylinderGeometry(rt, rb, h, s, 1, open), ico = (r, d = 0) => new THREE.IcosahedronGeometry(r, d), torus = (R, r, rs, ts) => new THREE.TorusGeometry(R, r, rs, ts);
  /** Bezugsrahmen: Ort, Drehung um y (0 = vorn nach +z) und seitliche Neigung rx; Aufruf p(Material, Geometrie, Farbe, Ort, Drehung, Maßstab) */
  const bei = (x, y, z, ry = 0, rx = 0, ziel = sam) => { const W = new THREE.Matrix4().makeRotationY(ry).multiply(new THREE.Matrix4().makeRotationX(rx)).setPosition(x, y, z);
    return (m, g, farbe, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]) => { mM.compose(mV.set(p[0], p[1], p[2]), mQ.setFromEuler(mE.set(r[0], r[1], r[2], 'YXZ')), mS.set(s[0], s[1], s[2])); g.applyMatrix4(mM.premultiply(W)); ziel.add(m, g, farbe); }; };
  /** Rohr zwischen zwei Punkten (im Bezugsrahmen) */
  const rohr = (a, b, r, seg = 5) => { const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dx, dy, dz) || 1e-6, g = cyl(r, r, l, seg); g.applyQuaternion(mQ.setFromUnitVectors(UP, mD.set(dx / l, dy / l, dz / l))); g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); return g; };
  const grund = (x, z) => belagY(x, z), sperren = [];
  // ---- Nachtlicht: weiche, warme, additive Flecken (ein Netz): Laternen, Ladenfronten, Turmring, Automaten. Atlas: 0 Fleck, 1 Ring, 2 Feld ----
  const LI = { P: [], U: [], C: [] }, lichtY = (x, z) => { const [m, cv, yc, sf] = rInfo(x, z); return (m < 0 ? (yc === null ? sf - STEIN : yc) + 0.04 : hoehe(x, z, m, cv, sf)) + 0.02; };
  const luv = (zl, u, v) => [(zl + 0.03 + u * 0.94) / 3, 0.03 + v * 0.94];
  const lichtTri = (a, b, c) => { for (const v of [a, b, c]) { LI.P.push(v.x, v.y, v.z); LI.U.push(v.u, v.v); LI.C.push(v.c[0], v.c[1], v.c[2]); } };
  /** Fleck auf dem Boden: Gitter nx x nz um (cx, cz), Halbmaße rx (entlang ry) und rz, gedrapt über den Belag; in Gebäuden schwarz (= nichts), außerhalb des Belags halb (dort liegt schon der Lichtfleck des Spiels) */
  const fleck = (cx, cz, rx, rz, ry, zl, c, nx = 8, nz = nx, dy = 0) => { const co = Math.cos(ry), si = Math.sin(ry), G = [];
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const u = i / nx, v = j / nz, lx = (u * 2 - 1) * rx, lz = (v * 2 - 1) * rz, x = cx + lx * co + lz * si, zz = cz - lx * si + lz * co, k = X.solidAt(x, zz) >= 0 ? 0 : innen(x, zz) ? 1 : 0.45, uv = luv(zl, u, v);
      G.push({ x, z: zz, y: lichtY(x, zz) + dy, u: uv[0], v: uv[1], c: [c[0] * k, c[1] * k, c[2] * k] }); }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = G[j * (nx + 1) + i], b = G[j * (nx + 1) + i + 1], d = G[(j + 1) * (nx + 1) + i], e = G[(j + 1) * (nx + 1) + i + 1]; lichtTri(a, b, e); lichtTri(a, e, d); } };
  /** Senkrechtes Feld (beleuchtete Scheibe eines Automaten): Ecken in Weltkoordinaten */
  const feld = (A, B, C2, D, c) => { const mk = (q, u, v) => { const uv = luv(2, u, v); return { x: q[0], y: q[1], z: q[2], u: uv[0], v: uv[1], c }; }; lichtTri(mk(A, 0, 0), mk(B, 1, 0), mk(C2, 1, 1)); lichtTri(mk(A, 0, 0), mk(C2, 1, 1), mk(D, 0, 1)); };
  const seg = (x, z, l, ry, h) => sperren.push([x - Math.cos(ry) * l, z + Math.sin(ry) * l, x + Math.cos(ry) * l, z - Math.sin(ry) * l, h]);
  const raute = (x, z, r, h) => { sperren.push([x - r, z, x, z - r, h], [x, z - r, x + r, z, h], [x + r, z, x, z + r, h], [x, z + r, x - r, z, h]); };

  // ---- Freihalten und Gelände-Abfragen für die Platzwahl ----
  const belegt = [[-196, 427, 2.5], [-180, 411, 3], [-193, 425, 2], [-185, 424, 1.6], [-191.4, 442.4, 1.1], [-172.9, 426.6, 1.1], [-174.2, 417.1, 1.1], [-183, 448.4, 1.1], [-171.6, 413.8, 1.1], [-169.1, 411.1, 1.1], [-166.8, 408.5, 1.1],
    [-188.7, 431.9, 0.7], [-201, 419.8, 0.7], [-177.1, 420.6, 0.7], [-185.7, 408, 0.7], [-181.8, 451.7, 0.7], [-170.9, 411.6, 0.7], [-161.8, 439.3, 0.7], [-203.2, 441.6, 1], [-205, 442.9, 1], [-184.7, 450.8, 0.8],
    [-187.6, 445.3, 1.8], [-220.8, 441, 1.8], [-163.4, 432.6, 1.8], [-231, 422.9, 1.8], [-214.64, 426.61, 0.6], [-177.01, 456.47, 0.6]];
  const ACHSE = [-179, 422, -196, 427];
  const frei = (x, z, r) => dSeg(x, z, ACHSE[0], ACHSE[1], ACHSE[2], ACHSE[3]) > 1.5 + r && !belegt.some(b => Math.hypot(x - b[0], z - b[1]) < r + b[2]);
  const belege = (x, z, r) => belegt.push([x, z, r]);
  const MA = [-194.09, 427.67], MB = [-142.47, 369.82], ML = Math.hypot(MB[0] - MA[0], MB[1] - MA[1]), MDX = (MB[0] - MA[0]) / ML, MDZ = (MB[1] - MA[1]) / ML;
  /** Wo viertel_markt.js seine Stände aufstellt: Streifen entlang der Berger Straße (9 bis 44 m ab Turm, 7,8 m beidseits) und zwei Plätze südwestlich des Turms */
  const markt = (x, z) => { const t = (x - MA[0]) * MDX + (z - MA[1]) * MDZ, q = Math.abs((x - MA[0]) * MDZ - (z - MA[1]) * MDX); if (t > 9 && t < 44 && q < 7.8) return true;
    const r = mitte(x, z), g = (Math.atan2(z - TURM[1], x - TURM[0]) * 180 / PI + 360) % 360; return [[15, 150], [21, 105]].some(([r0, g0]) => Math.abs(r - r0) < 5.5 && Math.abs(g - g0) < 28); };
  const wand = (x, z) => { let m = 99; for (const f of fronten) { const s = (x - f.ax) * f.ux + (z - f.az) * f.uz, dn = (x - f.ax) * f.nx + (z - f.az) * f.nz; if (s >= -0.5 && s <= f.l + 0.5 && dn > -0.5 && dn < m) m = dn; } return m; };
  const ladenNah = (x, z) => { for (const f of fronten) { const s = (x - f.ax) * f.ux + (z - f.az) * f.uz, dn = (x - f.ax) * f.nx + (z - f.az) * f.nz; if (dn > -0.5 && dn < 6 && f.laeden.some(l => Math.abs(l.s - s) < 3.4)) return true; } return false; };
  const frei4 = (x, z, r) => [[r, 0], [-r, 0], [0, r], [0, -r]].every(([a, b]) => X.solidAt(x + a, z + b) < 0 && rand(x + a, z + b) > 0);
  const scan = (fn, rMax = 40) => { const out = []; for (let dx = -rMax; dx <= rMax; dx++) for (let dz = -rMax; dz <= rMax; dz++) { if (dx * dx + dz * dz > rMax * rMax) continue; const x = TURM[0] + dx + 0.5, z = TURM[1] + dz + 0.5; if (fn(x, z)) out.push([x, z]); } return out; };
  const begehbar = scan((x, z) => innen(x, z) && rand(x, z) > 1.2);
  /** Greedy: nächste Stelle mit bestem Wert, die zu allen schon gewählten mindestens abst Abstand hält */
  const waehle = (n, cand, abst, wert) => { const gew = []; const L = cand.map(c => [c, wert(c)]).filter(q => q[1] > -1e8).sort((a, b) => b[1] - a[1]); for (const [c] of L) { if (gew.length >= n) break; if (gew.every(g => Math.hypot(g[0] - c[0], g[1] - c[1]) >= abst)) gew.push(c); } return gew; };

  // ---- Baumroste (Gusseisen, rundes Gitter im Quadratrahmen) an allen Bäumen im Belag ----
  const BAEUME = (CITY.trees || []).filter(t => mitte(t[0], t[1]) < R_BELAG && innen(t[0], t[1])), EI = 0x383c3a;
  for (const [x, z] of BAEUME) { const p = bei(x, grund(x, z), z, hash(Math.round(x * 10), 1, 1) * PI);
    p(M.stein, new THREE.CircleGeometry(0.8, 14).rotateX(-PI / 2), 0x4a3d31, [0, 0.02, 0]);
    for (const sd of [-1, 1]) { p(M.eisen, box(1.62, 0.04, 0.07), EI, [0, 0.02, sd * 0.775]); p(M.eisen, box(0.07, 0.04, 1.48), EI, [sd * 0.775, 0.02, 0]); }
    for (const R of [0.28, 0.46, 0.64]) p(M.eisen, torus(R, 0.013, 3, 20).rotateX(PI / 2), EI, [0, 0.026, 0]);
    for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; p(M.eisen, box(0.52, 0.026, 0.026), EI, [Math.cos(a) * 0.5, 0.026, Math.sin(a) * 0.5], [0, -a, 0]); }
    layout.roste.push([x, z, 0.8]); if (!belegt.some(b => Math.hypot(b[0] - x, b[1] - z) < 0.5)) belege(x, z, 1.1); }

  // ---- Kanaldeckel ----
  for (const [x0, z0] of [[-188, 419], [-201, 432], [-183.5, 437], [-210, 426]]) { const q = waehle(1, begehbar.filter(c => Math.hypot(c[0] - x0, c[1] - z0) < 5), 1, c => frei(c[0], c[1], 0.5) && dLinie(c[0], c[1]) > 2.6 ? -Math.hypot(c[0] - x0, c[1] - z0) : -1e9)[0]; if (!q) continue;
    const p = bei(q[0], grund(q[0], q[1]), q[1]); p(M.eisen, cyl(0.33, 0.33, 0.014, 16), 0x34373a, [0, 0.007, 0]); p(M.eisen, torus(0.3, 0.007, 3, 18).rotateX(PI / 2), 0x4a4d50, [0, 0.015, 0]); p(M.eisen, torus(0.18, 0.006, 3, 14).rotateX(PI / 2), 0x4a4d50, [0, 0.015, 0]); belege(q[0], q[1], 0.4); }

  // ---- Litfaßsäulen mit Plakaten ----
  const saeule = (x, z, ry, nr) => { const y = grund(x, z), p = bei(x, y, z, ry), GR = 0x2f3d36;
    p(M.eisen, cyl(0.66, 0.7, 0.42, 28), GR, [0, 0.21, 0]); p(M.eisen, torus(0.67, 0.025, 4, 28).rotateX(PI / 2), 0x3b4a42, [0, 0.43, 0]);
    const z0 = cyl(0.62, 0.62, 2.2, 40, true), uv = z0.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, (nr * 512 + 4 + uv.getY(i) * 504) / 1024); p(M.plakat, z0, 0xffffff, [0, 1.53, 0]);
    p(M.eisen, cyl(0.68, 0.66, 0.1, 28), GR, [0, 2.68, 0]); p(M.eisen, new THREE.ConeGeometry(0.66, 0.4, 28), 0x37463e, [0, 2.93, 0]); p(M.eisen, ico(0.045, 1), 0x4a5a50, [0, 3.18, 0]);
    raute(x, z, 0.5, 3); layout.saeulen.push([x, z, 0.7]); belege(x, z, 0.9); };
  { const c = []; for (const f of fronten) { if (f.d > 40 || f.l < 8) continue; for (let s = 2.5; s < f.l - 2.5; s += 1) { const x = f.ax + f.ux * s + f.nx * 1.8, z = f.az + f.uz * s + f.nz * 1.8; if (innen(x, z) && rand(x, z) > 1.6 && frei(x, z, 1.0) && !markt(x, z) && dLinie(x, z) > 3.6 && !ladenNah(x, z) && frei4(x, z, 0.8) && wand(x, z) > 1.2) c.push([x, z, f]); } }
    const gew = waehle(2, c.filter(q => imRing(q[0], q[1])), 16, q => -Math.abs(mitte(q[0], q[1]) - 17) + hash(Math.round(q[0] * 5), Math.round(q[1] * 5), 3) * 2);
    gew.forEach(([x, z, f], i) => saeule(x, z, Math.atan2(f.nx, f.nz), i)); }

  // ---- Pflanzkübel: Sandstein, leicht konisch (1,1 m oben, 0,6 m hoch), bepflanzt mit Blatt- und Blütenkarten (Atlas oben), niedrig und buschig, Ranken über dem Rand ----
  const BLUETEN = [[0xf3eee4, 0xe8c9d0], [0xf1d36a, 0xe9a24f], [0xcf4a40, 0xf3eee4], [0x9a86cf, 0xd99ab0], [0xf6f0e2, 0xeed27a], [0xe9964f, 0xd3554a]], GRUEN = [0x5b8a45, 0x6a9a4e, 0x497a40, 0x7aa856, 0x88b260], SAND = [0xb9aa8c, 0xc2b496, 0xb1a283];
  const tint = (hex, f) => { const k = v => Math.max(0, Math.min(255, Math.round(v * f))); return (k((hex >> 16) & 255) << 16) | (k((hex >> 8) & 255) << 8) | k(hex & 255); };
  /** Karte (Zelle des Atlas) mit Wurzel unten Mitte (mitte: Karte um ihre Mitte), Normale nach oben-vorn für weiches Licht */
  const karte = (zelle, w, h, mitteAnker = false) => { const u0 = (zelle % 4) / 4 + 0.006, u1 = (zelle % 4 + 1) / 4 - 0.006, v0 = 1 - (Math.floor(zelle / 4) + 1) / 2 + 0.006, v1 = 1 - Math.floor(zelle / 4) / 2 - 0.006, y0 = mitteAnker ? -h / 2 : 0, g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-w / 2, y0, 0, w / 2, y0, 0, w / 2, y0 + h, 0, -w / 2, y0 + h, 0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0.8, 0.6, 0, 0.8, 0.6, 0, 0.8, 0.6, 0, 0.8, 0.6], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([u0, v0, u1, v0, u1, v1, u0, v1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };
  const kuebel = (x, z, nr) => { const y = grund(x, z), p = bei(x, y, z, rnd() * TAU), bl = BLUETEN[nr % BLUETEN.length], sd = SAND[nr % 3], YS = 0.56, art = nr % 3;
    p(M.stein, cyl(0.5, 0.52, 0.07, 24), tint(sd, 0.82), [0, 0.035, 0]); p(M.stein, cyl(0.55, 0.47, 0.46, 24), sd, [0, 0.3, 0]); p(M.stein, torus(0.553, 0.014, 3, 24).rotateX(PI / 2), tint(sd, 0.74), [0, 0.53, 0]);
    p(M.stein, cyl(0.575, 0.56, 0.07, 24), tint(sd, 1.08), [0, 0.565, 0]); p(M.stein, new THREE.CircleGeometry(0.5, 20).rotateX(-PI / 2), 0x3b3128, [0, 0.566, 0]);
    const gr = () => tint(GRUEN[Math.floor(rnd() * 5)], 0.95 + rnd() * 0.4), out = a => PI / 2 - a + (rnd() - 0.5) * 0.5;
    for (let k = 0; k < 32; k++) { const a = rnd() * TAU, r = 0.04 + rnd() * 0.4, h = 0.22 + (0.44 - r) * 0.34 + rnd() * 0.09; p(M.laub, karte(0, h * 0.8, h), gr(), [Math.cos(a) * r, YS, Math.sin(a) * r], [0.2 + r * 1.5 + rnd() * 0.3, out(a), 0]); }
    for (let k = 0; k < 14; k++) { const a = rnd() * TAU, r = 0.03 + rnd() * 0.34, h = 0.3 + rnd() * 0.12; p(M.laub, karte(1, h * 0.42, h), gr(), [Math.cos(a) * r, YS, Math.sin(a) * r], [0.1 + r * 1.1 + rnd() * 0.3, out(a), 0]); }
    for (let k = 0; k < 3; k++) { const a = rnd() * TAU, r = rnd() * 0.16, yw = rnd() * PI; for (const q of [0, PI / 2]) p(M.laub, karte(3, 0.34, 0.46 + rnd() * 0.08), tint(0x8fab5c, 0.85 + rnd() * 0.3), [Math.cos(a) * r, YS, Math.sin(a) * r], [0.1, yw + q, 0]); }
    if (art === 2) for (let k = 0; k < 11; k++) { const a = rnd() * TAU, r = 0.05 + rnd() * 0.36, h = 0.34 + rnd() * 0.12; p(M.laub, karte(7, h * 0.46, h), bl[rnd() < 0.7 ? 0 : 1], [Math.cos(a) * r, YS, Math.sin(a) * r], [0.1 + r * 0.8 + rnd() * 0.25, out(a), 0]); }
    else for (let k = 0; k < (art ? 30 : 24); k++) { const a = rnd() * TAU, r = Math.sqrt(rnd()) * 0.42, s0 = art ? 0.15 + rnd() * 0.06 : 0.13 + rnd() * 0.05; p(M.laub, karte(art ? 5 : 4, s0, s0, true), bl[rnd() < 0.62 ? 0 : 1], [Math.cos(a) * r, YS + 0.15 + (0.42 - r) * 0.36 + rnd() * 0.06, Math.sin(a) * r], [-(0.85 + rnd() * 0.5), out(a), rnd() * TAU]); }
    if (art === 0) for (let k = 0; k < 4; k++) { const a = rnd() * TAU, r = 0.1 + rnd() * 0.28; p(M.laub, karte(6, 0.24, 0.24, true), bl[1], [Math.cos(a) * r, YS + 0.3 + (0.4 - r) * 0.3, Math.sin(a) * r], [-(0.9 + rnd() * 0.4), out(a), 0]); }
    for (let k = 0; k < 8; k++) { const a = k / 8 * TAU + rnd() * 0.5, h = 0.4 + rnd() * 0.14; p(M.laub, karte(2, h * 0.5, h), gr(), [Math.cos(a) * 0.565, 0.585, Math.sin(a) * 0.565], [PI - 0.2 - rnd() * 0.1, PI / 2 - a, 0]); }
    raute(x, z, 0.5, 1.0); layout.kuebel.push([x, z, 0.6]); belege(x, z, 0.85); };
  { const c = begehbar.filter(([x, z]) => { const d = mitte(x, z), w = wand(x, z); return d > 6.5 && d < 24 && rand(x, z) > 1.8 && dLinie(x, z) > 3.4 && dLinie(x, z) < 14 && !markt(x, z) && (w < 1.6 && w > 0.8 || w > 3.2) && frei(x, z, 0.9) && !ladenNah(x, z) && frei4(x, z, 0.7); });
    for (const [x, z] of waehle(5, c, 9, q => (wand(q[0], q[1]) < 1.6 ? 4 : 0) - Math.abs(mitte(q[0], q[1]) - 13) * 0.4 + hash(Math.round(q[0] * 4), Math.round(q[1] * 4), 5) * 2)) kuebel(x, z, layout.kuebel.length); }

  // ---- Bänke (Gusseisenwangen, Holzlatten) mit Blick auf den Platz ----
  const bank = (x, z, ry) => { const p = bei(x, grund(x, z), z, ry), E = 0x2a332e;
    for (const sd of [-1, 1]) { const X0 = sd * 0.8;
      p(M.eisen, box(0.05, 0.43, 0.07), E, [X0, 0.215, 0.2]); p(M.eisen, box(0.05, 0.45, 0.06), E, [X0, 0.225, -0.225], [0.13, 0, 0]); p(M.eisen, box(0.055, 0.035, 0.56), E, [X0, 0.425, -0.01]);
      p(M.eisen, box(0.045, 0.44, 0.04), E, [X0, 0.64, -0.265], [-0.22, 0, 0]); p(M.eisen, box(0.06, 0.03, 0.46), E, [X0, 0.67, 0.01]); p(M.eisen, ico(0.034, 0), E, [X0, 0.67, 0.245]); p(M.eisen, box(0.04, 0.2, 0.035), E, [X0, 0.565, 0.215]);
      p(M.eisen, torus(0.085, 0.012, 3, 12).rotateY(PI / 2), E, [X0, 0.25, -0.01]); p(M.eisen, box(0.075, 0.016, 0.13), E, [X0, 0.008, 0.2]); p(M.eisen, box(0.075, 0.016, 0.13), E, [X0, 0.008, -0.26]); }
    p(M.eisen, box(1.54, 0.03, 0.03), E, [0, 0.35, -0.01]);
    for (let i = 0; i < 4; i++) p(M.holz, box(1.72, 0.03, 0.095), [0x8d6a43, 0x94714a, 0x85633e, 0x9a774e][(i + Math.floor(rnd() * 3)) % 4], [0, 0.4625, -0.175 + i * 0.115]);
    for (let i = 0; i < 3; i++) { const yy = 0.55 + i * 0.115; p(M.holz, box(1.72, 0.1, 0.025), [0x8d6a43, 0x94714a, 0x85633e][(i + Math.floor(rnd() * 3)) % 3], [0, yy, -0.265 - (yy - 0.64) * 0.2237 + 0.033], [-0.22, 0, 0]); }
    seg(x, z, 0.78, ry, 0.9); layout.baenke.push([x, z, 0.9, ry]); belege(x, z, 1.1); };
  { const cand = begehbar.filter(([x, z]) => { const d = mitte(x, z); return d > 6 && d < 20 && rand(x, z) > 1.5 && dLinie(x, z) > 3.4 && !markt(x, z) && wand(x, z) > 2.2 && !ladenNah(x, z) && frei(x, z, 1.1) && frei4(x, z, 1.0); });
    const gew = waehle(7, cand, 6, q => -Math.abs(mitte(q[0], q[1]) - 9.5) + hash(Math.round(q[0] * 3), Math.round(q[1] * 3), 9) * 4);
    for (const [x, z] of gew) { const f = [TURM[0] - x, TURM[1] - z]; bank(x, z, Math.atan2(f[0], f[1])); } }

  // ---- Abfallkörbe neben den Bänken und an Wegekreuzungen ----
  const korb = (x, z) => { const p = bei(x, grund(x, z), z), GR = 0x2f4538, HC = 0x3a5646; // schlank: 32 cm breit, 0,96 m hoch, Dachhaube mit Einwurfschlitz
    p(M.eisen, cyl(0.2, 0.21, 0.04, 14), 0x1f2422, [0, 0.02, 0]); p(M.eisen, cyl(0.165, 0.145, 0.76, 14), GR, [0, 0.42, 0]); for (const yy of [0.25, 0.6]) p(M.eisen, torus(0.155, 0.008, 3, 16).rotateX(PI / 2), 0x55675c, [0, yy, 0]);
    p(M.eisen, cyl(0.205, 0.185, 0.07, 14), HC, [0, 0.835, 0]); p(M.eisen, new THREE.SphereGeometry(0.205, 14, 4, 0, TAU, 0, PI / 2).scale(1, 0.5, 1), HC, [0, 0.87, 0]); p(M.eisen, ico(0.022, 0), 0x55675c, [0, 0.975, 0]);
    p(M.eisen, box(0.17, 0.045, 0.03), 0x0c0e0d, [0, 0.8, 0.165]); p(M.eisen, box(0.11, 0.07, 0.012), 0x8a928c, [0, 0.52, 0.17]);
    raute(x, z, 0.2, 1.0); layout.koerbe.push([x, z, 0.22]); belege(x, z, 0.42); };
  for (const [x, z, , ry] of layout.baenke.slice(0, 5)) { for (const sd of [1, -1]) { const qx = x + Math.cos(ry) * 1.75 * sd, qz = z - Math.sin(ry) * 1.75 * sd; if (innen(qx, qz) && rand(qx, qz) > 1 && frei(qx, qz, 0.4) && frei4(qx, qz, 0.35) && !markt(qx, qz) && dLinie(qx, qz) > 3) { korb(qx, qz); break; } } }

  // ---- Poller (Gusseisen) am Rand zur Fahrbahn: nur dort, wo der Platz an die Straße stößt ----
  { const prof = [[0.115, 0], [0.115, 0.07], [0.075, 0.12], [0.07, 0.58], [0.092, 0.6], [0.092, 0.64], [0.07, 0.665], [0.09, 0.745], [0.06, 0.82], [0, 0.86]].map(q => new THREE.Vector2(q[0], q[1]));
    for (const sg of segs) { const l = Math.hypot(sg[2] - sg[0], sg[3] - sg[1]); if (l < 1) continue; const dx = (sg[2] - sg[0]) / l, dz = (sg[3] - sg[1]) / l;
      for (const sd of [-1, 1]) { let last = null; for (let t = 0; t <= l; t += 0.3) { const x = sg[0] + dx * t - dz * sd * (sg[4] + 0.55), z = sg[1] + dz * t + dx * sd * (sg[4] + 0.55);
        if (mitte(x, z) > 36 || !imRing(x, z) || !innen(x, z) || rand(x, z) < 0.4 || !frei(x, z, 0.3) || (last && Math.hypot(x - last[0], z - last[1]) < 2.2) || layout.poller.some(q => Math.hypot(x - q[0], z - q[1]) < 2.0)) continue;
        last = [x, z]; const p = bei(x, grund(x, z), z); p(M.eisen, new THREE.LatheGeometry(prof, 10), 0x353a3d);  seg(x, z, 0.1, 0, 0.9); layout.poller.push([x, z, 0.12]); } } } }

  // ---- Fahrräder an den Ständern ----
  const fahrrad = (x, z, ry, farbe) => { const eigen = K.sammler(), p = bei(x, grund(x, z), z, ry, 0.2, eigen), // eigenes Netz je Rad: man kann es nehmen
     RC = 0xb0b4b6, SW = 0x18191b;
    for (const wx of [-0.5, 0.5]) { p(M.eisen, torus(0.31, 0.024, 4, 20), SW, [wx, 0.335, 0]); p(M.eisen, torus(0.285, 0.006, 3, 20), RC, [wx, 0.335, 0]); p(M.eisen, cyl(0.022, 0.022, 0.09, 6).rotateX(PI / 2), RC, [wx, 0.335, 0]);
      for (let k = 0; k < 4; k++) p(M.eisen, box(0.56, 0.004, 0.004), 0x9a9ea0, [wx, 0.335, 0.0], [0, 0, k * PI / 4]); }
    const BB = [0, 0.3, 0], H1 = [0.33, 0.88, 0], H2 = [0.37, 0.7, 0], S0 = [-0.15, 0.84, 0];
    p(M.eisen, rohr(BB, S0, 0.016), farbe); p(M.eisen, rohr([-0.14, 0.8, 0], H1, 0.016), farbe); p(M.eisen, rohr(BB, H2, 0.018), farbe); p(M.eisen, rohr(H1, H2, 0.02), farbe);
    for (const sd of [-1, 1]) { p(M.eisen, rohr(BB, [-0.5, 0.335, sd * 0.05], 0.011), farbe); p(M.eisen, rohr(S0, [-0.5, 0.335, sd * 0.05], 0.01), farbe); p(M.eisen, rohr(H2, [0.5, 0.335, sd * 0.04], 0.012), 0x4a4d50); p(M.eisen, box(0.17, 0.018, 0.02), 0x3a3c3e, [0, 0.3, sd * 0.1], [0, 0, sd * 0.3]); }
    p(M.eisen, rohr(S0, [-0.16, 0.95, 0], 0.012), 0x6a6e70); p(M.eisen, box(0.2, 0.04, 0.11), SW, [-0.18, 0.96, 0], [0, 0, 0.06]); p(M.eisen, rohr(H1, [0.31, 0.98, 0], 0.011), 0x6a6e70);
    p(M.eisen, cyl(0.011, 0.011, 0.56, 6).rotateX(PI / 2), 0x2a2c2e, [0.3, 0.99, 0]); for (const sd of [-1, 1]) p(M.eisen, cyl(0.016, 0.016, 0.1, 6).rotateX(PI / 2), SW, [0.3, 0.99, sd * 0.27]);
    p(M.eisen, box(0.3, 0.012, 0.11), 0x2a2c2e, [-0.4, 0.5, 0]); p(M.eisen, rohr([-0.4, 0.5, 0], [-0.5, 0.335, 0], 0.008), 0x6a6e70); p(M.eisen, rohr([-0.12, 0.28, 0.02], [-0.12, 0.034, 0.1666], 0.008), 0x4a4d50);
    const rg = new THREE.Group(); eigen.fertig(rg, { schatten: false }); group.add(rg); const los = K.sperre([[x - Math.cos(ry) * 0.8, z + Math.sin(ry) * 0.8, x + Math.cos(ry) * 0.8, z - Math.sin(ry) * 0.8, 1.0]]);
    if (K.rad) K.rad({ x, y: grund(x, z), z, h: ry + PI / 2, weg: () => { rg.visible = false; los(); } }); };
  { const FARBEN = [0x2f5f7a, 0x7a2f2f, 0x2c2e31, 0x6e6a55, 0xb8b8b0, 0x3a5e3a, 0x8a6a2a];
    for (const [x, z] of [[-187.58, 445.29], [-220.77, 441.03], [-163.39, 432.61], [-231.03, 422.93]]) { // quer zur nächsten Straße, nebeneinander entlang der Straße
      let best = null, bd = 1e9; for (const sg of segs) { const d = dSeg(x, z, sg[0], sg[1], sg[2], sg[3]); if (d < bd) { bd = d; best = sg; } }
      const dx = best ? best[2] - best[0] : 1, dz = best ? best[3] - best[1] : 0, l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l, ry = Math.atan2(-ux, -uz);
      [-1.2, 1.2].forEach((o, k) => { const bx2 = x + ux * o, bz2 = z + uz * o; if (X.solidAt(bx2, bz2) >= 0 || rand(bx2, bz2) < 0.4) return; fahrrad(bx2, bz2, ry + k * PI, FARBEN[Math.floor(rnd() * FARBEN.length)]); layout.raeder.push([bx2, bz2, 0.8]); }); } }

  // ---- Automaten aus game.js (OSM vending_machine: roter Kasten 0,8 x 1,8 x 0,6 m, nach der nächsten Straße gedreht, mit 30 % Wahrscheinlichkeit): neutrale graue Hülle darüber, Frontscheibe mit Fächern, nachts beleuchtetes Feld ----
  { const autos = []; for (const [, t] of X.TILES || []) for (const f of (t.data && t.data.furniture) || []) if (f.k === 'vending_machine' && mitte(f.x, f.z) < R_BELAG) autos.push([f.x, f.z]);
    const strassenWinkel = (x, z) => { let best = 225, res = null; for (const r of CITY.roads || []) { if (!r.p) continue; for (let i = 0; i < r.p.length - 1; i++) { const d = dSeg(x, z, r.p[i][0], r.p[i][1], r.p[i + 1][0], r.p[i + 1][1]) ** 2; if (d < best) { best = d; res = Math.atan2(r.p[i + 1][0] - r.p[i][0], r.p[i + 1][1] - r.p[i][1]); } } } return res; };
    const PACK = [0xc9b38a, 0x8fa9bd, 0xd0a65a, 0xa7b79a, 0xb98c86, 0xd9d3c3, 0x7f93a8, 0xc6c07a];
    for (const [x, z] of autos) { const ang = strassenWinkel(x, z) ?? 0, ax = [Math.cos(ang), -Math.sin(ang)], az = [Math.sin(ang), Math.cos(ang)], fl = innen(x, z), y0 = fl ? belagY(x, z) : surf(x, z);
      let best = -1e9, fr = null; for (const { dx, dz, quer } of [{ dx: ax[0], dz: ax[1], quer: true }, { dx: -ax[0], dz: -ax[1], quer: true }, { dx: az[0], dz: az[1], quer: false }, { dx: -az[0], dz: -az[1], quer: false }]) { const qx = x + dx * 1.3, qz = z + dz * 1.3, sc = (X.solidAt(qx, qz) < 0 ? 2 : 0) + (rand(qx, qz) > 0 ? 1 : 0) + (innen(qx, qz) ? 1 : 0) + (mitte(x, z) - mitte(qx, qz)) * 0.1; if (sc > best) { best = sc; fr = { dx, dz, quer }; } }
      const ry = Math.atan2(fr.dx, fr.dz), W = fr.quer ? 0.8 : 1.0, Dp = fr.quer ? 1.0 : 0.8, p = bei(x, y0, z, ry), GR = 0x8a9096, DK = 0x4a4e53, hf = Dp / 2; // W: Breite zur Front, Dp: Tiefe; beide 0,1 m größer als der rote Kasten
      p(M.stein, box(W, 0.5, Dp), DK, [0, -0.2, 0]); p(M.stein, box(W + 0.02, 0.14, Dp + 0.02), DK, [0, 0.07, 0]); p(M.stein, box(W, 1.84, Dp), GR, [0, 1.06, 0]); p(M.stein, box(W + 0.06, 0.07, Dp + 0.06), 0x5f6469, [0, 2.005, 0]);
      p(M.stein, box(W * 0.9, 0.1, 0.02), 0x58656d, [0, 1.84, hf + 0.008]); p(M.stein, box(W * 0.66, 1.16, 0.03), 0x1d262c, [-W * 0.12, 1.2, hf + 0.012]);
      for (let rr = 0; rr < 3; rr++) for (let cc = 0; cc < 4; cc++) p(M.stein, box(0.1, 0.14, 0.03), PACK[(rr * 4 + cc + Math.floor(Math.abs(x) * 7)) & 7], [-W * 0.12 + (cc - 1.5) * W * 0.14, 0.86 + rr * 0.32, hf + 0.034]);
      p(M.stein, box(W * 0.66, 0.05, 0.05), 0x2c3338, [-W * 0.12, 0.56, hf + 0.03]); p(M.stein, box(W * 0.5, 0.17, 0.05), 0x15191c, [-W * 0.12, 0.38, hf + 0.03]); p(M.stein, box(W * 0.2, 0.34, 0.05), 0x2b2f33, [W * 0.35, 1.35, hf + 0.03]);
      for (let k = 0; k < 6; k++) p(M.stein, box(0.034, 0.034, 0.02), 0x9aa0a4, [W * 0.35 + ((k % 2) - 0.5) * 0.065, 1.26 + Math.floor(k / 2) * 0.055, hf + 0.06]); p(M.stein, box(0.09, 0.012, 0.03), 0x0b0d0e, [W * 0.35, 1.52, hf + 0.056]);
      const wp = (lx, ly, lz) => [x + lx * Math.cos(ry) + lz * Math.sin(ry), y0 + ly, z - lx * Math.sin(ry) + lz * Math.cos(ry)], fw = W * 0.66 - 0.06;
      feld(wp(-W * 0.12 - fw / 2, 0.66, hf + 0.056), wp(-W * 0.12 + fw / 2, 0.66, hf + 0.056), wp(-W * 0.12 + fw / 2, 1.74, hf + 0.056), wp(-W * 0.12 - fw / 2, 1.74, hf + 0.056), [0.34, 0.29, 0.2]);
      feld(wp(W * 0.35 - 0.04, 1.545, hf + 0.062), wp(W * 0.35 + 0.04, 1.545, hf + 0.062), wp(W * 0.35 + 0.04, 1.6, hf + 0.062), wp(W * 0.35 - 0.04, 1.6, hf + 0.062), [0.2, 0.42, 0.26]);
      const vor = wp(0, 0, 1.5); fleck(vor[0], vor[2], 1.7, 1.7, 0, 0, [0.1, 0.085, 0.055], 4); } }

  // ---- Tauben am Boden ----
  const taube = (x, z, ry) => { const p = bei(x, grund(x, z), z, ry), g = [0x9a9ea4, 0x8b9096, 0xa8abb0, 0x7d8288][Math.floor(rnd() * 4)];
    p(M.stein, ico(0.06, 1), g, [0, 0.105, -0.01], [0, 0, 0], [0.9, 0.85, 1.5]); p(M.stein, ico(0.043, 0), 0x8c8a94, [0, 0.125, 0.05], [0, 0, 0], [1, 1, 0.9]); p(M.stein, ico(0.032, 0), 0x6f7378, [0, 0.19, 0.095]); p(M.stein, ico(0.03, 0), 0x4b6e66, [0, 0.158, 0.075], [0, 0, 0], [1.1, 0.8, 1]);
    p(M.stein, new THREE.ConeGeometry(0.008, 0.028, 4).rotateX(PI / 2), 0xc9b79a, [0, 0.188, 0.135]); for (const sd of [-1, 1]) { p(M.stein, ico(0.05, 0), 0x6a6f75, [sd * 0.05, 0.12, -0.03], [0, 0, sd * 0.12], [0.35, 0.7, 1.5]); p(M.stein, box(0.008, 0.06, 0.008), 0xb26a72, [sd * 0.02, 0.03, 0.01]); }
    p(M.stein, box(0.07, 0.012, 0.1), 0x575b61, [0, 0.115, -0.125], [-0.25, 0, 0]); layout.tauben.push([x, z]); };
  { const orte = [[-190, 431], [-203, 424], [-186, 418], [-179, 432]], zielV = [4, 4, 3, 3];
    orte.forEach(([ox, oz], i) => { const q = waehle(1, begehbar.filter(c => Math.hypot(c[0] - ox, c[1] - oz) < 7), 1, c => rand(c[0], c[1]) > 2 && frei(c[0], c[1], 0.4) && dLinie(c[0], c[1]) > 2.6 && !markt(c[0], c[1]) ? -Math.hypot(c[0] - ox, c[1] - oz) : -1e9)[0]; if (!q) return;
      for (let k = 0, n = 0; k < 20 && n < zielV[i]; k++) { const a = rnd() * TAU, r = 0.3 + rnd() * 1.3, x = q[0] + Math.cos(a) * r, z = q[1] + Math.sin(a) * r; if (!innen(x, z) || rand(x, z) < 1 || markt(x, z) || !frei(x, z, 0.2) || layout.tauben.some(t => Math.hypot(t[0] - x, t[1] - z) < 0.35)) continue; taube(x, z, rnd() * TAU); n++; } }); }

  sam.fertig(group); if (sperren.length) K.sperre(sperren);
  for (const m of group.children) if (m.isMesh && m.material !== M.plakat) m.castShadow = false; // nur die Litfaßsäulen sind große Formen; Kleinteile würden jedes Dreieck mehrfach zeichnen

  // ---- Lichtflecken nachts: Laternen (Radius 7 m), Streifen vor den Ladenfronten (ab 5 m Breite), Ring um den Turm ----
  { let lampen = (globalThis.G && globalThis.G.lampSpots || []).map(l => [l[0], l[1]]); // Laternen des Spiels (Straßenlaternen und OSM), im Test aus den Kacheldaten
    if (!lampen.length) for (const [, t] of X.TILES || []) for (const f of (t.data && t.data.furniture) || []) if (f.k === 'street_lamp') lampen.push([f.x, f.z]);
    lampen = lampen.filter(([x, z]) => Number.isFinite(x) && mitte(x, z) < 52 && X.solidAt(x, z) < 0 && [[0, 0], [2.5, 0], [-2.5, 0], [0, 2.5], [0, -2.5]].some(([a, b]) => innen(x + a, z + b))).sort((a, b) => mitte(a[0], a[1]) - mitte(b[0], b[1]));
    const gew = []; for (const l of lampen) if (gew.length < 22 && gew.every(g => Math.hypot(g[0] - l[0], g[1] - l[1]) > 3)) gew.push(l);
    for (const [x, z] of gew) { const hs = hash(Math.round(x * 10), Math.round(z * 10), 41), k = 0.9 + 0.2 * hs; fleck(x, z, 7, 7, 0, 0, [0.34 * k, (0.19 + 0.035 * hs) * k, (0.08 + 0.025 * hs) * k], 8); }
    for (const f of fronten.filter(q => q.l >= 5 && q.d <= 46).slice(0, 26)) { const teile = f.laeden.length ? f.laeden.slice(0, 4).map(l => [l.s, 7, 0.26]) : [[f.l / 2, Math.min(f.l - 0.8, 12), 0.1]];
      for (const [s0, len0, ik] of teile) { const len = Math.max(3, Math.min(len0, f.l - 0.4)), sm0 = Math.max(len / 2, Math.min(f.l - len / 2, s0)); fleck(f.ax + f.ux * sm0 + f.nx * 1.9, f.az + f.uz * sm0 + f.nz * 1.9, len / 2, 1.7, Math.atan2(-f.uz, f.ux), 0, [ik, ik * 0.62, ik * 0.28], Math.max(2, Math.ceil(len / 2.2)), 3); } }
    fleck(TURM[0], TURM[1], 4.4, 4.4, 0, 1, [0.26, 0.17, 0.08], 14, 14, 0.015); }
  const lichtT = X.canvasTex(384, 128, c => { c.clearRect(0, 0, 384, 128);
    const g0 = c.createRadialGradient(64, 64, 0, 64, 64, 62); for (const [o, a] of [[0, 1], [0.12, 0.72], [0.3, 0.36], [0.55, 0.12], [0.8, 0.03], [1, 0]]) g0.addColorStop(o, `rgba(255,255,255,${a})`); c.fillStyle = g0; c.fillRect(0, 0, 128, 128);
    const g1 = c.createRadialGradient(192, 64, 0, 192, 64, 62); for (const [o, a] of [[0, 0], [0.4, 0], [0.62, 0.5], [0.74, 0.95], [0.86, 0.5], [0.95, 0.1], [1, 0]]) g1.addColorStop(o, `rgba(255,255,255,${a})`); c.fillStyle = g1; c.fillRect(128, 0, 128, 128);
    c.save(); c.shadowColor = 'rgba(255,255,255,1)'; c.shadowBlur = 14; c.fillStyle = 'rgba(255,255,255,0.92)'; c.fillRect(280, 24, 80, 80); c.restore(); });
  lichtT.wrapS = lichtT.wrapT = THREE.ClampToEdgeWrapping;
  const mLicht = new THREE.MeshBasicMaterial({ map: lichtT, vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 });
  let lichtMesh = null, lichtAn = 0;
  if (LI.P.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(LI.P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(LI.U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(LI.C, 3));
    lichtMesh = new THREE.Mesh(g, mLicht); lichtMesh.visible = false; lichtMesh.castShadow = false; lichtMesh.receiveShadow = false; lichtMesh.renderOrder = 3; group.add(lichtMesh); }

  // ---- Nässe: Belag dunkler und spiegelnd; Würfelaufnahme des Platzes als envMap (nur mit Renderer), box-projiziert (siehe nass) ----
  const belaege = [mPflaster, mGehbahn, mKreis]; let zeit = 0, letzte = -99, schluessel = '', hatEnv = false, rt = null, cam = null, aus = false, nachtW = 0;
  const setEnv = t => { for (const m of belaege) { m.envMap = t; m.envMapIntensity = 1; m.needsUpdate = true; } hatEnv = !!t; };
  const aufnahme = () => { const R = X.renderer; try {
    if (!rt) { rt = new THREE.WebGLCubeRenderTarget(256, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, type: THREE.UnsignedByteType });
      cam = new THREE.CubeCamera(0.3, 400, rt); cam.position.set(CP[0], CP[1], CP[2]); }
    group.visible = false; cam.update(R, X.scene); group.visible = true; if (!hatEnv) setEnv(rt.texture);
  } catch (e) { group.visible = true; aus = true; console.warn('Platz: Spiegelung aus', e); } };
  let freigabe = false; mPflaster.addEventListener('dispose', () => { varU.value.dispose(); if (!freigabe && rt) { freigabe = true; rt.texture.dispose(); rt.dispose(); } });
  const update = (dt, st) => { zeit += dt; const w = Math.max(0, Math.min(1, +st.nass || 0)), n = st.nacht ? 1 : 0;
    nassU.value = w; nachtW += (n - nachtW) * Math.min(1, dt * 0.9); envU.uEnvG.value = 1 + 0.9 * nachtW; envU.uEnvK.value = (0.3 + 0.7 * w) * (1 + 1.1 * nachtW); envU.uIrr.value = 1 - 0.65 * nachtW;
    lichtAn += (n - lichtAn) * Math.min(1, dt * 0.9); mLicht.opacity = 0.9 * lichtAn; if (lichtMesh) lichtMesh.visible = lichtAn > 0.01;
    if (!X.renderer || !X.scene || aus) return;
    if (w > 0.15) { const k = (st.nacht ? 'n' : 't') + Math.round(w * 4); if (k !== schluessel && zeit - letzte >= 5) { schluessel = k; letzte = zeit; aufnahme(); } }
    else if (w < 0.05 && hatEnv) { setEnv(null); schluessel = ''; } };
  return { group, update };
}
