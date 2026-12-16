// Vorzeigeviertel, Teil fassaden: siehe viertel.js. Verkleidung ALLER Hausfronten am Platz ab Erdgeschoss-Gurtgesims aufwärts,
// 8 cm vor der alten Wand: Putz mit echten Fensteröffnungen (Laibung, Gewände, Sohlbank, Verdachung, Brüstungsfeld, Flügelrahmen),
// Scheiben mit Raum-Illusion (Interior Mapping) und Himmelsspiegelung, je Haus eine Balkonachse (Konsolen, Stabgeländer, Tür dahinter),
// Klappläden, Eckquader, Stockwerk- und Traufgesims, Fallrohre und für Häuser ohne Dach in den Daten ein Mansarddach mit Gauben.
// Alles wird in Fronten-Koordinaten (s entlang, y hoch, o vor der Wand) gebaut; die Detailstufe je Front richtet sich nach Abstand und
// Dreiecksbudget. Neun Materialien = neun Draw-Calls; Schatten werfen nur Gesimse, Balkonplatten und Dach (gesims, dach).
// Schichten vor der Wand (m): Scheibe 0,03 · Rahmen 0,06 · Putz 0,08 · Gewände 0,13 · Sohlbank 0,20 (Gurt 0,15, Kranz 0,36).
const GO = 0.03, RO = 0.06, PO = 0.08, GW = 0.13, BUDGET = 59000;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), lerp = (a, b, t) => a + (b - a) * t, mulc = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const hsh = (x, y) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); };
const vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return lerp(lerp(hsh(i, j), hsh(i + 1, j), a), lerp(hsh(i, j + 1), hsh(i + 1, j + 1), a), b); };
const mix32 = (a, b = 0, c = 0) => { let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); h ^= h >>> 16; return (h >>> 1) % 2147483646 + 1; };

// Putz, gedeckte Frankfurter Töne (die Textur dunkelt um rund 12 % ab): 0 weiches Ocker, 1 Creme, 2 helles Grau, 3 gebranntes Ziegelrot,
// 4 Sandrosa, 5 Lindgrün (grau gebrochen), 6 Sandcreme, 7 Mainsandstein. Kräftig sind nur 3 und 7, nie zwei davon unter drei Nachbarn.
const PUTZ = [0xcfbd92, 0xe4dcc6, 0xc4c0b6, 0xb3796a, 0xd3b7a8, 0xb7bfa4, 0xd8cfb8, 0xbf8f78];
const POOL = [1, 1, 2, 2, 6, 6, 0, 4, 5, 3, 7], STARK = pi => pi === 3 || pi === 7;
const STEIN = [0xe2ddd0, 0xdad8cf, 0xd3cab8, 0xe6e1d3];

