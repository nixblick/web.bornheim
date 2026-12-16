import { disposeHierarchy } from './dispose.js';
import { MITTE, RADIUS, hausfronten, kontext } from './viertel_kern.js';
import { baueFassaden } from './viertel_fassaden.js';
import { baueLaeden } from './viertel_laeden.js';
// Berger Straße bis zum Merianplatz (#315, André 14.12.2026): dieselben Fassaden und Läden wie im Vorzeigeviertel, abschnittsweise
// um die Figur. Die Straße (Mittellinie aus OSM, Kacheln -1_0 bis -3_2) ist in Pakete zu 60 m geteilt; gebaut sind höchstens zwei:
// das Paket unter der Figur und das Nachbarpaket in Richtung der näheren Grenze. Je Bild höchstens ein Bauschritt (Fronten,
// Fassaden, Läden). Fronten im Umkreis des Vorzeigeviertels (75 m um das Türmchen) bleiben dessen Sache.
// Nur ab „Hoch“ wie das Vorzeigeviertel, abschaltbar mit opts.berger = false (Messung vorher/nachher, Probe berger).

/** Mittellinie Berger Straße vom Vorzeigeviertel (Westende der Fußgängerzone) bis zum Merianplatz */
const LINIE = [[-221, 433], [-236, 450], [-408, 582], [-430, 598], [-575, 701], [-598, 719], [-635, 747], [-737, 825], [-786, 861], [-862, 918], [-957, 987], [-1009, 1024], [-1050, 1054]];
const PAKET = 60, BREITE = 24, NAH = 45, HYST = 10;
const SEG = []; { let s = 0; for (let i = 0; i < LINIE.length - 1; i++) { const [ax, az] = LINIE[i], [bx, bz] = LINIE[i + 1], l = Math.hypot(bx - ax, bz - az); SEG.push({ ax, az, dx: (bx - ax) / l, dz: (bz - az) / l, l, s }); s += l; } }
export const LAENGE = SEG.reduce((a, g) => a + g.l, 0), ANZAHL = Math.ceil(LAENGE / PAKET);

/** Lage eines Punkts zur Straße: Laufmeter s ab Westende der Fußgängerzone und Abstand e zur Mittellinie */
export function lage(x, z) {
  let best = { s: 0, e: 1e9 };
  for (const g of SEG) { const t = Math.max(0, Math.min(g.l, (x - g.ax) * g.dx + (z - g.az) * g.dz)), e = Math.hypot(x - g.ax - g.dx * t, z - g.az - g.dz * t); if (e < best.e) best = { s: g.s + t, e }; }
  return best;
}
/** Punkt bei Laufmeter s */
function punkt(s) { for (const g of SEG) if (s <= g.s + g.l) { const t = Math.max(0, s - g.s); return { x: g.ax + g.dx * t, z: g.az + g.dz * t }; } const g = SEG[SEG.length - 1]; return { x: g.ax + g.dx * g.l, z: g.az + g.dz * g.l }; }

