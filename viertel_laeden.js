// Vorzeigeviertel, Teil laeden (André 14.12.2026): Erdgeschoss aller Fronten am Platz, 10 cm vor der Wand, bis f.base+3,28.
// Ladenfront: Sockel und Pfeiler aus Naturstein, Schaufenster mit schlanken Rahmen, zurückgesetzte Glastür, Kämpfer, Schildband
// mit Schrift (ein 2048er-Atlas, große kräftige Schilder, je Laden anderer Grund), dazu Markisen, Nasenschilder, Wandlampen (schwacher Kegel nach unten), Aufsteller, Kübel und Altbau-Haustüren (Kassetten, Sprossen, Messing) mit Stufen. Je Haus ein anderer Naturstein.
// Das Schaufensterglas zeigt per Interior Mapping einen 4 m tiefen Raum (Decke mit Leuchten, Boden, Regale, Auslage).
// Neun Draw-Calls: Stein, Putz, Holz, Metall, Stoff, Pflanzen, Schilder, Glas, Licht. Nur große Teile (Stein, Putz, Markisen) werfen Schatten. Geometrie wird hier direkt gesammelt (schneller).
// Fronten unter 5 m bleiben Putz oder Naturstein, höchstens mit Haustür.

// Läden: t = Schilder, g = Innenraum-Gruppe im Shader, p = Piktogramm für das Nasenschild, a = Kreidetafel, m = Markisen-Anteil
const ARTEN = {
  bakery: { t: ['Bäckerei', 'Backstube', 'Bäckerei & Konditorei'], g: 1, p: 0, a: 0, m: .85 },
  cafe: { t: ['Café', 'Kaffeehaus', 'Café & Konditorei'], g: 2, p: 4, a: 1, m: .9 },
  restaurant: { t: ['Restaurant', 'Gaststätte', 'Zur Linde', 'Speisehaus'], g: 2, p: -1, a: 2, m: .7 },
  pub: { t: ['Apfelweinwirtschaft', 'Gaststätte', 'Zum Anker'], g: 2, p: -1, a: 2, m: .6 },
  fast_food: { t: ['Imbiss', 'Schnellimbiss'], g: 2, p: -1, a: 3, m: .45 },
  optician: { t: ['Optik', 'Augenoptik'], g: 3, p: 1, a: -1, m: .25 },
  pharmacy: { t: ['Apotheke'], g: 4, p: 2, a: -1, m: .2, rot: true },
  chemist: { t: ['Drogerie'], g: 4, p: -1, a: -1, m: .3 },
  beauty: { t: ['Kosmetik', 'Beauty & Pflege'], g: 4, p: -1, a: -1, m: .3 },
  greengrocer: { t: ['Obst & Gemüse', 'Gemüsehandel'], g: 5, p: -1, a: 4, m: .9 },
  markt: { t: ['Lebensmittel', 'Frischemarkt'], g: 5, p: -1, a: 4, m: .55 },
  florist: { t: ['Blumen', 'Blumenhaus'], g: 12, p: 6, a: 4, m: .6 },
  books: { t: ['Buchhandlung', 'Bücherstube'], g: 6, p: 5, a: -1, m: .4 },
  stationery: { t: ['Schreibwaren', 'Papier & Schreibwaren'], g: 6, p: -1, a: -1, m: .3 },
  clothes: { t: ['Mode', 'Moden', 'Bekleidung'], g: 7, p: -1, a: -1, m: .5 },
  bag: { t: ['Lederwaren', 'Taschen & Koffer'], g: 7, p: -1, a: -1, m: .4 },
  hairdresser: { t: ['Friseur', 'Haarstudio'], g: 8, p: 3, a: -1, m: .4 },
  bank: { t: ['Bank', 'Bank & Beratung'], g: 9, p: -1, a: -1, m: .1 },
  kiosk: { t: ['Trinkhalle', 'Kiosk'], g: 10, p: -1, a: 5, m: .5 },
  wein: { t: ['Weinstube', 'Weinhandlung', 'Getränke'], g: 11, p: -1, a: 6, m: .6 },
  deli: { t: ['Feinkost', 'Delikatessen'], g: 0, p: -1, a: -1, m: .6 },
  deko: { t: ['Wohnen & Schenken', 'Wohnkultur'], g: 0, p: -1, a: -1, m: .4 },
  haushalt: { t: ['Haushaltswaren'], g: 0, p: -1, a: -1, m: .3 },
  toys: { t: ['Spielwaren'], g: 0, p: -1, a: -1, m: .4 },
  eisen: { t: ['Eisenwaren'], g: 0, p: -1, a: -1, m: .2 },
};
const ALIAS = { interior_decoration: 'deko', houseware: 'haushalt', supermarket: 'markt', alcohol: 'wein', doityourself: 'eisen', shoes: 'clothes', gift: 'deko', convenience: 'kiosk' };
const ZUFALL_ARTEN = ['bakery', 'cafe', 'books', 'florist', 'stationery', 'clothes', 'wein', 'hairdresser', 'deko', 'optician', 'greengrocer', 'kiosk', 'deli'];
const OHNE_LADEN = new Set(['doctors', 'atm', 'dentist', 'post_box']);
// Farben, gedeckt. Je Haus ein Naturstein mit passendem Sockel, Putz und Schildband (Mainsandstein rot, Kalkstein, Basalt, gelber und grünlicher Sandstein)
const STEINE = [
  { c: 0xc0664a, sock: 0x7e4636, putz: [0xe6dcc4, 0xd8c8a4, 0xcdd2c0, 0xc9d0d6], band: [0x2f5a42, 0xf0ead8, 0x25405f] },
  { c: 0xe6dcc2, sock: 0x7b7d80, putz: [0xb9c4b0, 0xaebbc6, 0xcfae92, 0xd8c07e], band: [0x7a2e2e, 0x2f5a42, 0x2a4a72] },
  { c: 0x6a6d72, sock: 0x44474c, putz: [0xece6d6, 0xded9c8, 0xd0d8d4, 0xe3cfae], band: [0xf0ead8, 0x7a2e2e, 0x6b4528] },
  { c: 0xd0a35e, sock: 0x8a6a44, putz: [0xe8e2d0, 0xbac4b4, 0xacb9c8, 0xd9b7a6], band: [0x25405f, 0x2f5a42, 0x7a2e2e] },
  { c: 0xa3ab96, sock: 0x5c6258, putz: [0xe9e1cc, 0xd6c5a2, 0xcdbcb0, 0xdad4c6], band: [0x7a2e2e, 0x6b4528, 0xf0ead8] },
];
const METALL = [0x2a2c2e, 0x34302a, 0x1f2b26, 0x3c4045, 0x4a3b2a];
const RAHMEN_HOLZ = [0x2f5a42, 0x7a2e2e, 0x2a4a72, 0x3a3128, 0xe4ddca, 0x4a6a55];
// Haustüren, deutlich heller: Eiche, Flaschengrün, Weinrot, Petrol, Taubenblau, Senf
const TUEREN = [0xbb8240, 0x3f8a62, 0xa83a48, 0x2a8394, 0x5079ad, 0xc9a23c];
const MARKISEN = [[0xe4dcc6, 0x7a2e2e], [0xe4dcc6, 0x2f4f3f], [0xe4dcc6, 0x2e4466], [0xd8cdb2, 0x8a6a3a], [0x8a3a36, 0], [0x3a5a56, 0], [0x2f4a6a, 0], [0xe0d6bc, 0x4a5a3a]];
const MESSING = 0xe6c46c;
// Atlas
const AT = 2048, SIGN_H = 96, SIGN_ZEILEN = 16, PIKTO_Y = 1536, KREIDE_Y = 1792, KREIDE_B = 292, SIGN_M = 150; // Schild 0,64 m hoch, 150 Pixel je Meter
const BREITEN = [272, 352, 432, 512, 608, 704];
const SCHRIFTEN = [
  s => `bold ${s}px Georgia, "Times New Roman", serif`, s => `900 ${s}px "Helvetica Neue", Arial, sans-serif`, s => `italic bold ${s}px Georgia, serif`,
  s => `bold ${s}px Rockwell, "Trebuchet MS", Arial, sans-serif`, s => `bold ${s}px "Trebuchet MS", Arial, sans-serif`];
const KREIDE = [['Heute frisch', 'Brezeln · Brot', 'Kuchen vom Blech'], ['Kaffee & Kuchen', 'Stück 3,90 €', 'Milchkaffee 3,20 €'], ['Tagesgericht', 'Hausmannskost', 'mit Salat 11,50 €'],
  ['Mittagstisch', 'Schnitzel · Bratwurst', 'Pommes 3,50 €'], ['Frisch vom Feld', 'Äpfel · Birnen', 'regional'], ['Zeitungen', 'Zeitschriften', 'kalte Getränke'], ['Wein offen', 'Schoppen 3,80 €', 'Käse & Brot']];

// Fest platzierte Dinge, die frei bleiben: [x, z, Radius]; Straßen mit halber Breite
const FREI = [[-196, 427, 3], [-180, 411, 3.6], [-193, 425, 2.4], [-185, 424, 2.4], [-182, 423, 2], [-179, 422, 2],
  [-191.4, 442.4, 1.8], [-172.9, 426.6, 1.8], [-174.2, 417.1, 1.8], [-183, 448.4, 1.8], [-171.6, 413.8, 1.8], [-169.1, 411.1, 1.8], [-166.8, 408.5, 1.8],
  [-188.7, 431.9, 1], [-201, 419.8, 1], [-177.1, 420.6, 1], [-185.7, 408, 1], [-181.8, 451.7, 1], [-170.9, 411.6, 1], [-161.8, 439.3, 1],
  [-203.2, 441.6, 1.5], [-205, 442.9, 1.5], [-184.7, 450.8, 1.5], [-187.6, 445.3, 1.8], [-220.8, 441, 1.8], [-163.4, 432.6, 1.8], [-231, 422.9, 1.8]];
const STRASSEN = [[[-159, 434.6], [-178, 435.4], [-185.6, 435.7], [-192.7, 437.8]], [[-192.7, 437.8], [-199, 442], [-257, 513]],
  [[-178, 435.4], [-178.2, 438.4], [-179.7, 447], [-175.8, 454], [-89, 525]], [[-220.6, 433], [-229.5, 444], [-236, 450]], [[-319, 347], [-222.5, 427], [-220.6, 433]]];
const SICHT = [[-185, 424, -196, 427], [-185, 424, -179, 422]];

