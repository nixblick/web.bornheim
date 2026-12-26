// F3 darf das Spiel nicht bremsen (#377): Die Gruppenzählung durchsuchte je Draw-Call alle Parkautos (auf „Ultra“ 60 → 20 Bilder/s).
// Gezählt werden Zugriffe auf die Listen, nicht Millisekunden: hängt nicht vom Rechner ab.
//   node tools/debugoverlay.test.mjs
import assert from 'node:assert/strict';
import { initDebugOverlay } from '../debugoverlay.js';
globalThis.addEventListener = () => {}; let zugriffe = 0;
const zaehl = a => new Proxy(a, { get: (o, k) => { if (typeof k === 'string' && /^\d+$/.test(k)) zugriffe++; return Reflect.get(o, k); } });
let schleife = null; const scene = { name: 'scene' }, camera = {};
const obj = (n, mehr = {}) => ({ name: n, parent: scene, material: { color: { getHex: () => 1, getHexString: () => '1' } }, geometry: { type: 'BufferGeometry' }, ...mehr });
const parkNetz = obj('park', { isInstancedMesh: true }), auto = obj('auto'), rad = obj('teil', { parent: auto }), haus = obj('haus', { material: { vertexColors: true, emissiveMap: 1, color: { getHexString: () => '1' } } });
const objekte = [parkNetz, rad, haus, ...Array.from({ length: 997 }, (_, i) => obj('o' + i))];
const renderer = { getContext: () => ({ getExtension: () => null }), info: { reset() {}, render: {}, memory: {}, programs: [] }, renderBufferDirect() {}, setAnimationLoop: cb => { schleife = cb; }, getDrawingBufferSize: v => v, getPixelRatio: () => 1 };
const G = { renderer, THREE: { Vector2: class { x = 1; y = 1; } }, scene, camera, cars: zaehl([auto, ...Array.from({ length: 80 }, () => obj('c'))]), peds: zaehl(Array.from({ length: 60 }, () => obj('p'))), trams: [], staticParked: zaehl(Array.from({ length: 2000 }, () => ({ refs: [{ mesh: parkNetz }] }))), lampSpots: [], TILES: new Map(), opts: {}, player: { mesh: obj('ich') } };
const P = initDebugOverlay(G); renderer.setAnimationLoop(() => { for (const o of objekte) renderer.renderBufferDirect(camera, scene, o.geometry, o.material, o, null); });
const messung = P.measure({ frames: 5, maxMs: 2000 }); for (let i = 0; i < 8; i++) schleife(i * 16);
const s = await messung; assert.equal(s.groups['Szene / Autos'], 1); assert.equal(s.groups['Szene / Autos (geparkt)'], 1); assert.equal(s.groups['Szene / Gebäude'], 1);
assert.ok(zugriffe < 20000, `${zugriffe} Listenzugriffe in 8 Bildern mit 1000 Draw-Calls`);
console.log('debugoverlay: ok,', zugriffe, 'Listenzugriffe');
