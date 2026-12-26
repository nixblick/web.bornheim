// Ein Passant, der beim Ausweichen am Schaufenster stehen bleibt, rutscht nicht seitlich weg (passanten.js). Ohne Browser.
import assert from 'node:assert/strict'; import * as THREE from '../vendor/three/build/three.module.js';
globalThis.window = globalThis; globalThis.innerWidth = 800; globalThis.innerHeight = 600;
const el = () => ({ style: {}, classList: { add() {} }, appendChild() {}, remove() {}, textContent: '' }); globalThis.document = { createElement: el, getElementById: () => null, body: el(), head: el() };
const { initPassanten } = await import('../passanten.js');
const lauf = (art, vorher) => {
  const h = new THREE.Group(); h.userData = { state: 'walk', speed: 1.2, ps: { w: 0, art, da: true, nickT: 0, sw: 0, qBase: null, qMod: null } };
  const player = { pos: new THREE.Vector3(0, 0, 2), car: null, dead: false };
  const P = initPassanten({ THREE, player, peds: [h], camera: new THREE.PerspectiveCamera(), world: { hour: 13 }, weather: {}, solidAt: () => -1, WORLD: { pois: [] } }, {});
  // wie advanceAlongRoad: wer geht, wird jedes Bild neu auf seine Linie x = 0 gelegt und in Laufrichtung gedreht (fussgaenger.js), wer steht, nicht
  const bild = () => { if (h.userData.speed > 0) { h.position.x = 0; h.rotation.y = 0; } P.update(0.05); };
  for (let i = 0; i < vorher; i++) bild();
  assert.ok(P.halten(h, 5, 0, 3)); const x0 = h.position.x; let weg = 0; for (let i = 0; i < 40; i++) { bild(); weg = Math.max(weg, Math.abs(h.position.x - x0)); }
  P.loslassen(h); bild(); return { weg, x0, sprung: Math.abs(h.position.x - x0) }; };
{ const r = lauf('weich', 8); assert.ok(Math.abs(r.x0) > 0.5, 'weicht vorher aus, war ' + r.x0); assert.ok(r.weg < 0.05, 'steht und rutscht nicht, war ' + r.weg.toFixed(2) + ' m'); assert.ok(r.sprung < 0.1, 'springt beim Weitergehen nicht, war ' + r.sprung.toFixed(2)); }
{ const r = lauf('weich', 0); assert.ok(r.weg < 0.05, 'wer schon steht, weicht nicht aus, war ' + r.weg.toFixed(2) + ' m'); }
{ const r = lauf('', 8); assert.ok(r.weg < 0.01 && r.x0 === 0); }
console.log('ok passanten');
