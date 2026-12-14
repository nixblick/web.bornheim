import { disposeHierarchy } from './dispose.js';
import { zufall } from './viertel_kern.js';
// Wahrzeichen, von Hand ausgearbeitet (14.12.2026): das Uhrtürmchen auf der Berger Straße, rund 6,3 m hoch.
// Zweistufiger Granitsockel, schlanke dunkelgraue Vierkantsäule mit Basisprofil, gerahmten Füllungen, Wartungstür und
// Messingplakette „1873“, Halsring und Konsolen, quadratischer Uhrkopf aus patiniertem Zinkblech mit vier Zifferblättern,
// Traufe mit Überstand, geschweiftes Blechdach mit Stehfalzen und Messingkugel. Alle Teile werden hier selbst zu
// Dreiecken gebaut (flache Normalen, Farbe und Abnutzung in den Eckpunkten) und je Material zu EINEM Mesh gebündelt.
// Ab „mittel“ MeshStandard mit Canvas-Texturen, auf „niedrig“ Lambert ohne Extratexturen. Das Zifferblatt zeigt einmal
// pro Minute die echte Uhrzeit und leuchtet nachts warm. Gebaut wird erst, wenn der Spieler nah ist (Gelände geladen).

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const kreuz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = v => { const l = Math.hypot(v[0], v[1], v[2]); return l > 1e-12 ? [v[0] / l, v[1] / l, v[2] / l] : null; };
const PI2 = Math.PI * 2;

/** Dreieckssammler für ein Material: flache oder gegebene Normalen, Kachel-UV in Metern, Farbe je Eckpunkt. */
function sammel(THREE, kachel, seed, tint) {
  const P = [], N = [], U = [], C = [], zu = zufall(seed), S = { farbe: [1, 1, 1], off: [0, 0], dim: 1 };
  const proj = (p, n) => { const k = kachel, ax = Math.abs(n[0]), ay = Math.abs(n[1]), az = Math.abs(n[2]), [ox, oy] = S.off;
    return ay >= ax && ay >= az ? [p[0] / k + ox, p[2] / k + oy] : ax >= az ? [p[2] / k + ox, p[1] / k + oy] : [p[0] / k + ox, p[1] / k + oy]; };
  const b = {
    S,
    /** Neues Teil: Grundfarbe (Hex) mit leichter Streuung und eigenem Texturversatz. */
    teil(hex, streu = 0.05) { const f = 1 + (zu() - 0.5) * 2 * streu, c = new THREE.Color().setHex(hex); S.farbe = [c.r * f, c.g * f, c.b * f]; S.off = [zu(), zu()]; S.dim = 1; },
    /** Dreieck; hint = ungefähre Richtung nach außen, daraus ergibt sich die Windung (gegen den Uhrzeigersinn). */
    tri(p0, p1, p2, o = {}) {
      let n = norm(kreuz(sub(p1, p0), sub(p2, p0))); if (!n) return;
      let I = [0, 1, 2]; if (o.hint && dot(n, o.hint) < 0) { I = [0, 2, 1]; n = [-n[0], -n[1], -n[2]]; }
      const pts = [p0, p1, p2];
      for (const i of I) { const p = pts[i], nn = o.n ? o.n[i] : n, uv = o.uv ? o.uv[i] : proj(p, n), k = S.dim * (tint ? tint(p) : 1), f = S.farbe;
        P.push(p[0], p[1], p[2]); N.push(nn[0], nn[1], nn[2]); U.push(uv[0], uv[1]); C.push(f[0] * k, f[1] * k, f[2] * k); }
    },
    quad(p0, p1, p2, p3, o = {}) {
      const pick = ix => ({ hint: o.hint, n: o.n && ix.map(i => o.n[i]), uv: o.uv && ix.map(i => o.uv[i]) });
      b.tri(p0, p1, p2, pick([0, 1, 2])); b.tri(p0, p2, p3, pick([0, 2, 3]));
    },
    /** Fertige three-Geometrie (schon an Ort und Stelle) übernehmen. */
    geo(g) { const q = g.index ? g.toNonIndexed() : g, pa = q.attributes.position, na = q.attributes.normal, ua = q.attributes.uv, v = (a, i) => [a.getX(i), a.getY(i), a.getZ(i)];
      for (let i = 0; i < pa.count; i += 3) b.tri(v(pa, i), v(pa, i + 1), v(pa, i + 2), { n: na && [v(na, i), v(na, i + 1), v(na, i + 2)], uv: ua && [[ua.getX(i), ua.getY(i)], [ua.getX(i + 1), ua.getY(i + 1)], [ua.getX(i + 2), ua.getY(i + 2)]] });
      if (q !== g) q.dispose(); g.dispose(); },
    get dreiecke() { return P.length / 9; },
    bau(mat, gruppe, schatten = true) {
      if (!P.length) return null;
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
      const m = new THREE.Mesh(g, mat); m.castShadow = schatten && !mat.transparent; m.receiveShadow = true; gruppe.add(m); return m;
    },
  };
  return b;
}

