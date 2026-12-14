// Vorzeigeviertel ohne Browser: baut alle Teile mit echten Kacheln und echtem three.js, zählt Draw-Calls und Dreiecke.
//   node tools/viertel.test.mjs
import { readFileSync } from 'node:fs'; import assert from 'node:assert/strict';
import * as THREE from '../vendor/three/build/three.module.js';
const ctx = () => new Proxy({}, { get: (o, k) => k in o ? o[k] : k === 'measureText' ? t => ({ width: t.length * 20 }) : /create.*Gradient/.test(String(k)) ? () => ({ addColorStop() {} }) : k === 'createImageData' || k === 'getImageData' ? (a, b, w, h) => ({ width: w ?? a, height: h ?? b, data: new Uint8ClampedArray((w ?? a) * (h ?? b) * 4) }) : () => {}, set: (o, k, v) => (o[k] = v, true) });
globalThis.document = { createElement: () => { const c = ctx(); return { width: 1, height: 1, getContext: () => c }; } };
const { initViertel, hausfronten } = await import('../viertel.js');
const datei = p => new URL('../' + p, import.meta.url), H = readFileSync(datei('data/dem/-1_0.bin'));
const TH = (x, z) => { const fx = (x + 500) / 4, fz = z / 4, i = Math.max(0, Math.min(124, Math.floor(fx))), j = Math.max(0, Math.min(124, Math.floor(fz))), u = fx - i, v = fz - j, h = (a, b) => H.readUInt16LE((b * 126 + a) * 2) / 100 - 50; return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v; };
const CITY = JSON.parse(readFileSync(datei('data/tiles/-1_0.json'))); for (const b of CITY.buildings) b.base = Math.max(...b.p.map(q => TH(q[0], q[1])));
const pip = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
const solidAt = (x, z) => CITY.buildings.findIndex(b => pip(x, z, b.p));
const canvasTex = (w, h, draw, rx = 1, ry = 1) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); return t; };
for (const q of ['mittel', 'hoch']) {
  const scene = new THREE.Scene(), opts = { quality: q }, world = { night: false, hour: 11 }, weather = { wet: 0 }; let sperren = 0, frei = 0;
  const distSegSq = (px, pz, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1))); return (px - ax - dx * t) ** 2 + (pz - az - dz * t) ** 2; };
  const X = { THREE, scene, player: { pos: new THREE.Vector3(-196, 30, 435) }, opts, world, weather, CITY, TH, solidAt, canvasTex, distSegSq, pointInPoly: pip, surfAt: TH, sun: { color: new THREE.Color(), intensity: 1 }, sperre: s => { for (const e of s) assert.ok(e.length === 5 && e.every(Number.isFinite), 'Sperre ' + e); sperren += s.length; return () => { frei += s.length; }; } };
  assert.ok(hausfronten(X).length >= 10, 'zu wenige Fronten');
  const warn = console.warn; const fehler = []; console.warn = (...a) => { fehler.push(a.map(x => x && x.stack || x).join(' ')); };
  const V = initViertel(X); for (let i = 0; i < 12; i++) V.update(0.6); world.night = true; weather.wet = 1; for (let i = 0; i < 5; i++) V.update(0.6); console.warn = warn;
  assert.deepEqual(fehler, []); assert.ok(V.fertig);
  for (const g of scene.children) { let calls = 0, tri = 0; g.traverse(o => { if (!o.isMesh) return; calls++; const p = o.geometry.attributes.position; for (let i = 0; i < p.array.length; i++) assert.ok(Number.isFinite(p.array[i]), g.name + ': NaN'); tri += (o.geometry.index ? o.geometry.index.count : p.count) / 3 * (o.isInstancedMesh ? o.count : 1); }); console.log(q, g.name, 'Draw-Calls', calls, 'Dreiecke', Math.round(tri)); assert.ok(calls <= 14, g.name + ': zu viele Draw-Calls'); assert.ok(tri <= (q === 'hoch' ? 90000 : 60000), g.name + ': zu viele Dreiecke'); }
  opts.quality = 'niedrig'; V.update(1); assert.equal(scene.children.length, 0, 'Abbau'); assert.equal(sperren, frei, 'Sperren frei');
}
console.log('viertel: ok');
