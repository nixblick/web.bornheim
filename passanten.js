// Passanten mit Charakter (#318, André 14.12.2026: „Im Alltag schaut dich niemand an“), Stufen 1 und 2.
// Stufe 1: Kommt die Figur einem Passanten näher als 4 m, dreht er den Kopf zu ihr (nicht nach hinten, weich ein und aus).
// Manche nicken einmal, manche weichen beim Entgegenkommen einen halben Schritt zur Seite.
// Stufe 2: kurze Sprechblasen mit Frankfurter Sprüchen, passend zu Stadtteil, Wetter und Uhrzeit. Kein Spruch kommt
// innerhalb von zehn Minuten zweimal; sind alle passenden verbraucht, schweigen die Leute eben.
// Stufe 3 (die Kosten halten: unter 0,02 ms je Bild): Ziele statt nur Zufall. Kommt ein Passant an einem Laden vorbei,
// bleibt er manchmal vor dem Schaufenster stehen (Café, Bäckerei, Eisdiele: etwas länger). Bei Regen spannen die meisten
// einen Schirm auf. Wege quer durch die Stadt zum Markt laufen sie nicht: die Gehlogik in game.js bleibt unverändert.
// Alle Sprüche sind erfunden und freundlich, ohne echte Namen oder Marken.
// Kosten: Passanten weiter als 21 m fallen nach zwei Vergleichen heraus, den Kopf dreht nur, wer näher als 4 m ist; die Messung steht in PASSANTEN.stats (ms je Bild).

const LADEN = new Set(['bakery', 'books', 'butcher', 'cafe', 'chemist', 'clothes', 'convenience', 'optician', 'jewelry', 'kiosk', 'toys', 'shoes', 'florist', 'gift', 'ice_cream', 'supermarket', 'hairdresser']);
const LANG_HALT = new Set(['cafe', 'bakery', 'ice_cream']);
const NAH = 4, WEG = 7, KOPF_MAX = 1.15, SPERRE_MS = 10 * 60 * 1000, PAUSE_S = 5, BLASE_S = 3.6;