/** Quader mit gefasten Kanten (Fase f): 6 Flächen, 12 Fasen, 8 Eckdreiecke. M = Mitte, Maße w, h, d. */
function fasebox(b, M, w, h, d, f) {
  const H = [w / 2, h / 2, d / 2]; f = Math.min(f, H[0] * 0.45, H[1] * 0.45, H[2] * 0.45);
  const v = (a, s) => [0, 1, 2].map(i => M[i] + s[i] * (i === a ? H[i] : H[i] - f));
  const rel = ps => { const c = [0, 0, 0]; for (const p of ps) for (let i = 0; i < 3; i++) c[i] += (p[i] - M[i]) / ps.length; return c; };
  const S3 = (a, sa, s1, s2) => { const s = [0, 0, 0]; s[a] = sa; s[(a + 1) % 3] = s1; s[(a + 2) % 3] = s2; return s; };
  for (let a = 0; a < 3; a++) {
    for (const sa of [-1, 1]) { const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s1, s2]) => v(a, S3(a, sa, s1, s2))); b.quad(q[0], q[1], q[2], q[3], { hint: rel(q) }); }
    const bx = (a + 1) % 3, cx = (a + 2) % 3;
    for (const sa of [-1, 1]) for (const sb of [-1, 1]) { const p = (axis, sc) => { const s = [0, 0, 0]; s[a] = sa; s[bx] = sb; s[cx] = sc; return v(axis, s); };
      const q = [p(a, -1), p(a, 1), p(bx, 1), p(bx, -1)]; b.quad(q[0], q[1], q[2], q[3], { hint: rel(q) }); }
  }
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) { const s = [sx, sy, sz], q = [v(0, s), v(1, s), v(2, s)]; b.tri(q[0], q[1], q[2], { hint: rel(q) }); }
}

/** Profil (Polygon [d, y], gegen den Uhrzeigersinn) rings um einen Quadratring der Halbbreite hw: Gesimse, Basis, Halsring. */
function ring(b, M, hw, prof) {
  const n = prof.length;
  for (let i = 0; i < n; i++) {
    const [d0, y0] = prof[i], [d1, y1] = prof[(i + 1) % n], dd = d1 - d0, dy = y1 - y0; if (Math.abs(dd) + Math.abs(dy) < 1e-9) continue;
    const r0 = hw + d0, r1 = hw + d1;
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2, nx = Math.sin(a), nz = Math.cos(a), tx = Math.cos(a), tz = -Math.sin(a), P = (r, y, u) => [M[0] + nx * r + tx * u, y, M[2] + nz * r + tz * u];
      b.quad(P(r0, y0, -r0), P(r0, y0, r0), P(r1, y1, r1), P(r1, y1, -r1), { hint: [nx * dy, -dd, nz * dy] }); }
  }
}

/** Dasselbe rund: Profil um einen Kreis vom Radius R, Achse nz, Ebene e1/e2 (Lünette des Zifferblatts). */
function kreis(b, C, e1, e2, nz, R, prof, seg) {
  const n = prof.length;
  for (let i = 0; i < n; i++) {
    const [d0, y0] = prof[i], [d1, y1] = prof[(i + 1) % n], dd = d1 - d0, dy = y1 - y0; if (Math.abs(dd) + Math.abs(dy) < 1e-9) continue;
    for (let j = 0; j < seg; j++) { const a0 = j / seg * PI2, a1 = (j + 1) / seg * PI2, am = (a0 + a1) / 2;
      const P = (a, r, y) => { const c = Math.cos(a), s = Math.sin(a); return [C[0] + (e1[0] * c + e2[0] * s) * r + nz[0] * y, C[1] + (e1[1] * c + e2[1] * s) * r + nz[1] * y, C[2] + (e1[2] * c + e2[2] * s) * r + nz[2] * y]; };
      const rad = [e1[0] * Math.cos(am) + e2[0] * Math.sin(am), e1[1] * Math.cos(am) + e2[1] * Math.sin(am), e1[2] * Math.cos(am) + e2[2] * Math.sin(am)];
      b.quad(P(a0, R + d0, y0), P(a1, R + d0, y0), P(a1, R + d1, y1), P(a0, R + d1, y1), { hint: add(mul(rad, dy), mul(nz, -dd)) }); }
  }
}

/** Seite k (0 = Süd, 1 = Ost, 2 = Nord, 3 = West): p(u, y, d) mit u in Metern, q(fu, y, d) mit fu = -1…1 über die Breite. */
function seite(k, Hf, ch = 0) {
  const a = k * Math.PI / 2, n = [Math.sin(a), 0, Math.cos(a)], t = [Math.cos(a), 0, -Math.sin(a)];
  const p = (u, y, d = 0) => { const r = Hf(y) + d; return [n[0] * r + t[0] * u, y, n[2] * r + t[2] * u]; };
  return { p, q: (fu, y, d = 0) => p(fu * (Hf(y) - ch), y, d), n, t };
}

/** Kasten an einer Seite zwischen u0…u1, y0…y1, d0…d1 (d = Abstand vor der Fläche); skip: l r t b lässt Seiten weg. */
function kasten(b, g, S, u0, u1, y0, y1, d0, d1, skip = '') {
  const Q = (a, c, e, f, hint) => b.quad(a, c, e, f, { hint });
  Q(g(u0, y0, d1), g(u1, y0, d1), g(u1, y1, d1), g(u0, y1, d1), S.n);
  if (!skip.includes('l')) Q(g(u0, y0, d0), g(u0, y0, d1), g(u0, y1, d1), g(u0, y1, d0), mul(S.t, -1));
  if (!skip.includes('r')) Q(g(u1, y0, d0), g(u1, y0, d1), g(u1, y1, d1), g(u1, y1, d0), S.t);
  if (!skip.includes('t')) Q(g(u0, y1, d0), g(u1, y1, d0), g(u1, y1, d1), g(u0, y1, d1), [0, 1, 0]);
  if (!skip.includes('b')) Q(g(u0, y0, d0), g(u1, y0, d0), g(u1, y0, d1), g(u0, y0, d1), [0, -1, 0]);
}

