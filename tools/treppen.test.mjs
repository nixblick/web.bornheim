// Treppen mit Stufen (treppen.js) und Wege auf Stützmauern (tools/wege_stufen.py) ohne Browser, mit echten Kacheln.
//   node tools/treppen.test.mjs
import { readFileSync } from 'node:fs'; import assert from 'node:assert/strict'; import { initTreppen, gelaender, pfeiler } from '../treppen.js';
const dem = new Map(), datei = p => new URL('../' + p, import.meta.url);
function TH(x, z) { // wie game.js
  const tx = Math.floor(x / 500), tz = Math.floor(z / 500), k = tx + '_' + tz;
  if (!dem.has(k)) { const b = readFileSync(datei(`data/dem/${k}.bin`)); dem.set(k, Float32Array.from({ length: 126 * 126 }, (_, i) => b.readUInt16LE(i * 2) / 100 - 50)); }
  const H = dem.get(k), fx = (x - tx * 500) / 4, fz = (z - tz * 500) / 4, ix = Math.min(124, Math.floor(fx)), iz = Math.min(124, Math.floor(fz)), u = fx - ix, v = fz - iz;
  return (H[iz * 126 + ix] * (1 - u) + H[iz * 126 + ix + 1] * u) * (1 - v) + (H[(iz + 1) * 126 + ix] * (1 - u) + H[(iz + 1) * 126 + ix + 1] * u) * v; }
const K = k => JSON.parse(readFileSync(datei(`data/tiles/${k}.json`)));
// Künstliche Treppe: 2 m auf 4 m, daneben eine ebene
{ const r = { p: [[0, 0], [4, 0]], st: 12, tb: 2, hl: 1 }, e = { p: [[0, 9], [4, 9]], st: 5 }, T = initTreppen({ TH: (x, z) => z > 5 ? 0 : Math.min(2, Math.max(0, x / 2)), wege: () => [[r, 0], [e, 0]] }), t = T.lauf(r);
  assert.equal(t.Y.length, 12); assert.ok(Math.abs(t.Y[11] - 2) < 1e-6, 'letzte Stufe liegt oben'); assert.equal(T.lauf(e), null, 'ebene Treppe bleibt Weg');
  let alt = -1; for (let x = 0; x <= 4; x += 0.05) { const y = T.hoehe(x, 0); assert.ok(y >= alt - 1e-9 && y - Math.max(alt, 0) < 0.12, 'Lauf steigt ohne Sprung'); alt = y; }
  assert.equal(T.hoehe(2, 1.2), null, 'neben der Treppe gilt das Gelände'); assert.equal(T.hoehe(3.9, 0, 0.2), null, 'von unten nicht erreichbar');
  const n = T.netz([r, e]); assert.ok(n.stufen.length / 9 > 12 * 8 - 1 && n.gelaender.length > 0 && n.stufen.concat(n.gelaender).every(Number.isFinite)); }
// Straße am Fuß: auf der Fahrbahn (x < 1) liegt keine Stufe
{ const r = { p: [[0, 0], [4, 0]], st: 12 }, t = initTreppen({ TH: x => Math.min(2, Math.max(0, x / 2)), wege: () => undefined, fahrbahn: x => x < 1 }).lauf(r); assert.ok(t.S[0] >= 1 && t.rest[0][0][0] === 0 && t.rest[0][1][0] >= 1, 'Stufen auf der Fahrbahn'); }
// Echte Kacheln rund um Bornheim: Stufenhöhe, Lage über dem Gelände
let n = 0, g = 0; { const T = initTreppen({ TH, wege: () => undefined });
  for (const k of ['0_-1', '1_0', '1_1', '1_-2', '0_0']) for (const r of K(k).paths) if (r.st !== undefined) { n++; const t = T.lauf(r); if (!t) continue; g++; const h = (t.Y[t.Y.length - 1] - t.y0) / t.Y.length;
    assert.ok(h > 0.1 && h < 0.27, `Stufenhöhe ${h} bei ${r.p[0]}`); for (let i = 1; i < t.S.length; i++) assert.ok(t.S[i] > t.S[i - 1] && t.S[i] < t.L, `Auftritte bei ${r.p[0]}`); } }
assert.ok(g >= 20, `nur ${g} von ${n} Treppen mit Stufen`);
// Flache Treppen, deren Höhe im Raster verschmiert ist (tools/wege_stufen.py, flache): Stufen, der Weg oben schließt ohne Absatz an
{ const T = initTreppen({ TH, wege: () => undefined }); let f = 0; for (const k of ['0_-2', '1_2', '0_2', '-2_-3']) { const P = K(k).paths; for (const r of P) if (r.st !== undefined && r.ry) { const t = T.lauf(r), u = r.ry[0] > r.ry[r.ry.length - 1] ? 0 : r.p.length - 1, q = r.p[u]; assert.ok(t, `keine Stufen bei ${q}`); f++;
    for (const w of P) if (w.sm) w.p.forEach((v, i) => { if (v[0] === q[0] && v[1] === q[1] && w.el[i]) assert.ok(Math.abs(w.ry[i] - r.ry[u]) < 0.06, `Absatz bei ${q}`); }); } } assert.ok(f >= 5, `nur ${f} flache Treppen mit Stufen`); }
// Geländer: Pfosten und Stäbe, nichts unter dem Deck
{ const v = []; gelaender(v, [0, 5, 0], [4, 5, 0]); assert.ok(v.length / 9 === 6 * 8 && v.every(Number.isFinite)); for (let i = 1; i < v.length; i += 3) assert.ok(v[i] > 4.85 && v[i] < 6.2); }
// Pfeiler: vom Grund bis unters Deck, quer zur Fahrtrichtung breit
{ const v = []; pfeiler(v, 10, 20, -3, 6, 1, 0, 0.8, 5, 1.15, 14); let a = 99, b = -99, q = 0, l = 0; for (let i = 0; i < v.length; i += 3) { a = Math.min(a, v[i + 1]); b = Math.max(b, v[i + 1]); l = Math.max(l, Math.abs(v[i] - 10)); q = Math.max(q, Math.abs(v[i + 2] - 20)); } assert.ok(v.length / 9 === 56 && a === -3 && b === 6 && l < 1 && q > 4.8); }
// Wege auf Stützmauern: nie unter dem Gelände, höchstens 35 % steil, kein Knick über 1,6 m auf 2 x 4 m
let sm = 0; for (const k of ['2_2', '-2_2', '-5_3', '-13_-2']) for (const r of K(k).paths) if (r.sm) { sm++; assert.equal(r.ry.length, r.p.length); assert.equal(r.el.length, r.p.length);
  r.p.forEach((q, i) => { assert.ok(r.ry[i] > TH(...q) - 0.02, `unter dem Gelände bei ${q}`); if (i && r.el[i] && r.el[i - 1]) { const l = Math.hypot(q[0] - r.p[i - 1][0], q[1] - r.p[i - 1][1]); assert.ok(l < 0.5 || Math.abs(r.ry[i] - r.ry[i - 1]) / l < 0.36, `zu steil bei ${q}`); } }); }
assert.ok(sm >= 4, 'keine Wege auf Stützmauern');
console.log(`treppen: gruen (${g} von ${n} Treppen mit Stufen, ${sm} Wege auf Stützmauern geprüft)`);
