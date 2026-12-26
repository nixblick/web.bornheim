// Fahrzeuge neben Bänken, Pollern und Zäunen kommen los, aber niemand kommt durch einen Zaun (hindernis.js);
// E nimmt das abgestellte Rad, vor dem man steht (kulissenrad.js, einsteigen.js). Ohne Browser.
import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { trifft, parkplatzFrei, aufMoebel } from '../hindernis.js'; import { naechstesRad, radZuerst, initKulissenrad } from '../kulissenrad.js'; import { initEinsteigen } from '../einsteigen.js';

// der echte moveWithCollision aus game.js, Häuser und Weltrand als Attrappen
const src = readFileSync(process.argv[2] || new URL('../game.js', import.meta.url), 'utf8'), von = src.indexOf('function moveWithCollision('), bis = src.indexOf('\n}', von) + 2;
const welt = segs => new Function('barrierHit', `const solidAt = () => -1, solidAtH = () => -1, inWorld = () => true, nearestEdge = () => null; ${src.slice(von, bis)}; return moveWithCollision;`)((x, z, r, y, vx, vz) => trifft(segs, x, z, r, () => true, vx, vz));
const fahre = (segs, p, dx, dz, n = 60, r = 1.05) => { const mv = welt(segs), q = { ...p }; for (let i = 0; i < n; i++) mv(q, dx, dz, r); return q; };

const poller = [[0.25, 0, 0.45, 0, 0.9]], zaun = [[-20, 2, 20, 2, 1.3]];
{ const q = fahre(poller, { x: 0, z: 0 }, 0, 0.1); assert.ok(q.z > 5, 'Auto neben einem Poller fährt vorwärts los, war ' + q.z); }
{ const q = fahre(poller, { x: 0, z: 0 }, 0, -0.1); assert.ok(q.z < -5, 'und rückwärts'); }
{ const q = fahre(zaun, { x: 0, z: 0 }, 0, 0.1); assert.ok(q.z < 0.81, 'von außen kommt niemand durch den Zaun, war ' + q.z); }
{ const q = fahre(zaun, { x: 0, z: 1.4 }, 0, 0.1); assert.ok(q.z < 1.41, 'auch nicht, wer schon dicht am Zaun steht, war ' + q.z); }
{ const q = fahre(zaun, { x: 0, z: 1.4 }, 0, -0.1); assert.ok(q.z < -3, 'aber weg vom Zaun'); }
{ const q = fahre(zaun, { x: 0, z: 1.4 }, 0.1, 0); assert.ok(q.x > 5, 'und am Zaun entlang'); }
{ const q = fahre(zaun, { x: 0, z: 1.4 }, 0, 1.3, 1); assert.ok(q.z < 1.41, 'auch nicht mit einem großen Schritt auf die andere Seite, war ' + q.z); }
{ const q = fahre(zaun, { x: 0, z: 1.4 }, 0, 3, 1); assert.ok(q.z < 1.41, 'auch nicht beim Freischieben über 3 m, war ' + q.z); }
{ const ecke = [[0, 0, 10, 0, 1.3], [0, 0, -6, -6, 1.3]], q = fahre(ecke, { x: 0, z: 0.5 }, 0, -0.9, 1); assert.ok(q.z > 0.49, 'nicht genau durch den Eckpunkt zweier Zäune, war ' + q.z); }
{ const q = fahre(zaun, { x: 0, z: 0.2 }, 0, 3.6, 1); assert.ok(q.z < 0.81, 'nicht mit einem Sprung von außerhalb hinüber, war ' + q.z); }
{ const q = fahre(poller, { x: 0.35, z: -4 }, 0, 0.1); assert.ok(q.z < -1.1, 'ein Poller hält Autos von außen weiter auf'); }

const hit = segs => (x, z, r) => trifft(segs, x, z, r, () => true);
assert.ok(!parkplatzFrei(hit(poller), 0, 0, 0), 'Parkplatz am Poller ist zu'); assert.ok(!parkplatzFrei(hit([[0, 2, 0.1, 2, 1]]), 0, 0, 0), 'Poller unter der Haube'); assert.ok(parkplatzFrei(hit(poller), 0, 6, 0), 'sonst frei');
assert.ok(aufMoebel([{ k: 'bench', x: 0.5, z: 1 }], 0, 0, 0)); assert.ok(!aufMoebel([{ k: 'bench', x: 3, z: 1 }], 0, 0, 0)); assert.ok(!aufMoebel([{ k: 'bench', x: 0, z: 0, skip: true }], 0, 0, 0));

const L = [{ x: 1, z: 0, active: true }, { x: 0.5, z: 0, active: false }, { x: 9, z: 0, active: true }];
assert.equal(naechstesRad(L, 0, 0).rad, L[0]); assert.equal(naechstesRad(L, 5, 0), null); assert.ok(radZuerst(0.6, 3)); assert.ok(radZuerst(1.8, 1.8), 'bei Gleichstand gewinnt das Rad'); assert.ok(!radZuerst(1.9, 1.8), 'das nähere Auto gewinnt weiter');

