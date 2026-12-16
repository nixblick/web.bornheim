// Wege ohne falsche Stufen, Fußgängerbrücken mit Deck, Plätze ohne Löcher (12.12.2026, tools/wege_stufen.py; Kappen in ribbon).
// Ohne Browser:  node tools/wege.test.mjs
import { readFileSync } from 'node:fs';
const datei = p => new URL('../' + p, import.meta.url); const dem = new Map(); let rot = 0;
const sag = (ok, t) => { if (!ok) rot = 1; console.log((ok ? 'ok   ' : 'FEHL ') + t); };
const kachel = (x, z) => JSON.parse(readFileSync(datei(`data/tiles/${Math.floor(x / 500)}_${Math.floor(z / 500)}.json`)));
function TH(x, z) { // wie game.js
  const tx = Math.floor(x / 500), tz = Math.floor(z / 500), k = tx + '_' + tz;
  if (!dem.has(k)) { const b = readFileSync(datei(`data/dem/${k}.bin`)); dem.set(k, Float32Array.from({ length: 126 * 126 }, (_, i) => b.readUInt16LE(i * 2) / 100 - 50)); }
  const H = dem.get(k), fx = (x - tx * 500) / 4, fz = (z - tz * 500) / 4, ix = Math.min(124, Math.floor(fx)), iz = Math.min(124, Math.floor(fz)), u = fx - ix, v = fz - iz;
  return (H[iz * 126 + ix] * (1 - u) + H[iz * 126 + ix + 1] * u) * (1 - v) + (H[(iz + 1) * 126 + ix] * (1 - u) + H[(iz + 1) * 126 + ix + 1] * u) * v;
}
// Kappen: alle Dreiecke eines Bandes mit Knick zeigen nach oben (sonst unsichtbar, Keil in der Kurve)
{ const s = readFileSync(datei('game.js'), 'utf8'), a = s.indexOf('  function* ribbonG(lines'), e = s.indexOf('if (!v.length) return null;', a); if (a < 0 || e < 0) throw new Error('ribbonG nicht gefunden'); /* #290: Generator, hier am Stück durchlaufen */
  for (const h of [0, 0.2]) for (const folgt of [null, () => true]) { const f = x => x * h, v = new Function('wSurf', 'randH', 'let YC = 0; ' + s.slice(a, e) + 'return v; } return (...q) => { const g = ribbonG(...q); let r; do r = g.next(); while (!r.done); return r.value; };')(f, f)([{ p: [[0, 0], [10, 0], [14, 9]], w: 5 }], 0, () => 10, folgt); let ab = 0;
    for (let i = 0; i < v.length; i += 9) if ((v[i + 5] - v[i + 2]) * (v[i + 6] - v[i]) - (v[i + 3] - v[i]) * (v[i + 8] - v[i + 2]) < -1e-9) ab++;
    sag(v.length > 100 && ab === 0, `Wegband, Gefälle ${h * 100} %, ${folgt ? 'Fußweg' : 'Straße'}: ${ab} Dreiecke zeigen nach unten`); } }
// Plätze über Kachelgrenzen sind Flächen
const drin = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
for (const [n, x, z] of [['Platz am Eisernen Steg', -1956, 2470], ['Weseler Werft', null, null]]) {
  if (x !== null) sag((kachel(x, z).plaetze || []).some(o => drin(x, z, o.p)), `${n}: gepflastert`); else sag(['-2_4', '-1_4'].some(k => JSON.parse(readFileSync(datei(`data/tiles/${k}.json`))).plaetze?.length), `${n}: gepflastert`); }
// Fußgängerbrücken haben ein Deck und setzen auf dem Boden auf
for (const [n, a, b] of [['Wegbrücke Seckbach', [-364.09, -1905.46], [-468.83, -1868.51]], ['Wegbrücke Bornheimer Hang', [368.54, -855.8], [371.25, -897.82]]]) {
  const r = (kachel(...a).roads || []).concat(kachel(...b).roads || []).find(r => r.fb && r.p[0][0] === a[0] && r.p[0][1] === a[1]);
  sag(!!r && Math.abs(r.ry[0] - TH(...a)) < 0.5 && Math.abs(r.ry[r.ry.length - 1] - TH(...b)) < 0.5, `${n}: Deck vom Boden zum Boden`); }
