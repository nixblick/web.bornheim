// U-Bahn-Eingänge (26.12.2026, Windows-Test): kein Treppenschacht im Gelände unter Gehweg und Pflaster (#373), Geländer hält auf (#374).
//   node tools/ubahn-eingang.test.mjs
import { readFileSync } from 'node:fs'; import assert from 'node:assert/strict';
import { trifft } from '../hindernis.js';
const datei = p => new URL('../' + p, import.meta.url), dem = new Map();
function TH(x, z) { // wie game.js
  const tx = Math.floor(x / 500), tz = Math.floor(z / 500), k = tx + '_' + tz; if (!dem.has(k)) { const b = readFileSync(datei(`data/dem/${k}.bin`)); dem.set(k, (i, j) => b.readUInt16LE((j * 126 + i) * 2) / 100 - 50); }
  const h = dem.get(k), fx = (x - tx * 500) / 4, fz = (z - tz * 500) / 4, i = Math.min(124, Math.floor(fx)), j = Math.min(124, Math.floor(fz)), u = fx - i, v = fz - j; return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v; }
// Gemeldete Punkte vor „Wohnen & Schenken“: Pflaster auf 30,0 bis 30,1 m, der Boden lag bei 29,07 m
for (const [x, z] of [[-227.8, 450.1], [-227.8, 448.1], [-229.8, 450.1], [-224, 452]]) assert.ok(TH(x, z) > 29.85, `Schacht bei ${x}, ${z}: ${TH(x, z).toFixed(2)} m`);
// Unterführungen bleiben: Zufahrt unter der A661 (tools/gelaende_stellen.py)
assert.ok(Math.abs(TH(1039.6, -218.8) - 10) < 0.3, 'Unterführung A661 zugeschüttet');

const { gelaenderSegs } = await import('../interiors.js');
assert.equal(typeof gelaenderSegs, 'function', 'interiors.js: gelaenderSegs fehlt');
for (const ry of [0, 0.7, 2.4, -1.9]) {
  const X0 = -233.1, Z0 = 454.5, S = gelaenderSegs(X0, Z0, ry), c = Math.cos(ry), s = Math.sin(ry), w = (a, b) => [X0 + a * c + b * s, Z0 - a * s + b * c];
  /** Weg in 10-cm-Schritten; kommt der Kreis an? */
  const geht = (A, B, r) => { let [x, z] = w(...A); const [ex, ez] = w(...B), n = Math.ceil(Math.hypot(ex - x, ez - z) / 0.1), dx = (ex - x) / n, dz = (ez - z) / n; for (let i = 0; i < n; i++) { if (trifft(S, x + dx, z + dz, r, () => true, x, z)) return false; x += dx; z += dz; } return true; };
  assert.ok(!geht([-4, -1], [4, -1], 0.3), 'zu Fuß durch beide Brüstungen'); assert.ok(!geht([0, 5], [0, 0], 0.3), 'zu Fuß durch die Rückwand'); assert.ok(!geht([6, 0], [0, 0], 1.05), 'Auto durch die Brüstung');
  assert.ok(geht([0, -4], [0, 1], 0.3), 'Treppenseite muss offen sein'); assert.ok(geht([0, 1], [0, -4], 0.3), 'wieder hinaus');
}
console.log('ubahn-eingang: ok');