// Interior Mapping: Fragment-Teil. p = Start an der Glasebene (x entlang, y über Boden, z Tiefe), d = Blickrichtung ins Haus
const GLSL_FRAG = `
uniform float uNacht; uniform float uTag; uniform float uSpaet; uniform float uNass;
varying vec3 vWP; varying vec3 vNW; varying vec2 vL; flat varying vec4 vF; flat varying vec4 vG;
float gh1(float p) { return fract(sin(p * 12.9898 + 1.7) * 43758.5453); }
float gh2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float gR(vec2 p, vec2 h) { vec2 a = abs(p) - h; return step(max(a.x, a.y), 0.0); }
float gE(vec2 p, vec2 r) { vec2 q = p / r; return step(dot(q, q), 1.0); }
vec3 gFarbe(float r) {
  float k = floor(fract(r) * 8.0);
  if (k < 1.0) return vec3(0.56, 0.22, 0.19);
  if (k < 2.0) return vec3(0.25, 0.37, 0.5);
  if (k < 3.0) return vec3(0.76, 0.64, 0.34);
  if (k < 4.0) return vec3(0.28, 0.45, 0.32);
  if (k < 5.0) return vec3(0.8, 0.77, 0.7);
  if (k < 6.0) return vec3(0.5, 0.34, 0.46);
  if (k < 7.0) return vec3(0.74, 0.5, 0.28);
  return vec3(0.24, 0.26, 0.3);
}
vec4 gItem(vec2 q, float grp, float sd, float row) {
  float cw = 0.2;
  if (grp == 6.0) cw = 0.07; else if (grp == 11.0) cw = 0.12; else if (grp == 5.0 || grp == 12.0) cw = 0.28;
  else if (grp == 1.0) cw = 0.32; else if (grp == 4.0) cw = 0.14; else if (grp == 10.0) cw = 0.1; else if (grp == 3.0) cw = 0.24; else if (grp == 7.0) cw = 0.42;
  float i = floor(q.x / cw);
  vec2 p = vec2(q.x - (i + 0.5) * cw, q.y);
  float r = gh2(vec2(i, sd * 17.0 + row * 5.0));
  float r2 = gh2(vec2(i + 13.0, sd * 5.0 + row * 3.0));
  float cl = gh2(vec2(floor(q.x / 0.7) + 40.0, sd * 3.0 + row));
  float lueck = 0.2; if (grp == 6.0) lueck = 0.08; else if (grp == 7.0) lueck = -1.0;
  if (cl < lueck) return vec4(0.0);
  if (grp != 3.0 && grp != 7.0 && grp != 6.0) p.y = p.y / (0.72 + 0.6 * cl);
  vec3 c = mix(gFarbe(r * 3.1 + sd), gFarbe(sd * 5.3 + 1.0), 0.35);
  float m = 0.0;
  if (r2 < 0.1 && grp != 6.0 && grp != 7.0) return vec4(0.0);
  if (grp == 6.0) {
    float hh = 0.15 + 0.2 * r2; float ww = cw * (0.28 + 0.22 * r);
    m = gR(p - vec2(0.0, hh * 0.5), vec2(ww, hh * 0.5));
    c *= 0.82; c = mix(c, vec3(0.9, 0.84, 0.66), step(0.8, fract(p.y * 6.0)) * step(0.5, r2) * 0.6);
  } else if (grp == 11.0) {
    float k = floor(r * 3.0);
    c = k < 1.0 ? vec3(0.13, 0.22, 0.13) : (k < 2.0 ? vec3(0.28, 0.15, 0.09) : vec3(0.62, 0.6, 0.3));
    m = max(gR(p - vec2(0.0, 0.11), vec2(0.045, 0.11)), gR(p - vec2(0.0, 0.27), vec2(0.014, 0.06)));
    if (p.y > 0.06 && p.y < 0.13 && abs(p.x) < 0.046) c = vec3(0.9, 0.86, 0.75);
    if (p.y > 0.31) c = vec3(0.7, 0.55, 0.2);
  } else if (grp == 5.0) {
    float k = floor(r * 4.0);
    c = k < 1.0 ? vec3(0.66, 0.18, 0.12) : (k < 2.0 ? vec3(0.4, 0.56, 0.2) : (k < 3.0 ? vec3(0.82, 0.5, 0.15) : vec3(0.84, 0.72, 0.24)));
    m = max(gE(p - vec2(0.0, 0.1), vec2(0.12, 0.1)), gE(p - vec2(0.0, 0.28), vec2(0.1, 0.09)) * step(0.4, r2));
    if (p.y < 0.02) { m = 1.0; c = vec3(0.45, 0.32, 0.2); }
  } else if (grp == 12.0) {
    c = r < 0.25 ? vec3(0.8, 0.45, 0.55) : (r < 0.5 ? vec3(0.86, 0.78, 0.34) : (r < 0.75 ? vec3(0.88, 0.86, 0.82) : vec3(0.58, 0.38, 0.62)));
    m = gE(p - vec2(0.0, 0.36), vec2(0.11, 0.1));
    if (m < 0.5 && gR(p - vec2(0.0, 0.15), vec2(0.012, 0.15)) > 0.5) { m = 1.0; c = vec3(0.25, 0.5, 0.22); }
  } else if (grp == 1.0) {
    float t = floor(r * 3.0);
    c = mix(vec3(0.58, 0.34, 0.15), vec3(0.8, 0.56, 0.28), r2);
    if (t < 1.0) {
      m = gE(p - vec2(0.0, 0.075), vec2(0.15, 0.075));
      c *= 0.9 + 0.2 * step(0.5, fract((p.x + p.y * 1.3) * 15.0));
    } else if (t < 2.0) {
      vec2 b = p - vec2(0.0, 0.1);
      m = max(step(abs(length(b) - 0.075), 0.02), gR(b - vec2(0.0, -0.03), vec2(0.105, 0.016)));
      c = mix(c, vec3(0.92, 0.88, 0.8), step(0.93, gh2(floor(p * 70.0))) * 0.8);
    } else {
      m = gE(vec2(abs(p.x) - 0.075, p.y - 0.05), vec2(0.07, 0.05));
      c *= 1.05 - 0.12 * step(0.5, fract(p.y * 22.0));
    }
  } else if (grp == 4.0) {
    float k = floor(r * 4.0);
    c = k < 1.0 ? vec3(0.88, 0.88, 0.85) : (k < 2.0 ? vec3(0.34, 0.55, 0.72) : (k < 3.0 ? vec3(0.38, 0.63, 0.5) : vec3(0.74, 0.34, 0.32)));
    m = gR(p - vec2(0.0, 0.07 + 0.04 * r2), vec2(0.035 + 0.03 * r, 0.07 + 0.04 * r2));
    if (r2 > 0.7) { m = gR(p - vec2(0.0, 0.07), vec2(0.035, 0.07)); c = vec3(0.5, 0.3, 0.1); }
  } else if (grp == 10.0) {
    float hh = 0.1 + 0.06 * r2;
    c = gFarbe(r * 5.0) * 1.1; m = gR(p - vec2(0.0, hh), vec2(0.045, hh));
    if (p.y > hh * 2.0 - 0.04) c = vec3(0.88);
  } else if (grp == 3.0) {
    vec2 pl = p - vec2(-0.06, 0.055); vec2 pr = p - vec2(0.06, 0.055);
    float ring = max(step(abs(length(pl) - 0.036), 0.009), step(abs(length(pr) - 0.036), 0.009));
    float brueck = gR(p - vec2(0.0, 0.07), vec2(0.026, 0.006));
    float linse = max(step(length(pl), 0.036), step(length(pr), 0.036));
    c = r < 0.33 ? vec3(0.14, 0.11, 0.1) : (r < 0.66 ? vec3(0.5, 0.3, 0.15) : vec3(0.78, 0.64, 0.32));
    m = max(ring, brueck);
    if (m < 0.5 && linse > 0.5) { m = 0.45; c = vec3(0.6, 0.72, 0.8); }
    if (p.y < 0.012) { m = 1.0; c = vec3(0.85); }
  } else if (grp == 7.0) {
    float kk = floor(r * 4.0);
    vec3 g1 = kk < 1.0 ? vec3(0.6, 0.24, 0.26) : (kk < 2.0 ? vec3(0.24, 0.35, 0.5) : (kk < 3.0 ? vec3(0.76, 0.68, 0.5) : vec3(0.3, 0.42, 0.34)));
    float y = p.y;
    float tw = mix(0.07, 0.115, smoothstep(0.48, 0.66, y));
    float torso = step(abs(p.x), tw) * step(0.4, y) * step(y, 0.66);
    float rock = step(abs(p.x), mix(0.2, 0.09, smoothstep(0.1, 0.42, y))) * step(0.12, y) * step(y, 0.42);
    float hose = gR(vec2(abs(p.x) - 0.045, y - 0.22), vec2(0.035, 0.2));
    float unten = r2 < 0.5 ? rock : hose;
    float kopf = gE(p - vec2(0.0, 0.76), vec2(0.045, 0.055));
    float hals = gR(p - vec2(0.0, 0.69), vec2(0.018, 0.03));
    m = max(max(torso, unten), max(kopf, hals));
    c = g1;
    if (torso < 0.5 && unten < 0.5) c = vec3(0.82, 0.78, 0.72);
    else if (unten > 0.5 && torso < 0.5 && r2 >= 0.5) c = g1 * 0.55;
    if (y < 0.05 && abs(p.x) < 0.08) { m = 1.0; c = vec3(0.3, 0.3, 0.32); }
  } else {
    if (r < 0.4) m = gR(p - vec2(0.0, 0.08 + 0.1 * r2), vec2(0.06, 0.08 + 0.1 * r2));
    else if (r < 0.7) { m = max(gE(p - vec2(0.0, 0.09), vec2(0.06, 0.09)), gR(p - vec2(0.0, 0.2), vec2(0.015, 0.04))); }
    else m = gE(p - vec2(0.0, 0.035), vec2(0.1, 0.035));
  }
  c *= 0.84 + 0.2 * (1.0 - clamp(abs(p.x) / (cw * 0.5), 0.0, 1.0));
  return vec4(c, m);
}
vec3 gFlur(vec2 q) {
  vec3 c = mix(vec3(0.55, 0.46, 0.36), vec3(0.38, 0.3, 0.24), step(q.y, 1.1));
  vec2 l = vec2((fract(q.x / 2.4) - 0.5) * 2.4, q.y - 2.1);
  return c + vec3(0.9, 0.6, 0.25) * exp(-1.2 * length(l));
}
vec3 gTheke(vec2 q, float sd) {
  vec3 holz = mix(vec3(0.42, 0.27, 0.16), vec3(0.24, 0.33, 0.3), step(0.5, gh1(sd * 3.0)));
  if (q.y < 0.95) return holz * (0.78 + 0.22 * step(0.03, fract(q.x / 0.55))) * (0.8 + 0.25 * q.y);
  if (q.y < 1.0) return vec3(0.86, 0.83, 0.77);
  float yy = q.y - 1.0;
  vec3 c = vec3(0.5, 0.43, 0.35);
  float ci = floor(q.x / 0.9); float cx = q.x - (ci + 0.5) * 0.9; float rr = gh2(vec2(ci, sd * 11.0));
  if (rr < 0.34) {
    if (gR(vec2(cx, yy - 0.24), vec2(0.3, 0.24)) > 0.5) {
      c = mix(vec3(0.66, 0.68, 0.7), vec3(0.2, 0.2, 0.22), step(0.2, yy));
      if (yy < 0.12 && abs(cx) < 0.2) c = vec3(0.1);
      if (yy > 0.3 && yy < 0.34) c = vec3(0.7, 0.2, 0.15);
    }
  } else if (rr < 0.68) {
    if (yy < 0.04 && abs(cx) < 0.3) c = vec3(0.9);
    else if (yy >= 0.04 && gE(vec2(cx, yy - 0.04), vec2(0.27, 0.3)) > 0.5) { c = vec3(0.74, 0.8, 0.84); if (yy < 0.15 && abs(cx) < 0.23) c = vec3(0.82, 0.56, 0.32); }
  } else {
    if (gR(vec2(abs(cx) - 0.2, yy - 0.05), vec2(0.07, 0.05)) > 0.5) c = vec3(0.92, 0.9, 0.86);
    if (gR(vec2(cx, yy - 0.2), vec2(0.05, 0.2)) > 0.5) c = vec3(0.35, 0.5, 0.55);
  }
  return c;
}
vec3 gLampen(vec2 q, vec3 wand) {
  vec2 l = vec2((fract(q.x / 1.5) - 0.5) * 1.5, q.y - 2.75);
  vec3 c = wand * 0.85 + vec3(0.55, 0.36, 0.14) * exp(-2.5 * length(l * vec2(1.0, 1.4)));
  if (abs(l.x) < 0.004 && l.y > 0.0) c = vec3(0.1);
  if (gE(l, vec2(0.17, 0.1)) > 0.5 && l.y > -0.05) c = vec3(0.13, 0.2, 0.15);
  if (l.y < -0.02 && length(l - vec2(0.0, -0.05)) < 0.07) c = vec3(1.6, 1.3, 0.8);
  return c;
}
vec3 gWand(vec2 q, float grp, float sd, vec3 wand) {
  if (grp > 12.5) return gFlur(q);
  if (grp == 2.0) { if (q.y < 1.61) return gTheke(q, sd); if (q.y > 2.5) return gLampen(q, wand); }
  if (grp == 8.0 && q.y > 1.0) {
    float fr = step(fract(q.x / 1.3), 0.03);
    vec3 m = vec3(0.66, 0.74, 0.78) * (0.8 + 0.2 * sin(q.x * 2.3 + q.y * 1.7));
    return mix(m, vec3(0.2, 0.15, 0.1), fr);
  }
  float gg = grp;
  if (grp == 2.0) gg = 11.0; else if (grp == 9.0 || grp == 8.0) gg = 0.0; else if (grp == 7.0) gg = 10.0;
  float k = floor((q.y - 0.35) / 0.42);
  vec3 c = wand;
  if (k < 0.0) {
    c = wand * 0.55 * (0.85 + 0.15 * step(0.02, fract(q.x / 0.6)));
  } else if (k < 5.0) {
    float yy = q.y - (0.35 + k * 0.42);
    if (yy < 0.025) c = vec3(0.5, 0.37, 0.25);
    else {
      c = wand * 0.64;
      if (!(grp == 9.0 && k < 3.0)) { vec4 w = gItem(vec2(q.x, yy - 0.025), gg, sd, k); c = mix(c, w.rgb, w.a); }
      c *= 1.0 - 0.42 * smoothstep(0.2, 0.42, yy);
    }
  }
  return c;
}
vec3 gBoden(vec2 q, float grp, float sd) {
  vec3 c;
  if (grp == 6.0 || grp == 2.0 || grp == 11.0 || grp == 1.0 || grp > 12.5) {
    float d = floor(q.x / 0.18);
    c = vec3(0.5, 0.36, 0.24) * (0.8 + 0.4 * gh1(d + sd * 9.0)) * (0.88 + 0.12 * step(0.012, fract(q.x / 0.18)));
  } else {
    vec2 i = floor(q / 0.45);
    float ch = mod(i.x + i.y, 2.0);
    c = mix(vec3(0.72, 0.7, 0.66), vec3(0.54, 0.53, 0.5), ch * step(0.5, sd));
    vec2 f = fract(q / 0.45);
    c *= 0.82 + 0.18 * step(0.02, min(min(f.x, f.y), min(1.0 - f.x, 1.0 - f.y)));
  }
  return c;
}
vec4 gAuslage(vec2 q, float grp, float sd) {
  vec4 o = vec4(0.0);
  if (grp > 12.5) return o;
  if (grp == 2.0) {
    float ci = floor(q.x / 1.5); float cx = q.x - (ci + 0.5) * 1.5;
    float rr = gh2(vec2(ci, sd * 3.0));
    vec3 tuch = mix(vec3(0.9, 0.87, 0.8), vec3(0.62, 0.2, 0.2), step(0.7, rr) * step(0.5, sd));
    if (rr > 0.18) {
      float ax = abs(cx) - 0.54;
      float stuhl = max(gR(vec2(ax, q.y - 0.5), vec2(0.13, 0.025)), gR(vec2(ax, q.y - 0.86), vec2(0.13, 0.27)) * (1.0 - gR(vec2(ax, q.y - 0.88), vec2(0.1, 0.2))));
      stuhl = max(stuhl, gR(vec2(abs(ax) - 0.1, q.y - 0.25), vec2(0.012, 0.25)));
      if (gR(vec2(cx, q.y - 0.77), vec2(0.32, 0.02)) > 0.5) o = vec4(tuch, 1.0);
      else if (gR(vec2(cx, q.y - 0.65), vec2(0.27, 0.09)) > 0.5) o = vec4(tuch * 0.86, 1.0);
      else if (gR(vec2(cx, q.y - 0.3), vec2(0.035, 0.3)) > 0.5) o = vec4(0.2, 0.17, 0.15, 1.0);
      else if (stuhl > 0.5) o = vec4(0.32, 0.21, 0.14, 1.0);
      if (q.y > 2.2 && gR(vec2(cx, q.y - 2.8), vec2(0.006, 0.6)) > 0.5) o = vec4(0.1, 0.1, 0.1, 1.0);
      if (q.y > 1.9 && gE(vec2(cx, q.y - 2.15), vec2(0.2, 0.1)) > 0.5) o = vec4(1.0, 0.86, 0.55, 1.0);
    }
  } else if (grp == 7.0) {
    if (q.y > 0.4 && q.y < 0.82) o = vec4(0.6, 0.55, 0.5, 1.0);
    else if (q.y > 1.625 && q.y < 1.655) o = vec4(0.6, 0.6, 0.62, 1.0);
    else if (q.y > 0.82 && q.y < 1.62) { vec4 w = gItem(vec2(q.x, q.y - 0.82), 7.0, sd, 1.0); if (w.a > 0.5) o = w; }
  } else if (grp == 8.0) {
    float ci = floor(q.x / 1.4); float cx = q.x - (ci + 0.5) * 1.4; float rr = gh2(vec2(ci, sd));
    if (rr > 0.2) {
      float m = gR(vec2(cx, q.y - 0.52), vec2(0.23, 0.06));
      m = max(m, gR(vec2(cx, q.y - 0.25), vec2(0.04, 0.25)));
      m = max(m, gR(vec2(cx, q.y - 0.18), vec2(0.2, 0.03)));
      m = max(m, gR(vec2(cx, q.y - 0.92), vec2(0.18, 0.2)));
      if (m > 0.5) o = vec4(mix(vec3(0.12, 0.12, 0.14), vec3(0.5, 0.18, 0.18), step(0.5, sd)) * (0.9 + 0.2 * smoothstep(0.7, 1.1, q.y)), 1.0);
    }
  } else if (grp == 9.0) {
    float ci = floor(q.x / 2.2); float cx = q.x - (ci + 0.5) * 2.2;
    if (gR(vec2(cx, q.y - 0.4), vec2(0.8, 0.4)) > 0.5) o = vec4(vec3(0.55, 0.42, 0.3) * (0.9 + 0.1 * step(0.5, fract(q.x * 3.0))), 1.0);
    else if (gR(vec2(cx + 0.3, q.y - 1.05), vec2(0.2, 0.14)) > 0.5) o = vec4(0.5, 0.7, 0.85, 1.0);
    else if (gE(vec2(cx - 0.95, q.y - 0.35), vec2(0.18, 0.35)) > 0.5) o = vec4(0.25, 0.5, 0.25, 1.0);
  } else {
    vec3 tc = vec3(0.55, 0.45, 0.35);
    if (grp == 1.0) tc = vec3(0.8, 0.7, 0.5); else if (grp == 5.0 || grp == 12.0) tc = vec3(0.55, 0.4, 0.25) * (0.7 + 0.3 * step(0.5, fract(q.y * 9.0)));
    else if (grp == 3.0 || grp == 4.0) tc = vec3(0.88, 0.88, 0.86); else if (grp == 6.0) tc = vec3(0.45, 0.32, 0.22);
    else if (grp == 11.0) tc = vec3(0.3, 0.2, 0.14); else if (grp == 10.0) tc = vec3(0.6, 0.6, 0.62);
    if (q.y < 0.86 && q.y > 0.4) o = vec4(tc, 1.0);
    else if (q.y >= 0.86 && q.y < 0.89) o = vec4(tc * 0.8, 1.0);
    else if (q.y >= 0.89 && q.y < 1.4) { vec4 w = gItem(vec2(q.x, q.y - 0.89), grp, sd, 0.0); if (w.a > 0.5) o = w; }
    else if (q.y > 1.49 && q.y < 1.9 && grp != 5.0 && grp != 12.0 && gh2(vec2(floor(q.x / 0.8), sd)) > 0.45) {
      if (q.y < 1.52) o = vec4(0.5, 0.37, 0.25, 1.0);
      else { vec4 w = gItem(vec2(q.x, q.y - 1.52), grp, sd, 1.0); if (w.a > 0.5) o = w; }
    }
  }
  return o;
}
vec3 gRaum(vec3 p, vec3 d, float grp, float sd, float W) {
  float D = 4.2; float H = 3.4;
  float tz = (D - p.z) / d.z;
  float ty = d.y > 0.0 ? (H - p.y) / d.y : (0.0 - p.y) / min(d.y, -0.0001);
  float tx = d.x > 0.0 ? (W - p.x) / d.x : (0.0 - p.x) / min(d.x, -0.0001);
  float t = min(tz, min(ty, tx));
  vec3 h = p + d * t;
  vec3 wand = mix(vec3(0.84, 0.8, 0.7), vec3(0.7, 0.77, 0.72), step(0.55, gh1(sd * 7.0)));
  if (grp == 4.0) wand = vec3(0.88, 0.89, 0.88); else if (grp == 6.0) wand = vec3(0.5, 0.4, 0.3); else if (grp == 11.0) wand = vec3(0.42, 0.32, 0.24);
  else if (grp == 2.0) wand = mix(vec3(0.62, 0.5, 0.38), vec3(0.45, 0.52, 0.45), step(0.5, gh1(sd * 3.0)));
  vec3 c; float licht = 1.0;
  if (t == tz) { c = gWand(h.xy, grp, sd, wand); licht = 0.86 * (0.8 + 0.22 * smoothstep(0.0, 2.6, h.y)); }
  else if (t == ty) {
    if (d.y > 0.0) {
      vec2 lq = vec2(fract(h.x / 1.7) - 0.5, fract(h.z / 1.6) - 0.5) * vec2(1.7, 1.6);
      c = mix(vec3(0.84, 0.82, 0.78), vec3(1.5, 1.45, 1.3), gR(lq, vec2(0.55, 0.06)));
    } else {
      vec2 lq = vec2(fract(h.x / 1.7) - 0.5, fract(h.z / 1.6) - 0.5) * vec2(1.7, 1.6);
      c = gBoden(h.xz, grp, sd); licht = 0.45 + 0.65 * exp(-1.1 * dot(lq, lq));
    }
  } else { c = gWand(vec2(h.z, h.y), grp, sd, wand * 0.95); licht = 0.78; }
  if (t != tz) licht *= 1.0 - 0.42 * clamp(h.z / D, 0.0, 1.0);
  float ta = (0.7 - p.z) / d.z;
  if (ta > 0.0 && ta < t) {
    vec3 a = p + d * ta;
    if (a.x > 0.0 && a.x < W && a.y > 0.0 && a.y < H) { vec4 w = gAuslage(a.xy, grp, sd); if (w.a > 0.5) { c = w.rgb; licht = 0.92; } }
  }
  return c * licht;
}
vec3 gGlas() {
  vec3 rd = normalize(vWP - cameraPosition);
  vec2 u = vF.xy; vec2 n = vec2(-u.y, u.x);
  vec3 d = vec3(dot(rd.xz, u), rd.y, -dot(rd.xz, n));
  d.z = max(d.z, 0.05);
  vec3 p = vec3(vL.x, vL.y, 0.0);
  float grp = floor(vF.z + 0.5); float sd = vF.w; float dimm = vG.x; float W = vG.y;
  vec3 c = gRaum(p, d, grp, sd, W);
  if (grp > 13.5) c = c * (1.25 + 0.9 * uNacht) + vec3(0.2, 0.12, 0.04);
  float dist = length(vWP - cameraPosition);
  c = mix(c, vec3(0.46, 0.4, 0.33), smoothstep(16.0, 46.0, dist) * 0.7);
  c = pow(max(c, vec3(0.0)), vec3(2.2));
  float an = mix(1.0, 0.3, dimm * uSpaet);
  vec3 lampe = mix(vec3(1.0), vec3(1.0, 0.84, 0.6), uNacht);
  float hell = mix(1.05, 1.25, uNacht) * an;
  vec3 N = normalize(vNW);
  float cs = clamp(dot(-rd, N), 0.0, 1.0);
  float fr = 0.05 + 0.95 * pow(1.0 - cs, 5.0);
  vec3 rr = reflect(rd, N);
  float skyl = smoothstep(0.12, 0.45, rr.y + 0.06 * sin(vWP.x * 0.9 + vWP.z * 0.7));
  vec3 himmel = mix(vec3(0.62, 0.7, 0.8), vec3(0.28, 0.48, 0.85), clamp(rr.y * 1.4, 0.0, 1.0));
  float fx = dot(vWP.xz + rr.xz * 14.0, u);
  float fen = step(0.55, fract(fx * 0.42)) * step(0.45, fract(rr.y * 4.2 + 0.3));
  vec3 gegen = mix(vec3(0.3, 0.285, 0.27), vec3(0.4, 0.36, 0.31) * (0.72 + 0.5 * fen), smoothstep(-0.05, 0.08, rr.y)) * (0.6 + 0.4 * clamp(rr.y * 3.0 + 0.4, 0.0, 1.0));
  vec3 sp = mix(gegen, himmel, skyl) * mix(0.03, 1.0, uTag);
  float rf = (fr * 0.85 + 0.09 + 0.12 * uNass) * (grp > 13.5 ? 0.3 : 1.0);
  return c * lampe * hell + sp * rf;
}
`;