/** Texturen und Materialien (Canvas, nichts auf Modulebene) */
function texturen(K) {
  const cT = K.X.canvasTex, rz = (n) => K.zufall(n);
  const wrap = (w, h, x, y, r, fn) => { for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) { const X = x + ox, Y = y + oy; if (X > -r && X < w + r && Y > -r && Y < h + r) fn(X, Y); } };
  const putz = cT(512, 512, (c, w, h) => { const r = rz(101); c.fillStyle = '#f0ede5'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 28; i++) { const x = r() * w, y = r() * h, rad = 40 + r() * 110, hell = r() < 0.5; wrap(w, h, x, y, rad, (X, Y) => { const g = c.createRadialGradient(X, Y, 0, X, Y, rad); g.addColorStop(0, hell ? 'rgba(255,255,255,0.10)' : 'rgba(70,60,45,0.07)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(X - rad, Y - rad, rad * 2, rad * 2); }); }
    for (let i = 0; i < 5200; i++) { const x = r() * w, y = r() * h, s = 0.8 + r() * 2.2, dunkel = r() < 0.55, a = 0.05 + r() * 0.1; c.fillStyle = dunkel ? `rgba(90,80,65,${a})` : `rgba(255,255,250,${a + 0.05})`; wrap(w, h, x, y, 4, (X, Y) => c.fillRect(X, Y, s, s * (0.7 + r() * 0.6))); }
    for (let i = 0; i < 40; i++) { const x = r() * w, y = r() * h, l = 20 + r() * 50; c.strokeStyle = 'rgba(60,50,40,0.07)'; c.lineWidth = 1; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (r() - 0.5) * 8, y + l); c.stroke(); } });
  // Sandstein: ruhig und hell, feine Körnung, nur weiche Flecken (keine Fugen: die kommen nur an den Eckquadern vor)
  const stein = cT(256, 256, (c, w, h) => { const r = rz(202); c.fillStyle = '#e7e4db'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 18; i++) { const x = r() * w, y = r() * h, rad = 50 + r() * 90, hell = r() < 0.5; wrap(w, h, x, y, rad, (X, Y) => { const g = c.createRadialGradient(X, Y, 0, X, Y, rad); g.addColorStop(0, hell ? 'rgba(255,255,252,0.07)' : 'rgba(110,100,84,0.05)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(X - rad, Y - rad, rad * 2, rad * 2); }); }
    for (let i = 0; i < 7500; i++) { c.fillStyle = r() < 0.5 ? 'rgba(96,88,76,0.07)' : 'rgba(255,255,252,0.13)'; c.fillRect(r() * w, r() * h, 1, 1); } });
  // Eckquader: Kachel 0,64 m x 0,64 m, zwei Schichten, feine Fugen versetzt
  const quader = cT(256, 256, (c, w, h) => { const r = rz(606); c.fillStyle = '#e5e2d8'; c.fillRect(0, 0, w, h);
    const bloecke = [[0, 140], [140, 256], [0, 60], [60, 256]];
    bloecke.forEach(([a, b], k) => { const y = (k >> 1) * 128; c.fillStyle = r() < 0.5 ? `rgba(120,110,92,${0.03 + r() * 0.04})` : `rgba(255,255,250,${0.05 + r() * 0.07})`; c.fillRect(a, y, b - a, 128); });
    for (let i = 0; i < 3500; i++) { c.fillStyle = r() < 0.5 ? 'rgba(96,88,76,0.07)' : 'rgba(255,255,252,0.12)'; c.fillRect(r() * w, r() * h, 1, 1); }
    c.fillStyle = 'rgba(72,64,52,0.34)'; c.fillRect(0, 0, w, 2); c.fillRect(0, 128, w, 2); for (const [x, y] of [[140, 0], [60, 128]]) c.fillRect(x, y, 2, 128); c.fillStyle = 'rgba(255,255,250,0.22)'; c.fillRect(0, 2, w, 1); c.fillRect(0, 130, w, 1); });
  const lack = cT(128, 128, (c, w, h) => { const r = rz(303); c.fillStyle = '#f4f2ec'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 400; i++) { c.fillStyle = `rgba(0,0,0,${0.02 + r() * 0.03})`; c.fillRect(r() * 62, r() * h, 1 + r() * 6, 1); }
    for (let k = 0; k < 12; k++) { const y = k * h / 12; c.fillStyle = 'rgba(255,255,255,0.35)'; c.fillRect(64, y, 64, 1.5); c.fillStyle = 'rgba(0,0,0,0.30)'; c.fillRect(64, y + h / 12 - 2.5, 64, 2.5); c.fillStyle = 'rgba(0,0,0,0.10)'; c.fillRect(64, y + 3, 64, 3); } });
  // Stabgeländer: senkrechte Stäbe 0,11 m, oben Handlauf, unten Fußschiene, zwischen den Stäben kleine Ringe (Stäbe breit genug für Mip und Alpha-Test)
  const gitter = cT(256, 256, (c, w, h) => { c.clearRect(0, 0, w, h); c.fillStyle = '#fff'; c.fillRect(0, 6, w, 14); c.fillRect(0, 232, w, 14); c.fillRect(0, 44, w, 5);
    for (let i = 0; i < 9; i++) c.fillRect(i * 28.4 + 10, 20, 8, 214);
    c.strokeStyle = '#fff'; c.lineWidth = 6; for (let i = 0; i < 9; i++) { c.beginPath(); c.arc(i * 28.4 + 24.2, 128, 7, 0, 6.2832); c.stroke(); } });
  const blumen = cT(256, 128, (c, w, h) => { const r = rz(404); c.clearRect(0, 0, w, h);
    for (let half = 0; half < 2; half++) { const y0 = half * 64, bluete = half ? ['#d4608c', '#e07aa0', '#f0a8c0'] : ['#b8222e', '#cf3a3a', '#e05a4a'];
      for (let i = 0; i < 70; i++) { const x = 6 + r() * (w - 12), y = y0 + 18 + r() * 44, rad = 4 + r() * 5; c.fillStyle = r() < 0.5 ? '#3d6b2e' : '#4f8038'; c.beginPath(); c.arc(x, y, rad, 0, 6.2832); c.fill(); }
      for (let i = 0; i < 46; i++) { const x = 6 + r() * (w - 12), y = y0 + 6 + r() * 28; c.fillStyle = bluete[Math.floor(r() * 3)]; c.beginPath(); c.arc(x, y, 3 + r() * 2.5, 0, 6.2832); c.fill(); } } });
  // Schiefer: Blaugrau mit Schuppen, Fuge und Tropfkante deutlich, je Schuppe etwas anderer Ton
  const dach = cT(256, 256, (c, w, h) => { const r = rz(505); c.fillStyle = '#5d6672'; c.fillRect(0, 0, w, h); const cw = w / 6, rh = h / 8;
    for (let j = 7; j >= 0; j--) for (let i = -1; i < 7; i++) { const x = i * cw + (j % 2) * cw / 2, y = j * rh, g = 150 + r() * 46, wr = r() < 0.12 ? 0.9 : 1;
      for (const dy of [0, -h]) { c.fillStyle = `rgb(${(g * wr - 6) | 0},${(g * wr + 1) | 0},${(g * wr + 14) | 0})`; c.beginPath(); c.moveTo(x + 1, y + dy); c.lineTo(x + cw - 1, y + dy); c.lineTo(x + cw - 1, y + dy + rh * 1.2); c.quadraticCurveTo(x + cw / 2, y + dy + rh * 1.7, x + 1, y + dy + rh * 1.2); c.closePath(); c.fill();
        c.strokeStyle = 'rgba(20,26,36,0.42)'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(x + 1, y + dy + rh * 1.2); c.quadraticCurveTo(x + cw / 2, y + dy + rh * 1.7, x + cw - 1, y + dy + rh * 1.2); c.stroke();
        c.fillStyle = 'rgba(255,255,255,0.07)'; c.fillRect(x + 3, y + dy + 1, cw - 6, 2); } } });
  return { putz, stein, quader, lack, gitter, blumen, dach };
}

/** Scheibenmaterial: Raum hinter dem Glas (Interior Mapping), Himmelsspiegelung, nachts warmes Licht */
function glasMaterial(THREE, U) {
  const m = new THREE.MeshStandardMaterial({ color: 0x000000, roughness: 0.06, metalness: 0, vertexColors: true });
  m.onBeforeCompile = sh => {
    for (const k in U) sh.uniforms[k] = U[k];
    sh.vertexShader = sh.vertexShader
      .replace('void main() {', 'attribute vec3 aXfWin;\nvarying vec3 xfW;\nvarying vec3 xfN;\nvarying vec2 xfUv;\nvarying vec3 xfDim;\nvoid main() {')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n\txfW = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;\n\txfN = normalize( mat3( modelMatrix ) * normal );\n\txfUv = uv;\n\txfDim = aXfWin;');
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', GLAS_FUNKTION + 'void main() {')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n\ttotalEmissiveRadiance += xfGlas( floor( vColor.x * 4096.0 + 0.5 ) / 4096.0 );');
  };
  m.customProgramCacheKey = () => 'viertel-fassaden-glas-2';
  return m;
}
const GLAS_FUNKTION = `uniform float xfNacht;
uniform float xfNass;
uniform vec3 xfZen;
uniform vec3 xfHor;
varying vec3 xfW;
varying vec3 xfN;
varying vec2 xfUv;
varying vec3 xfDim;
float xfH(float n) { return fract(sin(n * 12.9898 + 4.1414) * 43758.5453); }
vec3 xfWandfarbe(float r) {
  if (r < 0.22) return vec3(0.80, 0.76, 0.66);
  if (r < 0.42) return vec3(0.78, 0.66, 0.55);
  if (r < 0.62) return vec3(0.64, 0.72, 0.62);
  if (r < 0.80) return vec3(0.66, 0.71, 0.78);
  return vec3(0.84, 0.83, 0.80);
}
vec3 xfGlas(float id) {
  vec3 N = normalize(xfN);
  vec3 V = normalize(xfW - cameraPosition);
  vec3 T = normalize(vec3(N.z, 0.0, -N.x));
  vec3 d = vec3(dot(V, T), V.y, -dot(V, N));
  float ww = xfDim.x, wh = xfDim.y, bo = xfDim.z;
  float a = xfH(id * 91.7 + 1.0), b = xfH(id * 57.3 + 2.0), c = xfH(id * 33.1 + 3.0), e = xfH(id * 17.9 + 4.0);
  float rb = 2.7 + 2.0 * a, rt = 3.4 + 2.4 * b, rh = bo + wh + 0.3 + 0.35 * c;
  vec3 p = vec3(xfUv.x - ww * 0.5 + (a - 0.5) * (rb - ww) * 0.8, xfUv.y + bo, 0.0);
  float dx = d.x >= 0.0 ? max(d.x, 0.0001) : min(d.x, -0.0001);
  float dy = d.y >= 0.0 ? max(d.y, 0.0001) : min(d.y, -0.0001);
  float dz = max(d.z, 0.0001);
  float tx = ((d.x >= 0.0 ? rb * 0.5 : -rb * 0.5) - p.x) / dx;
  float ty = ((d.y >= 0.0 ? rh : 0.0) - p.y) / dy;
  float tz = rt / dz;
  float t = min(tz, min(tx, ty));
  vec3 h = p + d * t;
  vec3 wc = xfWandfarbe(a * 0.97 + 0.01);
  vec3 col; vec3 nrm;
  if (t == ty) {
    if (d.y < 0.0) {
      col = vec3(0.34, 0.22, 0.13) * (0.72 + 0.4 * fract(h.x * 5.5 + floor(h.z * 1.7) * 0.37));
      if (e > 0.55 && length(vec2(h.x - 0.2, h.z - rt * 0.5)) < 0.9) col = vec3(0.42, 0.16, 0.15);
      nrm = vec3(0.0, 1.0, 0.0);
    } else { col = vec3(0.86, 0.85, 0.82); nrm = vec3(0.0, -1.0, 0.0); }
  } else if (t == tx) {
    col = wc * 0.88;
    if (h.y < 0.12) col = vec3(0.85);
    if (e > 0.5 && h.z > rt * 0.25 && h.z < rt * 0.25 + 0.9 && h.y < 2.05) col = vec3(0.50, 0.40, 0.30);
    nrm = vec3(-sign(d.x), 0.0, 0.0);
  } else {
    col = wc;
    float px = h.x - (c - 0.5);
    if (abs(px) < 0.38 && h.y > 1.25 && h.y < 1.95) col = abs(px) < 0.33 && h.y > 1.3 && h.y < 1.9 ? vec3(0.55, 0.52, 0.44) + 0.25 * xfH(floor(h.x * 9.0) + floor(h.y * 9.0)) : vec3(0.22, 0.16, 0.10);
    if (a > 0.72 && abs(h.x - 0.4) < 0.7 && h.y < 2.1) col = vec3(0.30, 0.20, 0.12) * (0.65 + 0.5 * step(0.5, fract(h.y * 4.0)));
    if (h.y < 0.12) col = vec3(0.85);
    nrm = vec3(0.0, 0.0, -1.0);
  }
  float tag = 1.0 - xfNacht;
  vec3 lt = vec3(tag * (0.05 + 0.24 * exp(-h.z * 0.5))) * vec3(1.0, 0.98, 0.94);
  float an = step(xfH(id * 7.7 + 5.0), 0.4) * xfNacht;
  float tn = xfH(id * 3.1 + 6.0);
  float hv = xfH(id * 29.3 + 13.0);
  vec3 lc = mix(vec3(1.0, 0.40, 0.10), vec3(1.0, 0.53, 0.22), tn);
  float helle = 0.35 + 0.95 * hv;
  vec3 lp = vec3((a - 0.5) * rb * 0.4, rh - 0.25, rt * (0.35 + 0.25 * c));
  vec3 dl = lp - h;
  float dd = dot(dl, dl);
  float nl = clamp(dot(nrm, dl * inversesqrt(dd + 0.0001)), 0.0, 1.0) * 0.7 + 0.3;
  vec3 lampe = lc * nl * 2.4 * helle / (1.0 + 0.55 * dd);
  float tvf = step(xfH(id * 5.1 + 8.0), 0.07) * (1.0 - an) * xfNacht;
  lt += tvf * vec3(0.10, 0.14, 0.22) / (1.0 + 0.3 * h.z * h.z) + vec3(0.012 * xfNacht);
  vec3 raum = col * (lt + lampe * an);
  if (t == ty && d.y > 0.0) raum += lc * 1.0 * helle * an * smoothstep(0.35, 0.10, length(h.xz - lp.xz));
  float q = xfUv.x / ww, hy = xfUv.y / wh;
  float kv = xfH(id * 11.3 + 9.0), kf = xfH(id * 19.7 + 10.0);
  vec3 vc = kf < 0.3 ? vec3(0.82, 0.78, 0.68) : (kf < 0.5 ? vec3(0.62, 0.55, 0.46) : (kf < 0.65 ? vec3(0.55, 0.62, 0.72) : (kf < 0.8 ? vec3(0.70, 0.44, 0.42) : vec3(0.50, 0.62, 0.50))));
  float fold = 0.78 + 0.22 * sin(xfUv.x * 42.0 + sin(xfUv.y * 5.0) * 0.8);
  vec3 vl = vc * fold * (tag * 0.34 + 0.015 * xfNacht) + vc * fold * lc * 0.5 * (0.5 + helle) * an;
  float cover = 0.0;
  if (kv < 0.30) cover = (q < 0.26 || q > 0.74) ? 1.0 : 0.0;
  else if (kv < 0.50) cover = 0.62;
  else if (kv < 0.62) cover = (q < 0.18 || q > 0.82 || abs(q - 0.5) < 0.04) ? 1.0 : 0.0;
  else if (kv >= 0.72 && kv < 0.86) cover = 1.0;
  raum = mix(raum, vl, cover);
  if (kv >= 0.62 && kv < 0.72) {
    float ro = 0.18 + 0.6 * xfH(id * 23.9 + 11.0);
    if (hy > 1.0 - ro) raum = vc * (0.45 + 0.3 * step(0.5, fract(xfUv.y * 26.0))) * (tag * 0.34 + 0.015 * xfNacht + 0.5 * an);
  }
  vec3 R = reflect(V, N);
  vec3 sky = R.y > 0.0 ? mix(xfHor, xfZen, pow(R.y, 0.6)) : xfHor * 0.45;
  float cv = clamp(dot(-V, N), 0.0, 1.0);
  float fr = 0.04 + 0.96 * pow(1.0 - cv, 5.0);
  float refl = clamp(fr * 1.4 + 0.12 * tag + 0.10 * xfNass, 0.0, 0.92);
  return mix(raum, sky * 0.9, refl);
}
`;


export function baueFassaden(K) {
  const THREE = K.THREE, X = K.X, group = new THREE.Group(), T = texturen(K);
  // Kurze Gebäudekanten (unter 2,5 m, etwa abgeschrägte Ecken) neben einer Front werden ebenfalls verkleidet, sonst bliebe dort die alte Fassade sichtbar
  const fr = K.fronten.slice(), gesehen = new Set();
  for (const f of K.fronten) for (const end of [0, 1]) { const px = end ? f.bx : f.ax, pz = end ? f.bz : f.az, p = f.haus.p; let A = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) A += p[j][0] * p[i][1] - p[i][0] * p[j][1]; const sgn = A > 0 ? 1 : -1;
    p.forEach((P, i) => { let a = P, c = p[(i + 1) % p.length]; const l = Math.hypot(c[0] - a[0], c[1] - a[1]); if (l >= 2.5 || l < 0.15 || Math.min(Math.hypot(a[0] - px, a[1] - pz), Math.hypot(c[0] - px, c[1] - pz)) > 0.06 || gesehen.has(a + ',' + c)) return; gesehen.add(a + ',' + c);
      const nx = (c[1] - a[1]) / l * sgn, nz = -(c[0] - a[0]) / l * sgn, ux = nz, uz = -nx; if ((c[0] - a[0]) * ux + (c[1] - a[1]) * uz < 0) [a, c] = [c, a];
      fr.push({ ax: a[0], az: a[1], bx: c[0], bz: c[1], ux, uz, nx, nz, l, d: f.d, base: f.base, boden: f.boden, top: f.top, h: f.h, haus: f.haus, seed: f.seed, laeden: [] }); }); }
  const rz = (a, b, c) => { const r = K.zufall(mix32(a, b, c)); r(); return r(); };
  const lin = hex => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
  const U = { xfNacht: { value: 0 }, xfNass: { value: 0 }, xfZen: { value: new THREE.Color(0x6f8fb8) }, xfHor: { value: new THREE.Color(0xb5c4d4) } };
  const mats = {
    putz: new THREE.MeshStandardMaterial({ map: T.putz, bumpMap: T.putz, bumpScale: 1.4, vertexColors: true, roughness: 0.95, metalness: 0 }),
    stein: new THREE.MeshStandardMaterial({ map: T.stein, bumpMap: T.stein, bumpScale: 0.3, vertexColors: true, roughness: 0.9, metalness: 0 }),
    gesims: new THREE.MeshStandardMaterial({ map: T.stein, bumpMap: T.stein, bumpScale: 0.3, vertexColors: true, roughness: 0.9, metalness: 0 }),
    quader: new THREE.MeshStandardMaterial({ map: T.quader, bumpMap: T.quader, bumpScale: 0.8, vertexColors: true, roughness: 0.9, metalness: 0 }),
    lack: new THREE.MeshStandardMaterial({ map: T.lack, vertexColors: true, roughness: 0.55, metalness: 0.05 }),
    glas: glasMaterial(THREE, U),
    gitter: new THREE.MeshStandardMaterial({ map: T.gitter, alphaTest: 0.2, side: THREE.DoubleSide, vertexColors: true, roughness: 0.5, metalness: 0.6 }),
    blumen: new THREE.MeshStandardMaterial({ map: T.blumen, alphaTest: 0.5, side: THREE.DoubleSide, vertexColors: true, roughness: 0.9, metalness: 0 }),
    dach: new THREE.MeshStandardMaterial({ map: T.dach, bumpMap: T.dach, bumpScale: 1.3, vertexColors: true, roughness: 0.66, metalness: 0 }) };
  const A = {}; for (const k in mats) A[k] = { P: [], N: [], U: [], C: [], W: [], k: 1, ou: 0, ov: 0 };
  A.putz.k = 1 / 3.2; A.dach.k = 1 / 1.2; A.quader.k = 1 / 0.64;
  let dry = false, tris = 0, F = null;
  const wx = (s, o) => F.ax + F.ux * s + F.nx * o, wz = (s, o) => F.az + F.uz * s + F.nz * o;

  /** Polygon (3 oder 4 Punkte [s,y,o]) mit Normalenhinweis nl; Umlaufsinn wird danach ausgerichtet. uv optional je Punkt, win nur für Glas */
  function Q(m, pts, nl, c, uv, win) {
    const n = pts.length; tris += n - 2; if (dry) return;
    const a = pts[0], b = pts[1], d = pts[2], e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    const cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], rev = cr[0] * nl[0] + cr[1] * nl[1] + cr[2] * nl[2] < 0;
    const ln = Math.hypot(nl[0], nl[1], nl[2]) || 1, ns = nl[0] / ln, ny = nl[1] / ln, no = nl[2] / ln, nwx = F.ux * ns + F.nx * no, nwz = F.uz * ns + F.nz * no, M = A[m];
    const an = Math.abs(ns), ay = Math.abs(ny), ao = Math.abs(no), mode = ao >= an && ao >= ay ? 0 : an >= ay ? 1 : 2;
    const put = i => { const p = pts[i]; M.P.push(wx(p[0], p[2]), p[1], wz(p[0], p[2])); M.N.push(nwx, ny, nwz);
      if (uv) M.U.push(uv[i][0], uv[i][1]); else M.U.push((mode === 1 ? p[2] : p[0]) * M.k + M.ou, (mode === 2 ? p[2] : p[1]) * M.k + M.ov);
      const col = typeof c === 'function' ? c(p[0], p[1], p[2]) : c; M.C.push(col[0], col[1], col[2]); if (win) M.W.push(win[0], win[1], win[2]); };
    for (let i = 1; i < n - 1; i++) { if (rev) { put(0); put(i + 1); put(i); } else { put(0); put(i); put(i + 1); } }
  }
  const fq = (m, s0, s1, y0, y1, o, c, uv, win) => Q(m, [[s0, y0, o], [s1, y0, o], [s1, y1, o], [s0, y1, o]], [0, 0, 1], c, uv, win);
  const sq = (m, s, y0, y1, o0, o1, d, c, uv) => Q(m, [[s, y0, o0], [s, y0, o1], [s, y1, o1], [s, y1, o0]], [d, 0, 0], c, uv);
  const tq = (m, y, s0, s1, o0, o1, d, c, uv) => Q(m, [[s0, y, o0], [s1, y, o0], [s1, y, o1], [s0, y, o1]], [0, d, 0], c, uv);
  /** Quader ohne Rückseite; skip: 1 vorn, 2 links, 4 rechts, 8 oben, 16 unten */
  const bx = (m, s0, s1, y0, y1, o0, o1, c, skip = 0) => { if (!(skip & 1)) fq(m, s0, s1, y0, y1, o1, c); if (!(skip & 2)) sq(m, s0, y0, y1, o0, o1, -1, c); if (!(skip & 4)) sq(m, s1, y0, y1, o0, o1, 1, c); if (!(skip & 8)) tq(m, y1, s0, s1, o0, o1, 1, c); if (!(skip & 16)) tq(m, y0, s0, s1, o0, o1, -1, c); };

  // ---------- Nachbarschaft, Häuser, Pläne ----------
  const nbC = new Map();
  /** Nachbarfront desselben Hauses am Anfang (0) oder Ende (1) der Front */
  const nachbar = (f, end) => { const k = f.ax + ',' + f.az + end; let e = nbC.get(f); if (!e) nbC.set(f, e = [undefined, undefined]); if (e[end] !== undefined) return e[end];
    const px = end ? f.bx : f.ax, pz = end ? f.bz : f.az; let r = null; for (const g of fr) if (g !== f && g.haus === f.haus && (Math.hypot(g.ax - px, g.az - pz) < 0.06 || Math.hypot(g.bx - px, g.bz - pz) < 0.06)) { r = g; break; } void k; return e[end] = r; };
  /** Ende der Front beim Abstand o vor der Wand: auf Gehrung mit der Nachbarfront (Ecken schließen ohne Spalt) */
  function endS(f, end, o, geltend = (_g) => true) {
    const nom = end ? f.l : 0, g = nachbar(f, end); if (!g || !geltend(g)) return nom;
    const px = end ? f.bx : f.ax, pz = end ? f.bz : f.az, gp = Math.hypot(g.ax - px, g.az - pz) < 0.06 ? [g.ax, g.az] : [g.bx, g.bz];
    const Rx = gp[0] - f.ax + (g.nx - f.nx) * o, Rz = gp[1] - f.az + (g.nz - f.nz) * o, det = -f.ux * g.uz + g.ux * f.uz; if (Math.abs(det) < 0.15) return nom;
    const s = (-Rx * g.uz + g.ux * Rz) / det; return clamp(s, nom - 2.5, nom + 2.5); }

  /** Schließt am Anfang der Front die Front eines anderen Hauses an (Brandwand)? */
  const anderes = (f, end = 0) => { const px = end ? f.bx : f.ax, pz = end ? f.bz : f.az; return fr.some(g => g.haus !== f.haus && (Math.hypot(g.ax - px, g.az - pz) < 0.5 || Math.hypot(g.bx - px, g.bz - pz) < 0.5)); };

  const hausC = new Map(), pal = new Map(), nbH = new Map();
  /** Häuser (f.haus), die mit ihren Fronten höchstens 1,4 m an die Fronten dieses Hauses anschließen */
  function nachbarn(h) { let r = nbH.get(h); if (r) return r; r = new Set(); const mine = fr.filter(g => g.haus === h);
    for (const g of fr) if (g.haus !== h && !r.has(g.haus)) for (const m of mine) { let nah = false; for (const [px, pz] of [[m.ax, m.az], [m.bx, m.bz]]) for (const [qx, qz] of [[g.ax, g.az], [g.bx, g.bz]]) if (Math.hypot(px - qx, pz - qz) < 1.4) nah = true; if (nah) { r.add(g.haus); break; } }
    nbH.set(h, r); return r; }
  /** Längste Front eines Hauses: nur dort stehen die Balkone (eine Achse je Haus) */
  const laengste = new Map(); const balkonFront = f => { let b = laengste.get(f.haus); if (!b) { for (const g of fr) if (g.haus === f.haus && (!b || g.l > b.l)) b = g; laengste.set(f.haus, b); } return b === f; };
  /** Festes Aussehen je Haus (f.haus), alle Fronten eines Hauses gleich; Nachbarn bekommen andere Töne, unter drei Nachbarhäusern höchstens ein kräftiger */
  function haus(f) {
    let H = hausC.get(f.haus); if (H) return H; const sd = f.seed;
    const n1 = [...nachbarn(f.haus)], n2 = new Set(n1); for (const h of n1) for (const k of nachbarn(h)) n2.add(k); n2.delete(f.haus);
    const c1 = n1.map(h => pal.get(h)).filter(v => v !== undefined), c2 = [...n2].map(h => pal.get(h)).filter(v => v !== undefined), start = Math.floor(rz(sd, 1) * POOL.length); let pi = 1;
    for (let i = 0; i < POOL.length; i++) { const c = POOL[(start + i) % POOL.length]; if (c1.includes(c) || (STARK(c) && c2.some(STARK))) continue; pi = c; break; } pal.set(f.haus, pi);
    const g = f.h >= 12 ? rz(sd, 2) < 0.7 : rz(sd, 2) < 0.38, laden = g && rz(sd, 3) < 0.22, tone = 0.95 + 0.08 * rz(sd, 4);
    const steinI = STARK(pi) ? (rz(sd, 5) < 0.5 ? 0 : 1) : Math.floor(rz(sd, 5) * 4);
    H = { sd, g, pi, putzC: mulc(lin(PUTZ[pi]), 1.14 * tone), steinC: mulc(lin(g ? STEIN[steinI] : 0xbdb8ae), 1.1), laden, ladenC: lin([0x3e5c47, 0x6c3a30, 0x56667c, 0xd8d5cb, 0x44503f][Math.floor(rz(sd, 6) * 5)]), weiss: mulc(lin(0xeeece4), 0.96),
      // Gründerzeit 1,25 x 2,1 m auf Achsen 2,0 bis 2,4 m, Nachkrieg 1,5 x 1,5 m auf 2,3 bis 2,4 m (mit Klappläden etwas weiter)
      ww: g ? 1.22 + 0.06 * rz(sd, 7) : 1.46 + 0.08 * rz(sd, 7), gw: laden || !g ? 0.1 : 0.12, pitch: g ? (laden ? 2.3 + 0.1 * rz(sd, 8) : 2.0 + 0.4 * rz(sd, 8)) : 2.3 + 0.1 * rz(sd, 8), kr: rz(sd, 9) < 0.55, vp: Math.floor(rz(sd, 10) * 4), lisene: g && rz(sd, 11) < 0.85,
      gesims: g, balk: rz(sd, 12) < (g ? 0.65 : 0.75), blume: 0.1 + 0.4 * rz(sd, 13), rohr: rz(sd, 14) < 0.7, mansard: f.h >= 10 && f.h <= 18 && !f.haus.rh,
      dachC: lin(0xaeb6c2), ou: rz(sd, 15) * 7, ov: rz(sd, 16) * 7 };
    hausC.set(f.haus, H); return H; }

  const tiefeC = new Map();
  /** Tiefe des Hauses hinter der Front (m, höchstens 6) für das Dach */
  function tiefe(f) { let r = tiefeC.get(f); if (r !== undefined) return r; r = 6; for (const t of [0.25, 0.5, 0.75]) { let dd = 0; for (let q = 0.3; q <= 6; q += 0.3) { if (X.solidAt(f.ax + f.ux * f.l * t - f.nx * q, f.az + f.uz * f.l * t - f.nz * q) < 0) break; dd = q; } r = Math.min(r, dd); } tiefeC.set(f, r); return r; }
  const dachOK = f => haus(f).mansard && f.l >= 5 && tiefe(f) >= 2.0;

  const planC = new Map();
  function plan(f) {
    let P = planC.get(f); if (P) return P; const H = haus(f), l = f.l, y0 = f.base + 3.3, rest = f.top - y0, nFl = Math.max(1, Math.round(rest / 3.35)), fh = rest / nFl, marg = Math.max(1.0, H.ww / 2 + H.gw + (H.laden ? 0.52 : 0.06) + (H.lisene ? 0.62 : 0.15));
    const nAx = l < 3 ? 0 : l - 2 * marg < 0 ? 1 : Math.floor((l - 2 * marg) / H.pitch) + 1, axes = []; for (let a = 0; a < nAx; a++) axes.push(l / 2 + (a - (nAx - 1) / 2) * H.pitch);
    const so = H.g ? 0.75 : 0.9, ops = [], g = H.gw;
    // Balkone: je Haus nur an der längsten Front, EINE Achse, in einer festen Geschossfolge übereinander (Gründerzeit ein bis zwei, Nachkrieg alle Obergeschosse ab dem ersten Balkongeschoss)
    // Nie im ersten Obergeschoss ohne Platz darunter: Balkone beginnen im zweiten Geschoss (Konsolen hängen sonst in den Ladenbereich); ab drei Geschossen mindestens zwei übereinander
    let bA = -1, bF0 = 1, bF1 = -1; if (H.balk && l >= 6 && nAx >= 2 && nFl >= 2 && balkonFront(f)) { bA = H.g ? Math.floor((nAx - 1) / 2) : nAx >= 3 ? 1 + Math.floor(rz(f.seed, 31) * (nAx - 2)) : Math.floor(rz(f.seed, 31) * nAx);
      bF1 = H.g ? (nFl >= 3 ? Math.min(nFl - 1, bF0 + (nFl >= 4 && rz(f.seed, 33) < 0.4 ? 2 : 1)) : 1) : nFl - 1;
      const bh = (H.ww + (H.g ? 0.9 : 0.8)) / 2; if (axes[bA] - bh < 0.45 || axes[bA] + bh > l - 0.45) bA = -1; }
    for (let i = 0; i < nFl; i++) { const yb = y0 + i * fh, oben = i === nFl - 1, decke = oben ? f.top - 0.5 : yb + fh - 0.1;
      for (let a = 0; a < nAx; a++) { const tur = a === bA && i >= bF0 && i <= bF1, ys = tur ? yb + 0.08 : yb + so;
        let want = 0; if (H.g) { const k = a; want = H.vp === 0 ? (i === 0 ? (k % 2 ? 2 : 3) : i === 1 ? 1 : 0) : H.vp === 1 ? (oben ? 0 : 1) : H.vp === 2 ? (i === 0 ? 3 : i === 1 ? 2 : 1) : (i === 0 ? 2 : i === 1 ? 1 : 0);
          if (a === bA && i + 1 >= bF0 && i + 1 <= bF1) want = 0; /* der Balkon darüber ist das Schutzdach */ }
        let wh = tur ? (H.g ? 2.3 : 2.25) : H.g ? clamp(fh - so - g - 0.1 - [0.3, 0.4, 0.6, 0.8][want], 1.75, 2.1) : clamp(fh - so - 0.75, 1.3, 1.5); wh = Math.min(wh, decke - ys - g - 0.06); let vt = want;
        if (H.g) { const luft = decke - (ys + wh + g); if (vt === 3 && luft < 0.55) vt = 2; if (vt === 2 && luft < 0.45) vt = 1; if (vt === 1 && luft < 0.16) vt = 0; }
        ops.push({ s: axes[a], a, i, ys, wh, ww: H.ww, tur, vt, yb, so, kr: H.kr, t: 0.93 + 0.14 * rz(f.seed, i * 53 + a, 3), box: !tur && rz(f.seed, i * 37 + a, 5) < H.blume, balk: tur, bf: H.g && !tur }); } }
    // Fallrohr an der Hausgrenze (dort, wo ein anderes Haus anschließt), nicht vor einem Laden
    let rohr = -1; if (H.rohr && l >= 4) { const b0 = anderes(f, 0), b1 = anderes(f, 1); if (b0 || b1) { const am = b0 && b1 ? (rz(f.seed, 21) < 0.5 ? 0.2 : l - 0.2) : b0 ? 0.2 : l - 0.2; if (!f.laeden.some(L => Math.abs(L.s - am) < 1.3)) rohr = am; } }
    P = { H, y0, nFl, fh, axes, ops, rohr, y1: f.top - 0.4 }; planC.set(f, P); return P; }

  // ---------- Putzfarbe mit Abnutzung und Regenspuren ----------
  const putzFarbe = (f, P) => (s, y) => { const H = P.H, sd = H.sd % 97; let t = 1 + 0.12 * (0.6 * vn(s * 0.5 + sd, y * 0.42 + sd * 0.7) + 0.4 * vn(s * 2.2 + sd, y * 1.8) - 0.5);
    t *= 1 - 0.07 * clamp((f.base + 4.6 - y) / 1.2, 0, 1); t *= 1 - 0.05 * clamp((y - (f.top - 1.8)) / 1.3, 0, 1); let d = 0;
    for (const o of P.ops) { const dy = o.ys - y, tx = 1 - Math.abs(s - o.s) / (o.ww / 2); if (dy > 0 && dy < 1.9 && tx > 0) d += 0.26 * Math.pow(tx, 0.8) * Math.exp(-dy / 0.6) * (0.78 + 0.22 * vn(s * 11 + o.s, 0.5)); }
    d = Math.min(0.32, d); const c = H.putzC; return [c[0] * t * (1 - d), c[1] * t * (1 - d * 0.94), c[2] * t * (1 - d * 0.82)]; };

  // ---------- eine Front ----------
  function bauFront(f, lod) {
    F = f; const P = plan(f), H = P.H, { ops, y0, y1, nFl, fh } = P, l = f.l, g = H.gw, pc = putzFarbe(f, P);
    for (const k in A) { A[k].ou = 0; A[k].ov = 0; } A.putz.ou = H.ou; A.putz.ov = H.ov; A.stein.ou = H.ou * 0.37; A.stein.ov = H.ov * 0.41; A.gesims.ou = A.stein.ou; A.gesims.ov = A.stein.ov;
    const se0 = endS(f, 0, PO), se1 = endS(f, 1, PO), yp0 = y0 + 0.06, S = 'stein', GS = 'gesims', ww = H.ww;
    // --- Wandfläche: gemeinsame Höhenstufen für Pfeiler und Fensterspalten, nichts überlappt, keine T-Kreuzungen ---
    const rowsY = lod === 0 ? 2.4 : lod === 1 ? 3.4 : 5, colsX = lod === 0 ? 2.2 : 3.2, hart = [yp0, y1], weich = [];
    for (const o of ops) { hart.push(o.ys, o.ys + o.wh); if (lod < 2) { weich.push(o.ys - 0.35); if (lod === 0) weich.push(o.ys - 1.0); } }
    let Y = hart.slice().sort((a, b) => a - b).filter((v, i, a) => !i || v - a[i - 1] > 1e-6);
    for (const v of weich.sort((a, b) => a - b)) if (v > yp0 && v < y1 && Y.every(w => Math.abs(w - v) > 0.06)) Y.push(v); Y.sort((a, b) => a - b);
    const Z = [Y[0]]; for (let k = 1; k < Y.length; k++) { const n = Math.ceil((Y[k] - Y[k - 1]) / rowsY); for (let j = 1; j <= n; j++) Z.push(lerp(Y[k - 1], Y[k], j / n)); }
    const cols = P.axes.map(a => ({ wl: a - ww / 2, wr: a + ww / 2 })), bett = [[se0, cols.length ? cols[0].wl : se1]];
    for (let c = 0; c < cols.length; c++) bett.push([cols[c].wr, c + 1 < cols.length ? cols[c + 1].wl : se1]);
    const quads = (a, b, ya, yb, nx) => { for (let i = 0; i < nx; i++) fq('putz', lerp(a, b, i / nx), lerp(a, b, (i + 1) / nx), ya, yb, PO, pc); };
    for (let k = 1; k < Z.length; k++) { const ya = Z[k - 1], yb = Z[k];
      for (const [a, b] of bett) if (b - a > 0.001) quads(a, b, ya, yb, Math.max(1, Math.ceil((b - a) / colsX)));
      cols.forEach((c, ci) => { if (!ops.some(o => o.a === ci && o.ys <= ya + 1e-6 && yb <= o.ys + o.wh + 1e-6)) quads(c.wl, c.wr, ya, yb, lod < 2 ? 2 : 1); }); }
    if (!nachbar(f, 0)) sq('putz', se0, yp0, y1, 0, PO, -1, mulc(H.putzC, 0.85)); if (!nachbar(f, 1)) sq('putz', se1, yp0, y1, 0, PO, 1, mulc(H.putzC, 0.85));
    // --- Stockwerkgesims (Gründerzeit: Platte mit Deckprofil, Nachkrieg: schlichtes Geschossband) ---
    if (H.gesims) for (let i = 1; i < nFl; i++) { const y = y0 + i * fh, e0 = endS(f, 0, 0.14), e1 = endS(f, 1, 0.14), h0 = endS(f, 0, 0.19), h1 = endS(f, 1, 0.19), c = mulc(H.steinC, 0.98);
      if (lod === 2) { fq(GS, h0, h1, y - 0.08, y + 0.08, 0.16, c); tq(GS, y + 0.08, h0, h1, PO, 0.16, 1, c); continue; }
      fq(GS, e0, e1, y - 0.1, y + 0.01, 0.14, c); tq(GS, y - 0.1, e0, e1, PO, 0.14, -1, c); fq(GS, h0, h1, y + 0.01, y + 0.09, 0.19, c); tq(GS, y + 0.01, e0, e1, 0.14, 0.19, -1, c); tq(GS, y + 0.09, h0, h1, PO, 0.19, 1, c); }
    else if (lod < 2) for (let i = 1; i < nFl; i++) { const y = y0 + i * fh, e0 = endS(f, 0, 0.1), e1 = endS(f, 1, 0.1), c = mulc(H.steinC, 1.02); fq(GS, e0, e1, y - 0.07, y + 0.07, 0.1, c); tq(GS, y + 0.07, e0, e1, PO, 0.1, 1, c); tq(GS, y - 0.07, e0, e1, PO, 0.1, -1, c); }
    // --- Eckquader: Lisenen mit feiner Fuge, versetzt (Kachel quader, Koordinaten vom Eck aus) ---
    if (H.lisene && f.l >= 2.5) for (const end of [0, 1]) { if (!end && anderes(f, 0)) continue; const e = endS(f, end, 0.12), w = 0.5, a = end ? e - w : e, b = end ? e : e + w, c = mulc(H.steinC, 1.0), v0 = yp0 / 0.64, v1 = y1 / 0.64, uw = w / 0.64;
      fq('quader', a, b, yp0, y1, 0.12, c, end ? [[uw, v0], [0, v0], [0, v1], [uw, v1]] : [[0, v0], [uw, v0], [uw, v1], [0, v1]]); Q('quader', [[end ? a : b, yp0, PO], [end ? a : b, yp0, 0.12], [end ? a : b, y1, 0.12], [end ? a : b, y1, PO]], [end ? -1 : 1, 0, 0], c, [[PO / 0.64, v0], [0.12 / 0.64, v0], [0.12 / 0.64, v1], [PO / 0.64, v1]]);
      if (!nachbar(f, end) && lod < 2) Q('quader', [[end ? b : a, yp0, PO], [end ? b : a, yp0, 0.12], [end ? b : a, y1, 0.12], [end ? b : a, y1, PO]], [end ? 1 : -1, 0, 0], c, [[PO / 0.64, v0], [0.12 / 0.64, v0], [0.12 / 0.64, v1], [PO / 0.64, v1]]); }
    // --- Traufgesims: Gründerzeit Architrav, Fries und kräftiges Kranzgesims (nah mit Konsolen), Nachkrieg ein Attikaband ---
    { const top = f.top, c = mulc(H.steinC, 0.98), d = mulc(H.steinC, 0.84), ein = dachOK(f) ? 0.2 : PO;
      if (H.gesims) { const a0 = endS(f, 0, 0.12), a1 = endS(f, 1, 0.12), b0 = endS(f, 0, 0.2), b1 = endS(f, 1, 0.2), k0 = endS(f, 0, 0.36), k1 = endS(f, 1, 0.36), i0 = endS(f, 0, ein), i1 = endS(f, 1, ein);
        fq(GS, a0, a1, top - 0.4, top - 0.27, 0.12, c); fq(GS, b0, b1, top - 0.27, top - 0.13, 0.2, d); fq(GS, k0, k1, top - 0.13, top, 0.36, c);
        Q(GS, [[b0, top - 0.13, 0.2], [b1, top - 0.13, 0.2], [k1, top - 0.13, 0.36], [k0, top - 0.13, 0.36]], [0, -1, 0], d);
        if (lod < 2) Q(GS, [[i0, top, ein], [i1, top, ein], [k1, top, 0.36], [k0, top, 0.36]], [0, 1, 0], c);
        if (lod === 0) { const n = Math.max(1, Math.floor((b1 - b0 - 0.6) / 0.9) + 1), st = n > 1 ? (b1 - b0 - 0.6) / (n - 1) : 0;
          for (let k = 0; k < n; k++) { const cs = n > 1 ? b0 + 0.3 + k * st : (b0 + b1) / 2, h = 0.07;
            Q(S, [[cs - h, top - 0.13, 0.2], [cs - h, top - 0.13, 0.34], [cs - h, top - 0.36, 0.2]], [-1, 0, 0], c); Q(S, [[cs + h, top - 0.13, 0.2], [cs + h, top - 0.13, 0.34], [cs + h, top - 0.36, 0.2]], [1, 0, 0], c);
            Q(S, [[cs - h, top - 0.36, 0.2], [cs + h, top - 0.36, 0.2], [cs + h, top - 0.13, 0.34], [cs - h, top - 0.13, 0.34]], [0, -0.14, 0.23], c); } } }
      else { const k0 = endS(f, 0, 0.2), k1 = endS(f, 1, 0.2), c2 = mulc(H.steinC, 1.04); fq(GS, k0, k1, top - 0.4, top, 0.18, c2); if (lod < 2) { tq(GS, top - 0.4, k0, k1, PO, 0.18, -1, c2); tq(GS, top, k0, k1, ein, 0.18, 1, c2); } } }
    // --- Fenster ---
    for (const o of ops) fenster(f, P, o, lod);
    // --- Fallrohr ---
    if (P.rohr >= 0) { const s = P.rohr, yb = Math.min(f.boden, f.base) + 0.1, yt = f.top - 0.6, c = [0.30, 0.31, 0.30], r = 0.045, oc = 0.215;
      fq('lack', s - r, s + r, yb, yt, oc + r, c, [[0.25, 0.5], [0.25, 0.5], [0.25, 0.5], [0.25, 0.5]]); sq('lack', s - r, yb, yt, oc - r, oc + r, -1, c, [[0.25, 0.5], [0.25, 0.5], [0.25, 0.5], [0.25, 0.5]]); sq('lack', s + r, yb, yt, oc - r, oc + r, 1, c, [[0.25, 0.5], [0.25, 0.5], [0.25, 0.5], [0.25, 0.5]]);
      if (lod < 2) for (let y = yb + 0.6; y < yt; y += 1.8) fq('lack', s - 0.07, s + 0.07, y, y + 0.04, 0.17, c, [[0.25, 0.5], [0.25, 0.5], [0.25, 0.5], [0.25, 0.5]]); }
    if (dachOK(f)) dach(f, P, lod);
  }

  /** Eine Fensteröffnung samt allem Relief */
  function fenster(f, P, op, lod) {
    const H = P.H, g = H.gw, ww = op.ww, wh = op.wh, wl = op.s - ww / 2, wr = op.s + ww / 2, ys = op.ys, yh = ys + wh, rv = H.g ? GW : 0.1, S = 'stein', Lk = 'lack';
    const ct = mulc(H.steinC, op.t), cw = H.weiss, cl = mulc(H.steinC, op.t * 0.84), win = [ww, wh, op.tur ? 0.08 : op.so], zufall = rz(f.seed, op.i * 91 + op.a, 7);
    const lb = H.g ? 'stein' : 'putz', lbc = H.g ? cl : mulc(H.putzC, 0.78), oS = H.g ? 0.2 : 0.16;
    // Laibung
    sq(lb, wl, ys, yh, GO, rv, 1, lbc); sq(lb, wr, ys, yh, GO, rv, -1, lbc); tq(lb, yh, wl, wr, GO, rv, -1, lbc);
    // Sohlbank (bei Balkontür die Platte)
    if (op.tur) tq(S, ys, wl, wr, GO, PO, 1, cl); else {
      const e = g + 0.05, a = wl - e, b = wr + e;
      if (lod === 0) { tq(S, ys, wl, wr, GO, oS, 1, cl); tq(S, ys, a, wl, PO, oS, 1, ct); tq(S, ys, wr, b, PO, oS, 1, ct); } else { tq(S, ys, wl, wr, GO, PO, 1, cl); tq(S, ys, a, b, PO, oS, 1, ct); }
      const th = H.g ? 0.075 : 0.05; fq(S, a, b, ys - th, ys, oS, ct); if (lod < 2) { tq(S, ys - th, a, b, PO, oS, -1, ct); sq(S, a, ys - th, ys, PO, oS, -1, ct); sq(S, b, ys - th, ys, PO, oS, 1, ct); }
      if (lod === 0 && H.g) { fq(S, a + 0.05, b - 0.05, ys - 0.15, ys - th, 0.15, ct); tq(S, ys - 0.15, a + 0.05, b - 0.05, PO, 0.15, -1, ct); sq(S, a + 0.05, ys - 0.15, ys - th, PO, 0.15, -1, ct); sq(S, b - 0.05, ys - 0.15, ys - th, PO, 0.15, 1, ct); } }
    // Brüstungsfeld unter dem Gründerzeitfenster: nah ein Rahmen aus Sandstein, mittel eine helle Platte
    if (op.bf && lod < 2) { const pt = ys - (lod === 0 ? 0.2 : 0.14), pb = op.yb + 0.16, pa = wl - g, pz = wr + g, fb = 0.05;
      if (pt - pb > 0.2) { if (lod === 0) { fq(S, pa, pz, pt - fb, pt, 0.105, ct); fq(S, pa, pz, pb, pb + fb, 0.105, ct); fq(S, pa, pa + fb, pb + fb, pt - fb, 0.105, ct); fq(S, pz - fb, pz, pb + fb, pt - fb, 0.105, ct); } else fq('putz', pa, pz, pb, pt, 0.095, mulc(H.putzC, 1.07)); } }
    // Gewände (Sandstein bei Gründerzeit, Putzfasche bei Nachkrieg) und Verdachung
    { const ya = ys, gm = H.g ? S : 'putz', gc = H.g ? ct : mulc(H.putzC, 1.1);
      fq(gm, wl - g, wl, ya, yh, rv, gc); fq(gm, wr, wr + g, ya, yh, rv, gc); fq(gm, wl - g, wr + g, yh, yh + g, rv, gc);
      if (lod === 0 || (lod === 1 && !op.vt)) { sq(gm, wl - g, ya, yh + g, PO, rv, -1, gc); sq(gm, wr + g, ya, yh + g, PO, rv, 1, gc); if (!op.vt) tq(gm, yh + g, wl - g, wr + g, PO, rv, 1, gc); }
      if (H.g) { const y = yh + g, a = wl - g - 0.1, b = wr + g + 0.1, cx = op.s;
      if (lod === 2 && op.vt) { fq(S, a, b, y, y + 0.16, 0.22, ct); tq(S, y + 0.16, a, b, PO, 0.22, 1, ct); }
      else if (op.vt === 1) { if (lod === 0) { fq(S, a + 0.04, b - 0.04, y, y + 0.09, 0.19, ct); tq(S, y, a + 0.04, b - 0.04, GW, 0.19, -1, ct); tq(S, y + 0.09, a, b, 0.19, 0.25, -1, ct); }
        fq(S, a, b, y + (lod === 0 ? 0.09 : 0), y + 0.16, lod === 0 ? 0.25 : 0.22, ct); tq(S, y + 0.16, a, b, PO, lod === 0 ? 0.25 : 0.22, 1, ct); if (lod === 1) tq(S, y, a, b, GW, 0.22, -1, ct); sq(S, a, y, y + 0.16, PO, 0.25, -1, ct); sq(S, b, y, y + 0.16, PO, 0.25, 1, ct); }
      else if (op.vt === 2 || op.vt === 3) { const sl = wl - g - 0.04, sr = wr + g + 0.04;
        if (op.vt === 2) { const N = lod === 0 ? 5 : lod === 1 ? 3 : 2, rise = 0.22, hb = 0.1, pt = k => [lerp(sl, sr, k / N), y + rise * (1 - (2 * k / N - 1) ** 2)];
          for (let k = 0; k < N; k++) { const [s0, h0] = pt(k), [s1, h1] = pt(k + 1);
            Q(S, [[s0, h0, 0.21], [s1, h1, 0.21], [s1, h1 + hb, 0.21], [s0, h0 + hb, 0.21]], [0, 0, 1], ct);
            Q(S, [[s0, h0 + hb, 0.21], [s1, h1 + hb, 0.21], [s1, h1 + hb, PO], [s0, h0 + hb, PO]], [0, 1, 0], ct);
            if (lod < 2) Q(S, [[s0, h0, 0.21], [s1, h1, 0.21], [s1, h1, PO], [s0, h0, PO]], [0, -1, 0], ct); }
          const [e0, ha] = pt(0), [e1, hb2] = pt(N); sq(S, e0, ha, ha + hb, PO, 0.21, -1, ct); sq(S, e1, hb2, hb2 + hb, PO, 0.21, 1, ct); if (lod === 0) { fq(S, op.s - 0.09, op.s + 0.09, y + rise - 0.02, y + rise + hb + 0.05, 0.25, ct); sq(S, op.s - 0.09, y + rise - 0.02, y + rise + hb + 0.05, 0.21, 0.25, -1, ct); sq(S, op.s + 0.09, y + rise - 0.02, y + rise + hb + 0.05, 0.21, 0.25, 1, ct); } }
        else { const pk = 0.32, hb = 0.09;
          fq(S, sl, sr, y, y + 0.06, 0.2, ct); tq(S, y + 0.06, sl, sr, GW, 0.2, 1, ct); if (lod < 2) tq(S, y, sl, sr, GW, 0.2, -1, ct);
          Q(S, [[sl, y + 0.06, 0.17], [sr, y + 0.06, 0.17], [cx, y + 0.06 + pk, 0.17]], [0, 0, 1], mulc(ct, 0.93));
          Q(S, [[sl - 0.04, y + 0.06, 0.2], [cx, y + 0.06 + pk + 0.04, 0.2], [cx, y + 0.06 + pk + 0.04 + hb, 0.2], [sl - 0.04, y + 0.06 + hb, 0.2]], [0, 0, 1], ct);
          Q(S, [[sr + 0.04, y + 0.06, 0.2], [cx, y + 0.06 + pk + 0.04, 0.2], [cx, y + 0.06 + pk + 0.04 + hb, 0.2], [sr + 0.04, y + 0.06 + hb, 0.2]], [0, 0, 1], ct);
          if (lod < 2) { Q(S, [[sl - 0.04, y + 0.06 + hb, 0.2], [cx, y + 0.06 + pk + 0.04 + hb, 0.2], [cx, y + 0.06 + pk + 0.04 + hb, GW], [sl - 0.04, y + 0.06 + hb, GW]], [-pk, 1, 0], ct); Q(S, [[sr + 0.04, y + 0.06 + hb, 0.2], [cx, y + 0.06 + pk + 0.04 + hb, 0.2], [cx, y + 0.06 + pk + 0.04 + hb, GW], [sr + 0.04, y + 0.06 + hb, GW]], [pk, 1, 0], ct); } } } } }
    // Flügelrahmen: weiß, Kreuz- oder Galgenteilung (Nachkrieg: zwei Flügel mit Oberlicht)
    const fw = 0.055, bw = 0.045, tr = ys + wh * (H.g ? (op.kr ? 0.62 : 0.78) : 0.8), bar = (s0, s1, b0, b1) => fq(Lk, s0, s1, b0, b1, RO - 0.005, cw);
    fq(Lk, wl, wr, ys, ys + fw, RO, cw); fq(Lk, wl, wr, yh - fw, yh, RO, cw); fq(Lk, wl, wl + fw, ys + fw, yh - fw, RO, cw); fq(Lk, wr - fw, wr, ys + fw, yh - fw, RO, cw);
    bar(wl + fw, wr - fw, tr - bw / 2, tr + bw / 2); bar(op.s - bw / 2, op.s + bw / 2, ys + fw, tr - bw / 2); if (lod < 2 || !H.g) bar(op.s - bw / 2, op.s + bw / 2, tr + bw / 2, yh - fw);
    if (op.tur) bar(wl + fw, wr - fw, ys + fw, ys + 0.5);
    // Scheibe: ein Viereck, Raum und Licht kommen aus dem Fragment-Shader; Farbe = drei Zufallswerte je Fenster
    fq('glas', wl, wr, ys, yh, GO, [rz(f.seed, op.i * 91 + op.a, 8), rz(f.seed, op.i * 91 + op.a, 9), rz(f.seed, op.i * 91 + op.a, 10)], [[0, 0], [ww, 0], [ww, wh], [0, wh]], win);
    // Klappläden offen an der Wand, Blumenkasten mit Geranien
    if (H.laden && !op.tur) { const e = g + 0.07, lw = clamp((H.pitch - ww) / 2 - e - 0.04, 0.2, 0.45), c = H.ladenC, sy = ys - 0.02, ey = yh + 0.04; for (const sd of [-1, 1]) { const a = sd < 0 ? wl - e - lw : wr + e, b = a + lw, uv = [[0.57, sy / 0.36], [0.93, sy / 0.36], [0.93, ey / 0.36], [0.57, ey / 0.36]];
      fq(Lk, a, b, sy, ey, 0.115, c, uv); if (lod < 2) { sq(Lk, sd < 0 ? a : b, sy, ey, PO, 0.115, sd, c, [[0.1, 0.5], [0.1, 0.5], [0.1, 0.5], [0.1, 0.5]]); tq(Lk, ey, a, b, PO, 0.115, 1, c, [[0.1, 0.5], [0.1, 0.5], [0.1, 0.5], [0.1, 0.5]]); } } }
    if (op.box && lod < 2) { const cb = zufall < 0.4 ? [0.30, 0.17, 0.10] : zufall < 0.7 ? [0.42, 0.18, 0.10] : cw, a = wl + 0.03, b = wr - 0.03, UPL = [[0.25, 0.5], [0.25, 0.5], [0.25, 0.5], [0.25, 0.5]];
      fq(Lk, a, b, ys, ys + 0.17, 0.225, cb, UPL); sq(Lk, a, ys, ys + 0.17, 0.1, 0.225, -1, cb, UPL); sq(Lk, b, ys, ys + 0.17, 0.1, 0.225, 1, cb, UPL); blume(a, b, ys + 0.12, 0.2, 0.1, 0.22, zufall); }
    if (op.balk) balkon(f, P, op, lod);
  }
  /** Geranien: eine Front und zwei Querblätter (Gitter-Alpha), rot oder rosa */
  function blume(a, b, y, o, o0, o1, z) { const v0 = z < 0.5 ? 0.54 : 0.04, v1 = v0 + 0.42, c = [1, 1, 1], uvq = [[0.03, v0], [0.97, v0], [0.97, v1], [0.03, v1]], h = 0.3;
    fq('blumen', a, b, y, y + h, o, c, uvq); const m = (a + b) / 2; for (const s of [m - (b - a) * 0.28, m + (b - a) * 0.28]) Q('blumen', [[s, y, o0], [s, y, o1], [s, y + h * 0.85, o1], [s, y + h * 0.85, o0]], [1, 0, 0], c, [[0.03, v0], [0.5, v0], [0.5, v1 - 0.06], [0.03, v1 - 0.06]]); }

  /** Balkon an einer Balkontür: Platte (wirft Schatten), zwei Konsolen, feines Stabgeländer, Blumenkasten. Alle Geschosse einer Achse sehen gleich aus. */
  function balkon(f, P, op, lod) {
    const H = P.H, bw = H.ww + (H.g ? 0.9 : 0.8), bd = H.g ? 0.95 : 1.2, a = op.s - bw / 2, b = op.s + bw / 2, y = op.ys, S = 'stein', c = mulc(H.steinC, 0.97), dk = H.g ? [0.07, 0.075, 0.08] : [0.36, 0.37, 0.39];
    bx('gesims', a, b, y - 0.14, y, PO, bd, c, 0);
    if (H.g && lod < 2) for (const s of [a + 0.2, b - 0.2]) { const h = 0.06, o2 = bd - 0.1;
      Q(S, [[s - h, y - 0.14, PO], [s - h, y - 0.14, o2], [s - h, y - 0.6, PO]], [-1, 0, 0], c); Q(S, [[s + h, y - 0.14, PO], [s + h, y - 0.14, o2], [s + h, y - 0.6, PO]], [1, 0, 0], c);
      Q(S, [[s - h, y - 0.6, PO], [s + h, y - 0.6, PO], [s + h, y - 0.14, o2], [s - h, y - 0.14, o2]], [0, -(o2 - PO), 0.46], c); }
    const rh = 1.0, ro = bd - 0.04;
    { Q('gitter', [[a + 0.02, y, ro], [b - 0.02, y, ro], [b - 0.02, y + rh, ro], [a + 0.02, y + rh, ro]], [0, 0, 1], dk, [[a, 0], [b, 0], [b, 1], [a, 1]]);
      for (const s of [a + 0.02, b - 0.02]) Q('gitter', [[s, y, PO], [s, y, ro], [s, y + rh, ro], [s, y + rh, PO]], [s < op.s ? -1 : 1, 0, 0], dk, [[0, 0], [ro - PO, 0], [ro - PO, 1], [0, 1]]); }
    if (lod < 2 && rz(f.seed, op.i * 91 + op.a, 11) < 0.5) { const zz = rz(f.seed, op.i * 91 + op.a, 12), cb = zz < 0.5 ? [0.30, 0.17, 0.10] : [0.42, 0.18, 0.10], aa = a + 0.12, bb = b - 0.12, UPL = [[0.25, 0.5], [0.25, 0.5], [0.25, 0.5], [0.25, 0.5]], yy = y + 0.74;
      fq('lack', aa, bb, yy, yy + 0.17, ro + 0.2, cb, UPL); sq('lack', aa, yy, yy + 0.17, ro, ro + 0.2, -1, cb, UPL); sq('lack', bb, yy, yy + 0.17, ro, ro + 0.2, 1, cb, UPL); blume(aa, bb, yy + 0.12, ro + 0.17, ro + 0.01, ro + 0.19, zz); } }

  /** Mansarddach über dem Kranzgesims: 2,6 m hoch, 1,4 m zurück, oben 2,5 m flach, Gauben auf den Achsen */
  function dach(f, P, lod) {
    const H = P.H, D = tiefe(f), ob = 0.2, run = 1.4, rise = 2.6, oT = ob - run, oF = Math.max(oT - 2.5, -(D - 0.3)), yt = f.top + 0.003 * fr.filter(g => g.haus === f.haus).indexOf(f), ok = g => dachOK(g);
    const e0 = o => endS(f, 0, o, ok), e1 = o => endS(f, 1, o, ok), A0 = e0(ob), A1 = e1(ob), B0 = e0(oT), B1 = e1(oT), C0 = e0(oF), C1 = e1(oF), len = Math.hypot(rise, run), base = H.dachC;
    const sc = (s, y) => { const t = 0.88 + 0.26 * vn(s * 0.8 + H.sd, y * 0.3); return [base[0] * t, base[1] * t, base[2] * t * 1.04]; }, yb = yt - 0.02;
    // Hang in Streifen (Farbe), mit Schuppen-UV
    const nS = Math.max(1, Math.ceil((A1 - A0) / 2.5));
    for (let i = 0; i < nS; i++) { const a0 = lerp(A0, A1, i / nS), a1 = lerp(A0, A1, (i + 1) / nS), b0 = lerp(B0, B1, i / nS), b1 = lerp(B0, B1, (i + 1) / nS);
      Q('dach', [[a0, yb, ob], [a1, yb, ob], [b1, yt + rise, oT], [b0, yt + rise, oT]], [0, run, rise], (s, y) => sc(s, y), [[a0 / 1.2, 0], [a1 / 1.2, 0], [b1 / 1.2, len / 1.2], [b0 / 1.2, len / 1.2]]); }
    // flacher Abschluss, Rückwand, Wangen
    const cap = mulc(base, 0.82); Q('dach', [[B0, yt + rise, oT], [B1, yt + rise, oT], [C1, yt + rise, oF], [C0, yt + rise, oF]], [0, 1, 0], cap, [[B0 / 1.2, 0], [B1 / 1.2, 0], [C1 / 1.2, (oT - oF) / 1.2], [C0 / 1.2, (oT - oF) / 1.2]]);
    Q('dach', [[C0, yb, oF], [C1, yb, oF], [C1, yt + rise, oF], [C0, yt + rise, oF]], [0, 0, -1], mulc(base, 0.7));
    for (const end of [0, 1]) if (!nachbar(f, end) || !dachOK(nachbar(f, end))) { const a = end ? A1 : A0, b = end ? B1 : B0, c = end ? C1 : C0, d = end ? 1 : -1, wc = mulc(base, 0.5), q = [0.25, 0.5];
      Q('lack', [[a, yb, ob], [b, yt + rise, oT], [c, yt + rise, oF], [c, yb, oF]], [d, 0, 0], wc, [q, q, q, q]); }
    if (!P.axes.length) return;
    // Gauben auf den Fensterachsen (bei vielen Achsen jede zweite)
    const n = P.axes.length, os = y => ob - run * (y - yt) / rise, zinc = mulc(base, 1.15), win = [0.62, 0.85, 0.5], cw = H.weiss;
    for (let a = 0; a < n; a++) { if (n > 3 && (a % 2) !== (n % 2 ? 0 : 1)) continue; const s = P.axes[a], hw = 0.55, sL = s - hw, sR = s + hw, yB = yt + 0.4, yT = yB + 1.1, yR = yT + 0.38, oB = os(yB) + 0.02, oT2 = os(yT), oR = os(yR);
      fq('dach', sL, sR, yB, yT, oB, zinc); Q('dach', [[sL, yT, oB], [sR, yT, oB], [s, yR, oB]], [0, 0, 1], mulc(zinc, 0.95));
      Q('dach', [[sL, yT, oB], [s, yR, oB], [s, yR, oR], [sL, yT, oT2]], [-0.4, 1, 0.3], mulc(zinc, 0.8)); Q('dach', [[sR, yT, oB], [s, yR, oB], [s, yR, oR], [sR, yT, oT2]], [0.4, 1, 0.3], mulc(zinc, 0.8));
      Q('dach', [[sL, yB, oB], [sL, yT, oB], [sL, yT, oT2]], [-1, 0, 0], mulc(zinc, 0.7)); Q('dach', [[sR, yB, oB], [sR, yT, oB], [sR, yT, oT2]], [1, 0, 0], mulc(zinc, 0.7));
      const wl = s - 0.31, wr = s + 0.31, w0 = yB + 0.14, w1 = w0 + 0.85, og = oB + 0.03, orr = oB + 0.06, fw = 0.05;
      fq('glas', wl, wr, w0, w1, og, [rz(f.seed, a * 7 + 1, 31), rz(f.seed, a * 7 + 1, 32), rz(f.seed, a * 7 + 1, 33)], [[0, 0], [0.62, 0], [0.62, 0.85], [0, 0.85]], win);
      if (lod > 1) { fq('lack', s - 0.02, s + 0.02, w0, w1, orr, cw); fq('lack', wl, s - 0.02, w0 + 0.55, w0 + 0.59, orr, cw); fq('lack', s + 0.02, wr, w0 + 0.55, w0 + 0.59, orr, cw); continue; }
      fq('lack', wl - fw, wr + fw, w0 - fw, w0 + fw, orr, cw); fq('lack', wl - fw, wr + fw, w1 - fw, w1 + fw, orr, cw); fq('lack', wl - fw, wl + fw, w0 + fw, w1 - fw, orr, cw); fq('lack', wr - fw, wr + fw, w0 + fw, w1 - fw, orr, cw);
      fq('lack', s - 0.02, s + 0.02, w0 + fw, w1 - fw, orr, cw); fq('lack', wl + fw, s - 0.02, w0 + 0.55, w0 + 0.59, orr, cw); fq('lack', s + 0.02, wr - fw, w0 + 0.55, w0 + 0.59, orr, cw); }
  }

  // ---------- Aufbau mit Dreiecksbudget ----------
  const kosten = fr.map(f => [0, 1, 2].map(lod => { dry = true; tris = 0; bauFront(f, lod); return tris; }));
  dry = false; tris = 0; let rest2 = 0; for (const k of kosten) rest2 += k[2]; let used = 0;
  fr.forEach((f, i) => { rest2 -= kosten[i][2]; let lod = 2; for (const t of f.d < 42 ? [0, 1] : [1]) if (used + kosten[i][t] + rest2 <= BUDGET) { lod = t; break; } used += kosten[i][lod]; bauFront(f, lod); });
  for (const k in A) { const m = A[k]; if (!m.P.length) continue; const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(m.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(m.N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(m.U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(m.C, 3));
    if (k === 'glas') g.setAttribute('aXfWin', new THREE.Float32BufferAttribute(m.W, 3));
    const me = new THREE.Mesh(g, mats[k]); me.castShadow = k === 'gesims' || k === 'dach'; me.receiveShadow = true; me.name = 'fassaden_' + k; group.add(me); m.P = m.N = m.U = m.C = m.W = []; }
  // Material ohne Geometrie (kein Balkon, kein Dach …) nie an ein Mesh gehängt: Texturen hier freigeben
  for (const k in A) if (!group.children.some(c => c.material === mats[k])) { for (const t of [mats[k].map, mats[k].bumpMap]) if (t && !group.children.some(c => c.material.map === t || c.material.bumpMap === t)) t.dispose(); mats[k].dispose(); }

  // ---------- Tag, Nacht, Regen ----------
  let nachtS = -1; const trocken = { putz: mats.putz.roughness, stein: mats.stein.roughness, gesims: mats.gesims.roughness, quader: mats.quader.roughness, dach: mats.dach.roughness };
  return { group, update(dt, st) {
    nachtS = nachtS < 0 ? st.nacht : nachtS + (st.nacht - nachtS) * Math.min(1, dt * 1.2); U.xfNacht.value = nachtS; U.xfNass.value = st.nass;
    const sc = X.scene; if (sc) { if (sc.background && sc.background.isColor) U.xfZen.value.copy(sc.background); if (sc.fog && sc.fog.color) U.xfHor.value.copy(sc.fog.color); }
    for (const k of ['putz', 'stein', 'gesims', 'quader', 'dach']) { mats[k].roughness = trocken[k] - 0.3 * st.nass; mats[k].color.setScalar(1 - 0.16 * st.nass); } } };
}
