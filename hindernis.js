// Zäune, Bänke, Poller: Abstandsprüfung gegen Strecken [ax, az, bx, bz, höhe] (aus game.js, erweitert 25.12.2026).
/** Quadrat des Abstands von (px, pz) zur Strecke a–b */
export function abstandSq(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz; let t = l2 ? ((px - ax) * dx + (pz - az) * dz) / l2 : 0; t = Math.max(0, Math.min(1, t));
  const ex = px - ax - dx * t, ez = pz - az - dz * t; return ex * ex + ez * ez;
}

/** Kreuzt der Weg (vx, vz)–(x, z) die Strecke a–b? */
function kreuzt(vx, vz, x, z, ax, az, bx, bz) {
  const seite = (px, pz, qx, qz, rx, rz) => (qx - px) * (rz - pz) - (qz - pz) * (rx - px);
  return seite(ax, az, bx, bz, vx, vz) * seite(ax, az, bx, bz, x, z) < 0 && seite(vx, vz, x, z, ax, az) * seite(vx, vz, x, z, bx, bz) <= 0; // <= 0: auch genau durch einen Eckpunkt
}

/**
 * Steht ein Kreis (x, z, Radius r) in einem der Hindernisse? Mit Startpunkt (vx, vz) gilt: Wer schon darin steht, darf
 * hinaus. Ein Schritt, der dem Hindernis nicht näher kommt, zählt dann nicht als Treffer, außer er führt auf die andere
 * Seite (großer Schritt bei hohem Tempo oder niedriger Bildrate). Vorher war jeder Schritt
 * gesperrt, und ein Auto neben einer Bank kam nie los (Probe losfahren).
 */
export function trifft(segs, x, z, r, hoch, vx, vz) {
  const R2 = (r + 0.15) * (r + 0.15);
  for (const [ax, az, bx, bz, h] of segs) {
    const d2 = abstandSq(x, z, ax, az, bx, bz);
    if (vx !== undefined) { const v2 = abstandSq(vx, vz, ax, az, bx, bz); if (kreuzt(vx, vz, x, z, ax, az, bx, bz)) { if (hoch(h)) return true; continue; } if (v2 < R2 && d2 >= v2 - 1e-9) continue; }
    if (d2 >= R2) continue;
    if (hoch(h)) return true;
  }
  return false;
}

/** Platz für ein parkendes Auto: Kreis in der Mitte wie beim Fahren (1,05 m), dazu Front und Heck. frei = true */
export function parkplatzFrei(hit, x, z, h) {
  const fx = Math.sin(h), fz = Math.cos(h);
  return !hit(x, z, 1.05) && ![-1.4, 1.4].some(a => hit(x + fx * a, z + fz * a, 0.8));
}

/** Stadtmöbel, die gezeichnet werden, aber kein Hindernis sind, mit ihrem Radius in m */
export const MOEBEL_R = { bench: 0.8, waste_basket: 0.2, vending_machine: 0.5, recycling: 1.6, post_box: 0.3, bicycle_parking: 0.9, fountain: 2.45 };
/** Laternen und Bäume als Raster (8 m), damit die Prüfung je Parkplatz nicht über die ganze Kachel läuft; Punkte [x, z] */
export function pfostenNetz(...listen) { const N = new Map(); for (const L of listen) for (const [x, z] of L) { const k = Math.floor(x / 8) + ',' + Math.floor(z / 8); const c = N.get(k); if (c) c.push([x, z]); else N.set(k, [[x, z]]); } return N; }
/** Steht ein Pfosten im Kasten eines geparkten Autos (4,4 × 1,9 m, dazu 15 cm für Mast oder Stamm)? */
export function aufPfosten(netz, x, z, h) {
  const fx = Math.sin(h), fz = Math.cos(h), cx = Math.floor(x / 8), cz = Math.floor(z / 8);
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const [px, pz] of netz.get((cx + a) + ',' + (cz + b)) || []) { const dx = px - x, dz = pz - z; if (Math.abs(dx * fx + dz * fz) < 2.35 && Math.abs(dx * fz - dz * fx) < 1.1) return true; }
  return false;
}

/** Steht ein Möbel im Kasten eines geparkten Autos (4,4 × 1,9 m)? */
export function aufMoebel(moebel, x, z, h) {
  const fx = Math.sin(h), fz = Math.cos(h);
  for (const f of moebel) { const r = MOEBEL_R[f.k]; if (!r || f.skip) continue; const dx = f.x - x, dz = f.z - z; if (dx * dx + dz * dz > 25) continue;
    const a = Math.max(0, Math.abs(dx * fx + dz * fz) - 2.2), q = Math.max(0, Math.abs(dx * fz - dz * fx) - 0.95); if (a * a + q * q < r * r) return true; }
  return false;
}
