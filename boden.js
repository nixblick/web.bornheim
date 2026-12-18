// Geländenetz einer Kachel (12.12.2026, Mainufer): Dreiecksnetz wie bisher, aber an Stufen neben Wegen örtlich feiner.
// Auf „Mittel“ stehen die Stützpunkte rund 8 m auseinander (63 Felder je 500 m), Ufermauern und Böschungen sind schmaler:
// das grobe Netz schnitt durch Wege oder lag metertief darunter. Solche Felder werden hier auf ein 2-m-Raster geteilt (4 m reichten nicht: Erde stach durch die Wege).
// Die Höhen des gebauten Netzes bleiben gemerkt; Bäume, Laternen und Stadtmöbel lesen sie mit hoehe() und stehen damit
// auf genau dem Boden, der gezeichnet wird (vorher wurde mit 8,00 statt 7,94 m nachgerechnet, am Kachelrand 4 m daneben).
/** @typedef {{ n: number, k: number, s: number, x0: number, z0: number, H: Float32Array, fein: Uint8Array, F: Float32Array | null }} Netz */
/**
 * @param {{ TS: number, schritt: number, TH: (x: number, z: number) => number, groundH: (x: number, z: number, mul: number) => number,
 *   wegNah: (x: number, z: number, s: number) => boolean }} X */
