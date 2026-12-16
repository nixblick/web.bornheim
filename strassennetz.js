// Straßennetz für Läufe (#278): nur benannte Straßen, keine Fußwege, keine namenlosen Zufahrten (das sind die Höfe), keine
// Autobahn. Aus laufrunden.js herausgelöst (André 15.11.2026: „Strecken nur auf Straßen, und das Navi der Strecke soll auch nur
// Straße sein, keine Hinterhöfe“), damit Laufrunde und Eulen-Läufe dieselbe Regel nutzen. Reine Funktionen ohne three.

/** Knoten des Netzes im Umkreis R um (x0, z0): { x, z, w (breiteste Straße), e: [[Nachbar, Länge], …] } */
export function netz(roads, x0, z0, R) {
  const N = new Map();
  const node = p => { const k = Math.round(p[0] * 2) + '_' + Math.round(p[1] * 2); let n = N.get(k); if (!n) N.set(k, n = { x: p[0], z: p[1], w: 0, e: [] }); return n; };
  for (const r of roads || []) { if (!r || !r.n || r.ped || r.mw || !r.p || r.p.length < 2) continue;
    for (let i = 0; i < r.p.length - 1; i++) { const p = r.p[i], q = r.p[i + 1]; if (Math.hypot(p[0] - x0, p[1] - z0) > R && Math.hypot(q[0] - x0, q[1] - z0) > R) continue;
      const u = node(p), v = node(q), l = Math.hypot(p[0] - q[0], p[1] - q[1]); if (u === v) continue; u.e.push([v, l]); v.e.push([u, l]); u.w = Math.max(u.w, r.w || 6); v.w = Math.max(v.w, r.w || 6); } }
  return [...N.values()];
}

let wegeNr = 0;
/** Kürzeste Wege ab Knoten s: setzt n.d (Strecke) und n.v (Vorgänger) auf allen erreichbaren Knoten. */
export function wege(nodes, s) {
  const lauf = ++wegeNr; for (const n of nodes) { n.d = Infinity; n.v = null; } s.d = 0; const H = [s];
  while (H.length) { let bi = 0; for (let i = 1; i < H.length; i++) if (H[i].d < H[bi].d) bi = i; const u = H[bi]; H[bi] = H[H.length - 1]; H.pop(); if (u.fertig === lauf) continue; u.fertig = lauf;
    for (const [v, l] of u.e) if (u.d + l < v.d) { v.d = u.d + l; v.v = u; H.push(v); } }
}

/** Weg vom Start bis Knoten n als [[x, z], …] (nach wege()) */
export const zurueck = n => { const p = []; for (let q = n; q; q = q.v) p.push([q.x, q.z]); return p.reverse(); };

/** Nächster Knoten zu (x, z) innerhalb von maxD Metern, sonst null */
export function naechsterKnoten(nodes, x, z, maxD) { let b = null, bd = maxD; for (const q of nodes) { const d = Math.hypot(q.x - x, q.z - z); if (d < bd) { bd = d; b = q; } } return b; }

/** Weg über benannte Straßen von a nach b ([x, z]), Anfang a und Ende b eingeschlossen; null, wenn es keinen gibt
 *  (Punkte mehr als 40 m von einer Straße, Netz nicht verbunden oder Umweg über das Dreifache der Luftlinie). */
export function strassenweg(roads, a, b) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1) return [a, b];
  const nodes = netz(roads, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, L / 2 + 200);
  const s = naechsterKnoten(nodes, a[0], a[1], 40), z = naechsterKnoten(nodes, b[0], b[1], 40); if (!s || !z) return null;
  wege(nodes, s); if (!(z.d < Infinity) || z.d > 3 * L + 100) return null;
  const p = zurueck(z); return [a, ...p, b];
}