/** Konsole: konvexes Profil [d, y] (gegen den Uhrzeigersinn) zwischen u0 und u1 ausgezogen. */
function strebe(b, S, u0, u1, poly) {
  const g = S.p, m = poly.length;
  for (let i = 1; i < m - 1; i++) { b.tri(g(u1, poly[0][1], poly[0][0]), g(u1, poly[i][1], poly[i][0]), g(u1, poly[i + 1][1], poly[i + 1][0]), { hint: S.t });
    b.tri(g(u0, poly[0][1], poly[0][0]), g(u0, poly[i][1], poly[i][0]), g(u0, poly[i + 1][1], poly[i + 1][0]), { hint: mul(S.t, -1) }); }
  for (let i = 0; i < m; i++) { const [d0, y0] = poly[i], [d1, y1] = poly[(i + 1) % m];
    b.quad(g(u0, y0, d0), g(u1, y0, d0), g(u1, y1, d1), g(u0, y1, d1), { hint: add(mul(S.n, y1 - y0), [0, -(d1 - d0), 0]) }); }
}

/** Geschweiftes vierseitiges Dach: glatte Normalen entlang der Kurve, scharfe Grate, Stehfalze und Gratleisten. */
function dach(b, y0, hoch, w0, fein) {
  const NS = fein ? 16 : 8, w = t => w0 * Math.pow(1 - t, 1.55), dw = t => -1.55 * w0 * Math.pow(1 - t, 0.55) / hoch;
  for (let k = 0; k < 4; k++) {
    const a = k * Math.PI / 2, n = [Math.sin(a), 0, Math.cos(a)], tk = [Math.cos(a), 0, -Math.sin(a)];
    const G = (f, t) => [n[0] * w(t) + tk[0] * f * w(t), y0 + hoch * t, n[2] * w(t) + tk[2] * f * w(t)];
    const Nn = (f, t) => norm(kreuz(tk, [(n[0] + tk[0] * f) * dw(t), 1, (n[2] + tk[2] * f) * dw(t)])) || [0, 1, 0];
    for (let i = 0; i < NS; i++) { const t0 = i / NS, t1 = (i + 1) / NS;
      b.quad(G(-1, t0), G(1, t0), G(1, t1), G(-1, t1), { n: [Nn(-1, t0), Nn(1, t0), Nn(1, t1), Nn(-1, t1)], hint: n }); }
    if (fein) for (const fs of [-0.5, 0, 0.5]) for (let i = 0; i < NS; i++) { const t0 = i / NS, t1 = (i + 1) / NS; if (w(t1) < 0.11) break;
      const bw = 0.011, L = t => G(fs - bw / w(t), t), R = t => G(fs + bw / w(t), t), T = t => add(G(fs, t), mul(Nn(fs, t), 0.013));
      b.quad(L(t0), L(t1), T(t1), T(t0), { hint: add(Nn(fs, t0), mul(tk, -1)) }); b.quad(R(t0), R(t1), T(t1), T(t0), { hint: add(Nn(fs, t0), tk) }); }
  }
  // Gratleisten an den vier Kanten
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) for (let i = 0; i < NS; i++) { const t0 = i / NS, t1 = (i + 1) / NS; if (w(t1) < 0.03) break;
    const e = 0.02, r = [sx / Math.SQRT2, 0, sz / Math.SQRT2], Cn = t => [sx * w(t), y0 + hoch * t, sz * w(t)];
    const L = t => [sx * (w(t) - e), y0 + hoch * t, sz * w(t)], R = t => [sx * w(t), y0 + hoch * t, sz * (w(t) - e)], T = t => add(add(Cn(t), mul(r, 0.017)), [0, 0.004, 0]);
    b.quad(L(t0), L(t1), T(t1), T(t0), { hint: add(r, [0, 0.3, 0]) }); b.quad(R(t0), R(t1), T(t1), T(t0), { hint: add(r, [0, 0.3, 0]) }); }
}

