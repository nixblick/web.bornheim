// Bus fahren (André 15.11.2026: „bei Bushaltestellen kann ich nicht Ticket kaufen oder Bus fahren, das fehlt total“).
// F an einer Bushaltestelle öffnet den Fahrkartenautomaten: Linie wählen (echte Linien und Haltestellen aus
// data/busroutes.json, OpenStreetMap), dann das Ziel in Fahrtrichtung. Kurzstrecke bis 2 km 2,40 €, sonst Einzelfahrt 3,80 €.
// Straßenbahn (#279): dieselben Automaten, Preise und Kontrollen an Straßenbahn-Haltestellen, Linien und Halte aus
// data/tramroutes.json (tools/build_tramroutes.py, OpenStreetMap). Halten Bus und Bahn am selben Ort, zeigt ein Automat beide.
// Wer ohne Fahrkarte einsteigt, fährt umsonst oder zahlt bei der Kontrolle 60 €.
// Seit #280 fährt man sichtbar mit (Fahrzeug auf der Linienführung, Halt an jedem Zwischenhalt, aussteigen mit E); die
// Leertaste spult vor wie früher: Abblende, Stadt am Ziel laden, Spieler an die Zielhaltestelle stellen, Uhr vorstellen.

/** @param {import('./types').Ctx} X */
export function initBus(X) {
  const A = /** @type {any} */ (X);
  const { player } = A;
  const KURZ = 2.4, EINZEL = 3.8, KURZ_M = 2000, STRAFE = 60, KONTROLLE = 0.3, MIN_JE_KM = 3.5, ZELLE = 60;
  /** @type {any[]} */ let LINIEN = [];
  const raster = new Map(); // Zelle → [[Linie, Haltindex], …]
  let faehrt = false, el = null, opts = [], wasLocked = false, hierT = 0, hierC = null;

  /** Verkehrsmittel: Bus und Straßenbahn teilen Automat, Preise und Kontrolle */
  const ART = { bus: { icon: '🚌', halt: 'Bushaltestelle', fz: 'BUS' }, tram: { icon: '🚋', halt: 'Straßenbahn-Haltestelle', fz: 'DIE BAHN' } };
  const art = L => ART[L.art] || ART.bus;
  const laden = (url, a) => fetch(url).then(r => r.ok ? r.json() : []).then(d => {
    const neu = (d || []).filter(L => L && L.ref && Array.isArray(L.s) && L.s.length > 1); for (const L of neu) L.art = a; LINIEN = LINIEN.concat(neu);
    for (const L of neu) L.s.forEach((q, i) => { const k = Math.floor(q[0] / ZELLE) + '_' + Math.floor(q[1] / ZELLE); let a = raster.get(k); if (!a) raster.set(k, a = []); a.push([L, i]); });
  }).catch(() => { /* ohne Liniendaten gibt es keinen Automaten */ });
  laden('data/busroutes.json', 'bus'); laden('data/tramroutes.json', 'tram');

  const eur = v => v.toFixed(2).replace('.', ',') + ' €';
  const msg = (t, ms) => { try { A.showMsg(t, ms || 1800); } catch (e) { /* ohne HUD */ } };
  const name = (L, i) => String((L.sn && L.sn[i]) || 'Haltestelle');
  /** Strecke entlang der Haltestellen i → j in Metern */
  function strecke(L, i, j) { let m = 0; for (let k = i; k < j; k++) m += Math.hypot(L.s[k + 1][0] - L.s[k][0], L.s[k + 1][1] - L.s[k][1]); return m; }
  const preis = (L, i, j) => (strecke(L, i, j) <= KURZ_M ? KURZ : EINZEL);

  /** Halte der Linien im Umkreis r um (x, z): [[Linie, Index, Abstand], …], je Linie und Richtung der nächste, nicht die Endhaltestelle */
  function halte(x, z, r) {
    const cx = Math.floor(x / ZELLE), cz = Math.floor(z / ZELLE), n = Math.ceil(r / ZELLE), best = new Map();
    for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) { const c = raster.get((cx + a) + '_' + (cz + b)); if (!c) continue;
      for (const [L, i] of c) { if (i >= L.s.length - 1) continue; const d = Math.hypot(L.s[i][0] - x, L.s[i][1] - z); if (d > r) continue; const o = best.get(L); if (!o || d < o[2]) best.set(L, [L, i, d]); } }
    return [...best.values()].sort((p, q) => p[2] - q[2]);
  }
  /** Steht der Spieler an einer Bushaltestelle? Am Haltepunkt der Linie (18 m, er liegt auf der Fahrbahn) oder am Haltestellenmast (6 m). */
  function hier() {
    const now = performance.now(); if (now - hierT < 300) return hierC; hierT = now; hierC = null;
    if (!LINIEN.length || player.car || player.dead || faehrt) return null;
    const x = player.pos.x, z = player.pos.z; let h = halte(x, z, 18);
    if (!h.length) { const st = (A.WORLD && A.WORLD.stops) || []; for (const s of st) { if (!s || (s.k !== 'bus' && s.k !== 'tram') || Math.abs(s.x - x) > 6 || Math.abs(s.z - z) > 6) continue; h = halte(s.x, s.z, 40); if (h.length) break; } }
    if (h.length) { const bus = h.some(([L]) => L.art !== 'tram'), tram = h.some(([L]) => L.art === 'tram');
      hierC = { name: name(h[0][0], h[0][1]), halt: bus ? ART.bus.halt : ART.tram.halt, icon: bus ? ART.bus.icon : ART.tram.icon, linien: h.map(([L, i]) => ({ L, i })) }; }
    return hierC;
  }

  // ---------- Fahrkartenautomat ----------
  const offen = () => !!el && el.style.display === 'flex';
  function zu() { if (!offen()) return; el.style.display = 'none'; A.shopOpen = false; /** @type {any} */ (window).__noAutoMenu = false; if (wasLocked) { wasLocked = false; try { const q = A.renderer.domElement.requestPointerLock(); if (q && q.catch) q.catch(() => {}); } catch (e) { /* ohne Sperre weiter */ } } }
  const BCSS = 'display:block;width:100%;text-align:left;margin:6px 0;background:#232730;color:#eee;border:1px solid #3a3f4a;border-radius:8px;padding:9px 12px;font:600 15px system-ui;cursor:pointer';
  function zeigen(titel, unter, liste) {
    if (!el) { el = document.createElement('div'); el.id = 'busmenu'; el.style.cssText = 'position:fixed;inset:0;background:#000b;display:none;align-items:center;justify-content:center;z-index:45;font-family:system-ui,sans-serif'; document.body.appendChild(el); }
    const box = document.createElement('div'); box.style.cssText = 'background:#16181d;color:#eee;border:1px solid #333;border-radius:12px;padding:16px 18px;width:min(460px,92vw);max-height:86vh;overflow:auto;-webkit-overflow-scrolling:touch';
    const h3 = document.createElement('h3'); h3.style.margin = '0 0 4px'; h3.textContent = titel; box.appendChild(h3);
    const sub = document.createElement('div'); sub.style.cssText = 'color:#aaa;font-size:13px;margin-bottom:10px'; sub.textContent = unter; box.appendChild(sub);
    opts = liste;
    liste.forEach((o, i) => { const b = document.createElement('button'); b.type = 'button'; b.style.cssText = BCSS + (o.blass ? ';background:#2a2d35;color:#bbb' : ''); b.textContent = (i < 9 ? `${i + 1} · ` : '') + o.label; if (o.d) for (const k in o.d) b.dataset[k] = o.d[k]; b.onclick = e => { e.stopPropagation(); o.fn(); }; box.appendChild(b); });
    const x = document.createElement('button'); x.type = 'button'; x.style.cssText = BCSS + ';text-align:center;background:#2a2d35;color:#bbb'; x.textContent = 'Abbrechen'; x.dataset.a = 'zu'; x.onclick = () => zu(); box.appendChild(x);
    el.innerHTML = ''; el.appendChild(box);
    if (!offen()) { wasLocked = !!document.pointerLockElement; /** @type {any} */ (window).__noAutoMenu = true; if (wasLocked) document.exitPointerLock(); A.shopOpen = true; for (const k in A.keys) A.keys[k] = false; }
    el.style.display = 'flex';
  }
  function automat() {
    const h = hier(); if (!h) return false;
    if ((player.wanted || 0) > 0) { msg(`MIT FAHNDUNG STEIGST DU IN ${h.halt === ART.tram.halt ? 'KEINE BAHN' : 'KEINEN BUS'}`, 2000); return false; }
    zeigen(h.icon + ' ' + h.name, `Fahrkartenautomat · Kurzstrecke ${eur(KURZ)} (bis 2 km) · Einzelfahrt ${eur(EINZEL)} · du hast ${eur(player.money || 0)}`,
      h.linien.map(({ L, i }) => ({ label: `${h.linien.some(q => q.L.art !== L.art) ? art(L).icon + ' ' : ''}Linie ${L.ref} · Richtung ${L.n || name(L, L.s.length - 1)}`, d: { linie: L.ref }, fn: () => ziele(L, i, false) })));
    return true;
  }
  function ziele(L, i, ohne) {
    const liste = []; for (let j = i + 1; j < L.s.length; j++) { const km = strecke(L, i, j) / 1000, p = ohne ? 0 : preis(L, i, j);
      liste.push({ label: `${name(L, j)} · ${km.toFixed(1).replace('.', ',')} km · ${ohne ? 'ohne Fahrkarte' : eur(p)}`, d: { ziel: String(j) }, fn: () => { fahren(L, i, j, ohne); } }); }
    liste.push(ohne ? { label: 'Doch eine Fahrkarte kaufen', blass: true, d: { a: 'mit' }, fn: () => ziele(L, i, false) }
      : { label: `Ohne Fahrkarte einsteigen (Kontrolle kostet ${eur(STRAFE)})`, blass: true, d: { a: 'ohne' }, fn: () => ziele(L, i, true) });
    zeigen(`${art(L).icon} Linie ${L.ref} · Richtung ${L.n || name(L, L.s.length - 1)}`, ohne ? `Ab ${name(L, i)} · ohne Fahrkarte. Wer sich die Fahrkarte nicht leisten kann, zahlt am Ende am meisten.` : `Ab ${name(L, i)} · wohin?`, liste);
  }
  addEventListener('keydown', e => { if (!offen()) return; const n = /^Digit([1-9])$/.exec(e.code);
    if (e.code === 'Escape' || (e.code === 'KeyF' && !e.repeat)) zu(); else if (n && opts[+n[1] - 1] && !e.repeat) opts[+n[1] - 1].fn(); else return;
    e.preventDefault(); e.stopImmediatePropagation(); }, true);

  /** Gehweg an der Zielhaltestelle: neben der Fahrbahn, nicht im Haus (wie taxi.js) */
  function gehweg(x, z) {
    let r = null; try { r = A.nearestRoadDir(x, z, 60); } catch (e) { r = null; }
    const frei = (a, b) => A.solidAt(a, b) < 0;
    if (r) { const d = (r.w || 6) / 2 + 1.8;
      for (const s of [1, -1]) for (const [ox, oz] of [[Math.cos(r.ang), -Math.sin(r.ang)], [Math.sin(r.ang), Math.cos(r.ang)]]) { const fx = r.x + ox * d * s, fz = r.z + oz * d * s; const n = A.nearestRoadDir(fx, fz, 1.5); if (frei(fx, fz) && !n) return [fx, fz]; }
      if (frei(r.x, r.z)) return [r.x, r.z]; }
    for (let k = 0; k < 40; k++) { const a = k * 2.4, rr = 2 + k; const fx = x + Math.cos(a) * rr, fz = z + Math.sin(a) * rr; if (frei(fx, fz)) return [fx, fz]; }
    return [x, z];
  }

  /** Ankunft an Halt k: Kontrolle (nur ohne Fahrkarte) und Karte. p = gezahlter Preis */
  function ankommen(L, k, ohne, kontrolle, p) {
    let zeile = ohne ? 'ohne Fahrkarte, keine Kontrolle' : '−' + eur(p);
    if (ohne && (kontrolle === undefined ? Math.random() < KONTROLLE : kontrolle)) { const s = Math.min(STRAFE, Math.max(0, player.money || 0)); player.money -= s; zeile = `Kontrolle: erhöhtes Beförderungsentgelt −${eur(s)}`; }
    try { A.card(`${art(L).icon} ${name(L, k)}`, `Linie ${L.ref} · ${zeile}`, 4); } catch (e) { msg(art(L).fz + ' · ANGEKOMMEN'); }
  }

  /** Abblende wie beim Taxi: Stadt am Ziel laden, Spieler an den Gehweg der Zielhaltestelle, Uhr um die Fahrzeit von Halt i an vor */
  async function abblende(L, i, j, ohne, kontrolle, p) {
    const ov = document.createElement('div'); ov.id = 'busfahrt';
    ov.style.cssText = 'position:fixed;inset:0;background:#000;color:#fff;display:flex;align-items:center;justify-content:center;z-index:72;font:700 24px system-ui,sans-serif;opacity:0;transition:opacity .4s;text-align:center;padding:0 16px';
    ov.textContent = `${art(L).icon} Linie ${L.ref} · nächster Halt: ${name(L, j)}`; document.body.appendChild(ov);
    try {
      requestAnimationFrame(() => { ov.style.opacity = '1'; });
      for (const k in A.keys) A.keys[k] = false;
      const [zx, zz] = L.s[j], m = strecke(L, i, j);
      try { await Promise.race([A.streamInit(zx, zz), new Promise(r => setTimeout(r, 20000))]); } catch (e) { /* Kacheln laden weiter */ }
      const [fx, fz] = gehweg(zx, zz);
      player.pos.set(fx, A.TH(fx, fz), fz); player.vy = 0; if (player.mesh) player.mesh.position.copy(player.pos);
      try { if (A.zeitVor) A.zeitVor(m / 1000 * MIN_JE_KM / 60); } catch (e) { /* Uhr bleibt */ }
      ankommen(L, j, ohne, kontrolle, p);
    } finally {
      for (const k in A.keys) A.keys[k] = false;
      ov.style.opacity = '0'; setTimeout(() => ov.remove(), 450); faehrt = false; hierT = 0;
    }
    return true;
  }

  // ---------- Sichtbare Fahrt (#280) ----------
  // Ein Bus (Modell der Linienbusse) bzw. eine Straßenbahn (makeTram aus game.js) fährt die Linienführung L.p von Halt i bis
  // Halt j ab, hält an jedem Zwischenhalt kurz, die Kamera folgt von hinten. Bus und Bahn nutzen denselben Code.
  // Leertaste: vorspulen (Abblende wie bisher). E oder F: am nächsten Halt aussteigen. game.js ruft X.mitfahrt(dt) je Bild,
  // deshalb ruht die Fahrt im Pausemenü und solange Kacheln nachladen.
  const TEMPO = { bus: 11, tram: 12 }, HALT_S = 3, BREMS = 1.6;
  /** @type {any} */ let ride = null, banner = null;
  function zeile(t) {
    if (!banner) { banner = document.createElement('div'); banner.id = 'busbanner'; banner.style.cssText = 'position:fixed;left:50%;bottom:140px;transform:translateX(-50%);background:#16181dcc;color:#eee;border:1px solid #333;border-radius:10px;padding:8px 14px;font:600 15px system-ui,sans-serif;z-index:44;pointer-events:none;text-align:center;max-width:92vw'; document.body.appendChild(banner); }
    banner.textContent = t; banner.style.display = t ? 'block' : 'none';
  }
  /** Index des Punkts der Linienführung, der Halt (x, z) am nächsten liegt, ab Index a */
  function naechster(L, x, z, a) { let b = a, bd = Infinity; for (let k = a; k < L.p.length; k++) { const d = (L.p[k][0] - x) ** 2 + (L.p[k][1] - z) ** 2; if (d < bd) { bd = d; b = k; } } return b; }
  /** Fahrzeug der Linie mit echter Linienanzeige; null, wenn das Spiel keins bauen kann */
  function fahrzeug(L) {
    let g = null;
    try { g = L.art === 'tram' ? (A.makeTram ? A.makeTram() : null) : A.makeCar(false, 'bus'); } catch (e) { g = null; }
    if (!g) return null;
    try { const tex = A.canvasTex(256, 40, (c, w, h) => { c.fillStyle = L.art === 'tram' ? '#0a1408' : '#111'; c.fillRect(0, 0, w, h); c.fillStyle = L.art === 'tram' ? '#7cff5a' : '#ffa020'; c.font = 'bold 28px monospace'; c.fillText(`${L.ref} ${L.n || ''}`.slice(0, 15), 6, 30); }, 1, 1);
      const m = new A.THREE.MeshBasicMaterial({ map: tex }); m.userData.own = true;
      g.traverse(o => { if (o.isMesh && ((o.material && o.material.name === 'Display') || (L.art === 'tram' && o.geometry && o.geometry.type === 'PlaneGeometry'))) o.material = m; });
    } catch (e) { /* Anzeige bleibt */ }
    return g;
  }
  function sichtbar(L, i, j, ohne, kontrolle, p) {
    const g = fahrzeug(L); if (!g || !Array.isArray(L.p) || L.p.length < 2) return null;
    const a = naechster(L, L.s[i][0], L.s[i][1], 0), pts = [L.s[i]], halte = [];
    let b = a; for (let k = i + 1; k <= j; k++) { b = naechster(L, L.s[k][0], L.s[k][1], b); }
    for (let k = a + 1; k < b; k++) pts.push(L.p[k]);
    pts.push(L.s[j]);
    const cum = [0]; for (let k = 1; k < pts.length; k++) cum.push(cum[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
    // Haltepunkte als Wegstrecke: Projektion jedes Halts auf den nächsten Punkt der Fahrstrecke
    let q = 0; for (let k = i + 1; k <= j; k++) { let bq = q, bd = Infinity; for (let n = q; n < pts.length; n++) { const d = (pts[n][0] - L.s[k][0]) ** 2 + (pts[n][1] - L.s[k][1]) ** 2; if (d < bd) { bd = d; bq = n; } } q = bq; halte.push({ k, d: k === j ? cum[cum.length - 1] : cum[q] }); }
    const lang = L.art === 'tram' ? 15 : 7;
    A.scene.add(g); if (player.mesh) player.mesh.visible = false;
    return new Promise(fertig => { ride = { L, i, j, ohne, kontrolle, p, g, pts, cum, halte, d: 0, v: 0, warte: 1.5 / (api.tempo || 1), aus: false, lang, hp: player.hp, fertig, n: 0 }; setze(); zeile(`${art(L).icon} Linie ${L.ref} · nächster Halt: ${name(L, halte[0].k)} · Leertaste vorspulen · E aussteigen`); });
  }
  /** Fahrzeug und Kamera an die Wegstrecke ride.d setzen */
  function setze() {
    const r = ride, { pts, cum } = r; while (r.n < pts.length - 2 && cum[r.n + 1] < r.d) r.n++;
    const n = r.n, sl = Math.max(1e-6, cum[n + 1] - cum[n]), t = Math.min(1, Math.max(0, (r.d - cum[n]) / sl));
    const x = pts[n][0] + (pts[n + 1][0] - pts[n][0]) * t, z = pts[n][1] + (pts[n + 1][1] - pts[n][1]) * t;
    const h = Math.atan2(pts[n + 1][0] - pts[n][0], pts[n + 1][1] - pts[n][1]);
    r.g.position.set(x, A.TH(x, z), z); r.g.rotation.y = h;
    const px = x - Math.sin(h) * (r.lang + 2), pz = z - Math.cos(h) * (r.lang + 2); // Fahrgast-Kamera: der Spieler (unsichtbar) sitzt hinter dem Fahrzeug, die Kamera folgt
    player.pos.set(px, A.TH(px, pz), pz); player.vy = 0; if (player.mesh) player.mesh.position.copy(player.pos);
    try { A.camYaw.v = A.lerpAngle(A.camYaw.v, h, 0.08); } catch (e) { /* Kamera bleibt */ }
  }
  /** Fahrt beenden. k = Halt (aussteigen dort), sonst Abblende bis zum Ziel */
  function ende(k) {
    const r = ride; if (!r) return; ride = null; zeile('');
    try { A.scene.remove(r.g); if (r.L.art !== 'tram' && A.disposeCar) A.disposeCar(r.g); } catch (e) { /* Fahrzeug weg */ }
    if (player.mesh) player.mesh.visible = true;
    for (const q in A.keys) A.keys[q] = false;
    if (k === undefined) { // vorspulen ab dem zuletzt erreichten Halt
      let ab = r.i; for (const h of r.halte) if (h.d <= r.d) ab = h.k;
      abblende(r.L, Math.min(ab, r.j - 1), r.j, r.ohne, r.kontrolle, r.p).then(r.fertig); return; }
    const [fx, fz] = gehweg(r.L.s[k][0], r.L.s[k][1]);
    player.pos.set(fx, A.TH(fx, fz), fz); player.vy = 0; if (player.mesh) player.mesh.position.copy(player.pos);
    ankommen(r.L, k, r.ohne, r.kontrolle, r.p); faehrt = false; hierT = 0; r.fertig(true);
  }
  /** je Bild aus game.js update() */
  A.mitfahrt = dt => {
    const r = ride; if (!r) return; if (player.dead) { ende(r.j); return; }
    player.hp = Math.max(player.hp, r.hp); // Fahrgäste nimmt der Verkehr draußen nicht mit
    const h = r.halte.find(q => q.d > r.d - 0.01) || r.halte[r.halte.length - 1];
    if (r.warte > 0) { r.warte -= dt; if (r.warte <= 0) { if (r.aus && r.d > 0) { ende(r.amHalt); return; } } setze(); return; }
    const vmax = (TEMPO[r.L.art] || 11) * (api.tempo || 1), rest = h.d - r.d;
    const vz = Math.sqrt(Math.max(0, 2 * BREMS * (api.tempo || 1) * rest)); // rechtzeitig bremsen
    r.v = Math.min(vmax, vz + 0.5, r.v + 2.2 * (api.tempo || 1) * dt);
    r.d = Math.min(h.d, r.d + r.v * dt);
    if (h.d - r.d < 0.05) { r.d = h.d; r.v = 0; r.amHalt = h.k; setze();
      if (h.k === r.j) { ende(r.j); return; }
      if (r.aus) { ende(h.k); return; }
      r.warte = HALT_S / (api.tempo || 1); const nx = r.halte[r.halte.indexOf(h) + 1];
      zeile(`${art(r.L).icon} Halt ${name(r.L, h.k)} · weiter nach ${name(r.L, nx.k)} · E hier aussteigen · Leertaste vorspulen`); r.d += 0.06; return; }
    setze();
  };
  /** am nächsten Halt aussteigen; steht das Fahrzeug gerade an einem Zwischenhalt, sofort */
  function aussteigen() { const r = ride; if (!r) return false; if (r.warte > 0 && r.amHalt !== undefined && r.amHalt > r.i) { ende(r.amHalt); return true; } r.aus = true; const h = r.halte.find(q => q.d > r.d); zeile(`${art(r.L).icon} Du steigst aus: ${name(r.L, h ? h.k : r.j)}`); return true; }
  function vorspulen() { if (!ride) return false; ende(); return true; }
  addEventListener('keydown', e => { if (!ride || e.repeat) return; if (e.code === 'Space') vorspulen(); else if (e.code === 'KeyE' || e.code === 'KeyF') aussteigen(); else return; e.preventDefault(); e.stopImmediatePropagation(); }, true);

  /** Fahrt von Halt i nach Halt j der Linie L. ohne = ohne Fahrkarte; kontrolle (nur Proben): true/false erzwingt das Ergebnis der
   *  Kontrolle; sofort: gleich die Abblende statt der sichtbaren Fahrt. Das Versprechen erfüllt sich bei der Ankunft. */
  async function fahren(L, i, j, ohne, kontrolle, sofort) {
    if (faehrt || !L || !(j > i) || !L.s[j]) return false;
    if ((player.wanted || 0) > 0) { msg(`MIT FAHNDUNG STEIGST DU IN ${L.art === 'tram' ? 'KEINE BAHN' : 'KEINEN BUS'}`, 2000); zu(); return false; }
    if (player.car || player.dead) { zu(); return false; }
    const p = ohne ? 0 : preis(L, i, j);
    if ((player.money || 0) < p) { msg('ZU WENIG GELD FÜR DIE FAHRKARTE (' + eur(p) + ')', 2000); return false; }
    faehrt = true; zu(); player.money -= p;
    if (!sofort) { let s = null; try { s = sichtbar(L, i, j, ohne, kontrolle, p); } catch (e) { ride = null; s = null; } if (s) return s; }
    return abblende(L, i, j, ohne, kontrolle, p);
  }

  A.fHooks = A.fHooks || [];
  A.fHooks.push(() => { if (offen() || ride) return null; const h = hier(); return h ? { label: `F · ${h.halt} ${h.name}: Fahrkarte kaufen`, act: () => { automat(); } } : null; });
  /** @type {any} */ const api = { hier: () => { hierT = 0; return hier(); }, halte, automat, ziele, fahren, preis, strecke, zu, aussteigen, vorspulen, tempo: 1, get fahrt() { return ride ? { art: ride.L.art, ref: ride.L.ref, d: ride.d, v: ride.v, x: ride.g.position.x, z: ride.g.position.z, sichtbar: !!ride.g.parent } : null; }, get linien() { return LINIEN; }, get offen() { return offen(); }, get faehrt() { return faehrt; }, KURZ, EINZEL, STRAFE };
  /** @type {any} */ (window).BUS = api;
  return api;
}