// E am Ständer: aus der Kulisse wird ein echtes Rad, und man sitzt darauf
{ const V = (x, y, z) => ({ x, y, z, set(a, b, c) { this.x = a; this.y = b; this.z = c; return this; }, copy(o) { return this.set(o.x, o.y, o.z); }, distanceTo(o) { return Math.hypot(this.x - o.x, this.y - o.y, this.z - o.z); } });
  const rad = () => ({ position: V(0, 0, 0), rotation: V(0, 0, 0), userData: { bike: true, type: 'bike', mode: 'parked', hp: 40 } }), cars = [], scene = { add() {} }, shootables = [];
  const THREE = { Matrix4: class { makeScale() { return this; } } }, wand = (x, z) => z > 1 ? 0 : -1;
  const KRAD = initKulissenrad({ THREE, TH: () => 0, cars, makeBike: rad, scene, shootables, staticParked: [], solidAt: wand, surfAt: () => 0 }); let weg = 0; KRAD.dazu({ x: 1, y: 0, z: 0, h: 0, weg: () => weg++ });
  globalThis.document = { getElementById: () => ({ style: {} }), createElement: () => ({ style: {} }), body: { appendChild() {} } }; globalThis.setTimeout = () => 0;
  const player = { pos: V(0, 0, 0), mesh: { userData: {}, visible: true }, money: 0, hp: 100, car: null }, parker = [{ x: 3, z: 0, active: true }];
  const E = initEinsteigen({ KRAD, THREE, cars, player, staticParked: parker, activateParked: () => { throw new Error('Auto statt Rad genommen'); }, remountable: () => false, sfx() {}, showMsg() {}, started: true });
  parker[0].x = -1; assert.ok(E.ziel().rad, 'Rad und Auto gleich weit weg: E nimmt das Rad'); parker[0].x = -0.8; assert.ok(E.ziel().sp, 'steht das Auto näher, nimmt E das Auto'); parker[0].x = 3;
  player.pos.y = 6; assert.ok(E.ziel().sp, 'von der Brücke greift niemand das Rad darunter'); player.pos.y = 0;
  assert.ok(E.ziel().rad); E.toggleCar(true); assert.equal(player.car, cars[0]); assert.equal(weg, 1); assert.ok(Math.abs(cars[0].userData.heading - Math.PI) < 1e-9, 'zeigt weg von der Wand'); assert.equal(KRAD.naechstes(0, 0, 0), null, 'das Rad ist nicht doppelt da'); }
