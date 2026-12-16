// Geländenetz (boden.js) ohne Browser mit echten Höhen vom Mainufer: lückenlos, Fläche stimmt, hoehe() trifft das gezeichnete
// Netz, und an der Ufermauer liegt es nach dem Teilen näher am Gelände.   node tools/boden.test.mjs
import { readFileSync } from 'node:fs'; import assert from 'node:assert/strict'; import { initBoden } from '../boden.js';
const dem = new Map();
function TH(x, z) { const tx = Math.floor(x / 500), tz = Math.floor(z / 500), k = tx + '_' + tz;
  if (!dem.has(k)) { const b = readFileSync(new URL(`../data/dem/${k}.bin`, import.meta.url)); dem.set(k, Float32Array.from({ length: 126 * 126 }, (_, i) => b.readUInt16LE(i * 2) / 100 - 50)); }
  const H = dem.get(k), fx = (x - tx * 500) / 4, fz = (z - tz * 500) / 4, ix = Math.min(124, Math.floor(fx)), iz = Math.min(124, Math.floor(fz)), u = fx - ix, v = fz - iz;
  return (H[iz * 126 + ix] * (1 - u) + H[iz * 126 + ix + 1] * u) * (1 - v) + (H[(iz + 1) * 126 + ix] * (1 - u) + H[(iz + 1) * 126 + ix + 1] * u) * v; }
const bauen = (mul, nah) => { const B = initBoden({ TS: 500, schritt: 4, TH, groundH: TH, wegNah: () => nah }); const g = B.bau(-4, 4, mul); let r; do r = g.next(); while (!r.done); return { B, N: r.value }; };
const abw = B => { let m = 0, n = 0; for (let x = -1999; x < -1501; x += 3.1) for (let z = 2440; z < 2490; z += 1.7) { const d = Math.abs(B.hoehe(x, z) - TH(x, z)); n++; if (d > 0.5) m++; } return m / n; };
for (const mul of [1, 2, 3]) {
  const { B, N } = bauen(mul, true), P = N.pos, I = N.idx; let flaeche = 0; const kanten = new Map(); const pk = i => P[i * 3].toFixed(2) + ',' + P[i * 3 + 2].toFixed(2);
  for (let i = 0; i < I.length; i += 3) { const [a, b, c] = [I[i], I[i + 1], I[i + 2]]; const n = (P[b * 3 + 2] - P[a * 3 + 2]) * (P[c * 3] - P[a * 3]) - (P[b * 3] - P[a * 3]) * (P[c * 3 + 2] - P[a * 3 + 2]); assert.ok(n > 0, 'Dreieck zeigt nach unten'); flaeche += n / 2;
    for (const [p, q] of [[a, b], [b, c], [c, a]]) { const k = pk(p) < pk(q) ? pk(p) + '|' + pk(q) : pk(q) + '|' + pk(p); kanten.set(k, (kanten.get(k) || 0) + 1); } }
  assert.ok(Math.abs(flaeche - 250000) < 5, 'Fläche ' + flaeche);
  let schlimm = 0; for (let i = 0; i < P.length / 3; i++) { const x = Math.min(P[i * 3], -1500.001), z = Math.min(P[i * 3 + 2], 2499.999); schlimm = Math.max(schlimm, Math.abs(B.hoehe(x, z) - P[i * 3 + 1])); }
  assert.ok(schlimm < 0.02, 'hoehe() weicht vom Netz ab: ' + schlimm); // gilt auch für Randpunkte zum groben Nachbarfeld: keine Lücke
  if (mul > 1) { const grob = abw(bauen(mul, false).B), f = abw(B); console.log(`Stufe ${mul}: ${N.teile} Felder geteilt, ${I.length / 3} Dreiecke, am Ufer über 0,5 m daneben: ${(grob * 100).toFixed(1)} % -> ${(f * 100).toFixed(1)} %`); assert.ok(f < grob / 2, 'Teilen hilft nicht'); }
}
console.log('boden: gruen');