// ---------- Texturen (Canvas, feste Zufallsfolge) ----------
const rundum = (w, h, x, y, R, fn) => { for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) if (x + dx + R > 0 && x + dx - R < w && y + dy + R > 0 && y + dy - R < h) fn(x + dx, y + dy); };
function wolken(c, w, h, r, n, hell, dunkel) {
  for (let i = 0; i < n; i++) { const x = r() * w, y = r() * h, R = 24 + r() * 56, col = r() > 0.5 ? hell : dunkel;
    rundum(w, h, x, y, R, (px, py) => { const g = c.createRadialGradient(px, py, 0, px, py, R); g.addColorStop(0, col); g.addColorStop(1, 'rgba(128,128,128,0)'); c.fillStyle = g; c.fillRect(px - R, py - R, 2 * R, 2 * R); }); }
}
function malGranit(c, w, h) { // helles Korn mit Glimmer, Wolken, feine Flecken
  const r = zufall(11); c.fillStyle = '#cdcac4'; c.fillRect(0, 0, w, h);
  wolken(c, w, h, r, 14, 'rgba(255,252,246,0.16)', 'rgba(74,68,64,0.15)');
  const pal = ['#8d8a86', '#f4f2ee', '#a89f98', '#5e5b58', '#d9b8a8', '#bcb9b2', '#7a7774'];
  for (let i = 0; i < 2800; i++) { c.globalAlpha = 0.3 + r() * 0.5; c.fillStyle = pal[Math.floor(r() * pal.length)]; const s = r() < 0.8 ? 1 : 2; c.fillRect(Math.floor(r() * w), Math.floor(r() * h), s, s + (r() < 0.2 ? 1 : 0)); }
  c.globalAlpha = 1;
}
function malZink(c, w, h) { // helles Blech: Patina-Wolken, senkrechte Laufspuren, Korn
  const r = zufall(23); c.fillStyle = '#dadddd'; c.fillRect(0, 0, w, h);
  wolken(c, w, h, r, 12, 'rgba(150,170,164,0.14)', 'rgba(70,78,82,0.12)');
  for (let i = 0; i < 70; i++) { const x = Math.floor(r() * w), y = r() * h, l = 40 + r() * 170; c.fillStyle = r() < 0.7 ? `rgba(60,66,70,${0.03 + r() * 0.07})` : `rgba(255,255,255,${0.05 + r() * 0.08})`; c.fillRect(x, y, 1 + Math.floor(r() * 2), l); if (y + l > h) c.fillRect(x, y - h, 1, l); }
  for (let i = 0; i < 1600; i++) { c.fillStyle = r() < 0.5 ? 'rgba(40,46,50,0.12)' : 'rgba(255,255,255,0.14)'; c.fillRect(Math.floor(r() * w), Math.floor(r() * h), 1, 1); }
}
function malLack(c, w, h) { // dunkelgrauer Lack: feine Körnung, ein paar Kratzer und Streifen
  const r = zufall(37); c.fillStyle = '#d2d3d6'; c.fillRect(0, 0, w, h);
  wolken(c, w, h, r, 8, 'rgba(255,255,255,0.10)', 'rgba(40,44,50,0.12)');
  for (let i = 0; i < 40; i++) { c.fillStyle = `rgba(30,34,40,${0.04 + r() * 0.08})`; c.fillRect(Math.floor(r() * w), r() * h, 1, 20 + r() * 60); }
  for (let i = 0; i < 900; i++) { c.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.10)' : 'rgba(255,255,255,0.12)'; c.fillRect(Math.floor(r() * w), Math.floor(r() * h), 1, 1); }
  for (let i = 0; i < 6; i++) { c.strokeStyle = 'rgba(230,232,236,0.35)'; c.lineWidth = 1; c.beginPath(); const x = r() * w, y = r() * h; c.moveTo(x, y); c.lineTo(x + (r() - 0.5) * 30, y + (r() - 0.5) * 30); c.stroke(); }
}
function malPlakette(c, w, h) { // Messing mit Rahmenlinie und erhabener Jahreszahl
  const g = c.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#d2ab52'); g.addColorStop(0.5, '#b88f3a'); g.addColorStop(1, '#9c7a2e'); c.fillStyle = g; c.fillRect(0, 0, w, h);
  const r = zufall(41); for (let i = 0; i < 500; i++) { c.fillStyle = r() < 0.5 ? 'rgba(60,40,10,0.12)' : 'rgba(255,235,170,0.12)'; c.fillRect(Math.floor(r() * w), Math.floor(r() * h), 1, 1); }
  c.strokeStyle = '#5a4112'; c.lineWidth = 4; c.strokeRect(9, 9, w - 18, h - 18); c.strokeStyle = 'rgba(255,236,170,0.55)'; c.lineWidth = 1.5; c.strokeRect(14, 14, w - 28, h - 28);
  c.font = `bold ${Math.round(h * 0.56)}px Georgia, "Times New Roman", serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillStyle = 'rgba(255,238,180,0.85)'; c.fillText('1873', w / 2 - 1.5, h / 2 + 3 - 1.5); c.fillStyle = '#4a3410'; c.fillText('1873', w / 2, h / 2 + 3);
}
function malSchatten(c, w, h) { // weicher Fleck um den Fuß: die Fläche selbst liegt unter dem Granit
  c.clearRect(0, 0, w, h); const a = w * 0.5 * (1.4 / 2.56); c.shadowColor = 'rgba(0,0,0,0.85)'; c.shadowBlur = w * 0.14; c.fillStyle = '#000'; c.fillRect(w / 2 - a, h / 2 - a, 2 * a, 2 * a);
}
/** Zifferblatt für eine 0,80-m-Platte. glow = Leuchtkarte für die Nacht (nur das Blatt hell, Ziffern und Zeiger schwarz). */
function malUhr(c, w, h, glow) {
  const s = w / 0.8, cx = w / 2, cy = h / 2, R = 0.35 * s, d = new Date(), m = d.getMinutes(), hr = d.getHours() % 12 + m / 60;
  if (glow) { c.fillStyle = '#000'; c.fillRect(0, 0, w, h); } else { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#8b9195'); g.addColorStop(1, '#6f7579'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    const r = zufall(53); for (let i = 0; i < 500; i++) { c.fillStyle = r() < 0.5 ? 'rgba(30,36,40,0.10)' : 'rgba(255,255,255,0.12)'; c.fillRect(Math.floor(r() * w), Math.floor(r() * h), 1, 1); }
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { c.fillStyle = '#4d5256'; c.beginPath(); c.arc(cx + x * 0.37 * s, cy + y * 0.37 * s, 0.012 * s, 0, PI2); c.fill(); } }
  const bg = c.createRadialGradient(cx, cy - R * 0.2, R * 0.1, cx, cy, R);
  if (glow) { bg.addColorStop(0, '#ffffff'); bg.addColorStop(0.75, '#fff2dc'); bg.addColorStop(1, '#f0d9b0'); } else { bg.addColorStop(0, '#f8f5ee'); bg.addColorStop(0.75, '#eee9dd'); bg.addColorStop(1, '#d6cfbf'); }
  c.fillStyle = bg; c.beginPath(); c.arc(cx, cy, R, 0, PI2); c.fill();
  if (!glow) { const r = zufall(59); c.save(); c.beginPath(); c.arc(cx, cy, R, 0, PI2); c.clip(); // Alterungsflecken, unten etwas Dreck
    for (let i = 0; i < 7; i++) { const x = cx + (r() - 0.5) * R * 1.6, y = cy + (r() - 0.3) * R * 1.6, q = R * (0.18 + r() * 0.25), g = c.createRadialGradient(x, y, 0, x, y, q); g.addColorStop(0, 'rgba(150,125,80,0.10)'); g.addColorStop(1, 'rgba(150,125,80,0)'); c.fillStyle = g; c.fillRect(x - q, y - q, 2 * q, 2 * q); }
    const g = c.createLinearGradient(0, cy + R * 0.5, 0, cy + R); g.addColorStop(0, 'rgba(90,80,60,0)'); g.addColorStop(1, 'rgba(90,80,60,0.16)'); c.fillStyle = g; c.fillRect(cx - R, cy + R * 0.5, 2 * R, R * 0.5); c.restore(); }
  const tinte = glow ? '#000' : '#1d1e21'; c.strokeStyle = tinte; c.fillStyle = tinte; c.lineCap = 'butt';
  c.lineWidth = 0.004 * s; c.beginPath(); c.arc(cx, cy, 0.326 * s, 0, PI2); c.stroke();
  for (let i = 0; i < 60; i++) { const a = i / 60 * PI2, r1 = (i % 5 ? 0.304 : 0.28) * s, r2 = 0.324 * s; c.lineWidth = (i % 5 ? 0.004 : 0.011) * s; c.beginPath(); c.moveTo(cx + Math.sin(a) * r1, cy - Math.cos(a) * r1); c.lineTo(cx + Math.sin(a) * r2, cy - Math.cos(a) * r2); c.stroke(); }
  c.font = `bold ${Math.round(0.078 * s)}px Georgia, "Times New Roman", serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
  for (let i = 1; i <= 12; i++) { const a = i / 12 * PI2, rn = 0.215 * s; c.fillText(String(i), cx + Math.sin(a) * rn, cy - Math.cos(a) * rn + 0.004 * s); }
  const zeiger = (a, len, tail, wb, wt, lanze, ox, oy, farbe) => { c.save(); c.translate(cx + ox, cy + oy); c.rotate(a); c.fillStyle = farbe;
    c.beginPath(); c.moveTo(-wb / 2, 0); c.lineTo(-wt / 2, -len); c.lineTo(wt / 2, -len); c.lineTo(wb / 2, 0); c.lineTo(wb * 0.35, tail); c.lineTo(-wb * 0.35, tail); c.closePath(); c.fill();
    if (lanze) { c.beginPath(); c.moveTo(0, -len); c.lineTo(-wb * 1.1, -len * 0.74); c.lineTo(0, -len * 0.52); c.lineTo(wb * 1.1, -len * 0.74); c.closePath(); c.fill(); }
    c.beginPath(); c.arc(0, tail, wb * 0.75, 0, PI2); c.fill(); c.restore(); };
  for (const [ox, oy, farbe] of glow ? [[0, 0, '#000']] : [[0.006 * s, 0.009 * s, 'rgba(0,0,0,0.2)'], [0, 0, '#1b1c1f']]) {
    zeiger(hr / 12 * PI2, 0.19 * s, 0.07 * s, 0.017 * s, 0.009 * s, true, ox, oy, farbe); zeiger(m / 60 * PI2, 0.285 * s, 0.085 * s, 0.012 * s, 0.006 * s, false, ox, oy, farbe); }
  c.fillStyle = glow ? '#000' : '#1b1c1f'; c.beginPath(); c.arc(cx, cy, 0.02 * s, 0, PI2); c.fill();
  if (!glow) { c.fillStyle = '#b08a3a'; c.beginPath(); c.arc(cx, cy, 0.009 * s, 0, PI2); c.fill(); }
}