// Friedberger Landstraße, Seckbach: unter dem Deck bleibt Platz für Autos (ohne Anheben: 2,6 m)
{ const D = ['-1_-4', '0_-4'].flatMap(k => JSON.parse(readFileSync(datei(`data/tiles/${k}.json`))).roads), fb = D.filter(r => r.fb), auto = D.filter(r => !r.ped && !r.ry); let min = 99;
  for (const r of fb) for (let i = 0; i < r.p.length - 1; i++) for (let k = 0; k <= 20; k++) { const [ax, az] = r.p[i], [bx, bz] = r.p[i + 1], x = ax + (bx - ax) * k / 20, z = az + (bz - az) * k / 20, frei = r.ry[i] + (r.ry[i + 1] - r.ry[i]) * k / 20 - TH(x, z);
    if (frei > 0.2 && auto.some(a => a.p.some((q, j) => { if (!j) return false; const [cx, cz] = a.p[j - 1], dx = q[0] - cx, dz = q[1] - cz, t = Math.min(1, Math.max(0, ((x - cx) * dx + (z - cz) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - cx - dx * t, z - cz - dz * t) < a.w / 2; }))) min = Math.min(min, frei); }
  sag(min > 4 && min < 99, `Wegbrücken über der Friedberger Landstraße: ${min.toFixed(1)} m Durchfahrt`); }
// Gehwege der Mainbrücken liegen auf Höhe des Straßendecks daneben, nicht unten im Fluss
for (const [n, x, z, k] of [['Alte Brücke', -1557.3, 2330, '-4_4'], ['Untermainbrücke', -2340, 2575, '-5_5'], ['Ignatz-Bubis-Brücke', -1200, 2384, '-3_4']]) {
  const D = [k, ...['-3_4', '-4_4', '-5_4', '-5_5']].flatMap(q => JSON.parse(readFileSync(datei(`data/tiles/${q}.json`))).roads), bei = (fb, r0) => { let b = null; for (const r of D) if (!!r.fb === fb && r.ry) for (let i = 1; i < r.p.length; i++) { const [ax, az] = r.p[i - 1], dx = r.p[i][0] - ax, dz = r.p[i][1] - az, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))), e = Math.hypot(x - ax - dx * t, z - az - dz * t); if (e < r0 && (!b || e < b[0])) b = [e, r.ry[i - 1] + (r.ry[i] - r.ry[i - 1]) * t]; } return b && b[1]; };
  const g = bei(true, 5), s = bei(false, 18); sag(g !== null && s !== null && Math.abs(g - s) < 0.3, `${n}: Gehweg ${g?.toFixed(1)} m, Straße ${s?.toFixed(1)} m`); }
// Emser Brücke: das Straßendeck läuft durch (sackte in der Mitte auf Bodenhöhe)
{ const D = ['-10_3', '-10_4'].flatMap(k => JSON.parse(readFileSync(datei(`data/tiles/${k}.json`))).roads).filter(r => r.n === 'Emser Brücke' && r.br); let min = 99; for (const r of D) r.p.forEach((q, i) => { if (q[1] > 1700 && q[1] < 2400) min = Math.min(min, r.ry ? r.ry[i] : TH(...q)); }); sag(min > 10.5, `Emser Brücke: tiefste Stelle ${min.toFixed(1)} m`); }
// Stufen (Abweichung von der Geraden über 2 x 4 m), vorher 1,8 bis 2,8 m
for (const [a, b] of [[[-1549.4, 1210.3], [-1541.9, 1207.6]], [[-647.9, 3076], [-643.7, 3069.1]], [[-748.3, -1394.4], [-743.1, -1388.3]], [[-486.8, -3302.5], [-479.9, -3306.5]]]) {
  const k = Math.abs(TH(...a) + TH(...b) - 2 * TH((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)); sag(k < 1, `Weg bei ${a}: Stufe ${k.toFixed(1)} m`); }
console.log('wege: ' + (rot ? 'ROT' : 'gruen')); process.exit(rot);