// Sprüche je Lage. k: Kennzeichen, die passen müssen (alle); ohne k passt der Spruch immer.
/** @type {{ t: string, k?: string[] }[]} */
export const SPRUECHE = [
  { t: 'Gude!' }, { t: 'Ei gude, wie?' }, { t: 'Alles klar bei dir?' }, { t: 'Gell, so isses.' }, { t: 'Ei jo, des passt scho.' },
  { t: 'Mach’s gut, gell!' }, { t: 'Nett hier, gell?' }, { t: 'Ei verbibbsch, schon so spät?' }, { t: 'Immer langsam mit de junge Gäul.' },
  { t: 'Erst emol en Ebbelwoi.' }, { t: 'Des is doch ned dei Ernst.' }, { t: 'Schöne Gruß dahaam!' },
  { t: 'Kennst du hier en gude Bäcker?' }, { t: 'Ich such mei Schlüssel, schon widder.' }, { t: 'Mer sieht sich, gell!' },
  { t: 'Uff die Straßebahn wart ich jetzt aach schon ewisch.' }, { t: 'Heut is awwer viel los.' }, { t: 'Grie Soß gibt’s heut, des waaß ich.' },
  { t: 'Morsche!', k: ['frueh'] }, { t: 'Erst emol en Kaffee, sonst geht gar nix.', k: ['frueh'] }, { t: 'So früh schon unnerwegs?', k: ['frueh'] },
  { t: 'Die Brötcher sin noch warm.', k: ['frueh'] }, { t: 'Gude Morsche, gut geschlafe?', k: ['frueh'] },
  { t: 'Mahlzeit!', k: ['mittag'] }, { t: 'Ich hab Hunger wie en Wolf.', k: ['mittag'] }, { t: 'Nur korz in die Mittagspaus.', k: ['mittag'] },
  { t: 'Feierabend, endlich!', k: ['abend'] }, { t: 'Noch uff en Schoppe?', k: ['abend'] }, { t: 'Gude Abend aach!', k: ['abend'] },
  { t: 'Heut Abend werd’s gemütlich.', k: ['abend'] }, { t: 'Gut Nacht, gell!', k: ['nacht'] }, { t: 'Noch unnerwegs um die Zeit?', k: ['nacht'] },
  { t: 'Pssst, die Nachbarn schlafe.', k: ['nacht'] }, { t: 'Schön ruhig jetzt, gell?', k: ['nacht'] }, { t: 'Die Sterne sieht mer heut gut.', k: ['nacht', 'klar'] },
  { t: 'Des schifft ja wie aus Eimern!', k: ['regen'] }, { t: 'Schirm vergesse, so e Mist.', k: ['regen'] }, { t: 'Schmuddelwetter, typisch.', k: ['regen'] },
  { t: 'Nass bis uff die Knoche.', k: ['regen'] }, { t: 'Lauf ned in die Pfütz!', k: ['regen'] }, { t: 'Bei dem Wetter bleib ich dahaam.', k: ['regen'] },
  { t: 'Man sieht ja die Hand vor Aache ned.', k: ['nebel'] }, { t: 'Herrlisch, die Sonn!', k: ['klar', 'tag'] }, { t: 'Heut is awwer schee.', k: ['klar', 'tag'] },
  { t: 'Ab in de Park bei dem Wetter.', k: ['klar', 'tag'] }, { t: 'Grau in grau heut.', k: ['wolken'] }, { t: 'Gleich kimmt was runner.', k: ['wolken'] },
  { t: 'Auf de Berjer is immer was los.', k: ['bornheim'] }, { t: 'Bernem, des lustigst Dorf!', k: ['bornheim'] }, { t: 'Treffe mer uns am Uhrtürmche?', k: ['bornheim'] },
  { t: 'Uff’m Markt gibt’s heut Spargel.', k: ['bornheim'] }, { t: 'Ich wohn schon immer in Bernem.', k: ['bornheim'] },
  { t: 'Am Main is es halt am schönste.', k: ['main'] }, { t: 'Gucke mer die Schiffe?', k: ['main'] }, { t: 'Die Skyline, da gugg!', k: ['main'] },
  { t: 'Sach mal, wo geht’s zum Römer?', k: ['altstadt'] }, { t: 'So viele Leut am Römerberg.', k: ['altstadt'] }, { t: 'Gestern war ich im Dom, schee.', k: ['altstadt'] },
  { t: 'In Dribbdebach schmeckt de Ebbelwoi am beste.', k: ['sachsenhausen'] }, { t: 'Rüber über de Steg?', k: ['sachsenhausen'] },
  { t: 'Uff die Zeil zum Eikaafe?', k: ['innenstadt'] }, { t: 'Die Hochhäuser, schwindlich werd mer.', k: ['innenstadt'] },
  { t: 'Wo is hier de nächste Grie-Soß-Stand?', k: ['nordend'] }, { t: 'Im Nordend gibt’s die beste Cafés.', k: ['nordend'] }
];