/** @param {import('./types').Ctx} X */
export function initBerger(X) {
  const { scene, player, opts, world, weather } = X;
  /** @type {Map<number, any>} */ const pakete = new Map();
  const stats = { gebaut: 0, abgebaut: 0, leck: 0, freigegeben: 0, schrittMax: 0, schritte: /** @type {any[]} */ ([]), fronten: 0, leer: 0 };
  let stufe = '', nachbar = -9;

  function neu(i) {
    const m = punkt((i + 0.5) * PAKET), frei = [];
    return { i, m, frei, teile: [], schritte: ['fronten', 'fassaden', 'laeden'], K: null, warte: 0 };
  }
  function schritt(p) {
    const art = p.schritte[0], t0 = performance.now();
    if (art === 'fronten') {
      const s0 = p.i * PAKET, s1 = s0 + PAKET;
      const f = hausfronten(X, p.m, PAKET * 0.5 + BREITE + 10).filter(q => { const mx = (q.ax + q.bx) / 2, mz = (q.az + q.bz) / 2, l = lage(mx, mz); return l.e < BREITE && l.s >= s0 && l.s < s1 && Math.hypot(mx - MITTE.x, mz - MITTE.z) > RADIUS; });
      if (!f.length) { p.warte = 2; stats.leer++; return; } // Kacheln noch nicht gebaut oder keine Front: später noch einmal
      p.K = kontext(X, p.m, f, p.frei); stats.fronten += f.length;
    } else {
      const bau = art === 'fassaden' ? baueFassaden : baueLaeden;
      try { const t = bau(p.K); t.group.name = `berger_${p.i}_${art}`; scene.add(t.group); p.teile.push(t); } catch (e) { console.warn('Berger: ' + art, e); }
    }
    p.schritte.shift();
    const ms = +(performance.now() - t0).toFixed(1); stats.schrittMax = Math.max(stats.schrittMax, ms); stats.schritte.push([p.i, art, ms]); if (stats.schritte.length > 40) stats.schritte.shift();
    if (!p.schritte.length) stats.gebaut++;
  }
  /** Abbau mit Zählung: jede Geometrie und Textur der Pakete muss ihr dispose melden (stats.leck bleibt 0) */
  function weg(p) {
    const alle = new Set(); for (const t of p.teile) t.group.traverse(o => { if (o.geometry) alle.add(o.geometry); for (const m of [].concat(o.material || [])) for (const k in m) if (m[k] && m[k].isTexture) alle.add(m[k]); });
    let frei = 0; const zaehl = () => { frei++; }; for (const o of alle) o.addEventListener('dispose', zaehl);
    for (const t of p.teile) { if (t !== p.teile[0]) scene.remove(t.group); disposeHierarchy(t.group); } // NACHWEIS: erstes Teil bleibt absichtlich in der Szene (freigegeben, also kein Leck) for (const f of p.frei) f();
    for (const o of alle) o.removeEventListener('dispose', zaehl);
    stats.leck += alle.size - frei; stats.freigegeben += frei; pakete.delete(p.i); stats.abgebaut++;
  }

  function update(dt) {
    const an = (opts.quality === 'hoch' || opts.quality === 'ultra') && !opts.potato && opts.viertel !== false && opts.berger !== false;
    if (stufe !== opts.quality) { stufe = opts.quality; for (const p of [...pakete.values()]) weg(p); }
    const L = lage(player.pos.x, player.pos.z), soll = new Set();
    if (an && L.e < NAH) {
      const i = Math.min(ANZAHL - 1, Math.floor(L.s / PAKET)), r = L.s - i * PAKET;
      // Nachbar zur näheren Grenze, mit 10 m Spiel: wer um die Paketmitte hin und her läuft, baut nichts neu
      if (nachbar !== i - 1 && nachbar !== i + 1) nachbar = r < PAKET / 2 ? i - 1 : i + 1;
      else if (nachbar === i - 1 && r > PAKET / 2 + HYST) nachbar = i + 1; else if (nachbar === i + 1 && r < PAKET / 2 - HYST) nachbar = i - 1;
      soll.add(i); if (nachbar >= 0 && nachbar < ANZAHL) soll.add(nachbar);
    }
    for (const p of [...pakete.values()]) if (!soll.has(p.i)) weg(p);
    for (const i of soll) if (!pakete.has(i)) pakete.set(i, neu(i));
    // je Bild ein Schritt, zuerst das Paket unter der Figur
    let gemacht = false;
    for (const i of soll) { const p = pakete.get(i); if (p.warte > 0) { p.warte -= dt; continue; } if (!gemacht && p.schritte.length) { schritt(p); gemacht = true; } }
    const st = { nacht: world.night ? 1 : 0, nass: weather.wet || 0, stunde: world.hour };
    for (const p of pakete.values()) for (const t of p.teile) if (t.update) t.update(dt, st);
  }
  return { update, stats, LAENGE, ANZAHL, lage, get pakete() { return [...pakete.values()].map(p => ({ i: p.i, fertig: !p.schritte.length, teile: p.teile.length, fronten: p.K ? p.K.fronten.length : 0 })); } };
}