/** @param {any} K */
export function baueLaeden(K) {
  const T = K.THREE, X = K.X, group = new T.Group();
  const lin = (() => { const c = new T.Color(); return h => { c.setHex(h); return [c.r, c.g, c.b]; }; })();
  const tone = (c, r, a = .07) => { const k = 1 + (r() - .5) * 2 * a; return [c[0] * k, c[1] * k * (1 + (r() - .5) * .03), c[2] * k]; };
  const pick = (r, L) => L[Math.floor(r() * L.length) % L.length];
  const dunkler = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

  // ---- Texturen aus Canvas (kein Laden von Dateien)
  const RZ = K.zufall(77123);
  const texStein = X.canvasTex(512, 512, (c, w, h) => { // Quader in Lagen, 2 m Kachel
    c.fillStyle = '#9d988d'; c.fillRect(0, 0, w, h);
    for (let y = 0; y < 8; y++) { let x = -Math.floor(RZ() * 60); while (x < w) { const bw = pick(RZ, [128, 192, 256]), g = 190 + Math.floor(RZ() * 60), tint = RZ() * 10;
      c.fillStyle = `rgb(${g + tint}, ${g}, ${g - tint})`; c.fillRect(x + 1, y * 64 + 1, bw - 2, 62); if (x + bw > w) c.fillRect(x - w + 1, y * 64 + 1, bw - 2, 62); x += bw; } }
    c.fillStyle = 'rgba(40,38,34,.5)'; for (let y = 0; y < 8; y++) c.fillRect(0, y * 64, w, 2);
    for (let i = 0; i < 6000; i++) { c.fillStyle = RZ() < .5 ? 'rgba(30,28,24,.10)' : 'rgba(255,250,240,.10)'; c.fillRect(RZ() * w, RZ() * h, 1 + RZ() * 2, 1 + RZ() * 2); }
  });
  const texPutz = X.canvasTex(256, 256, (c, w, h) => {
    c.fillStyle = '#e6e2d8'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) { c.fillStyle = RZ() < .5 ? 'rgba(90,80,60,.035)' : 'rgba(255,255,255,.05)'; c.fillRect(RZ() * w, RZ() * h, 30 + RZ() * 60, 30 + RZ() * 60); }
    for (let i = 0; i < 3500; i++) { c.fillStyle = RZ() < .5 ? 'rgba(60,50,40,.10)' : 'rgba(255,255,255,.14)'; c.fillRect(RZ() * w, RZ() * h, 1 + RZ(), 1 + RZ()); }
  });
  const texHolz = X.canvasTex(256, 256, (c, w, h) => {
    c.fillStyle = '#cdc2b2'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 110; i++) { c.fillStyle = `rgba(60,40,20,${.05 + RZ() * .13})`; c.fillRect(RZ() * w, 0, 1 + RZ() * 1.5, h); }
    for (let i = 0; i < 5; i++) { c.fillStyle = 'rgba(70,45,25,.22)'; c.fillRect(RZ() * w, RZ() * h, 5 + RZ() * 6, 9 + RZ() * 14); }
  });
  const texStoff = X.canvasTex(64, 64, (c, w, h) => {
    c.fillStyle = '#f4f4f2'; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(0,0,0,.07)';
    for (let i = 0; i < w; i += 2) { c.fillRect(i, 0, 1, h); c.fillRect(0, i, w, 1); }
  });
  const texLicht = X.canvasTex(256, 128, c => { // links: runder Schein (Boden, Leuchtkörper), rechts: weicher Kegel nach unten (Wandlampe)
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.35, 'rgba(255,255,255,.4)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, 128, 128);
    const im = c.createImageData(128, 128), d = im.data;
    for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) { const nx = (x - 63.5) / 64, t = y / 127, hw = .2 + .8 * t, a = Math.pow(1 - t, 1.4) * Math.pow(Math.max(0, 1 - Math.abs(nx) / hw), 1.6), i = (y * 128 + x) * 4; d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = Math.round(a * 255); }
    c.putImageData(im, 128, 0);
  });
  for (const t of [texStein, texPutz, texHolz, texStoff, texLicht]) { t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; }

  // ---- Materialien (neun Draw-Calls)
  const mStein = new T.MeshStandardMaterial({ vertexColors: true, map: texStein, roughness: .93, metalness: 0 });
  const mPutz = new T.MeshStandardMaterial({ vertexColors: true, map: texPutz, roughness: .95, metalness: 0 });
  const mHolz = new T.MeshStandardMaterial({ vertexColors: true, map: texHolz, roughness: .6, metalness: 0 });
  const mMetall = new T.MeshStandardMaterial({ vertexColors: true, roughness: .42, metalness: .6 });
  const mStoff = new T.MeshStandardMaterial({ vertexColors: true, map: texStoff, roughness: .96, metalness: 0, side: T.DoubleSide });
  const mSchild = new T.MeshStandardMaterial({ roughness: .5, metalness: 0, alphaTest: .5, emissive: 0xffffff, emissiveIntensity: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const mGlas = new T.MeshStandardMaterial({ color: 0x0b0e12, roughness: .08, metalness: 0, envMapIntensity: .5 });
  const mLicht = new T.MeshBasicMaterial({ vertexColors: true, map: texLicht, transparent: true, blending: T.AdditiveBlending, depthWrite: false, fog: false, opacity: 0, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  const U = { uNacht: { value: 0 }, uTag: { value: 1 }, uSpaet: { value: 0 }, uNass: { value: 0 } };
  mGlas.customProgramCacheKey = () => 'viertel-laeden-glas-1';
  mGlas.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aF;\nattribute vec4 aG;\nvarying vec3 vWP;\nvarying vec3 vNW;\nvarying vec2 vL;\nflat varying vec4 vF;\nflat varying vec4 vG;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP = position;\nvNW = normal;\nvL = uv;\nvF = aF;\nvG = aG;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + GLSL_FRAG).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += gGlas();');
  };

  // ---- Sammler: je Material ein Puffer, Eckpunkte gleich in Weltkoordinaten
  const sacke = [];
  const sack = (mat, o = {}) => { const s = { mat, k: o.k || 1, farbe: !!o.farbe, glas: !!o.glas, sch: !!o.sch, P: [], N: [], U: [], C: [], F: [], G: [] }; sacke.push(s); return s; };
  const sStein = sack(mStein, { k: .5, farbe: 1, sch: 1 }), sPutz = sack(mPutz, { k: .66, farbe: 1, sch: 1 }), sHolz = sack(mHolz, { k: 1, farbe: 1 }), sMet = sack(mMetall, { farbe: 1 });
  const sStoff = sack(mStoff, { farbe: 1, sch: 1 }), sPfl = sack(mStoff, { farbe: 1 }), sSchild = sack(mSchild, { sch: 1 }), sGlas = sack(mGlas, { glas: 1 }), sLicht = sack(mLicht, { farbe: 1 });
  /** Dreieck; Punkte [s, y, o] im Frontrahmen (f null: schon Welt), nl Normale im Frontrahmen */
  function tri(S, f, a, b, c, nl, ua, ub, uc, col, ex) {
    const n = f ? [f.ux * nl[0] + f.nx * nl[2], nl[1], f.uz * nl[0] + f.nz * nl[2]] : nl;
    for (const [p, u] of [[a, ua], [b, ub], [c, uc]]) {
      if (f) S.P.push(f.ax + f.ux * p[0] + f.nx * p[2], p[1], f.az + f.uz * p[0] + f.nz * p[2]); else S.P.push(p[0], p[1], p[2]);
      S.N.push(n[0], n[1], n[2]); S.U.push(u[0], u[1]);
      if (S.farbe) S.C.push(col[0], col[1], col[2]);
      if (S.glas) S.F.push(ex[0], ex[1], ex[2], ex[3]), S.G.push(ex[4], ex[5], 0, 0);
    }
  }
  /** Viereck, die Reihenfolge richtet sich nach der gewollten Normale (außen gegen den Uhrzeigersinn) */
  function quad(S, f, q, nl, uv, col, ex) {
    const [a, b, c, d] = q, e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const cr = e1[1] * e2[2] - e1[2] * e2[1], cs = e1[2] * e2[0] - e1[0] * e2[2], co = e1[0] * e2[1] - e1[1] * e2[0];
    if (cr * nl[0] + cs * nl[1] + co * nl[2] >= 0) { tri(S, f, a, b, c, nl, uv[0], uv[1], uv[2], col, ex); tri(S, f, a, c, d, nl, uv[0], uv[2], uv[3], col, ex); }
    else { tri(S, f, a, c, b, nl, uv[0], uv[2], uv[1], col, ex); tri(S, f, a, d, c, nl, uv[0], uv[3], uv[2], col, ex); }
  }
  /** Kasten ohne Rückseite: fl = Flächen f(ront) t(op) b(ottom) l(inks) r(echts); UV in Metern mal Kachelmaß */
  function kasten(S, f, s0, s1, y0, y1, o0, o1, col, fl = 'ftlr') {
    const k = S.k, uo = (f.seed % 17) * .31, u = (a, b) => [(a + uo) * k, b * k], v = (a, b) => [a * k, b * k];
    if (fl.includes('f')) quad(S, f, [[s0, y0, o1], [s1, y0, o1], [s1, y1, o1], [s0, y1, o1]], [0, 0, 1], [u(s0, y0), u(s1, y0), u(s1, y1), u(s0, y1)], col);
    if (fl.includes('t')) quad(S, f, [[s0, y1, o1], [s1, y1, o1], [s1, y1, o0], [s0, y1, o0]], [0, 1, 0], [u(s0, o1), u(s1, o1), u(s1, o0), u(s0, o0)], col);
    if (fl.includes('b')) quad(S, f, [[s0, y0, o0], [s1, y0, o0], [s1, y0, o1], [s0, y0, o1]], [0, -1, 0], [u(s0, o0), u(s1, o0), u(s1, o1), u(s0, o1)], col);
    if (fl.includes('l')) quad(S, f, [[s0, y0, o0], [s0, y0, o1], [s0, y1, o1], [s0, y1, o0]], [-1, 0, 0], [v(o0, y0), v(o1, y0), v(o1, y1), v(o0, y1)], col);
    if (fl.includes('r')) quad(S, f, [[s1, y0, o1], [s1, y0, o0], [s1, y1, o0], [s1, y1, o1]], [1, 0, 0], [v(o1, y0), v(o0, y0), v(o0, y1), v(o1, y1)], col);
  }
  const gr = (f, s, o = .5) => X.surfAt(f.ax + f.ux * s + f.nx * o, f.az + f.uz * s + f.nz * o);
  const wp = (f, s, o) => [f.ax + f.ux * s + f.nx * o, f.az + f.uz * s + f.nz * o];
  const dPoly = (x, z, P) => { let m = 1e9; for (let i = 0; i < P.length - 1; i++) m = Math.min(m, X.distSegSq(x, z, P[i][0], P[i][1], P[i + 1][0], P[i + 1][1])); return Math.sqrt(m); };
  /** Bodenobjekt am Platz verboten: Turm, Brunnen, Bäume, Laternen, Automaten, Startplatz mit Blickachse, befahrene Straßen */
  const gesperrt = (x, z, rad = .4) => {
    for (const [px, pz, r] of FREI) if (Math.hypot(x - px, z - pz) < r + rad) return true;
    for (const [a, b, c, d] of SICHT) if (Math.sqrt(X.distSegSq(x, z, a, b, c, d)) < 1.6 + rad) return true;
    for (const P of STRASSEN) if (dPoly(x, z, P) < 3.25 + .5 + rad) return true;
    return false;
  };
  /** Glasfläche mit Innenraum: uv.x = Meter ab Ladenanfang, uv.y = Meter über dem Boden; Raum 4,2 m tief */
  function glas(f, s0, s1, y0, y1, o, u) {
    const B = f.base, a = s0 - u.s0, b = s1 - u.s0, ex = [f.ux, f.uz, u.g, u.sd, u.dim, u.s1 - u.s0];
    quad(sGlas, f, [[s0, y0, o], [s1, y0, o], [s1, y1, o], [s0, y1, o]], [0, 0, 1], [[a, y0 - B], [b, y0 - B], [b, y1 - B], [a, y1 - B]], null, ex);
  }
  const pxM = SIGN_M;

  // ---- Atlas: Schilder, Piktogramme, Kreidetafeln werden geplant und am Ende in EINE Zeichnung gebracht
  const jobs = [], slots = new Map(), mess = { c: null };
  X.canvasTex(8, 8, c => { mess.c = c; }).dispose();
  const wText = (text, font, px) => { if (!mess.c) return text.length * px * .55; mess.c.font = font(px); return mess.c.measureText(text).width; };
  let sx = 0, sz = 0;
  const uvr = (x, y, w, h) => [(x + 3) / AT, 1 - (y + h - 3) / AT, (x + w - 3) / AT, 1 - (y + 3) / AT];
  function schild(text, stil, fo, pal, bucket, rot) {
    const key = [text, stil, fo, pal, bucket, rot ? 1 : 0].join('|');
    if (slots.has(key)) return slots.get(key);
    if (sx + bucket > AT) { sx = 0; sz++; }
    if (sz >= SIGN_ZEILEN) { const gl = [...slots.entries()], alt = gl.find(([k, v]) => k.startsWith(text + '|') && v.b === bucket) || gl.find(([k]) => k.startsWith(text + '|')) || gl.find(([, v]) => v.b === bucket) || gl[0]; return alt ? alt[1] : { uv: [0, 0, .01, .01], m: 2, b: bucket }; }
    const x = sx, y = sz * SIGN_H; sx += bucket;
    const S = { uv: uvr(x, y, bucket, SIGN_H), b: bucket, m: bucket / pxM };
    slots.set(key, S); jobs.push(c => zeichneSchild(c, x, y, bucket, SIGN_H, { text, stil, fo, pal, rot }));
    return S;
  }
  // Schildgründe (Grund, Schrift): hell auf dunkel oder dunkel auf hell, kräftiger Kontrast
  const PAL_HOLZ = [['#7a4e2a', '#fff3cf'], ['#2c5a40', '#f8f1d2'], ['#8a2f2f', '#fdf0d4'], ['#24466e', '#faf2da'], ['#3b2b1f', '#f6e6b4']]; // Eiche, Dunkelgrün, Rot, Blau, Dunkelholz
  const PAL_EMAILLE = [['#f3eddc', '#20252a'], ['#2c5f98', '#fbf6e6'], ['#2f6a4c', '#fbf6e6'], ['#f4efe2', '#a02828'], ['#e8d9a8', '#2a2f3a']]; // Creme, Blau, Grün, Creme mit Rot, Sand
  const PAL_BUCH = [['#f6dc90', '#9a7a2a'], ['#f6f2e6', '#a9a496'], ['#2c2f33', '#0e0f10'], ['#f1ede2', '#8f8a7a'], ['#7b2a2a', '#3a0f0f'], ['#27493a', '#0f2018']];
  const PAL_GLAS = [['#14181a', '#ffe9a8'], ['#101a2a', '#f8f3e0']];
  const hexZ = h => parseInt(h.slice(1), 16);
  function zeichneSchild(c, x, y, w, h, o) {
    c.save(); c.translate(x, y);
    const text = o.stil === 1 || o.fo === 4 ? o.text.toUpperCase() : o.text, avail = w - (o.rot ? 100 : 50), maxH = Math.round(h * .74);
    let s = maxH; c.font = SCHRIFTEN[o.fo](s); const mw = c.measureText(text).width; if (mw > avail) s = Math.max(14, Math.floor(s * avail / mw));
    c.font = SCHRIFTEN[o.fo](s); c.textAlign = 'center'; c.textBaseline = 'middle';
    const tx = w / 2 + (o.rot ? 36 : 0), ty = h / 2 + 1;
    if (o.stil === 0) { const [bg, fg] = PAL_HOLZ[o.pal % PAL_HOLZ.length];
      c.fillStyle = bg; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 30; i++) { c.fillStyle = `rgba(0,0,0,${.03 + (i % 5) * .012})`; c.fillRect(0, (i * 37) % h, w, 1); }
      const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(255,255,255,.14)'); g.addColorStop(.5, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.28)'); c.fillStyle = g; c.fillRect(0, 0, w, h);
      c.strokeStyle = fg; c.globalAlpha = .55; c.lineWidth = 2; c.strokeRect(6, 6, w - 12, h - 12); c.globalAlpha = 1;
      c.fillStyle = 'rgba(0,0,0,.55)'; c.fillText(text, tx + 2, ty + 3); c.fillStyle = fg; c.strokeStyle = fg; c.lineJoin = 'round'; c.lineWidth = Math.max(2, s * .05); c.strokeText(text, tx, ty); c.fillText(text, tx, ty);
    } else if (o.stil === 1) { const [bg, fg] = PAL_EMAILLE[o.pal % PAL_EMAILLE.length];
      c.fillStyle = fg; c.fillRect(0, 0, w, h); c.fillStyle = bg; c.fillRect(4, 4, w - 8, h - 8);
      const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(255,255,255,.22)'); g.addColorStop(.45, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h);
      c.fillStyle = 'rgba(0,0,0,.35)'; for (const [rx, ry] of [[10, 10], [w - 10, 10], [10, h - 10], [w - 10, h - 10]]) { c.fillRect(rx - 1.5, ry - 1.5, 3, 3); }
      c.fillStyle = fg; c.strokeStyle = fg; c.lineJoin = 'round'; c.lineWidth = Math.max(2, s * .05); c.strokeText(text, tx, ty); c.fillText(text, tx, ty);
    } else if (o.stil === 2) { const [hi, lo] = PAL_BUCH[o.pal % PAL_BUCH.length]; // Einzelbuchstaben, Rest bleibt durchsichtig
      c.fillStyle = 'rgb(28,24,20)'; c.fillText(text, tx + 2, ty + 3); c.strokeStyle = lo; c.lineWidth = Math.max(4, s * .09); c.lineJoin = 'round'; c.strokeText(text, tx, ty);
      const g = c.createLinearGradient(0, ty - s / 2, 0, ty + s / 2); g.addColorStop(0, hi); g.addColorStop(1, lo); c.fillStyle = g; c.fillText(text, tx, ty);
    } else { const [bg, fg] = PAL_GLAS[o.pal % PAL_GLAS.length];
      c.fillStyle = bg; c.fillRect(0, 0, w, h);
      const g = c.createLinearGradient(0, 0, w, h); g.addColorStop(0, 'rgba(255,255,255,.10)'); g.addColorStop(.4, 'rgba(255,255,255,0)'); g.addColorStop(.6, 'rgba(255,255,255,.06)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h);
      c.strokeStyle = fg; c.lineWidth = 2; c.strokeRect(5, 5, w - 10, h - 10); c.strokeRect(9, 9, w - 18, h - 18);
      c.fillStyle = fg; c.strokeStyle = fg; c.lineJoin = 'round'; c.lineWidth = Math.max(2, s * .045); c.strokeText(text, tx, ty); c.fillText(text, tx, ty);
    }
    if (o.rot) { c.fillStyle = '#b3261e'; c.font = `bold ${Math.round(h * .74)}px "Helvetica Neue", Arial, sans-serif`; c.textAlign = 'center'; c.fillText('A', 44, h / 2 + 3); }
    c.restore();
  }
  let pikto = false;
  function piktoSlot(i) { if (!pikto) { pikto = true; jobs.push(zeichnePiktos); } return uvr(i * 256, PIKTO_Y, 256, 256); }
  function kreideSlot(i) { if (!kreide[i]) { kreide[i] = 1; const x = i * KREIDE_B; jobs.push(c => zeichneKreide(c, x, KREIDE_Y, KREIDE_B, 256, KREIDE[i])); } return uvr(i * KREIDE_B, KREIDE_Y, KREIDE_B, 256); }
  const kreide = [];
  function zeichneKreide(c, x, y, w, h, L) {
    c.save(); c.translate(x, y); c.fillStyle = '#5a4128'; c.fillRect(0, 0, w, h); c.fillStyle = '#23292a'; c.fillRect(14, 14, w - 28, h - 28);
    const g = c.createLinearGradient(0, 0, w, h); g.addColorStop(0, 'rgba(255,255,255,.07)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(14, 14, w - 28, h - 28);
    c.fillStyle = '#ece8dc'; c.textAlign = 'center'; c.textBaseline = 'middle';
    L.forEach((t, i) => { c.font = (i ? '' : 'bold ') + `${i ? 30 : 38}px "Segoe Print", "Comic Sans MS", cursive`; c.fillText(t, w / 2, 62 + i * 58, w - 50); });
    c.strokeStyle = 'rgba(236,232,220,.7)'; c.lineWidth = 3; c.beginPath(); c.moveTo(50, 232); c.lineTo(w - 50, 232); c.stroke(); c.restore();
  }
  function zeichnePiktos(c) {
    const farben = ['#7a4a2a', '#24324a', '#e9e4d6', '#2f4a3a', '#6b3a2a', '#2a3f55', '#3a5a3a', '#cfd2d2'];
    for (let i = 0; i < 8; i++) { c.save(); c.translate(i * 256, PIKTO_Y); c.fillStyle = farben[i]; c.fillRect(0, 0, 256, 256); c.strokeStyle = 'rgba(232,216,168,.8)'; c.lineWidth = 6; c.strokeRect(12, 12, 232, 232);
      c.strokeStyle = i === 2 ? '#b3261e' : (i === 7 ? '#44484c' : '#efe3bf'); c.fillStyle = c.strokeStyle; c.lineWidth = 16; c.lineCap = 'round'; c.beginPath();
      if (i === 0) { c.moveTo(70, 190); c.bezierCurveTo(20, 150, 40, 70, 90, 80); c.bezierCurveTo(120, 85, 128, 130, 128, 130); c.bezierCurveTo(128, 130, 136, 85, 166, 80); c.bezierCurveTo(216, 70, 236, 150, 186, 190); c.moveTo(70, 190); c.bezierCurveTo(110, 150, 150, 150, 186, 190); c.stroke(); }
      else if (i === 1) { c.arc(88, 130, 40, 0, 6.3); c.moveTo(208, 130); c.arc(168, 130, 40, 0, 6.3); c.moveTo(128, 124); c.lineTo(128, 128); c.stroke(); c.beginPath(); c.moveTo(118, 120); c.quadraticCurveTo(128, 108, 138, 120); c.stroke(); }
      else if (i === 2) { c.font = 'bold 190px "Helvetica Neue", Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('A', 128, 132); }
      else if (i === 3) { c.arc(88, 190, 22, 0, 6.3); c.moveTo(190, 190); c.arc(168, 190, 22, 0, 6.3); c.moveTo(100, 170); c.lineTo(170, 60); c.moveTo(156, 170); c.lineTo(86, 60); c.stroke(); }
      else if (i === 4) { c.moveTo(70, 100); c.lineTo(80, 180); c.lineTo(150, 180); c.lineTo(160, 100); c.closePath(); c.moveTo(160, 120); c.arc(172, 128, 22, -1.5, 1.5); c.moveTo(50, 200); c.lineTo(190, 200); c.moveTo(100, 80); c.quadraticCurveTo(90, 60, 104, 44); c.moveTo(132, 80); c.quadraticCurveTo(122, 60, 136, 44); c.stroke(); }
      else if (i === 5) { c.moveTo(128, 80); c.lineTo(128, 190); c.moveTo(128, 80); c.quadraticCurveTo(80, 60, 44, 80); c.lineTo(44, 190); c.quadraticCurveTo(80, 170, 128, 190); c.quadraticCurveTo(176, 170, 212, 190); c.lineTo(212, 80); c.quadraticCurveTo(176, 60, 128, 80); c.stroke(); }
      else if (i === 6) { for (let k = 0; k < 6; k++) { c.moveTo(128 + Math.cos(k * 1.047) * 56, 110 + Math.sin(k * 1.047) * 56); c.arc(128 + Math.cos(k * 1.047) * 44, 110 + Math.sin(k * 1.047) * 44, 20, 0, 6.3); } c.moveTo(128, 150); c.lineTo(128, 215); c.stroke(); }
      else { c.fillStyle = '#6a6e72'; c.lineWidth = 3; for (let k = 0; k < 6; k++) { const bx = 70 + (k % 2) * 76, by = 40 + Math.floor(k / 2) * 66; c.beginPath(); c.arc(bx, by + 14, 14, 0, 6.3); c.fillStyle = '#2a2d30'; c.fill(); c.fillStyle = '#e8e8e4'; c.fillRect(bx + 22, by + 2, 34, 6); } }
      c.restore(); }
  }

  // ---- Bausteine
  const ctx = { uhr: false };
  const UL = [[0, 0], [.5, 0], [.5, 1], [0, 1]], UK = [[.5, 0], [1, 0], [1, 1], [.5, 1]];
  /** Wandlampe: Arm und Schirm aus Metall, nachts ein kleiner Leuchtpunkt und ein schwacher, weicher Kegel nach unten auf der Wand */
  function lampe(f, s, y, mc, o = .26) {
    kasten(sMet, f, s - .012, s + .012, y + .03, y + .06, o, o + .13, mc, 'ft');
    kasten(sMet, f, s - .055, s + .055, y - .1, y + .1, o + .13, o + .24, mc, 'ftblr');
    quad(sLicht, f, [[s - .09, y - .2, o + .19], [s + .09, y - .2, o + .19], [s + .09, y - .02, o + .19], [s - .09, y - .02, o + .19]], [0, 0, 1], UL, [.6, .45, .26]);
    quad(sLicht, f, [[s - .6, y - 1.45, o + .02], [s + .6, y - 1.45, o + .02], [s + .6, y - .1, o + .02], [s - .6, y - .1, o + .02]], [0, 0, 1], UK, [.3, .22, .12]);
  }
  /** Boden vor dem Laden warm beleuchtet (nachts), folgt dem Gelände */
  function schein(f, a, b, o0, o1, k) {
    for (let s = a; s < b - .01; s += 2.4) { const e = Math.min(b, s + 2.4), c = (p, q) => [p, gr(f, p, q) + .07, q];
      quad(sLicht, f, [c(s - .3, o0), c(e + .3, o0), c(e + .3, o1), c(s - .3, o1)], [0, 1, 0], UL, [1 * k, .72 * k, .42 * k]); }
  }
  /** Pflanzkübel mit Pflanze (kleine Klumpen), auf dem Boden bei (s, o) */
  const ico = (d) => { const g = new T.IcosahedronGeometry(1, d), p = g.attributes.position.array, o = []; for (let i = 0; i < p.length; i += 9) o.push([[p[i], p[i + 1], p[i + 2]], [p[i + 3], p[i + 4], p[i + 5]], [p[i + 6], p[i + 7], p[i + 8]]]); g.dispose(); return o; };
  const ICO0 = ico(0), ICO1 = ico(1);
  function kuebel(f, s, o, r, art) {
    const [x, z] = wp(f, s, o); if (gesperrt(x, z, .3)) return false;
    const g = X.surfAt(x, z), body = tone(lin(pick(r, [0xa5603f, 0x7d8588, 0x3d4043, 0xb07650])), r, .06), R0 = .21, R1 = .28, H = .46, n = 8, ring = (rad, y, i) => [x + Math.cos(i / n * 6.2832) * rad, y, z + Math.sin(i / n * 6.2832) * rad];
    for (let i = 0; i < n; i++) { const a = ring(R0, g, i), b = ring(R0, g, i + 1), c = ring(R1, g + H, i + 1), d = ring(R1, g + H, i), nm = [Math.cos((i + .5) / n * 6.2832), .15, Math.sin((i + .5) / n * 6.2832)], uv = [[0, 0], [1, 0], [1, 1], [0, 1]];
      quad(sPutz, null, [a, b, c, d], nm, uv, dunkler(body, i % 2 ? 1 : .94)); tri(sPutz, null, [x, g + H - .04, z], ring(R1 - .03, g + H - .04, i + 1), ring(R1 - .03, g + H - .04, i), [0, 1, 0], [0, 0], [1, 0], [1, 1], [.16, .12, .09]); }
    const gruen = [0x3c5a2e, 0x4a6a35, 0x2f4b2a, 0x587a3d, 0x466b3a].map(lin), bluete = [0xd8a0b0, 0xe8d8a0, 0xe8e4dc, 0xb08ac0].map(lin);
    const klumpen = [[0, g + H + .3, 0, .3, 1], [.13, g + H + .22, .1, .17, 0], [-.12, g + H + .24, -.09, .17, 0]];
    for (const [dx, dy, dz, rad, fein] of klumpen) for (const T3 of fein ? ICO1 : ICO0) {
      const col = r() < .07 && art ? pick(r, bluete) : tone(pick(r, gruen), r, .1), P = T3.map(v => { const j = 1 + .2 * (Math.sin(v[0] * 12.9 + v[1] * 7.7 + v[2] * 3.1) * .5), l = Math.hypot(...v); return [x + dx + v[0] / l * rad * j, dy + v[1] / l * rad * .85 * j, z + dz + v[2] / l * rad * j]; }), Nn = T3.map(v => { const l = Math.hypot(...v); return [v[0] / l, v[1] / l, v[2] / l]; });
      for (let q = 0; q < 3; q++) { sPfl.P.push(...P[q]); sPfl.N.push(...Nn[q]); sPfl.U.push(0, 0); sPfl.C.push(col[0], col[1], col[2]); } }
    const e = .3; K.sperre([[x - e, z, x, z - e, 1], [x, z - e, x + e, z, 1], [x + e, z, x, z + e, 1], [x, z + e, x - e, z, 1]]);
    return true;
  }
  /** Aufsteller (A-Tafel mit Kreide) */
  function aufsteller(f, s, o, tafel, r) {
    const [x, z] = wp(f, s, o); if (gesperrt(x, z, .5)) return;
    const g = gr(f, s, o), w = .52, h = .88, hi = tone(lin(0x6b4a2c), r, .1), uv = kreideSlot(tafel);
    quad(sSchild, f, [[s - w / 2, g, o + .22], [s + w / 2, g, o + .22], [s + w / 2, g + h, o], [s - w / 2, g + h, o]], [0, .23, .97], [[uv[0], uv[1]], [uv[2], uv[1]], [uv[2], uv[3]], [uv[0], uv[3]]]);
    quad(sHolz, f, [[s - w / 2, g, o - .22], [s + w / 2, g, o - .22], [s + w / 2, g + h, o], [s - w / 2, g + h, o]], [0, .23, -.97], [[0, 0], [1, 0], [1, 1], [0, 1]], hi);
    for (const [sx0, nx0] of [[s - w / 2, -1], [s + w / 2, 1]]) quad(sHolz, f, [[sx0, g, o + .22], [sx0, g, o - .22], [sx0, g + h, o], [sx0, g + h, o]], [nx0, 0, 0], [[0, 0], [1, 0], [1, 1], [1, 1]], dunkler(hi, .8));
    const [x0, z0] = wp(f, s - w / 2, o), [x1, z1] = wp(f, s + w / 2, o); K.sperre([[x0, z0, x1, z1, .9]]);
  }
  /** Markise, gestreift oder uni, Ausladung 1,3 m; liefert die Montagehöhe über B, 0 wenn die Durchgangshöhe 2,3 m nicht erreicht wird */
  function markise(f, x0, x1, r) {
    const B = f.base, aus = 1.3, fall = .25, vol = .12, o0 = .27;
    let gm = -1e9; for (const s of [x0, (x0 + x1) / 2, x1]) for (const o of [.3, o0 + aus]) gm = Math.max(gm, gr(f, s, o));
    const mont = Math.max(2.3, gm - B + 2.3 + fall + vol + .03); if (mont > 2.72) return 0;
    const cs = pick(r, MARKISEN), cA = lin(cs[0]), cB = cs[1] ? lin(cs[1]) : cA, n = Math.max(2, Math.ceil((x1 - x0) / .2)), w = (x1 - x0) / n, ym = B + mont, hyp = Math.hypot(aus, fall), mc = lin(pick(r, METALL));
    for (let i = 0; i < n; i++) { const a = x0 + i * w, b = a + w, c = tone(i % 2 ? cB : cA, r, .03), yv = ym - fall, ov = o0 + aus;
      quad(sStoff, f, [[a, ym, o0], [b, ym, o0], [b, yv, ov], [a, yv, ov]], [0, aus / hyp, fall / hyp], [[a, 0], [b, 0], [b, 1], [a, 1]], c);
      quad(sStoff, f, [[a, yv, ov], [b, yv, ov], [b, yv - vol + .035, ov + .03], [a, yv - vol + .035, ov + .03]], [0, 0, 1], [[a, 0], [b, 0], [b, 1], [a, 1]], c);
      quad(sStoff, f, [[a, yv - vol + .035, ov + .03], [b, yv - vol + .035, ov + .03], [b, yv - vol, ov + .035], [a, yv - vol, ov + .035]], [0, 0, 1], [[a, 0], [b, 0], [b, 1], [a, 1]], dunkler(c, .78)); }
    kasten(sMet, f, x0 - .03, x1 + .03, ym, ym + .09, o0 - .01, o0 + .09, mc, 'ftblr');
    for (const s of [x0 + .25, x1 - .25]) quad(sMet, f, [[s - .016, ym - .01, o0 + .05], [s + .016, ym - .01, o0 + .05], [s + .016, ym - fall - .025, o0 + aus - .05], [s - .016, ym - fall - .025, o0 + aus - .05]], [0, -aus / hyp, -fall / hyp], [[0, 0], [1, 0], [1, 1], [0, 1]], mc);
    return mont;
  }
  /** Nasenschild an einem Pfeiler: Ausleger, zwei Kettchen, doppelseitige Tafel */
  function nasenschild(f, s, p, mc, o) {
    const B = f.base, y0 = B + 2.38, y1 = B + 2.9, oc = .72, uv = piktoSlot(p);
    kasten(sMet, f, s - .015, s + .015, B + 2.96, B + 3.0, .26, 1.0, mc, 'ft');
    for (const so of [.5, .92]) kasten(sMet, f, s - .006, s + .006, y1, B + 2.96, so, so + .012, mc, 'flr');
    kasten(sHolz, f, s - .02, s + .02, y0, y1, oc - .27, oc + .27, tone(lin(0x3a2c22), o, .1), 'ftb');
    for (const [ss, nn] of [[s - .0215, -1], [s + .0215, 1]]) quad(sSchild, f, [[ss, y0, oc + .27 * nn], [ss, y0, oc - .27 * nn], [ss, y1, oc - .27 * nn], [ss, y1, oc + .27 * nn]], [nn, 0, 0], [[uv[0], uv[1]], [uv[2], uv[1]], [uv[2], uv[3]], [uv[0], uv[3]]]);
  }
  /** Sockel aus Naturstein in Stücken, unten dunkler (Spritzwasser), oben mit Abdeckleiste */
  function sockel(f, a, b, st, r) {
    const B = f.base;
    for (let s = a; s < b - .005; s += 1.6) { const e = Math.min(b, s + 1.6), g0 = Math.min(gr(f, s, .3), gr(f, e, .3), gr(f, (s + e) / 2, .3)) - .15, ym = Math.min(B + .5, g0 + .38), c = tone(st, r, .06);
      const fl = 'ft' + (s === a ? 'l' : '') + (e >= b - .005 ? 'r' : '');
      kasten(sStein, f, s, e, g0, ym, .1, .25, dunkler(c, .74), fl);
      if (ym < B + .5) kasten(sStein, f, s, e, ym, B + .5, .1, .25, c, fl);
      kasten(sStein, f, s, e, B + .5, B + .56, .1, .29, tone(st, r, .04).map(v => v * 1.08), fl); }
  }
  /** Stufen vom Boden bis zum Türboden B, n nach Höhenunterschied */
  function stufen(f, a, b, st, r, minN) {
    const B = f.base, g = gr(f, (a + b) / 2, .6), n = Math.max(minN, Math.min(3, Math.round((B - g) / .17))), rise = Math.max(B - g, .05 * n);
    for (let i = 1; i <= n; i++) { const tt = B - rise * (n - i) / n; kasten(sStein, f, a - .08 * (n - i), b + .08 * (n - i), Math.min(g, tt - .05) - .1, tt, .1, .26 + .3 * (n - i + 1), tone(st, r, .04), 'ftlr'); }
    if (B - g > .3) { const [x0, z0] = wp(f, a - .08 * (n - 1), .26 + .3 * n), [x1, z1] = wp(f, b + .08 * (n - 1), .26 + .3 * n); K.sperre([[x0, z0, x1, z1, B - g]]); }
  }
  /** Putzwand zwischen s0 und s1 bis y1, unten mit Abnutzung (Spritzwasser) */
  function putzwand(f, s0, s1, y0, y1, pc, r) {
    const B = f.base, ym = Math.min(y1, B + 1.0), fl = y1 >= B + 3.27 ? 'flr' : 'ftlr';
    if (y0 < ym - .05) { kasten(sPutz, f, s0, s1, y0, ym, .1, .2, dunkler(pc, .88), ym >= y1 ? fl : 'ftlr'); if (y1 > ym) kasten(sPutz, f, s0, s1, ym, y1, .1, .2, tone(pc, r, .02), fl); }
    else kasten(sPutz, f, s0, s1, y0, y1, .1, .2, tone(pc, r, .02), fl);
  }
  /** Haustür im Altbaustil: Gewände mit Laibung, zweiflügelig mit Kassetten, Glasfeldern mit Sprossen oder massiv, Messinggriffe, Oberlicht mit Sprossen und warmem Licht, Stufen, Klingelbrett, Lampe; sc = Mitte */
  function haustuer(f, sc, st, r, pc) {
    const B = f.base, dw = 1.3, a = sc - dw / 2, b = sc + dw / 2, jb = .24, dc = tone(lin(pick(r, TUEREN)), r, .04), rahm = dunkler(dc, .8), kass = dunkler(dc, 1.08), tief = dunkler(dc, .86);
    const stc = tone(st, r, .04), mc = lin(pick(r, METALL)), ms = lin(MESSING), glasTuer = r() < .6, sd = r(), O = .135;
    // Gewände: Pfosten, Sturz mit Schlussstein; die Innenseiten der Pfosten bilden die Laibung
    kasten(sStein, f, a - jb, a, B, B + 2.9, .1, .27, stc, 'ftlr'); kasten(sStein, f, b, b + jb, B, B + 2.9, .1, .27, stc, 'ftlr');
    kasten(sStein, f, a - jb, b + jb, B + 2.9, B + 3.2, .1, .3, dunkler(stc, 1.05), 'ftblr'); kasten(sStein, f, sc - .14, sc + .14, B + 2.84, B + 3.14, .1, .33, dunkler(stc, 1.1), 'ftblr');
    // zwei Flügel: Rahmen, untere Kassette, obere Glasfelder mit Sprossen oder zwei Kassetten
    for (const [s0, s1] of [[a, sc], [sc, b]]) {
      const cx = (s0 + s1) / 2, i0 = s0 + .1, i1 = s1 - .1;
      kasten(sHolz, f, s0, s1, B, B + 2.3, .1, O, rahm, 'f');
      kasten(sMet, f, s0 + .06, s1 - .06, B + .03, B + .25, O, O + .008, ms, 'f');
      kasten(sHolz, f, i0, i1, B + .3, B + 1.0, O, O + .025, kass, 'ftblr'); kasten(sHolz, f, i0 + .07, i1 - .07, B + .37, B + .93, O + .025, O + .032, tief, 'f');
      if (glasTuer) {
        glas(f, i0, i1, B + 1.16, B + 2.2, O + .004, { s0, s1, g: 13, sd: sd + s0 * .01, dim: 0 });
        for (const [x0, x1, y0, y1] of [[i0, i0 + .04, B + 1.16, B + 2.2], [i1 - .04, i1, B + 1.16, B + 2.2], [i0, i1, B + 1.16, B + 1.2], [i0, i1, B + 2.16, B + 2.2]]) kasten(sHolz, f, x0, x1, y0, y1, O, O + .028, kass, 'ftblr');
        kasten(sHolz, f, cx - .012, cx + .012, B + 1.16, B + 2.2, O + .004, O + .022, kass, 'f');
        for (const hy of [B + 1.51, B + 1.86]) kasten(sHolz, f, i0, i1, hy - .012, hy + .012, O + .004, O + .022, kass, 'f');
      } else {
        kasten(sHolz, f, i0, i1, B + 1.16, B + 1.62, O, O + .025, kass, 'ftblr'); kasten(sHolz, f, i0 + .07, i1 - .07, B + 1.23, B + 1.55, O + .025, O + .032, tief, 'f');
        kasten(sHolz, f, i0, i1, B + 1.72, B + 2.2, O, O + .025, kass, 'ftblr'); kasten(sHolz, f, i0 + .07, i1 - .07, B + 1.79, B + 2.13, O + .025, O + .032, tief, 'f');
      }
    }
    kasten(sHolz, f, sc - .016, sc + .016, B, B + 2.3, O, O + .035, rahm, 'ftblr');
    // Messing: lange Griffe an der Mitte, Rosetten, Schlüsselschild
    for (const hx of [sc - .1, sc + .1]) { kasten(sMet, f, hx - .014, hx + .014, B + .92, B + 1.5, O + .06, O + .095, ms, 'ftblr'); for (const hy of [B + .92, B + 1.5]) kasten(sMet, f, hx - .014, hx + .014, hy - .02, hy + .02, O + .035, O + .06, ms, 'ftblr'); }
    kasten(sMet, f, sc + .13, sc + .17, B + .98, B + 1.1, O + .01, O + .02, ms, 'f');
    // Oberlicht mit Sprossen, warmes Licht dahinter
    glas(f, a, b, B + 2.34, B + 2.9, .12, { s0: a, s1: b, g: 14, sd, dim: 0 });
    kasten(sHolz, f, a, b, B + 2.3, B + 2.36, .1, O + .02, rahm, 'ftb'); kasten(sHolz, f, a, b, B + 2.86, B + 2.9, .1, O + .02, rahm, 'fb');
    for (let i = 0; i <= 6; i++) { const s = a + dw * i / 6, h = i === 0 || i === 6 ? .02 : .012; kasten(sHolz, f, s - h, s + h, B + 2.36, B + 2.88, .12, O + .018, rahm, 'flr'); }
    kasten(sHolz, f, a, b, B + 2.61, B + 2.63, .12, O + .016, rahm, 'f');
    stufen(f, a - jb, b + jb, stc, r, 2);
    const kx = b + jb / 2, ku = piktoSlot(7);
    kasten(sMet, f, kx - .08, kx + .08, B + 1.05, B + 1.5, .27, .285, mc, 'f');
    quad(sSchild, f, [[kx - .07, B + 1.07, .289], [kx + .07, B + 1.07, .289], [kx + .07, B + 1.48, .289], [kx - .07, B + 1.48, .289]], [0, 0, 1], [[ku[0], ku[1]], [ku[2], ku[1]], [ku[2], ku[3]], [ku[0], ku[3]]]);
    lampe(f, a - jb - .13, B + 2.05, mc);
  }
  /** Fenster in einer Putzfläche (Wohnung oder Büro): Rahmen, Kreuz, Sohlbank, Sturz */
  function wohnfenster(f, wc, ww, st, r) {
    const B = f.base, y0 = B + .95, y1 = B + 2.35, a = wc - ww / 2, b = wc + ww / 2, rc = tone(lin(pick(r, [0xd9d2bf, 0xe4dccb, 0x2f2a26, 0x24402f])), r, .03);
    glas(f, a, b, y0, y1, .16, { s0: a, s1: b, g: 13, sd: r(), dim: 0 });
    kasten(sHolz, f, a, b, y0, y0 + .06, .16, .21, rc, 'ft'); kasten(sHolz, f, a, b, y1 - .06, y1, .16, .21, rc, 'fb'); kasten(sHolz, f, a, a + .06, y0 + .06, y1 - .06, .16, .21, rc, 'fr'); kasten(sHolz, f, b - .06, b, y0 + .06, y1 - .06, .16, .21, rc, 'fl');
    kasten(sHolz, f, wc - .025, wc + .025, y0 + .06, y1 - .06, .16, .2, rc, 'f'); kasten(sHolz, f, a + .06, b - .06, y0 + .62, y0 + .67, .16, .2, rc, 'f');
    kasten(sStein, f, a - .08, b + .08, y0 - .08, y0, .1, .3, tone(st, r, .04), 'ftblr'); kasten(sStein, f, a - .1, b + .1, y1, y1 + .12, .1, .24, tone(st, r, .04), 'ftblr');
  }
  /** Putz- oder Natursteinfläche einer Front (kurze Fronten, Wohnhäuser), optional mit Haustür und Fenstern */
  function putzeinheit(f, u, r, pc, st, stein, sock) {
    const B = f.base, w = u.s1 - u.s0, frei = [];
    if (u.tuer && w >= 2.3) { const sc = w < 3.6 ? (u.s0 + u.s1) / 2 : (r() < .5 ? u.s0 + 1.35 : u.s1 - 1.35); haustuer(f, sc, st, r, pc); frei.push([u.s0, sc - .89], [sc + .89, u.s1]); }
    else frei.push([u.s0, u.s1]);
    for (const [x0, x1] of frei) { if (x1 - x0 < .02) continue;
      sockel(f, x0, x1, sock, r);
      const fen = x1 - x0 >= 2.2 && !stein && r() < .85;
      if (stein) kasten(sStein, f, x0, x1, B + .56, B + 3.28, .1, .2, tone(st, r, .03), 'flr');
      if (fen) { const wc = (x0 + x1) / 2, ww = Math.min(1.25, x1 - x0 - .9), a1 = wc - ww / 2 - .1, b1 = wc + ww / 2 + .1;
        putzwand(f, x0, a1, B + .56, B + 3.28, pc, r); putzwand(f, b1, x1, B + .56, B + 3.28, pc, r); putzwand(f, a1, b1, B + .56, B + .87, pc, r); putzwand(f, a1, b1, B + 2.47, B + 3.28, pc, r); putzwand(f, a1, wc - ww / 2, B + .87, B + 2.47, pc, r); putzwand(f, wc + ww / 2, b1, B + .87, B + 2.47, pc, r); wohnfenster(f, wc, ww, st, r); }
      else if (!stein) putzwand(f, x0, x1, B + .56, B + 3.28, pc, r); }
    kasten(sStein, f, u.s0, u.s1, B + 3.2, B + 3.28, .1, .3, tone(st, r, .03), 'ftblr'); 
  }
  /** Ladenfront einer Einheit u = { s0, s1, art, i, erst, letzt, dim } */
  function laden(f, u, r, fc) {
    const B = f.base, A = ARTEN[u.art], W = u.s1 - u.s0, pl = u.erst ? .3 : .17, pr = u.letzt ? .3 : .17, x0 = u.s0 + pl, x1 = u.s1 - pr, Wi = x1 - x0;
    const metall = r() < .55, mc = lin(pick(r, METALL)), rc = metall ? mc : tone(lin(pick(r, RAHMEN_HOLZ)), r, .03), SR = metall ? sMet : sHolz, st = fc.st, stein = tone(st, r, .04);
    const links = r() < .5, dw = Wi >= 4.4 ? 1.25 : 1.05, d0 = links ? x0 : x1 - dw, d1 = links ? x0 + dw : x1, w0 = links ? d1 : x0, w1 = links ? x1 : d0;
    const gu = { s0: u.s0, s1: u.s1, g: A.g, sd: r(), dim: u.dim ? 1 : 0 };
    // Sockel mit Lücke an der Tür, Pfeiler, Schwelle
    if (d0 - u.s0 > .01) sockel(f, u.s0, d0, fc.sock, r); if (u.s1 - d1 > .01) sockel(f, d1, u.s1, fc.sock, r);
    kasten(sStein, f, u.s0, x0, B + .56, B + 2.28, .1, .27, tone(st, r, .05), 'flr'); kasten(sStein, f, x1, u.s1, B + .56, B + 2.28, .1, .27, tone(st, r, .05), 'flr');
    kasten(sStein, f, u.s0 - .005, x0 + .03, B + 2.12, B + 2.28, .1, .3, stein.map(v => v * 1.06), 'ftblr'); kasten(sStein, f, x1 - .03, u.s1 + .005, B + 2.12, B + 2.28, .1, .3, stein.map(v => v * 1.06), 'ftblr');
    // Schaufenster: Glas, Rahmen, Pfosten, Kämpfer
    const np = Math.max(1, Math.round((w1 - w0) / 1.55));
    glas(f, w0, w1, B + .58, B + 2.2, .2, gu);
    kasten(SR, f, w0, w1, B + .56, B + .64, .2, .245, rc, 'ft'); kasten(SR, f, x0, x1, B + 2.2, B + 2.28, .2, .245, rc, 'fb');
    for (let i = 0; i <= np; i++) { const s = w0 + (w1 - w0) * i / np, h = i === 0 || i === np ? .03 : .027; kasten(SR, f, s - h, s + h, B + .64, B + 2.2, .2, .24, rc, 'flr'); }
    if (r() < .5) { const sh = B + 1.65; kasten(SR, f, w0, w1, sh, sh + .035, .2, .225, rc, 'ftb'); }
    // Tür: Zarge, Glasfeld, Kickplatte, Griff, zurückgesetzt
    glas(f, d0 + .07, d1 - .07, B + .3, B + 2.2, .11, gu);
    kasten(SR, f, d0, d0 + .07, B, B + 2.2, .1, .235, rc, 'flr'); kasten(SR, f, d1 - .07, d1, B, B + 2.2, .1, .235, rc, 'flr');
    kasten(SR, f, d0 + .07, d1 - .07, B + 1.98, B + 2.06, .1, .15, rc, 'ftb'); kasten(sMet, f, d0 + .07, d1 - .07, B, B + .3, .1, .15, lin(MESSING).map(v => v * .8), 'ftlr');
    const hx = links ? d1 - .17 : d0 + .17; kasten(sMet, f, hx - .012, hx + .012, B + .95, B + 1.5, .12, .18, lin(MESSING), 'ftlr');
    kasten(sStein, f, d0 + .07, d1 - .07, B - .02, B + .02, .1, .27, stein, 'ft'); stufen(f, d0, d1, st, r, 1);
    // Schildgrund zuerst wählen (Holz, Emaille, Einzelbuchstaben, dunkles Glas): das Band bekommt dieselbe Farbe, das Schild füllt es fast aus
    const txt = A.t[Math.floor(r() * A.t.length) % A.t.length], text = u.art === 'cafe' && !ctx.uhr ? (ctx.uhr = true, 'Café am Uhrtürmchen') : txt;
    const fo = Math.floor(r() * SCHRIFTEN.length), stil = pick(r, [0, 0, 1, 1, 2, 3]);
    let pal = 0, bandMat = sHolz, bc;
    if (stil === 0) { pal = Math.floor(r() * PAL_HOLZ.length); bc = lin(hexZ(PAL_HOLZ[pal][0])); }
    else if (stil === 1) { pal = Math.floor(r() * PAL_EMAILLE.length); bc = lin(hexZ(PAL_EMAILLE[pal][0])); bandMat = sPutz; }
    else if (stil === 3) { pal = Math.floor(r() * PAL_GLAS.length); bc = lin(hexZ(PAL_GLAS[pal][0])); }
    else { bc = pick(r, fc.band); const dunkel = .2126 * bc[0] + .7152 * bc[1] + .0722 * bc[2] < .12; pal = dunkel ? pick(r, [0, 1, 3]) : pick(r, [2, 4, 5]); if (!dunkel) bandMat = sPutz; }
    bc = tone(bc, r, .03);
    kasten(sStein, f, u.s0, u.s1, B + 2.28, B + 2.34, .1, .285, tone(st, r, .04), 'ftblr');
    kasten(bandMat, f, u.s0, u.s1, B + 2.34, B + 3.2, .1, .26, bc, 'ftlr');
    kasten(sStein, f, u.s0, u.s1, B + 3.2, B + 3.28, .1, .31, tone(st, r, .04), 'ftblr');
    // Markise zuerst (bestimmt die Schildhöhe), dann Schild
    const mont = r() < A.m && Wi >= 3 ? markise(f, x0 + .05, x1 - .05, r) : 0;
    const sh0 = SIGN_H / SIGN_M, yb = Math.max(B + 2.4, mont ? B + mont + .12 : 0), ks = (B + 3.19 - yb) / sh0, roh = Math.min(BREITEN[BREITEN.length - 1], Math.floor(Wi * .96 * pxM / ks));
    const need = wText(stil === 1 ? text.toUpperCase() : text, SCHRIFTEN[fo], Math.round(SIGN_H * .74)) + (A.rot ? 110 : 64), bucket = Math.max(BREITEN[0], BREITEN.find(b => b >= need && b <= roh) || Math.min(roh, BREITEN[BREITEN.length - 1]));
    const bk = BREITEN.filter(b => b <= bucket).pop() || BREITEN[0], sg = schild(text, stil, fo, pal, bk, !!A.rot), sw = sg.m, sw2 = sw * ks, sc1 = u.s0 + W / 2 - sw2 / 2;
    quad(sSchild, f, [[sc1, yb, .265], [sc1 + sw2, yb, .265], [sc1 + sw2, B + 3.19, .265], [sc1, B + 3.19, .265]], [0, 0, 1], [[sg.uv[0], sg.uv[1]], [sg.uv[2], sg.uv[1]], [sg.uv[2], sg.uv[3]], [sg.uv[0], sg.uv[3]]]);
    // Markise, Lampe, Nasenschild, Aufsteller, Kübel, Schein
    if (r() < .55) lampe(f, links ? u.s0 + pl * .5 : u.s1 - pr * .5, B + 2.0, mc);
    if (A.p >= 0 && r() < .55) nasenschild(f, u.s1 - pr * .5, A.p, mc, r);
    const tz = links ? d1 + .45 : d0 - .45, az = links ? d1 + 1.55 : d0 - 1.55;
    if (r() < .55 && tz > x0 + .2 && tz < x1 - .2) kuebel(f, tz, .66, r, 1);
    if (A.a >= 0 && r() < .6 && az > x0 + .3 && az < x1 - .3) aufsteller(f, az, .62, A.a, r);
    schein(f, w0, w1, .3, 2.0, u.dim ? .32 : .5);
  }

  // ---- Planung je Front
  function planen(f, r) {
    const L = f.l, ks = f.laeden.filter(l => !OHNE_LADEN.has(l.k)).sort((a, b) => a.s - b.s), nur = f.laeden.length > 0 && ks.length === 0;
    if (L < 5) return [{ typ: 'putz', s0: 0, s1: L, tuer: L >= 2.7 && r() < .65 }];
    if (nur) return [{ typ: 'putz', s0: 0, s1: L, tuer: true }];
    const tuer = L >= 8.5 && r() < .5, rest = L - (tuer ? 2.4 : 0);
    let n = ks.length ? Math.min(ks.length, Math.floor(rest / 3.6)) : Math.round(rest / 7.5); n = Math.max(1, Math.ceil(rest / 9), n);
    n = Math.min(n, Math.max(1, Math.floor(rest / 3.4)));
    const lage = tuer ? (n >= 2 && r() < .4 ? 1 : (r() < .5 ? 0 : n)) : -1, bw = rest / n, benutzt = new Set(), /** @type {any[]} */ out = [];
    let s = 0;
    for (let i = 0; i < n; i++) {
      if (i === lage) { out.push({ typ: 'putz', s0: s, s1: s + 2.4, tuer: true }); s += 2.4; }
      const mitte = s + bw / 2; let best = null; for (const e of ks) if (!best || Math.abs(e.s - mitte) < Math.abs(best.s - mitte)) best = e;
      let key = best && !benutzt.has(best) ? (ALIAS[best.k] || best.k) : null; if (best) benutzt.add(best); if (!key || !ARTEN[key]) key = null;
      for (let t = 0; !key && t < 8; t++) { const k2 = pick(r, ZUFALL_ARTEN); if (!out.some(o => o.art === k2)) key = k2; } if (!key) key = pick(r, ZUFALL_ARTEN);
      out.push({ typ: 'laden', s0: s, s1: s + bw, art: key, dim: r() < .5 }); s += bw;
    }
    if (lage === n) { out.push({ typ: 'putz', s0: s, s1: s + 2.4, tuer: true }); }
    const ls = out.filter(o => o.typ === 'laden'); ls.forEach((o, i) => { o.erst = o === out[0]; o.letzt = o === out[out.length - 1]; o.i = i; });
    return out;
  }
  for (const f of K.fronten) {
    const r = K.zufall(f.seed * 7 + 3), art = STEINE[Math.floor(K.zufall(f.seed * 13 + 5)() * STEINE.length) % STEINE.length], fc = { st: lin(art.c), sock: lin(art.sock), band: art.band.map(lin) }, pc = lin(pick(r, art.putz)), stein = r() < .3;
    for (const u of planen(f, r)) { if (u.typ === 'laden') laden(f, u, r, fc); else putzeinheit(f, u, r, pc, fc.st, stein && f.l < 5, fc.sock); }
  }

  // ---- Atlas bauen, Puffer in Meshes umsetzen
  const atlas = X.canvasTex(AT, AT, c => { for (const j of jobs) j(c); });
  atlas.colorSpace = T.SRGBColorSpace; atlas.anisotropy = 8; atlas.wrapS = atlas.wrapT = T.ClampToEdgeWrapping;
  mSchild.map = atlas; mSchild.emissiveMap = atlas;
  for (const S of sacke) {
    if (!S.P.length) continue;
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(S.P), 3)); g.setAttribute('normal', new T.BufferAttribute(new Float32Array(S.N), 3)); g.setAttribute('uv', new T.BufferAttribute(new Float32Array(S.U), 2));
    if (S.farbe) g.setAttribute('color', new T.BufferAttribute(new Float32Array(S.C), 3));
    if (S.glas) { g.setAttribute('aF', new T.BufferAttribute(new Float32Array(S.F), 4)); g.setAttribute('aG', new T.BufferAttribute(new Float32Array(S.G), 4)); }
    const m = new T.Mesh(g, S.mat); m.castShadow = S.sch; m.receiveShadow = !S.mat.transparent; group.add(m);
  }

  let nacht = 0, nass = 0, spaet = 0, erst = true;
  function update(dt, st) {
    const k = erst ? 1 : Math.min(1, dt * .9), ziel = st.nacht ? 1 : 0, sp = st.nacht && (st.stunde >= 22 || st.stunde < 5) ? 1 : 0;
    erst = false; nacht += (ziel - nacht) * k; nass += ((st.nass || 0) - nass) * k; spaet += (sp - spaet) * k;
    U.uNacht.value = nacht; U.uTag.value = 1 - nacht; U.uSpaet.value = spaet; U.uNass.value = nass;
    mLicht.opacity = .8 * nacht; mLicht.visible = nacht > .01; mSchild.emissiveIntensity = .38 * nacht * (1 - .3 * spaet);
    const nasf = 1 - .16 * nass; for (const m of [mStein, mPutz, mHolz]) { m.color.setScalar(nasf); m.roughness = (m === mHolz ? .6 : .93) - .3 * nass; }
  }
  return { group, update };
}