/** @param {import('./types').Ctx} X @param {any} [PROG] progress.js (Stadtteile) */
export function initPassanten(X, PROG) {
  const A = /** @type {any} */ (X);
  const { THREE, player } = A;
  const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _qa = new THREE.Quaternion(), _v = new THREE.Vector3(), _ax = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  const benutzt = new Map(); // Spruch → Zeitpunkt (ms)
  const stats = { ms: 0, max: 0, bilder: 0, summe: 0, blicke: 0, nicken: 0, ausweichen: 0, blasen: 0, schweigen: 0, halte: 0, schirme: 0 };
  let zielT = 0, schirmT = 0, regen = false;
  /** @type {{ el: HTMLElement, h: any, t: number }[]} */ const blasen = [];
  let pause = 2;

  const winkel = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

  // ---------- Lage für die Sprüche ----------
  function lage() {
    const k = new Set(), h = A.world ? A.world.hour : 12, w = A.weather || {};
    if (h >= 5 && h < 10) k.add('frueh'); else if (h >= 11.5 && h < 14) k.add('mittag'); else if (h >= 17.5 && h < 22) k.add('abend'); else if (h >= 22 || h < 5) k.add('nacht');
    if (h >= 7 && h < 19) k.add('tag');
    if ((w.rain || 0) > 0.2 || w.kind === 'rain' || w.kind === 'storm') k.add('regen'); else if (w.kind === 'fog' || (w.fog || 0) > 0.5) k.add('nebel'); else if ((w.cloud || 0) > 0.5 || w.kind === 'cloudy') k.add('wolken'); else k.add('klar');
    let d = null; try { d = PROG && PROG.districtAt ? PROG.districtAt(player.pos.x, player.pos.z) : null; } catch (e) { d = null; }
    const n = d && d.n ? String(d.n).toLowerCase() : '';
    if (/bornheim/.test(n)) k.add('bornheim'); else if (/altstadt/.test(n)) k.add('altstadt'); else if (/sachsenhausen/.test(n)) k.add('sachsenhausen'); else if (/innenstadt|bahnhof/.test(n)) k.add('innenstadt'); else if (/nordend/.test(n)) k.add('nordend');
    if (A.wasserSpiegel) { for (const [dx, dz] of [[0, 60], [0, -60], [60, 0], [-60, 0]]) if (A.wasserSpiegel(player.pos.x + dx, player.pos.z + dz) !== null) { k.add('main'); break; } }
    return k;
  }
  /** Spruch für die Lage k (karte: eigene Merkliste, nur für Proben), der in den letzten zehn Minuten nicht kam; Ortssprüche bevorzugt. null = alle verbraucht */
  function waehle(k, jetzt = performance.now(), karte = benutzt) {
    const frei = SPRUECHE.filter(s => (!s.k || s.k.every(x => k.has(x))) && !(jetzt - (karte.get(s.t) ?? -1e12) < SPERRE_MS));
    if (!frei.length) return null;
    const besonders = frei.filter(s => s.k), wahl = besonders.length && Math.random() < 0.6 ? besonders : frei;
    const s = wahl[Math.floor(Math.random() * wahl.length)]; karte.set(s.t, jetzt); return s.t;
  }

  // ---------- Sprechblasen ----------
  function sagen(h, text) {
    const el = document.createElement('div'); el.className = 'sprechblase'; el.textContent = text;
    el.style.cssText = 'position:fixed;left:0;top:0;z-index:30;pointer-events:none;background:#fffdf6;color:#1b1b1b;font:600 14px system-ui,sans-serif;padding:6px 10px;border-radius:12px;box-shadow:0 2px 8px #0005;max-width:220px;text-align:center;transform:translate(-50%,-100%);transition:opacity .25s;opacity:0;white-space:normal';
    document.body.appendChild(el); requestAnimationFrame(() => { el.style.opacity = '1'; });
    blasen.push({ el, h, t: BLASE_S }); stats.blasen++;
  }
  function sprechen(h) {
    if (blasen.length >= 2 || blasen.some(b => b.h === h)) return false;
    const t = waehle(lage()); if (!t) { stats.schweigen++; return false; }
    sagen(h, t); pause = PAUSE_S + Math.random() * 4; return true;
  }
  function blasenSetzen(dt) {
    const cam = A.camera; if (!cam) return;
    for (let i = blasen.length - 1; i >= 0; i--) {
      const b = blasen[i]; b.t -= dt;
      const tot = b.t <= 0 || !b.h.visible || (b.h.userData && b.h.userData.state === 'dead') || !b.h.parent;
      if (tot) { b.el.remove(); blasen.splice(i, 1); continue; }
      _v.set(b.h.position.x, b.h.position.y + 2.15, b.h.position.z).project(cam);
      if (_v.z > 1 || _v.x < -1.2 || _v.x > 1.2) { b.el.style.display = 'none'; continue; }
      b.el.style.display = ''; b.el.style.left = ((_v.x + 1) / 2 * innerWidth).toFixed(0) + 'px'; b.el.style.top = ((1 - _v.y) / 2 * innerHeight).toFixed(0) + 'px';
      if (b.t < 0.3) b.el.style.opacity = '0';
    }
  }

  // ---------- Blick, Nicken, Ausweichen ----------
  /** Kopfknochen um die Welt-Hochachse drehen (yaw) und um die Querachse des Körpers nicken (nick) */
  function kopf(h, ps, yaw, nick) {
    const b = h.userData.bones && h.userData.bones.Head; if (!b || !b.parent) return false;
    if (ps.qMod && b.quaternion.equals(ps.qMod)) b.quaternion.copy(ps.qBase); // Animation hat diesen Knochen in diesem Bild nicht gesetzt
    if (Math.abs(yaw) < 0.002 && Math.abs(nick) < 0.002) { ps.qMod = null; return false; }
    ps.qBase = (ps.qBase || new THREE.Quaternion()).copy(b.quaternion);
    b.parent.updateWorldMatrix(true, false);
    const pw = b.parent.getWorldQuaternion(_q2); const wq = _q.copy(pw).multiply(b.quaternion);
    _qa.setFromAxisAngle(Y, yaw); wq.premultiply(_qa);
    if (nick) { const r = h.rotation.y + yaw; _ax.set(Math.cos(r), 0, -Math.sin(r)); _qa.setFromAxisAngle(_ax, nick); wq.premultiply(_qa); }
    b.quaternion.copy(pw.invert().multiply(wq)); b.updateMatrixWorld(true);
    ps.qMod = (ps.qMod || new THREE.Quaternion()).copy(b.quaternion); return true;
  }
  // ---------- Stufe 3: Schaufenster und Regenschirm ----------
  /** Passant h bleibt s Sekunden stehen und schaut zum Punkt (x, z) */
  function halten(h, x, z, s) {
    const u = h.userData; if (!u || u.state !== 'walk') return false;
    const ps = u.ps || (u.ps = { w: 0, art: '', da: false, nickT: 0, sw: 0, qBase: null, qMod: null });
    if (ps.halt) return false;
    ps.halt = { t: s, yaw: Math.atan2(x - h.position.x, z - h.position.z), speed: u.speed }; u.speed = 0; stats.halte++; return true;
  }
  function loslassen(h) { const u = h.userData, ps = u.ps; if (!ps || !ps.halt) return; if (u.speed === 0) u.speed = ps.halt.speed; ps.halt = null; }
  function zielSuchen(peds) {
    const pois = A.WORLD && A.WORLD.pois; if (!pois || !pois.length) return;
    const px = player.pos.x, pz = player.pos.z;
    const kand = peds.filter(h => h.visible && h.userData.state === 'walk' && !h.userData.cop && !(h.userData.ps && h.userData.ps.halt) && Math.abs(h.position.x - px) < 45 && Math.abs(h.position.z - pz) < 45);
    if (!kand.length) return;
    const h = kand[Math.floor(Math.random() * kand.length)], x = h.position.x, z = h.position.z;
    if ((h.userData.ps && h.userData.ps.haltT > performance.now())) return; // derselbe nicht gleich wieder
    for (const p of pois) { if (!LADEN.has(p.k) || Math.abs(p.x - x) > 9 || Math.abs(p.z - z) > 9) continue;
      if (Math.hypot(p.x - x, p.z - z) > 9) continue;
      if (halten(h, p.x, p.z, LANG_HALT.has(p.k) ? 8 + Math.random() * 7 : 4 + Math.random() * 5)) h.userData.ps.haltT = performance.now() + 60000;
      return; }
  }
  let schirmGeo = null, schirmMat = null;
  function schirm(h, an) {
    const u = h.userData; if (an && !u.schirm) {
      if (!schirmGeo) { const g1 = new THREE.ConeGeometry(0.62, 0.32, 10, 1, true); g1.translate(0, 2.12, 0.12); const g2 = new THREE.CylinderGeometry(0.015, 0.015, 0.75, 4); g2.translate(0, 1.78, 0.12); schirmGeo = [g1, g2]; for (const g of schirmGeo) g.userData.shared = true; schirmMat = [0x2b3e66, 0x7a2430, 0x2f5a3a, 0x222222, 0x8a6d2a].map(c => Object.assign(new THREE.MeshLambertMaterial({ color: c, side: THREE.DoubleSide }), { userData: { shared: true } })); }
      const grp = new THREE.Group(); grp.add(new THREE.Mesh(schirmGeo[0], schirmMat[Math.floor(Math.random() * schirmMat.length)])); grp.add(new THREE.Mesh(schirmGeo[1], schirmMat[3])); grp.userData.shared = true;
      h.add(grp); u.schirm = grp; stats.schirme++;
    } else if (!an && u.schirm) { h.remove(u.schirm); u.schirm = null; }
  }
  function schirmeSetzen(peds) {
    const w = A.weather || {}; regen = (w.rain || 0) > 0.2 || w.kind === 'rain' || w.kind === 'storm';
    for (const h of peds) { const u = h.userData; if (!u) continue;
      const hat = regen && u.state !== 'dead' && !u.cop && h.visible && (u.schirmWurf ?? (u.schirmWurf = Math.random())) < 0.7;
      if (hat !== !!u.schirm) schirm(h, hat); }
  }

  function update(dt) {
    const t0 = performance.now();
    const peds = A.peds || [], px = player.pos.x, pz = player.pos.z, zuFuss = !player.car && !player.dead && !A.shopOpen;
    pause -= dt;
    zielT -= dt; if (zielT <= 0) { zielT = 1; if (Math.random() < 0.35) zielSuchen(peds); }
    schirmT -= dt; if (schirmT <= 0) { schirmT = 1; schirmeSetzen(peds); }
    let leise = null, leiseD = 1e9;
    for (const h of peds) {
      const u = h.userData;
      if (u.ps && u.ps.halt) { const hl = u.ps.halt; hl.t -= dt; if (hl.t <= 0 || u.state !== 'walk') loslassen(h); else { hl.r = hl.r ?? h.rotation.y; hl.r += winkel(hl.yaw - hl.r) * Math.min(1, dt * 4); h.rotation.y = hl.r; } } // game.js setzt die Blickrichtung jedes Bild auf den Weg zurück
      const dx = px - h.position.x, dz = pz - h.position.z; if (Math.abs(dx) > 21 || Math.abs(dz) > 21) { if (u.ps && u.ps.w > 0) u.ps.w = 0; continue; }
      const d = Math.hypot(dx, dz); const ok = zuFuss && h.visible && u.state === 'walk' && !u.cop && !u.lod;
      const ps = u.ps || (u.ps = { w: 0, art: Math.random() < 0.3 ? 'nick' : Math.random() < 0.45 ? 'weich' : '', da: false, nickT: 0, sw: 0, qBase: null, qMod: null });
      const rel = winkel(Math.atan2(dx, dz) - h.rotation.y);
      const ziel = ok && d < NAH && Math.abs(rel) < 2.0 ? 1 : 0;
      ps.w += Math.max(-dt * 3, Math.min(dt * 3, ziel - ps.w));
      if (ok && d < NAH && !ps.da) { ps.da = true; stats.blicke++; if (ps.art === 'nick') { ps.nickT = 0.9; stats.nicken++; } if (pause <= 0 && Math.random() < 0.55) sprechen(h); }
      else if (d > WEG) ps.da = false;
      if (ok && d < 20 && d > NAH && d < leiseD) { leise = h; leiseD = d; }
      // Ausweichen: kommt der Passant direkt auf die Figur zu, einen halben Schritt zur Seite (weg von ihr)
      // Wer steht (Schaufenster), behält seinen Versatz: game.js legt nur Gehende neu auf die Linie, sonst rutschte er Bild für Bild bis zu 2 m weg
      const steht = !u.speed; let zielSw = 0; if (steht) zielSw = ps.sw; else if (ok && ps.art === 'weich' && d < 2.8 && Math.abs(rel) < 0.6) zielSw = rel >= 0 ? -0.7 : 0.7;
      if (zielSw && !ps.sw) stats.ausweichen++;
      ps.sw += Math.max(-dt * 1.5, Math.min(dt * 1.5, zielSw - ps.sw)); if (Math.abs(ps.sw) < 0.01 && !zielSw) ps.sw = 0;
      if (ps.sw && !steht) { const r = h.rotation.y, ox = Math.cos(r) * ps.sw, oz = -Math.sin(r) * ps.sw; if (!A.solidAt || A.solidAt(h.position.x + ox, h.position.z + oz) < 0) { h.position.x += ox; h.position.z += oz; } } // game.js legt den Passanten jedes Bild neu auf seine Gehweglinie: der Versatz sammelt sich nicht an
      ps.nickT = Math.max(0, ps.nickT - dt);
      const nick = ps.nickT > 0 ? Math.sin(Math.PI * (1 - ps.nickT / 0.9)) * 0.32 : 0;
      if (ps.w > 0.001 || nick || ps.qMod) kopf(h, ps, Math.max(-KOPF_MAX, Math.min(KOPF_MAX, rel)) * ps.w, nick);
    }
    // Ab und zu sagt jemand in der Nähe etwas, auch ohne Blickkontakt (die Straße soll leben)
    if (zuFuss && leise && pause <= 0 && Math.random() < dt * 0.12) sprechen(leise);
    blasenSetzen(dt);
    const ms = performance.now() - t0; stats.bilder++; stats.summe += ms; stats.ms = stats.ms * 0.98 + ms * 0.02; if (ms > stats.max) stats.max = ms;
  }

  const api = { update, waehle, lage, sprechen, halten, loslassen, schirmeSetzen, stats, SPRUECHE, get blasen() { return blasen.length; }, zuruecksetzen() { Object.assign(stats, { ms: 0, max: 0, bilder: 0, summe: 0, blicke: 0, nicken: 0, ausweichen: 0, blasen: 0, schweigen: 0, halte: 0, schirme: 0 }); } };
  /** @type {any} */ (window).PASSANTEN = api;
  return api;
}
