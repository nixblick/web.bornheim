// Straßen führen unter Bahndämmen durch statt darüber (12.12.2026, tools/road_cuts.py).
// Ohne Browser: Höhenprofil fester Straßenstücke aus den Höhenkacheln, dazu die Gleise über der Mörfelder Landstraße.
//   node tools/strassenhoehe.test.mjs
import { readFileSync } from 'node:fs'; import assert from 'node:assert/strict';
const datei = p => new URL('../' + p, import.meta.url);
const dem = new Map();
function TH(x, z) { // wie game.js
  const tx = Math.floor(x / 500), tz = Math.floor(z / 500), k = tx + '_' + tz;
  if (!dem.has(k)) { const b = readFileSync(datei(`data/dem/${k}.bin`)); dem.set(k, Float32Array.from({ length: 126 * 126 }, (_, i) => b.readUInt16LE(i * 2) / 100 - 50)); }
  const H = dem.get(k), fx = (x - tx * 500) / 4, fz = (z - tz * 500) / 4, ix = Math.min(124, Math.floor(fx)), iz = Math.min(124, Math.floor(fz)), u = fx - ix, v = fz - iz;
  return (H[iz * 126 + ix] * (1 - u) + H[iz * 126 + ix + 1] * u) * (1 - v) + (H[(iz + 1) * 126 + ix] * (1 - u) + H[(iz + 1) * 126 + ix + 1] * u) * v;
}
const ORTE = [['Mörfelder Landstraße', [[-2869.71, 4517.92], [-2893.86, 4539.46], [-2918.55, 4561.25], [-2931.92, 4572.49]]],
  ['Idsteiner Straße', [[-4770.07, 2561.92], [-4744.94, 2557.07], [-4734.04, 2554.97], [-4714.56, 2551.68], [-4697.77, 2546.81]]],
  ['Lyoner Straße', [[-5163.43, 5390.84], [-5177.06, 5398.16], [-5187.48, 5403.8], [-5196.7, 5408.97], [-5213.6, 5418.8]]],
  // tools/gelaende_stellen.py: Grube am U-Bahn-Tunnelmund, Dachkante am Straßenende
  ['Zufahrt unter der A661', [[1010.7, -200.5], [1016.2, -204.4], [1023.9, -210], [1039.6, -218.8], [1057.4, -226], [1072.6, -230.1]]],
  ['Zufahrt Gießener Straße', [[-990.54, -773.49], [-971.11, -780.58]]]];
let rot = 0; // Grenze 30 %: an der Idsteiner Straße steht vor dem Damm eine 40-cm-Welle im Geländemodell (23 %), vorher 130 %
for (const [name, p] of ORTE) { let max = 0, hoch = -1e9, tief = 1e9;
  for (let i = 0; i < p.length - 1; i++) { const [ax, az] = p[i], [bx, bz] = p[i + 1], l = Math.hypot(bx - ax, bz - az), n = Math.ceil(l / 2); let alt = TH(ax, az);
    for (let k = 1; k <= n; k++) { const y = TH(ax + (bx - ax) * k / n, az + (bz - az) * k / n); max = Math.max(max, Math.abs(y - alt) / (l / n)); hoch = Math.max(hoch, y); tief = Math.min(tief, y); alt = y; } }
  const ok = max < 0.3 && hoch - tief < 1.5; if (!ok) rot = 1;
  console.log(`${ok ? 'ok  ' : 'FEHL'} ${name}: größte Steigung ${(max * 100).toFixed(0)} %, Höhenunterschied ${(hoch - tief).toFixed(1)} m`); }
// Gleise über der Mörfelder Landstraße bleiben auf dem Damm (rund 17 m), die Straße liegt bei 11 m
let tief = 1e9, n = 0;
for (const r of JSON.parse(readFileSync(datei('data/tiles/-6_9.json'))).rails.filter(r => r.k === 'rail')) for (let i = 0; i < r.p.length - 1; i++) { const [ax, az] = r.p[i], [bx, bz] = r.p[i + 1], s = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 2));
  for (let k = 0; k <= s; k++) { const x = ax + (bx - ax) * k / s, z = az + (bz - az) * k / s; if (Math.hypot(x + 2907, z - 4551) > 14) continue;
    const y = r.ry && (r.el[i] || r.el[i + 1]) ? Math.max(TH(x, z), r.ry[i] + (r.ry[i + 1] - r.ry[i]) * k / s) : TH(x, z); n++; tief = Math.min(tief, y); } }
assert.ok(n > 5, 'keine Gleise über der Mörfelder Landstraße gefunden');
console.log(`${tief > 15.5 ? 'ok  ' : 'FEHL'} Gleise darüber: tiefster Punkt ${tief.toFixed(1)} m`); if (tief <= 15.5) rot = 1;
// Stadien: unter den Rängen ist das Gelände eben (der alte Wall ragte durch die Tribüne)
for (const [name, mx, mz, rx, rz] of [['Waldstadion', -4581.8, 6765.9, 125, 122], ['FSV-Stadion', 960.9, 150.1, 76, 90]]) { let ab = 0; const y = TH(mx, mz);
  for (let a = 0; a < 6.28; a += 0.1) for (const q of [0.3, 0.6, 0.8, 0.95]) ab = Math.max(ab, Math.abs(TH(mx + q * rx * Math.sin(a), mz + q * rz * Math.cos(a)) - y));
  const ok = ab < 0.5; if (!ok) rot = 1; console.log(`${ok ? 'ok  ' : 'FEHL'} ${name}: Gelände innen höchstens ${ab.toFixed(1)} m neben dem Spielfeld`); }
console.log('strassenhoehe: ' + (rot ? 'ROT' : 'gruen')); process.exit(rot);
