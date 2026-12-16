// Treppen mit Stufen (12.12.2026). Die Lage kommt aus OpenStreetMap: tools/wege_stufen.py kennzeichnet Wege mit "st" (Stufenzahl, 0 = unbekannt),
// "tb" (Breite) und "hl" (Geländer). Die Stufen folgen dem Gelände und liegen nie darunter; wo das Gelände unter der Treppe
// eben ist (Treppe im Höhenmodell nicht enthalten), bleibt der Weg, wie er war.
/** @typedef {{ S: number[], Y: number[], c: number[], p: number[][], w: number, L: number, y0: number, rest: number[][][] }} Lauf */
const HUB = 0.165, TIEFE = 0.24; // übliche Stufenhöhe und kleinste Auftrittstiefe (m)
const eck = (arr, A, B, C, D) => arr.push(...A, ...B, ...C, ...A, ...C, ...D);
/** Vierkantstab von A nach B mit halber Dicke d als Dreiecke in arr */
function rohr(arr, A, B, d) {
  const dx = B[0] - A[0], dz = B[2] - A[2], l = Math.hypot(dx, dz) || 1, steil = l < 0.01, ux = steil ? d : -dz / l * d, uz = steil ? 0 : dx / l * d, vy = steil ? 0 : d, vz = steil ? d : 0;
  const Q = P => [[P[0] + ux, P[1] + vy, P[2] + uz + vz], [P[0] - ux, P[1] + vy, P[2] - uz + vz], [P[0] - ux, P[1] - vy, P[2] - uz - vz], [P[0] + ux, P[1] - vy, P[2] + uz - vz]], a = Q(A), b = Q(B);
  for (let i = 0; i < 4; i++) eck(arr, a[i], b[i], b[(i + 1) % 4], a[(i + 1) % 4]);
}
/** Stahlgeländer am Deckrand von A nach B ([x, y, z], y = Deckhöhe): Pfosten etwa alle 2 m, Handlauf, drei Füllstäbe; einfach: für schwache Rechner */
export function gelaender(arr, A, B, einfach = false) {
  const n = Math.max(1, Math.round(Math.hypot(B[0] - A[0], B[2] - A[2]) / (einfach ? 4 : 2))), hoch = (P, h) => [P[0], P[1] + h, P[2]];
  for (let i = 0; i < n; i++) { const t = i / n, P = [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t]; rohr(arr, hoch(P, -0.1), hoch(P, 1.05), 0.03); }
  rohr(arr, hoch(A, 1.05), hoch(B, 1.05), 0.035); for (const h of einfach ? [0.5] : [0.2, 0.48, 0.76]) rohr(arr, hoch(A, h), hoch(B, h), 0.014);
}
/** Brückenpfeiler als Dreiecke in arr: Säule mit n Ecken, in Fahrtrichtung (ux, uz) rx dick, quer rz breit, von y0 bis y1, oben um den Faktor k breiter */
export function pfeiler(arr, x, z, y0, y1, ux, uz, rx, rz, k = 1, n = 10) {
  const P = (i, y, f) => { const a = i / n * 2 * Math.PI, c = Math.cos(a) * rx * f, s = Math.sin(a) * rz * f; return [x + ux * c - uz * s, y, z + uz * c + ux * s]; }, ym = Math.max(y0, y1 - 1.2);
  for (let i = 0; i < n; i++) { eck(arr, P(i, y0, 1), P(i, ym, 1), P(i + 1, ym, 1), P(i + 1, y0, 1)); if (k !== 1) eck(arr, P(i, ym, 1), P(i, y1, k), P(i + 1, y1, k), P(i + 1, ym, 1)); else eck(arr, P(i, ym, 1), P(i, y1, 1), P(i + 1, y1, 1), P(i + 1, ym, 1)); }
}
/** @param {{ TH: (x: number, z: number) => number, wege: (x: number, z: number) => any[] | undefined, fahrbahn?: (x: number, z: number) => boolean }} X  wege: Einträge [Weg, Abschnitt] der Rasterzelle */
export function initTreppen(X) {
  const { TH, wege, fahrbahn = () => false } = X;
  /** Punkt und Querrichtung bei Weglänge s @param {{ p: number[][], c: number[] }} T */
  function ort(T, s) {
    const { p, c } = T; let i = 1; while (i < p.length - 1 && c[i] < s) i++;
    const n = k => { const dx = p[k][0] - p[k - 1][0], dz = p[k][1] - p[k - 1][1], l = Math.hypot(dx, dz) || 1; return [-dz / l, dx / l]; };
    const t = Math.min(1, Math.max(0, (s - c[i - 1]) / ((c[i] - c[i - 1]) || 1))); let [nx, nz] = n(i);
    const j = t > 0.999 && i < p.length - 1 ? i + 1 : t < 0.001 && i > 1 ? i - 1 : 0; // am Knick auf Gehrung
    if (j) { const [ax, az] = n(j), q = 1 + nx * ax + nz * az; if (q > 0.4) { nx = (nx + ax) / q; nz = (nz + az) / q; } }
    return [p[i - 1][0] + (p[i][0] - p[i - 1][0]) * t, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * t, nx, nz];
  }
  /** Stufen eines Wegs: Vorderkanten S und Höhen Y, aufwärts geordnet; null = kein Höhenunterschied oder kein Platz @returns {Lauf | null} */
  function lauf(r) {
    if (r._st !== undefined) return r._st; r._st = null;
    let p = r.p, hy = r.ry || null; if (p.length < 2) return null; const a = p[0], b = p[p.length - 1], ha = hy ? hy[0] : TH(a[0], a[1]), hb = hy ? hy[hy.length - 1] : TH(b[0], b[1]); // ry: Aufgang zu einer Brücke, Höhe steht in den Daten
    if (ha > hb) { p = p.slice().reverse(); if (hy) hy = hy.slice().reverse(); }
    const c = [0]; for (let i = 1; i < p.length; i++) c.push(c[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
    const L = c[c.length - 1], w = r.tb || 2.2, n = Math.ceil(L / 0.25), T = { p, c }, M = []; if (L < 0.5) return null; let hoch = -1e9;
    for (let i = 0; i <= n; i++) { const s = L * i / n; if (hy) { let k = 1; while (k < c.length - 1 && c[k] < s) k++; hoch = Math.max(hoch, hy[k - 1] + (hy[k] - hy[k - 1]) * Math.min(1, (s - c[k - 1]) / ((c[k] - c[k - 1]) || 1))); M.push(hoch); continue; }
      const [x, z, nx, nz] = ort(T, s), o = w * 0.45; hoch = Math.max(hoch, TH(x, z), TH(x + nx * o, z + nz * o), TH(x - nx * o, z - nz * o)); M.push(hoch); }
    const y0 = M[0], H = hoch - y0; if (H < 0.3 || hoch > Math.max(ha, hb) + 0.8) return null;
    let N = r.st && H / r.st > 0.1 && H / r.st < 0.22 ? r.st : Math.max(2, Math.round(H / HUB)); if (L / N < TIEFE) N = Math.max(2, Math.ceil(H / 0.25)); if (L / N < 0.14) return null; // steiler als eine Leiter
    const S = [], Y = []; let u0 = y0; for (let k = 0, i = 0; k < N; k++) { const y = y0 + H * k / N; while (i < n && M[i] <= y + 1e-4) i++; S.push(k || !hy ? L * Math.max(0, i - 1) / n : 0); Y.push(y0 + H * (k + 1) / N); }
    const t = Math.min(TIEFE, L / N); for (let k = N - 1, e = L; k >= 0; k--) { S[k] = Math.max(0, Math.min(S[k], e - t)); e = S[k]; }
    for (let k = 1; k < N; k++) S[k] = Math.max(S[k], S[k - 1] + t * 0.5);
    // Auftritte über 1,5 m an beiden Enden sind kein Treppenstück, sondern sanft ansteigender Weg
    // OSM führt Treppen bis zur Straßenmitte: auf der Fahrbahn liegen keine Stufen
    if (!hy) { const strasse = s => { const [x, z] = ort(T, s); return fahrbahn(x, z); };
      while (N > 1 && strasse(S[0])) { S.shift(); u0 = Y.shift(); N--; } while (N > 1 && strasse(S[N - 1] + t)) { S.pop(); Y.pop(); N--; } if (N < 2) return null;
      while (N > 2 && S[1] - S[0] > 1.5) { S.shift(); u0 = Y.shift(); N--; } while (N > 2 && S[N - 1] - S[N - 2] > 1.5) { S.pop(); Y.pop(); N--; } }
    const E = hy ? L : Math.min(L, Math.max(S[N - 1] + 1, S[N - 1] + t)); // flacher Anfang und flaches Ende bleiben Weg: die Treppe ragt sonst bis auf die Fahrbahn
    const stueck = (a, b) => { if (b - a < 0.4) return null; const A = ort(T, a), B = ort(T, b); return [[A[0], A[1]], ...p.filter((_, i) => c[i] > a + 0.01 && c[i] < b - 0.01), [B[0], B[1]]]; };
    return (r._st = { S, Y, c, p, w, L: E, y0: u0, rest: [stueck(0, S[0]), stueck(E, L)].filter(Boolean) });
  }
  /** Höhe der Treppe unter (x, z) oder null; zwischen den Auftrittsmitten gleitend, damit Figur und Kamera nicht springen */
  function hoehe(x, z, y0 = 1e9) {
    const g = wege(x, z); if (!g) return null; let best = null;
    for (const [r] of g) { if (r.st === undefined) continue; const T = lauf(r); if (!T) continue; const { p, c, S, Y, L } = T;
      for (let i = 1; i < p.length; i++) { const dx = p[i][0] - p[i - 1][0], dz = p[i][1] - p[i - 1][1], l2 = dx * dx + dz * dz || 1, t = ((x - p[i - 1][0]) * dx + (z - p[i - 1][1]) * dz) / l2; if (t < 0 || t > 1) continue;
        if (Math.hypot(x - p[i - 1][0] - dx * t, z - p[i - 1][1] - dz * t) > T.w / 2) continue;
        const s = c[i - 1] + (c[i] - c[i - 1]) * t; if (s < S[0] || s > L) continue; const m = k => (S[k] + (S[k + 1] ?? L)) / 2; let k = 0; while (k < S.length - 1 && m(k) < s) k++;
        const y = s >= m(k) ? Y[k] : k ? Y[k - 1] + (Y[k] - Y[k - 1]) * (s - m(k - 1)) / ((m(k) - m(k - 1)) || 1) : T.y0 + (Y[0] - T.y0) * (s - S[0]) / ((m(0) - S[0]) || 1); if (y <= y0 + 0.55 && (best === null || y > best)) best = y; } }
    return best;
  }
  /** Dreiecke aller Treppen: { stufen, gelaender } als Punktlisten */
  function netz(liste) {
    const stufen = [], stangen = [];
    const stab = (A, B, d) => rohr(stangen, A, B, d);
    for (const r of liste) { const T = lauf(r); if (!T) continue; const { S, Y, c, L, w } = T, o = w / 2, auf = 0.04;
      const R = s => { const [x, z, nx, nz] = ort(T, s); return [[x + nx * o, z + nz * o], [x - nx * o, z - nz * o]]; };
      for (let k = 0; k < S.length; k++) { const e = S[k + 1] ?? L, y = Y[k] + auf, u = (k ? Y[k - 1] : T.y0 - 0.3) + auf, orte = [S[k], ...c.filter(v => v > S[k] + 0.02 && v < e - 0.02), e]; let [a, b] = R(S[k]);
        eck(stufen, [b[0], u, b[1]], [a[0], u, a[1]], [a[0], y, a[1]], [b[0], y, b[1]]); // Setzstufe
        for (let i = 1; i < orte.length; i++) { const [a1, b1] = R(orte[i]); eck(stufen, [a[0], y, a[1]], [a1[0], y, a1[1]], [b1[0], y, b1[1]], [b[0], y, b[1]]);
          for (const [q, q1] of [[a1, a], [b, b1]]) eck(stufen, [q[0], Math.min(y, TH(q[0], q[1])) - 0.5, q[1]], [q1[0], Math.min(y, TH(q1[0], q1[1])) - 0.5, q1[1]], [q1[0], y, q1[1]], [q[0], y, q[1]]); // Wangen bis in den Boden
          a = a1; b = b1; } }
      if (r.hl && Y.length > 2) { const n = Math.max(1, Math.round((L - S[0]) / 1.8)), y = s => { let k = 0; while (k < S.length - 1 && S[k + 1] <= s + 1e-6) k++; return Y[k] + auf; };
        for (const sd of [1, -1]) { let alt = null; for (let i = 0; i <= n; i++) { const s = S[0] + (L - S[0]) * i / n, [x, z, nx, nz] = ort(T, s), d = sd * (o - 0.08), f = y(s), A = [x + nx * d, f + 0.92, z + nz * d]; stab([A[0], f - 0.05, A[2]], A, 0.025); if (alt) stab(alt, A, 0.03); alt = A; } } }
    }
    return { stufen, gelaender: stangen };
  }
  return { lauf, hoehe, netz };
}
