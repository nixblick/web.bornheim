// #269: streamInit lädt das Ziel (Taxi, Bus, U-Bahn, Kartensprung), während die Spielschleife weiterläuft.
// Ohne Browser: der echte Abschnitt streamUpdate..streamInit aus game.js läuft hier mit Attrappen.
//   node tools/streaming.test.mjs [pfad/zu/game.js]
import { readFileSync } from 'node:fs'; import assert from 'node:assert/strict';
const src = readFileSync(process.argv[2] || new URL('../game.js', import.meta.url), 'utf8');
const von = src.indexOf('let streamT = 0'), bis = src.indexOf('// Automatische Auflösung');
assert.ok(von > 0 && bis > von, 'Abschnitt Kachel-Streaming in game.js nicht gefunden');

function welt(pocket, uhr = performance, haengt = false) {
  const stubs = `
    const TS = 500, R_DATA = 2; let R_MESH = 1; const POCKET = pocket;
    const tkey = (x, z) => x + '_' + z; const TILES = new Map(), loadingTiles = new Set(); const tileWait = () => false;
    const WIDX = { tiles: new Proxy({}, { get: () => [1] }) };
    const player = { car: null, pos: { x: 0, z: 0 } }; const camera = { position: { x: 0, z: 0 } };
    const farPlane = { position: { set() {} } }; const TH = () => 0; const opts = { view: 250 };
    const inPocket = () => false, inWorld = () => true; const $ = () => null; const setLoading = () => {};
    const BUILD_STAT = { sync: 0, syncN: 0 }; let job = null;
    async function loadTile(x, z) { const k = tkey(x, z); if (TILES.has(k) || loadingTiles.has(k)) return; loadingTiles.add(k); if (haengt && k === '-7_4') await new Promise(() => {}); await new Promise(r => setTimeout(r, 3)); TILES.set(k, { tx: x, tz: z, k, data: {}, built: false }); loadingTiles.delete(k); }
    const unbuildTile = t => { t.built = false; }; const unregisterTile = t => { TILES.delete(t.k); t.data = null; };
    const buildTileNow = t => { t.built = true; }; const refreshActive = () => {}; const neighborsReady = () => true;
    const makeJob = t => ({ t }), makeUpgrade = t => ({ t, upgrade: true }); const stepJob = () => { job.t.built = true; job = null; }; const cancelJob = () => { job = null; };
  `;
  return new Function('pocket', 'performance', 'haengt', stubs + src.slice(von, bis) + '\nreturn { streamInit, streamUpdate, TILES, tkey, player };')(pocket, uhr, haengt);
}

for (const [name, pocket] of [['Taxi/Kartensprung', null], ['U-Bahn (Spieler im Innenraum)', { anchor: [0, 0] }]]) {
  const w = welt(pocket);
  const bilder = setInterval(() => w.streamUpdate(0.5), 1); // die Spielschleife läuft während des Ladens weiter
  await w.streamInit(-3358, 2455);
  clearInterval(bilder);
  const fehlt = [];
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const k = w.tkey(-7 + a, 4 + b); if (!w.TILES.get(k)?.built) fehlt.push(k); }
  assert.deepEqual(fehlt, [], `${name}: Kacheln am Ziel nach streamInit nicht gebaut`);
  // danach folgt das Nachladen wieder dem Spieler bzw. dem Innenraum
  for (let i = 0; i < 200; i++) { w.streamUpdate(0.5); await new Promise(r => setTimeout(r, 1)); }
  assert.ok(w.TILES.get('0_0')?.built, `${name}: nach streamInit wird nicht mehr um den Standort geladen`);
  console.log('ok', name);
}

// hängt das Laden am Ziel, folgt das Nachladen nach 25 s wieder dem Spieler
{
  const uhr = { t: 0, now() { return this.t; } };
  const w = welt(null, uhr, true);
  w.streamInit(-3358, 2455); // kommt nie zurück
  uhr.t = 26000;
  for (let i = 0; i < 200; i++) { w.streamUpdate(0.5); await new Promise(r => setTimeout(r, 1)); }
  assert.ok(w.TILES.get('0_0')?.built, 'hängende Kachel: Nachladen steht dauerhaft');
  console.log('ok hängende Kachel');
}