// der echte driveCar: am Zaun festsitzend bleibt die Lenkung erhalten, und man kommt heraus (K7, Antigravity)
const { initFahren } = await import(process.argv[3] || '../fahren.js'), THREE = await import('../vendor/three/build/three.module.js');
const lenke = (segs, start, kopf, ctrl, n, parker = [], dims = { l: 4.4, w: 1.9 }) => {
  const nichts = () => {}, mv = welt(segs), player = { car: null, hp: 100 }, c = new THREE.Group(); c.add(new THREE.Group()); c.position.set(start.x, 0, start.z);
  c.userData = { speed: 0, heading: kopf, hp: 100, mode: 'player', wheels: [], tlMat: {}, cone: { visible: false }, dims }; player.car = c;
  const F = initFahren({ barrierHit: (x, z, r, y, vx, vz) => trifft(segs, x, z, r, () => true, vx, vz), THREE, weather: { rain: 0 }, sfx: nichts, scene: new THREE.Scene(), camera: { position: new THREE.Vector3() }, world: {}, lampSpots: [], signalPoles: [], rnd: a => a, clamp: (v, a, b) => Math.max(a, Math.min(b, v)), TH: () => 0, solidAt: () => -1, waterAt: () => null, moveWithCollision: mv, onMotorway: () => false, staticParked: parker, deckAt: () => null, surfAt: () => 0, cars: [c], peds: [], player, opts: {}, showMsg: nichts, damage: nichts, explode: () => { c.userData.knall = true; }, smoke: nichts, burst: nichts, camShake: nichts, raiseWanted: nichts, exitCar: nichts, dentCar: nichts, X: {}, WPN: {} });
  c.weit = c.zurueck = 0; for (let i = 0; i < n; i++) { F.driveCar(c, 1 / 60, typeof ctrl === 'function' ? ctrl(i) : ctrl); if (c.userData.steerS === 0) c.zurueck++; c.weit = Math.max(c.weit, Math.hypot(c.position.x - start.x, c.position.z - start.z)); } return c; }; // weit: größter Abstand vom Start
{ // Nase schräg zum Zaun, schon im Radius: Gas und Lenkung weg vom Zaun
  const c = lenke(zaun, { x: 0, z: 1.2 }, 1.2, { fwd: true, right: true, left: false }, 240); assert.ok(Math.abs(c.userData.heading - 1.2) > 0.3, 'Lenkung wirkt neben dem Zaun, Kurs ' + c.userData.heading); assert.ok(c.weit > 3, 'und das Auto kommt weg, war ' + c.weit); assert.ok(c.position.z < 2, 'aber nicht durch den Zaun'); }
{ const c = lenke(poller, { x: 0, z: -0.3 }, 0, { back: true }, 240); assert.ok(c.weit > 3, 'mit dem Poller vor der Nase geht es rückwärts, war ' + c.weit); }
{ const c = lenke(zaun, { x: 0, z: 1.2 }, 0.5, { fwd: true, right: true }, 30); assert.equal(c.zurueck, 0, 'Lenkrad wird am Zaun nicht zurückgesetzt (K7)'); }
{ const falle = [[0.25, 0.8, 0.45, 0.8, 0.9], [0.25, -0.8, 0.45, -0.8, 0.9]]; for (const g of ['fwd', 'back']) { const c = lenke(falle, { x: 0, z: 0 }, 0, { [g]: true }, 240); assert.ok(!c.userData.knall && c.userData.hp === 100, 'Freischieben ist kein Aufprall (K11), Zustand ' + c.userData.hp); assert.ok(c.weit > 5, 'zwischen zwei Pollern kommt man frei (' + g + '), war ' + c.weit); } }
{ const enge = [{ x: 0, z: 5.4, h: 0, active: true }, { x: 0, z: -5.4, h: 0, active: true }], c = lenke([], { x: 0, z: 0 }, 0, { fwd: true, left: true }, 360, enge); assert.ok(c.weit > 5, 'aus der engen Parklücke, war ' + c.position.x + ' ' + c.position.z); }
// Der Bug hält am Zaun, nicht erst die Wagenmitte (#376): 4,4 m langes Auto, Zaun bei z = 2 bzw. schräg
for (const [w, name] of [[0, 'gerade'], [0.6, 'schräg']]) { const c = lenke([[-200, 2, 200, 2, 1.3]], { x: 0, z: -12 }, w, { fwd: true }, 400), bug = c.position.z + Math.cos(c.userData.heading) * 2.2; assert.ok(c.position.z > -4 && bug < 2.1, 'Motorhaube im Zaun (' + name + '), Bug bei z ' + bug.toFixed(2)); }
{ const c = lenke(zaun, { x: 0, z: -12 }, Math.PI, { back: true }, 600), heck = c.position.z + 2.2; assert.ok(c.position.z > -4 && heck < 2.1, 'Kofferraum im Zaun, Heck bei z ' + heck.toFixed(2)); }
// Lenkung dreht den Bug nicht durch den Zaun (K1), auch nicht beim langen, breiten Wagen (K2); weg vom Zaun geht es weiter
for (const dims of [{ l: 4.4, w: 1.9 }, { l: 5.8, w: 2.2 }, { l: 7.6, w: 2.5 }]) for (const seite of ['left', 'right']) for (const kopf of [Math.PI / 2, -Math.PI / 2]) {
  const lang = [[-200, 2, 200, 2, 1.3]], c = lenke(lang, { x: 0, z: 0.6 }, kopf, { fwd: true, [seite]: true }, 240, [], dims), bug = c.position.z + Math.cos(c.userData.heading) * dims.l / 2; assert.ok(bug < 2.15, `Bug ${dims.l} m bei z ${bug.toFixed(2)}`); assert.ok(c.weit > 5, 'steht neben dem Zaun nicht fest, war ' + c.weit); }
{ const c = lenke([[1.0, 0, 1.1, 0, 0.9]], { x: 0, z: -14 }, 0, { fwd: true }, 300, [], { l: 7.6, w: 2.5 }); assert.ok(c.position.z < -3, 'Poller schneidet durch die Front des Wasserwerfers, Mitte bei z ' + c.position.z.toFixed(2)); }
{ // eng zugestellt: vor und zurück versucht, dann kommt man frei; nur Gas geben schiebt die Haube nicht durch den Zaun
  const eng = [[-0.56, -1.06, 2.79, -5.51, 1], [2.1, -0.2, 0.9, 1.39, 1], [-1.65, 1.85, -1.68, 1.65, 1], [-1.55, -3.86, -1.35, -3.89, 1]], probe = ['left', 'right', 'x'].flatMap(l => ['fwd', 'back'].map(g => lenke(eng, { x: 0, z: 0 }, 3.44, i => i < 60 ? { fwd: true } : i < 120 ? { back: true } : { [g]: true, [l]: true }, 400).weit));
  assert.ok(Math.max(...probe) > 3, 'sitzt in der engen Lücke fest, weiteste Fahrt ' + Math.max(...probe).toFixed(1));
  const c = lenke([[-200, 2, 200, 2, 1.3]], { x: 0, z: -4 }, 0, { fwd: true }, 900); assert.ok(c.position.z + 2.2 < 2.1, 'Dauergas schiebt die Haube durch den Zaun'); }
console.log('ok losfahren');