/** @param {import('./types').Ctx} X */
export function initLandmarks(X) {
  const { THREE, scene, player, TH, solidAt, canvasTex, world } = X, opts = X.opts || {};
  const poi = { x: -196, z: 427, fest: true };
  const NAH = 800, WEG = 950;
  let grp = null, clockTex = null, glowTex = null, dial = null, lastMin = -1, scanT = 0, glow = 0, gebautFein = true, nassM = [], nassW = 0;
  const fein = () => opts.quality !== 'niedrig' && !opts.potato;
  const boden = (x = poi.x, z = poi.z) => { const y = X.surfAt ? X.surfAt(x, z, TH(x, z) + 2) : TH(x, z); return Number.isFinite(y) ? y : TH(x, z); };

  function build() {
    const F = gebautFein = fein(), g = new THREE.Group(); g.name = 'uhrtuermchen';
    // ---- Materialien ----
    const tex = (w, h, fn) => { const t = canvasTex(w, h, fn); return t; };
    const std = (o, l) => F ? new THREE.MeshStandardMaterial({ vertexColors: true, ...o }) : new THREE.MeshLambertMaterial({ vertexColors: true, ...l });
    const tG = F ? tex(256, 256, malGranit) : null, tZ = F ? tex(256, 256, malZink) : null, tL = F ? tex(128, 128, malLack) : null;
    const mGranit = std({ map: tG, bumpMap: tG, bumpScale: 1.1, roughness: 0.9, metalness: 0 }, {});
    const mLack = std({ map: tL, roughness: 0.5, metalness: 0.25 }, {});
    const mZink = std({ map: tZ, bumpMap: tZ, bumpScale: 0.6, roughness: 0.52, metalness: 0.25 }, {});
    const mMessing = std({ roughness: 0.32, metalness: 0.6 }, {});
    const DS = F ? 512 : 256;
    clockTex = canvasTex(DS, DS, (c, w, h) => malUhr(c, w, h, false)); glowTex = canvasTex(DS, DS, (c, w, h) => malUhr(c, w, h, true));
    for (const t of [clockTex, glowTex]) t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    dial = F ? new THREE.MeshStandardMaterial({ vertexColors: true, map: clockTex, emissiveMap: glowTex, emissive: 0xffd9a0, emissiveIntensity: 0, roughness: 0.6, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })
      : new THREE.MeshLambertMaterial({ vertexColors: true, map: clockTex, emissiveMap: glowTex, emissive: 0xffd9a0, emissiveIntensity: 0 });
    nassM = [[mGranit, mGranit.roughness, 0.22], [mLack, mLack.roughness, 0.12], [mZink, mZink.roughness, 0.08]]; nassW = -1; // Nässe: dunkler und glatter
    lastMin = new Date().getMinutes(); glow = world && world.night ? 1 : 0; dial.emissiveIntensity = glow * 0.95;
    // ---- Sammler: Schmutz am Fuß (Spritzwasser) färbt Granit und Lack dunkler ----
    const bG = sammel(THREE, 0.5, 101, p => 1 - 0.3 * Math.exp(-(p[1] + 0.1) / 0.35));
    const bL = sammel(THREE, 0.8, 202, p => 1 - 0.22 * Math.exp(-(p[1] - 0.58) / 0.5));
    const bZ = sammel(THREE, 1.0, 303, () => 1.3), // Zink etwas aufgehellt: Metall verliert Diffusanteil
       bM = sammel(THREE, 1, 404), bD = sammel(THREE, 1, 505), bP = sammel(THREE, 1, 606), bGl = sammel(THREE, 1, 707), bS = sammel(THREE, 1, 808);
    const Y = (prof, y0) => prof.map(([d, y]) => [d, y + y0]), O = [0, 0, 0];
    const Hs = y => 0.215 - 0.03 * (y - 0.84) / 2.46, CH = 0.022, DR = -0.016, HK = 0.5;

    // ---- Granitsockel, zweistufig ----
    bG.teil(0xa9a59f, 0.04); fasebox(bG, [0, 0.09, 0], 1.4, 0.34, 1.4, 0.03);
    bG.teil(0xb3afa9, 0.04); fasebox(bG, [0, 0.42, 0], 1.06, 0.32, 1.06, 0.025);

    // ---- Säule: Basisprofil, Schaft mit gerahmten Füllungen, Halsring, Kragprofil, Konsolen ----
    bL.teil(0x50555c, 0.03);
    ring(bL, O, 0.215, Y([[-0.03, 0], [0.105, 0], [0.105, 0.025], [0.085, 0.045], [0.085, 0.075], [0.07, 0.09], [0.07, 0.15], [0.035, 0.19], [0.035, 0.215], [0.012, 0.235], [0, 0.26], [-0.03, 0.26]], 0.58));
    const SY = [0.84, 1.0, 2.45, 2.56, 3.15, 3.3], PANEL = [[SY[1], SY[2]], [SY[3], SY[4]]], BAND = [[SY[0], SY[1]], [SY[2], SY[3]], [SY[4], SY[5]]], FU = 0.74;
    const sides = [0, 1, 2, 3].map(k => seite(k, Hs, CH));
    for (let k = 0; k < 4; k++) {
      const S = sides[k], q = S.q, p = S.p; bL.teil(0x50555c, 0.05);
      for (const [y0, y1] of BAND) kasten(bL, q, S, -1, 1, y0, y1, DR, 0, 'lr');
      PANEL.forEach(([y0, y1], i) => {
        kasten(bL, q, S, -1, -FU, y0, y1, DR, 0, 'ltb'); kasten(bL, q, S, FU, 1, y0, y1, DR, 0, 'rtb');
        bL.S.dim = 0.9; bL.quad(q(-FU, y0, DR), q(FU, y0, DR), q(FU, y1, DR), q(-FU, y1, DR), { hint: S.n }); bL.S.dim = 1; // vertiefter Grund
        if (i === 1 || k >= 2) kasten(bL, q, S, -0.5, 0.5, y0 + (i ? 0.08 : 0.15), y1 - (i ? 0.08 : 0.15), DR, DR + 0.009);
      });
      // Eckfasen über die ganze Schafthöhe
      const N = sides[(k + 1) % 4]; bL.quad(q(1, SY[0], 0), N.q(-1, SY[0], 0), N.q(-1, SY[5], 0), q(1, SY[5], 0), { hint: add(S.n, N.n) });
      if (k === 0) { // Wartungstür mit Zarge, Füllung, Griff, Schlüsselloch und Bändern
        bL.teil(0x3f4348, 0.03); kasten(bL, p, S, -0.092, 0.092, 1.1, 1.96, DR, DR + 0.006); kasten(bL, p, S, -0.058, 0.058, 1.2, 1.86, DR + 0.006, DR + 0.011);
        bL.teil(0x575c63, 0.03); kasten(bL, p, S, -0.114, -0.092, 1.085, 1.985, DR, 0); kasten(bL, p, S, 0.092, 0.114, 1.085, 1.985, DR, 0);
        kasten(bL, p, S, -0.092, 0.092, 1.96, 1.985, DR, 0); kasten(bL, p, S, -0.092, 0.092, 1.085, 1.1, DR, 0);
        bL.teil(0x101114, 0); kasten(bL, p, S, 0.059, 0.071, 1.38, 1.41, DR + 0.011, DR + 0.0125);
        bM.teil(0xb8923f, 0.05); kasten(bM, p, S, 0.056, 0.07, 1.46, 1.58, DR + 0.011, DR + 0.026); for (const y of [1.2, 1.8]) kasten(bM, p, S, -0.1, -0.084, y, y + 0.06, DR + 0.004, DR + 0.02);
      }
      if (k === 1) { // Messingplakette „1873“
        bM.teil(0xb8923f, 0.05); kasten(bM, p, S, -0.108, 0.108, 1.495, 1.605, DR, DR + 0.006);
        if (F) bP.quad(p(-0.097, 1.5, DR + 0.009), p(0.097, 1.5, DR + 0.009), p(0.097, 1.6, DR + 0.009), p(-0.097, 1.6, DR + 0.009), { hint: S.n, uv: [[0, 0], [1, 0], [1, 1], [0, 1]] });
      }
    }
    ring(bL, O, Hs(3.3), Y([[-0.03, 0], [0.03, 0], [0.05, 0.012], [0.05, 0.04], [0.035, 0.06], [0.06, 0.075], [0.075, 0.09], [0.075, 0.115], [0.06, 0.13], [0.03, 0.14], [0.03, 0.2], [-0.03, 0.2]], 3.3));
    ring(bL, O, 0.215, Y([[-0.03, 0], [0, 0], [0.01, 0.05], [0.04, 0.1], [0.09, 0.16], [0.16, 0.23], [0.22, 0.31], [0.265, 0.38], [0.285, 0.42], [0.285, 0.45], [-0.03, 0.45]], 3.5));
    for (let k = 0; k < 4; k++) { const S = seite(k, () => 0.215); bL.teil(0x4a4f56, 0.04); for (const u of [-0.3, 0.3]) strebe(bL, S, u - 0.032, u + 0.032, [[0, 3.6], [0.09, 3.64], [0.19, 3.74], [0.28, 3.86], [0.28, 3.95], [0, 3.95]]); }

    // ---- Uhrkopf aus Zinkblech ----
    bZ.teil(0xa9afb2, 0.03); fasebox(bZ, [0, 4.425, 0], 1.0, 0.95, 1.0, 0.02);
    bZ.teil(0x9ca2a5, 0.03); ring(bZ, O, HK, Y([[-0.02, 0], [0.025, 0], [0.025, 0.02], [0.04, 0.035], [0.04, 0.06], [0.02, 0.075], [0.02, 0.09], [-0.02, 0.09]], 3.95));
    bZ.teil(0xa1a7aa, 0.03); ring(bZ, O, HK, Y([[-0.03, 0], [0, 0], [0.012, 0.02], [0.03, 0.04], [0.07, 0.065], [0.14, 0.08], [0.175, 0.09], [0.175, 0.115], [0.155, 0.13], [0.155, 0.15], [0.172, 0.162], [0.172, 0.18], [-0.03, 0.18]], 4.82));
    const seg = F ? 28 : 16, LUN = [[0, 0], [0.034, 0], [0.034, 0.008], [0.026, 0.015], [0.012, 0.016], [0, 0.01]], YC = 4.42;
    for (let k = 0; k < 4; k++) {
      const S = seite(k, () => HK), a = k * Math.PI / 2, ek = k % 2 ? [0.015, 0.8, 0.8] : [0.8, 0.8, 0.015];
      bZ.teil(0x9fa6a9, 0.04); fasebox(bZ, S.p(0, YC, 0.0075), ek[0], ek[1], ek[2], 0.005);            // quadratische Platte
      bZ.teil(0x7f868b, 0.03); kreis(bZ, S.p(0, YC, 0.02), S.t, [0, 1, 0], S.n, 0.337, LUN, seg);          // Lünette
      bD.teil(0xffffff, 0); bD.quad(S.p(-0.4, YC - 0.4, 0.022), S.p(0.4, YC - 0.4, 0.022), S.p(0.4, YC + 0.4, 0.022), S.p(-0.4, YC + 0.4, 0.022), { hint: S.n, uv: [[0, 0], [1, 0], [1, 1], [0, 1]] });
      if (F) { const gl = new THREE.CircleGeometry(0.335, seg); gl.applyMatrix4(new THREE.Matrix4().makeRotationY(a).setPosition(...S.p(0, YC, 0.032))); bGl.teil(0xffffff, 0); bGl.geo(gl); }
    }

    // ---- Dach: Traufe, geschweifte Haube mit Stehfalzen, Stange und Kugel ----
    bZ.teil(0x8a9094, 0.03); dach(bZ, 5.0, 1.0, 0.645, F);
    bM.teil(0xc2a04a, 0.04); { const c1 = new THREE.CylinderGeometry(0.03, 0.044, 0.05, 10); c1.translate(0, 5.99, 0); bM.geo(c1); const c2 = new THREE.CylinderGeometry(0.011, 0.015, 0.17, 8); c2.translate(0, 6.07, 0); bM.geo(c2);
      const c3 = new THREE.CylinderGeometry(0.036, 0.02, 0.026, 10); c3.translate(0, 6.148, 0); bM.geo(c3); bM.teil(0xe0b04c, 0.02); const sp = new THREE.SphereGeometry(0.076, 16, 10); sp.translate(0, 6.224, 0); bM.geo(sp); }

    // ---- Kontaktschatten: Gitter über dem Boden, folgt dem Gefälle ----
    if (F) { const g0 = boden(), R = 1.28, n = 8, hy = (i, j) => { const dy = boden(poi.x - R + i * 2 * R / n, poi.z - R + j * 2 * R / n) - g0; return (Math.abs(dy) < 0.4 ? dy : 0) + 0.03; };
      const Pt = (i, j) => [-R + i * 2 * R / n, hy(i, j), -R + j * 2 * R / n], Uv = (i, j) => [i / n, j / n];
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) bS.quad(Pt(i, j), Pt(i, j + 1), Pt(i + 1, j + 1), Pt(i + 1, j), { hint: [0, 1, 0], uv: [Uv(i, j), Uv(i, j + 1), Uv(i + 1, j + 1), Uv(i + 1, j)] }); bS.teil(0xffffff, 0); }
    const sh = F ? new THREE.MeshBasicMaterial({ vertexColors: true, map: tex(256, 256, malSchatten), transparent: true, opacity: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }) : null;
    const gl = F ? new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.15, roughness: 0.04, metalness: 0, depthWrite: false }) : null;
    const pl = F ? new THREE.MeshStandardMaterial({ vertexColors: true, map: tex(256, 128, malPlakette), roughness: 0.4, metalness: 0.5 }) : null;

    bG.bau(mGranit, g); bL.bau(mLack, g); bZ.bau(mZink, g); bM.bau(mMessing, g); bD.bau(dial, g); if (F) { bP.bau(pl, g); bGl.bau(gl, g); bS.bau(sh, g, false); }
    g.userData.dreiecke = bG.dreiecke + bL.dreiecke + bZ.dreiecke + bM.dreiecke + bD.dreiecke + bP.dreiecke + bGl.dreiecke + bS.dreiecke;
    g.position.set(poi.x, boden(), poi.z);
    scene.add(g); return g;
  }
  function drop() { scene.remove(grp); disposeHierarchy(grp); grp = null; clockTex = null; glowTex = null; dial = null; nassM = []; }

  // Standort (12.11.2026): Mitten auf dem Bornheimer Wochenmarkt-Platz vor der Arnsburger Straße (~50 m nordöstlich,
  // x: -196, z: 427, 12,9 m Abstand zu den Häuserfassaden auf beiden Seiten).
  const frei = (x, z) => !solidAt || (solidAt(x, z) < 0 && solidAt(x + 1.8, z) < 0 && solidAt(x - 1.8, z) < 0 && solidAt(x, z + 1.8) < 0 && solidAt(x, z - 1.8) < 0);
  function standort() {
    for (const [x, z] of [[-196, 427], [-194, 425], [-198, 429]]) if (frei(x, z)) return { x, z };
    return { x: -196, z: 427 };
  }
  function update(dt) {
    if (grp && dial) { const ziel = world && world.night ? 1 : 0; if (Math.abs(glow - ziel) > 0.002) { glow += (ziel - glow) * Math.min(1, (dt || 0) * 2); dial.emissiveIntensity = glow * 0.95; } } // Nachtglühen weich
    if (grp) { const w = Math.round(((X.weather && X.weather.wet) || 0) * 50) / 50; if (w !== nassW) { nassW = w; for (const [m, r, k] of nassM) { m.color.setScalar(1 - k * w); if (r !== undefined) m.roughness = r * (1 - 0.4 * w); } } }
    scanT -= dt; if (scanT > 0) return; scanT = 1;
    if (!poi.fest) { const s = standort(); if (s) { poi.x = s.x; poi.z = s.z; poi.fest = true; if (grp) grp.position.set(poi.x, boden(), poi.z); } }
    if (grp && gebautFein !== fein()) drop(); // Grafikstufe gewechselt: neu bauen
    const d2 = (player.pos.x - poi.x) ** 2 + (player.pos.z - poi.z) ** 2;
    if (!grp && d2 < NAH * NAH) grp = build();
    else if (grp && d2 > WEG * WEG) drop();
    if (grp) { grp.position.y = boden(); const m = new Date().getMinutes(); if (m !== lastMin) { lastMin = m; for (const t of [clockTex, glowTex]) { const c = t.image; malUhr(c.getContext('2d'), c.width, c.height, t === glowTex); t.needsUpdate = true; } } }
  }
  return { update, get pos() { return poi; } };
}