export function initBoden(X) {
  const { TS, schritt, TH, groundH, wegNah } = X;
  const HOCH = 0.25, TIEF = 0.8; // Feld teilen, wenn das grobe Netz so weit über bzw. unter dem echten Gelände läge (m)
  /** @type {Map<string, Netz>} */ const netze = new Map();
  const tri = (a, b, c, d, u, v) => u + v <= 1 ? a + u * (d - a) + v * (b - a) : c + (1 - u) * (b - c) + (1 - v) * (d - c); // Diagonale b–d wie PlaneGeometry

  /** Baut das Netz der Kachel; gibt zwischendurch ab. Liefert Punkte und Dreiecke. */
  function* bau(tx, tz, mul) {
    const n = Math.round(TS / (schritt * mul)), s = TS / n, k = mul === 1 ? 1 : 4 /* geteilte Felder: 2-m-Raster (Mittel), 3 m (Niedrig) */, drop = mul === 1 ? 0.03 : 0.06, x0 = tx * TS, z0 = tz * TS, w = n + 1;
    const H = new Float32Array(w * w), fein = new Uint8Array(n * n); let teile = 0;
    for (let j = 0, i = 0; j < w; j++) for (let q = 0; q < w; q++, i++) { H[i] = groundH(x0 + q * s, z0 + j * s, mul) - drop; if ((i & 255) === 255) yield; }
    if (k > 1) for (let j = 0; j < n; j++) { for (let q = 0; q < n; q++) { const x = x0 + q * s, z = z0 + j * s; if (!wegNah(x + s / 2, z + s / 2, s)) continue;
      const a = TH(x, z), b = TH(x, z + s), c = TH(x + s, z + s), d = TH(x + s, z); let f = false;
      for (let g = 0; g <= 4 && !f; g++) for (let e = 0; e <= 4; e++) { const u = e / 4, v = g / 4, dy = tri(a, b, c, d, u, v) - TH(x + u * s, z + v * s); if (dy > HOCH || dy < -TIEF) { f = true; break; } }
      if (f) fein[j * n + q] = 1; } if ((j & 3) === 3) yield; }
    if (k > 1) { // Nachbarfelder mit Weg mitteilen (sonst sticht die grobe Feldkante durchs Pflaster) und die Uferlinie: Wasser an einer Ecke, Land an der anderen
      const nass = new Uint8Array(w * w); for (let j = 0, i = 0; j < w; j++) { for (let q = 0; q < w; q++, i++) nass[i] = H[i] + drop < TH(x0 + q * s, z0 + j * s) - 2 ? 1 : 0; if ((j & 15) === 15) yield; } // #290: in Stücken
      const kern = fein.slice(), nb = (q, j) => q >= 0 && j >= 0 && q < n && j < n && kern[j * n + q] === 1; yield;
      for (let j = 0; j < n; j++) { if ((j & 15) === 15) yield; for (let q = 0; q < n; q++) { const o = j * n + q; if (!fein[o]) { const i = j * w + q, u = nass[i] + nass[i + 1] + nass[i + w] + nass[i + w + 1];
        if ((u > 0 && u < 4) || ((nb(q - 1, j) || nb(q + 1, j) || nb(q, j - 1) || nb(q, j + 1)) && wegNah(x0 + (q + 0.5) * s, z0 + (j + 0.5) * s, s))) fein[o] = 1; } if (fein[o]) teile++; } }
      yield; }
    /** @type {Netz} */ const N = { n, k, s, x0, z0, H, fein, F: null };
    const pos = [], idx = []; for (let j = 0, i = 0; j < w; j++) for (let q = 0; q < w; q++, i++) pos.push(x0 + q * s, H[i], z0 + j * s); yield;
    if (teile) { const W = n * k + 1, F = N.F = new Float32Array(W * W).fill(NaN), id = new Map(); const ist = (q, j) => q >= 0 && j >= 0 && q < n && j < n && fein[j * n + q] === 1; // Kachelrand zählt als grob: passt so zur Nachbarkachel
      const ecke = (q, j) => { const o = j * k * W + q * k; if (Number.isNaN(F[o])) { const i = j * w + q; if (ist(q - 1, j - 1) && ist(q, j - 1) && ist(q - 1, j) && ist(q, j)) pos[i * 3 + 1] = H[i] = groundH(x0 + q * s, z0 + j * s, 1) - drop; F[o] = H[i]; } return F[o]; };
      const hoch = (a, b) => { const o = b * W + a; if (!Number.isNaN(F[o])) return F[o]; const ra = a % k, rb = b % k, q = (a - ra) / k, j = (b - rb) / k; if (!ra && !rb) return ecke(q, j);
        let y; if (!ra && !(ist(q - 1, j) && ist(q, j))) y = ecke(q, j) + (ecke(q, j + 1) - ecke(q, j)) * rb / k; // Rand zum groben Nachbarn: auf dessen Kante bleiben, sonst klafft eine Lücke
        else if (!rb && !(ist(q, j - 1) && ist(q, j))) y = ecke(q, j) + (ecke(q + 1, j) - ecke(q, j)) * ra / k;
        else y = groundH(x0 + a * s / k, z0 + b * s / k, 1) - drop;
        return (F[o] = y); };
      const punkt = (a, b) => { if (a % k === 0 && b % k === 0) { hoch(a, b); return b / k * w + a / k; } const o = b * W + a; let i = id.get(o); if (i === undefined) { i = pos.length / 3; pos.push(x0 + a * s / k, hoch(a, b), z0 + b * s / k); id.set(o, i); } return i; };
      for (let j = 0; j < n; j++) { for (let q = 0; q < n; q++) if (fein[j * n + q]) for (let g = 0; g < k; g++) for (let e = 0; e < k; e++) { const a0 = q * k + e, b0 = j * k + g; const a = punkt(a0, b0), b = punkt(a0, b0 + 1), c = punkt(a0 + 1, b0 + 1), d = punkt(a0 + 1, b0); idx.push(a, b, d, b, c, d); } if ((j & 3) === 3) yield; } }
    for (let j = 0; j < n; j++) for (let q = 0; q < n; q++) if (!fein[j * n + q]) { const a = j * w + q, b = a + w, c = b + 1, d = a + 1; idx.push(a, b, d, b, c, d); }
    const uv = new Float32Array(pos.length / 3 * 2); for (let i = 0; i < uv.length / 2; i++) { uv[i * 2] = (pos[i * 3] - x0) / TS; uv[i * 2 + 1] = 1 - (pos[i * 3 + 2] - z0) / TS; }
    netze.set(tx + '_' + tz, N); return { pos: new Float32Array(pos), idx: new Uint32Array(idx), uv, teile };
  }
  /** Höhe des gebauten Netzes; ohne gebaute Kachel knapp unter dem Gelände. */
  function hoehe(x, z) {
    const N = netze.get(Math.floor(x / TS) + '_' + Math.floor(z / TS)); if (!N) return TH(x, z) - 0.1;
    const { n, k, s, H, F } = N, fx = (x - N.x0) / s, fz = (z - N.z0) / s, q = Math.min(n - 1, Math.floor(fx)), j = Math.min(n - 1, Math.floor(fz)), w = n + 1;
    if (F && N.fein[j * n + q]) { const W = n * k + 1, gx = fx * k, gz = fz * k, a = Math.min(q * k + k - 1, Math.floor(gx)), b = Math.min(j * k + k - 1, Math.floor(gz)), o = b * W + a; return tri(F[o], F[o + W], F[o + W + 1], F[o + 1], gx - a, gz - b); }
    const i = j * w + q; return tri(H[i], H[i + w], H[i + w + 1], H[i + 1], fx - q, fz - j);
  }
  return { bau, hoehe, weg: (tx, tz) => netze.delete(tx + '_' + tz) };
}
