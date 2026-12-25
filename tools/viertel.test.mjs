// Vorzeigeviertel ohne Browser: baut alle Teile mit echten Kacheln und echtem three.js, zählt Draw-Calls und Dreiecke.
//   node tools/viertel.test.mjs            alle Teile zusammen
//   node tools/viertel.test.mjs fassaden   nur ein Teil (fassaden | laeden | platz | markt | turm)
import { readFileSync } from 'node:fs'; import assert from 'node:assert/strict';
import * as THREE from '../vendor/three/build/three.module.js';
const ctx = () => new Proxy({}, { get: (o, k) => k in o ? o[k] : k === 'measureText' ? t => ({ width: t.length * 20 }) : /create.*Gradient/.test(String(k)) ? () => ({ addColorStop() {} }) : k === 'createImageData' || k === 'getImageData' ? (a, b, w, h) => ({ width: w ?? a, height: h ?? b, data: new Uint8ClampedArray((w ?? a) * (h ?? b) * 4) }) : () => {}, set: (o, k, v) => (o[k] = v, true) });
globalThis.document = { createElement: () => { const c = ctx(); return { width: 1, height: 1, getContext: () => c }; } };
const { starteViertel, hausfronten } = await import('../viertel_kern.js'), NUR = process.argv[2];
let init; if (!NUR) init = (await import('../viertel.js')).initViertel; else if (NUR !== 'turm') { const m = await import(`../viertel_${NUR}.js`); const bau = Object.values(m).find(f => typeof f === 'function' && f.name.startsWith('baue')); init = X => starteViertel(X, [[NUR, bau]]); }
const datei = p => new URL('../' + p, import.meta.url), H = readFileSync(datei('data/dem/-1_0.bin'));
const TH = (x, z) => { const fx = (x + 500) / 4, fz = z / 4, i = Math.max(0, Math.min(124, Math.floor(fx))), j = Math.max(0, Math.min(124, Math.floor(fz))), u = fx - i, v = fz - j, h = (a, b) => H.readUInt16LE((b * 126 + a) * 2) / 100 - 50; return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v; };
const CITY = JSON.parse(readFileSync(datei('data/tiles/-1_0.json'))); for (const b of CITY.buildings) b.base = Math.max(...b.p.map(q => TH(q[0], q[1])));
const pip = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
const solidAt = (x, z) => CITY.buildings.findIndex(b => pip(x, z, b.p));
const canvasTex = (w, h, draw, rx = 1, ry = 1) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); return t; };
for (const q of ['hoch', 'ultra']) { let alle = 0, dreiecke = 0;
  const scene = new THREE.Scene(), opts = { quality: q }, world = { night: false, hour: 11 }, weather = { wet: 0 }; let sperren = 0, frei = 0;
  const distSegSq = (px, pz, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1))); return (px - ax - dx * t) ** 2 + (pz - az - dz * t) ** 2; };
  const X = { THREE, scene, player: { pos: new THREE.Vector3(-196, 30, 435) }, opts, world, weather, CITY: { buildings: [], roads: [] }, TILES: new Map([['-1_0', { tx: -1, tz: 0, built: true, data: CITY }]]), /* CITY ist im Spiel nach dem Bau leer */ TH, solidAt, canvasTex, distSegSq, pointInPoly: pip, surfAt: TH, sun: { color: new THREE.Color(), intensity: 1 }, sperre: s => { for (const e of s) assert.ok(e.length === 5 && e.every(Number.isFinite), 'Sperre ' + e); sperren += s.length; return () => { frei += s.length; }; } };
  assert.ok(hausfronten(X).length >= 10, 'zu wenige Fronten');
  const warn = console.warn; const fehler = []; console.warn = (...a) => { fehler.push(a.map(x => x && x.stack || x).join(' ')); };
  if (NUR === 'turm' || !NUR) { const { initLandmarks } = await import('../landmarks.js'); const L = initLandmarks(X); for (let i = 0; i < 4; i++) L.update(1.1); world.night = true; L.update(1.1); world.night = false; let c = 0, d = 0; scene.traverse(o => { if (!o.isMesh) return; c++; for (const a of o.geometry.attributes.position.array) assert.ok(Number.isFinite(a)); d += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; }); console.log('turm: Draw-Calls', c, 'Dreiecke', d); assert.ok(c > 0 && c <= 16 && d <= 12000, 'Turm zu teuer'); X.player.pos.x += 5000; L.update(1.1); assert.equal(scene.children.length, 0, 'Turm abgebaut'); X.player.pos.x -= 5000; if (NUR) { console.warn = warn; assert.deepEqual(fehler, []); continue; } }
  const V = init(X); for (let i = 0; i < 12; i++) V.update(0.6); world.night = true; weather.wet = 1; for (let i = 0; i < 5; i++) V.update(0.6); console.warn = warn;
  assert.deepEqual(fehler, []); assert.ok(V.fertig);
  for (const g of scene.children) { let calls = 0, tri = 0; g.traverse(o => { if (!o.isMesh) return; calls++; const p = o.geometry.attributes.position; for (let i = 0; i < p.array.length; i++) assert.ok(Number.isFinite(p.array[i]), g.name + ': NaN'); tri += (o.geometry.index ? o.geometry.index.count : p.count) / 3 * (o.isInstancedMesh ? o.count : 1); }); console.log(q, g.name, 'Draw-Calls', calls, 'Dreiecke', Math.round(tri)); alle += calls; dreiecke += tri; assert.ok(calls <= 14, g.name + ': zu viele Draw-Calls'); assert.ok(tri <= 90000, g.name + ': zu viele Dreiecke'); }
  console.log(q, 'zusammen', alle, 'Draw-Calls', Math.round(dreiecke), 'Dreiecke'); assert.ok(alle <= 45 && dreiecke <= 260000, 'Gesamtbudget');
  { const tag = sperren - frei; world.hour = 2; V.update(0.6); const nachts = sperren - frei; world.hour = 11; V.update(0.6); assert.ok(nachts < tag, 'nachts keine Sperren unsichtbarer Marktstände'); assert.equal(sperren - frei, tag, 'morgens wieder da'); }
  opts.quality = 'niedrig'; V.update(1); assert.equal(scene.children.length, 0, 'Abbau'); assert.equal(sperren, frei, 'Sperren frei');
}
console.log('viertel: ok');
