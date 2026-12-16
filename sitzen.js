import { disposeHierarchy } from './dispose.js';
// Hinsetzen (#316, André 14.12.2026): an jeder Bank aus OpenStreetMap (CITY.furniture, k 'bench', auch am Mainufer) und an
// einer kleinen Café-Terrasse samt zwei Bänken am Uhrtürmchen setzt sich die Figur mit F hin. Die Kamera dreht langsam in
// Blickrichtung und senkt sich (Muster aus bus.js setze(): camYaw per lerpAngle, nur wenn die Maus ruht). Im Sitzen steigt
// das Leben langsam; im Café gibt es Kaffee (2,80 €) oder Äppler (3,20 €), die es eine Weile schneller steigen lassen.
// Leertaste oder der Knopf „Zeit“ lässt die Uhr zwölfmal so schnell laufen. Aufstehen mit jeder Bewegungstaste, dem Stick
// (er setzt dieselben Tasten) oder F. Der Café-Name ist erfunden, keine Marke.

/** @param {import('./types').Ctx} X */
export function initSitzen(X) {
  const A = /** @type {any} */ (X);
  const { THREE, scene, player, TH, keys, showMsg, solidAt } = A;
  const REICH = 1.6, SCAN_R = 45, NAH = 400, WEG = 520, SCHNELL = 12;
  const UHR = { x: -196, z: 427 }; // Uhrtürmchen (landmarks.js)
  const GETRAENKE = { kaffee: { n: 'Kaffee', p: 2.8, hp: 1.5, s: 40 }, aeppler: { n: 'Äppler', p: 3.2, hp: 2, s: 30 } };
  /** @type {any[]} */ let bankPlaetze = [];
  /** @type {any[]} */ let eigene = [];
  let seitT = 0, scanT = 0, grp = null, sitz = null, ui = null, schub = 0, schubT = 0, schnell = false;
  const stats = { gesetzt: 0, getrunken: 0, aufgestanden: 0 };
  const W = /** @type {any} */ (window);
  const blocked = () => player.car || player.dead || (player.wanted || 0) > 0 || (A.creative && A.creative.on) || A.shopOpen || (W.BUS && W.BUS.fahrt);

  // ---------- Bänke aus OSM: Blickrichtung wie beim Bau in game.js (Lehne bei (-cos a, sin a) · 0,2, man schaut weg davon) ----------
  function bankSitz(f) {
    const ne = A.nearestRoadDir ? A.nearestRoadDir(f.x, f.z) : null; const a = ne ? ne.ang : 0;
    return { x: f.x, z: f.z, h: Math.atan2(Math.cos(a), -Math.sin(a)), art: 'bank', y: 0.45 };
  }
  function scan() {
    const px = player.pos.x, pz = player.pos.z, r2 = SCAN_R * SCAN_R, neu = [];
    for (const f of (A.CITY && A.CITY.furniture) || []) { if (f.k !== 'bench' || f.skip) continue; if ((f.x - px) ** 2 + (f.z - pz) ** 2 < r2) neu.push(f); }
    const alt = new Map(bankPlaetze.map(s => [s.f, s]));
    bankPlaetze = neu.map(f => alt.get(f) || Object.assign(bankSitz(f), { f }));
  }

  // ---------- Café-Terrasse und Bänke am Uhrtürmchen ----------
  let M = null;
  function mats() {
    if (M) return M;
    M = { metall: new THREE.MeshLambertMaterial({ color: 0x3b3f44 }), holz: new THREE.MeshLambertMaterial({ color: 0x8b5a2b }), platte: new THREE.MeshLambertMaterial({ color: 0xd9d4c8 }), schirm: new THREE.MeshLambertMaterial({ color: 0xb8432f, side: THREE.DoubleSide }) };
    for (const k in M) M[k].userData.shared = true;
    return M;
  }
  const frei = (x, z, r) => !solidAt || (solidAt(x, z) < 0 && solidAt(x + r, z) < 0 && solidAt(x - r, z) < 0 && solidAt(x, z + r) < 0 && solidAt(x, z - r) < 0);
  /** Terrasse: zwei Tische mit je zwei Stühlen, ein Schirm, eine Tafel. Ort: erster freier Kandidat am Platzrand */
  function terrasse() {
    for (const [ox, oz] of [[-9, 10], [10, -12], [-11, -6], [12, 6]]) { const x = UHR.x + ox, z = UHR.z + oz; if (frei(x, z, 2.6)) return { x, z }; }
    return null;
  }
  function stuhl(g, m, x, z, h) {
    const s = new THREE.Group(); s.position.set(x, 0, z); s.rotation.y = h;
    const sitzB = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 0.42), m.holz); sitzB.position.y = 0.45; s.add(sitzB);
    const lehne = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.4, 0.04), m.holz); lehne.position.set(0, 0.67, -0.2); s.add(lehne);
    for (const [bx, bz] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.45, 0.03), m.metall); b.position.set(bx, 0.225, bz); s.add(b); }
    g.add(s);
  }
  function build() {
    const m = mats(), g = new THREE.Group(), plaetze = [];
    const t = terrasse();
    if (t) {
      const tg = new THREE.Group(); tg.position.set(t.x, TH(t.x, t.z), t.z); g.add(tg);
      for (const [tx, tz] of [[-1.3, 0], [1.3, 0]]) {
        const pl = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.03, 16), m.platte); pl.position.set(tx, 0.74, tz); pl.castShadow = true; tg.add(pl);
        const fuss = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.74, 6), m.metall); fuss.position.set(tx, 0.37, tz); tg.add(fuss);
        for (const sgn of [-1, 1]) { const sz = tz + sgn * 0.62, h = sgn < 0 ? 0 : Math.PI; stuhl(tg, m, tx, sz, h); plaetze.push({ x: t.x + tx, z: t.z + sz, h, art: 'cafe', y: 0.45 }); }
      }
      const stange = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.3, 6), m.metall); stange.position.set(0, 1.15, 0); tg.add(stange);
      const schirm = new THREE.Mesh(new THREE.ConeGeometry(1.6, 0.45, 8, 1, true), m.schirm); schirm.position.set(0, 2.25, 0); schirm.castShadow = true; tg.add(schirm);
      try { // Kreidetafel mit erfundenem Namen
        const tex = A.canvasTex(256, 192, (c, w, h) => { c.fillStyle = '#23272b'; c.fillRect(0, 0, w, h); c.fillStyle = '#f2efe6'; c.font = 'bold 34px sans-serif'; c.fillText('Café am Türmchen', 10, 46); c.font = '28px sans-serif'; c.fillText('Kaffee  2,80 €', 18, 110); c.fillText('Äppler  3,20 €', 18, 160); }, 1, 1);
        const mt = new THREE.MeshBasicMaterial({ map: tex }); mt.userData.own = true;
        const tafel = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.52), mt); tafel.position.set(2.4, 0.75, 0); tafel.rotation.y = -Math.PI / 2; tg.add(tafel);
      } catch (e) { /* ohne Tafel */ }
    }
    // zwei Bänke mit Blick auf das Türmchen
    for (const [ox, oz] of [[0, -6], [0, 6]]) {
      const x = UHR.x + ox, z = UHR.z + oz; if (!frei(x, z, 0.9)) continue;
      const h = Math.atan2(UHR.x - x, UHR.z - z), b = new THREE.Group(); b.position.set(x, TH(x, z), z); b.rotation.y = h;
      const brett = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.06, 0.45), m.holz); brett.position.y = 0.45; brett.castShadow = true; b.add(brett);
      const lehne = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.42, 0.05), m.holz); lehne.position.set(0, 0.72, -0.22); b.add(lehne);
      for (const sx of [-0.7, 0.7]) { const fu = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.45, 0.4), m.metall); fu.position.set(sx, 0.225, 0); b.add(fu); }
      g.add(b); plaetze.push({ x, z, h, art: 'bank', y: 0.45 });
    }
    scene.add(g); eigene = plaetze; return g;
  }
  function drop() { scene.remove(grp); disposeHierarchy(grp); grp = null; eigene = []; }

  /** nächster Sitzplatz in Reichweite */
  function naechster(r = REICH) {
    let best = null, bd = r * r;
    for (const s of eigene.concat(bankPlaetze)) { const d = (s.x - player.pos.x) ** 2 + (s.z - player.pos.z) ** 2; if (d < bd) { bd = d; best = s; } }
    return best;
  }

  // ---------- Anzeige im Sitzen (klickbar, auch mit Touch) ----------
  function buildUi() {
    const el = document.createElement('div'); el.id = 'sitzen';
    el.style.cssText = 'position:fixed;left:50%;bottom:14vh;transform:translateX(-50%);display:none;gap:8px;z-index:58;font-family:system-ui,sans-serif;flex-wrap:wrap;justify-content:center;max-width:94vw';
    for (const ev of ['mousedown', 'pointerdown', 'touchstart', 'touchend', 'click', 'wheel']) el.addEventListener(ev, e => e.stopPropagation());
    el.addEventListener('click', e => { const b = /** @type {any} */ (e.target).closest('button'); if (!b) return; const a = b.dataset.a; if (a === 'zeit') zeit(); else if (a === 'auf') aufstehen(); else trinken(a); });
    document.body.appendChild(el); return el;
  }
  const knopf = (a, t) => `<button data-a="${a}" style="background:#16181dcc;color:#eee;border:1px solid #555;border-radius:10px;padding:9px 13px;font-size:14px">${t}</button>`;
  function zeigen() {
    ui = ui || buildUi(); if (!sitz) { ui.style.display = 'none'; return; }
    const c = sitz.art === 'cafe';
    ui.innerHTML = (c ? knopf('kaffee', '1 · Kaffee 2,80 €') + knopf('aeppler', '2 · Äppler 3,20 €') : '') + knopf('zeit', schnell ? 'Leertaste · Zeit normal' : 'Leertaste · Zeit schneller') + knopf('auf', 'Aufstehen');
    ui.style.display = 'flex';
  }

  // ---------- Hinsetzen, Trinken, Aufstehen ----------
  function hinsetzen(s) {
    if (!s || sitz || blocked()) return false;
    sitz = s; schnell = false; stats.gesetzt++; seitT = performance.now();
    for (const k in keys) keys[k] = false;
    zeigen(); showMsg(s.art === 'cafe' ? 'DU SETZT DICH INS CAFÉ' : 'DU SETZT DICH', 1200);
    return true;
  }
  function aufstehen(grund = 'knopf') {
    if (!sitz) return false;
    const s = sitz; sitz = null; schnell = false; stats.aufgestanden++; stats.grund = grund;
    if (A.world && A.opts) A.world.speed = A.opts.timeSpeed / 60; // aus den Optionen, nicht gespeichert (Spielstand dazwischen)
    const fx = s.x + Math.sin(s.h) * 0.7, fz = s.z + Math.cos(s.h) * 0.7; // einen Schritt vor den Sitz
    if (!solidAt || solidAt(fx, fz) < 0) player.pos.set(fx, TH(fx, fz), fz);
    if (player.mesh) { player.mesh.position.copy(player.pos); player.mesh.userData.curAnim = null; }
    zeigen(); return true;
  }
  function trinken(art) {
    const g = GETRAENKE[art]; if (!sitz || sitz.art !== 'cafe' || !g) return false;
    if ((player.money || 0) < g.p) { showMsg('ZU WENIG GELD', 1200); return false; }
    player.money -= g.p; schub = g.hp; schubT = g.s; stats.getrunken++;
    showMsg(`${g.n.toUpperCase()} · ${g.p.toFixed(2).replace('.', ',')} €`, 1400); return true;
  }
  function zeit() { if (!sitz) return false; schnell = !schnell; if (A.world && A.opts) A.world.speed = A.opts.timeSpeed / 60 * (schnell ? SCHNELL : 1); zeigen(); return true; }

  A.fHooks = A.fHooks || [];
  A.fHooks.push(() => { if (sitz || blocked()) return null; const s = naechster(); return s ? { label: s.art === 'cafe' ? 'F · Ins Café setzen' : 'F · Auf die Bank setzen', act: () => hinsetzen(s) } : null; });
  const BEWEGT = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
  addEventListener('keydown', e => {
    if (!sitz || e.repeat || performance.now() - seitT < 300) return; // dasselbe F, das hingesetzt hat (Ereignis am window: Reihenfolge der Hörer), steht nicht gleich wieder auf
    if (e.code === 'Digit1') trinken('kaffee'); else if (e.code === 'Digit2') trinken('aeppler'); else if (e.code === 'Space') zeit(); else if (e.code === 'KeyF') aufstehen('F'); else return;
    e.preventDefault(); e.stopImmediatePropagation();
  }, true);

  /** je Bild aus game.js update(), nach der Bewegung des Spielers: hält ihn auf dem Sitz */
  A.sitzen = dt => {
    scanT -= dt; if (scanT <= 0) { scanT = 1; scan(); const d2 = (player.pos.x - UHR.x) ** 2 + (player.pos.z - UHR.z) ** 2; if (!grp && d2 < NAH * NAH) grp = build(); else if (grp && d2 > WEG * WEG) drop(); if (grp) grp.position.y = 0; }
    if (!sitz) return;
    if (player.dead || player.car || (player.wanted || 0) > 0) { aufstehen(player.dead ? 'tot' : player.car ? 'auto' : 'fahndung'); return; }
    const k = BEWEGT.find(q => keys[q]); if (k) { aufstehen(k); return; }
    const s = sitz, gy = TH(s.x, s.z);
    player.pos.set(s.x, gy, s.z); player.vy = 0;
    const mesh = player.mesh;
    if (mesh) { mesh.position.set(s.x - Math.sin(s.h) * 0.05, gy + s.y - 0.5, s.z - Math.cos(s.h) * 0.05); mesh.rotation.set(0, s.h, 0); player.yaw = s.h; try { if (A.poseSitzen) A.poseSitzen(mesh); } catch (e) { /* stehend sitzen */ } }
    // Leben steigt langsam, nach einem Getränk schneller
    if (schubT > 0) schubT -= dt; const rate = 0.5 + (schubT > 0 ? schub : 0);
    player.hp = Math.min(100, (player.hp || 0) + rate * dt);
    // ruhige Kamera: nur wenn die Maus ruht (wie beim Autofahren in game.js)
    if (performance.now() - (A.camYaw.lastMove || 0) > 1500) {
      A.camYaw.v = A.lerpAngle(A.camYaw.v, s.h, Math.min(1, dt * 0.6));
      if (A.camPitch) A.camPitch.v += (0.12 - A.camPitch.v) * Math.min(1, dt * 0.5);
    }
  };

  /** @type {any} */ const api = { naechster, hinsetzen, aufstehen, trinken, zeit, stats, get sitzt() { return sitz ? { art: sitz.art, x: sitz.x, z: sitz.z, schnell } : null; }, get plaetze() { return eigene.concat(bankPlaetze).map(s => ({ art: s.art, x: s.x, z: s.z })); } };
  /** @type {any} */ (window).SITZEN = api;
  return api;
}
