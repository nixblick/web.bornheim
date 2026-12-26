// Parkautos stehen nicht auf Laternen und Bäumen (#375). Ohne Browser: die Prüfung aus hindernis.js an der Laternenreihe einer Straße.
//   node tools/parkpfosten.test.mjs
import assert from 'node:assert/strict';
import { aufPfosten, pfostenNetz } from '../hindernis.js';
// Straße entlang z, 6,5 m breit: Laternen alle 24 m bei Rand + 0,6 m, Parkreihe bei Rand + 0,55 m (wie game.js)
const laternen = Array.from({ length: 20 }, (_, i) => [3.85 * (i % 2 ? -1 : 1), 8 + i * 24]), netz = pfostenNetz(laternen, [[-3.5, 101]]);
const imKasten = (x, z) => [...laternen, [-3.5, 101]].some(([a, b]) => Math.abs(a - x) < 0.95 && Math.abs(b - z) < 2.2);
let auf = 0, frei = 0; for (const x of [-3.8, 3.8]) for (let z = 4; z < 470; z += 0.35) { const a = aufPfosten(netz, x, z, 0); if (imKasten(x, z)) { auf++; assert.ok(a, `steht auf Pfosten bei ${x}, ${z}`); } if (!a) frei++; }
assert.ok(auf > 100 && frei > 2000, 'Prüfung greift, aber sperrt nicht die ganze Reihe');
assert.ok(aufPfosten(netz, 3.85, 8, Math.PI / 2) && !aufPfosten(netz, 5.5, 8, 0) && aufPfosten(netz, 5.5, 8, Math.PI / 2), 'Drehung des Autos zählt');
console.log('parkpfosten: ok');
