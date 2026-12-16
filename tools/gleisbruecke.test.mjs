// #226: An der Darmstädter Landstraße sackten die Gleise in die Unterführung ab (Gelände ohne Brücke).
// Ohne Browser: prüft die Kacheldaten gegen das Höhenmodell und die Höhenfunktion railH aus game.js.
//   node tools/gleisbruecke.test.mjs
import { readFileSync } from 'node:fs'; import assert from 'node:assert/strict';
const datei = p => new URL('../' + p, import.meta.url);
const dem = new Map();
function TH(x, z) { // wie tools/build_tiles.py
  const tx = Math.floor(x / 500), tz = Math.floor(z / 500), k = tx + '_' + tz;
  if (!dem.has(k)) { const b = readFileSync(datei(`data/dem/${k}.bin`)); dem.set(k, Float32Array.from({ length: 126 * 126 }, (_, i) => b.readUInt16LE(i * 2) / 100 - 50)); }
  const H = dem.get(k), fx = (x - tx * 500) / 4, fz = (z - tz * 500) / 4, ix = Math.min(124, Math.max(0, Math.floor(fx))), iz = Math.min(124, Math.max(0, Math.floor(fz))), u = fx - ix, v = fz - iz;
  return (H[iz * 126 + ix] * (1 - u) + H[iz * 126 + ix + 1] * u) * (1 - v) + (H[(iz + 1) * 126 + ix] * (1 - u) + H[(iz + 1) * 126 + ix + 1] * u) * v;
}
const src = readFileSync(datei('game.js'), 'utf8');
const m = src.match(/^function railH\(.*$/m);
const rails = JSON.parse(readFileSync(datei('data/tiles/-3_6.json'))).rails.filter(r => r.k === 'rail');

// Höhe und Steigung aller Gleise im Bereich der Unterführung, Meter für Meter
let steil = 0, tief = 1e9, n = 0;
for (const r of rails) for (let i = 0; i < r.p.length - 1; i++) {
  const [ax, az] = r.p[i], [bx, bz] = r.p[i + 1], l = Math.hypot(bx - ax, bz - az), s = Math.max(1, Math.ceil(l / 2));
  const el = r.ry && (r.el[i] || r.el[i + 1]);
  const h = t => el ? (r.ry[i] + (r.ry[i + 1] - r.ry[i]) * t) : TH(ax + (bx - ax) * t, az + (bz - az) * t);
  for (let k = 0; k < s; k++) {
    const x = ax + (bx - ax) * (k + 0.5) / s, z = az + (bz - az) * (k + 0.5) / s;
    if (x < -1345 || x > -1275 || z < 3070 || z > 3135) continue;
    n++; tief = Math.min(tief, h((k + 0.5) / s)); if (l / s > 0.5) steil = Math.max(steil, Math.abs(h((k + 1) / s) - h(k / s)) / (l / s));
  }
}
assert.ok(n > 50, 'zu wenig Gleis an der Stelle gefunden');
console.log(`Gleise Darmstädter Landstraße: tiefster Punkt ${tief.toFixed(2)} m, größte Steigung ${(steil * 100).toFixed(1)} %`);
assert.ok(tief > 11.5, 'Gleise sacken in die Unterführung ab (Straße liegt bei rund 8,6 m)');
assert.ok(steil < 0.08, 'Gleise steiler als 8 %');

assert.ok(m, 'railH fehlt in game.js');
const railH = new Function('TH', m[0] + '\nreturn railH;')(() => 8);
assert.equal(railH({ ry: [14, 12], el: [1, 1] }, 0, 0.5, 0, 0), 13);
assert.equal(railH({}, 0, 0.5, 0, 0), 8);
console.log('gleisbruecke: gruen');
