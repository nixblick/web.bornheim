// Straßennetz für Läufe (#278): Weg nur über benannte Straßen, Höfe (namenlose Zufahrt) und Fußwege bleiben außen vor.
import test from 'node:test';
import assert from 'node:assert/strict';
import { strassenweg, netz } from '../strassennetz.js';

// Ein Block 200 × 200 m aus benannten Straßen; quer hindurch eine namenlose Hofzufahrt und ein Fußweg (kürzer, aber verboten).
const roads = [
  { n: 'Nordstraße', w: 8, p: [[0, 0], [100, 0], [200, 0]] },
  { n: 'Oststraße', w: 8, p: [[200, 0], [200, 100], [200, 200]] },
  { n: 'Südstraße', w: 8, p: [[0, 200], [100, 200], [200, 200]] },
  { n: 'Weststraße', w: 8, p: [[0, 0], [0, 100], [0, 200]] },
  { w: 4, p: [[100, 0], [100, 100], [100, 200]] },
  { n: 'Parkweg', ped: true, w: 3, p: [[0, 100], [100, 100], [200, 100]] },
];

test('Netz kennt nur benannte Straßen ohne Fußwege', () => {
  const N = netz(roads, 100, 100, 500);
  assert.equal(N.length, 8);
  assert.ok(!N.some(q => q.x === 100 && q.z === 100));
});

test('Weg folgt den Straßen um den Block, nicht durch den Hof', () => {
  const p = strassenweg(roads, [100, 2], [100, 198]);
  assert.ok(p, 'Weg gefunden');
  assert.deepEqual(p[0], [100, 2]); assert.deepEqual(p[p.length - 1], [100, 198]);
  assert.ok(!p.some(([x, z]) => x === 100 && z === 100), 'nicht durch die Hofmitte');
  assert.ok(p.some(([x]) => x === 0) || p.some(([x]) => x === 200), 'außen herum');
});

test('Ohne Straße in Reichweite gibt es keinen Weg', () => {
  assert.equal(strassenweg(roads, [100, 100], [900, 900]), null);
});
