import { disposeHierarchy } from './dispose.js';
// Innenräume: U-Bahn (echte Stationen, Eingänge und Linien aus OSM, Fahrt quer durch Frankfurt), Läden und Treppenhäuser.
// Ein Innenraum wird bei Bedarf weit außerhalb der Stadt aufgebaut (Taschenraum) und beim Verlassen wieder abgebaut.
/** Hindernisse eines U-Bahn-Eingangs (#374): beide Glasbrüstungen, die Rückwand, die Liniennetz-Tafel und der Mast; die Treppenseite (-z) bleibt offen. ry = Drehung des Eingangs */
export function gelaenderSegs(x, z, ry) { const c = Math.cos(ry), s = Math.sin(ry), w = (a, b) => [x + a * c + b * s, z - a * s + b * c];
  return [[-1.25, -2, -1.25, 2], [1.25, -2, 1.25, 2], [-1.25, 2, 1.25, 2], [-2, 0.6, -2, 1.8], [2.1, 1.55, 2.1, 1.65]].map(([a, b, d, e]) => [...w(a, b), ...w(d, e), 1.1]); }

/** @param {import('./types').Ctx} X */
export function initInteriors(X, W, D, SH) {
  const { THREE, scene, player, camera, camYaw, camPitch, sfx, showMsg, TH, keys, world, canvasTex, makeHuman, playAnim, animateWalk, nearestEdge, edgeNormal, solidAt, roofHeight, WORLD } = X;
  const V3 = THREE.Vector3; const $ = id => document.getElementById(id);
  X.interiors = true;
  const PX = 60000, PZ = 0; // Taschenraum
  let inside = null; // { kind, grp, walls, triggers, exit, ... }
  let metro = { lines: [], stations: [] }; const ST = new Map(); const mmDone = [];
  /* U-Bahn-Eingänge auf der Minikarte: blaues „U“ im Umkreis der Karte, damit man die Stationen findet (09.11.2026) */
  if (X.mmHooks) X.mmHooks.push((ctx, P, R) => { mmDone.length = 0; const [ox, oy] = P(0, 0), k = P(1, 0)[0] - ox; /* P ist affin: ohne Array je Eingang */ for (const s of metro.stations) for (const e of s.entr) { const x = ox + e[0] * k, y = oy + e[1] * k; if (x * x + y * y > R * R) continue; let dup = false; for (let i = 0; i < mmDone.length; i += 2) if (Math.hypot(mmDone[i] - x, mmDone[i + 1] - y) < 14) { dup = true; break; } if (dup) continue; mmDone.push(x, y); /* jeder Eingang, nicht nur der erste (#97); Überlappung auf der Karte zusammengefasst */
    ctx.fillStyle = s.sOnly ? '#3a9a4a' : '#0a3d8f'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.fillRect(x - 6, y - 6, 12, 12); ctx.strokeRect(x - 6, y - 6, 12, 12); ctx.fillStyle = '#fff'; ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(s.sOnly ? 'S' : 'U', x, y + 0.5); } });
  /* Tunnelstationen der S-Bahn (City-Tunnel Frankfurt, Quelle de.wikipedia „City-Tunnel Frankfurt“ und Artikel der Stationen, 12.11.2026).
     Schlachthof liegt auch im Tunnel, fehlt aber in data/metro.json. Reine S-Halte haben in OSM keinen subway_entrance:
     dort steht ein Treppenabgang am Stationspunkt, vom Fahrbahnrand weg auf den Gehweg geschoben. */
  const STUN = new Set(['hauptbahnhof', 'taunusanlage', 'hauptwache', 'konstablerwache', 'ostendstraße', 'lokalbahnhof', 'mühlberg']);
  const hasU = s => s.lines.some(l => l[0] === 'U'), hasS = s => s.lines.some(l => l[0] === 'S');
  fetch('data/metro.json').then(r => r.ok ? r.json() : null).then(m => { if (!m) return; metro = m; for (const s of m.stations) { ST.set(s.id, s); s.entr = mergeEntr(s.entr); if (STUN.has(s.id) && hasS(s)) { s.sTun = true; if (!s.entr.length && !hasU(s)) { s.sOnly = true; s.entr = [[s.p[0], s.p[1]]]; } } } }).catch(() => {});

  // OSM trägt eine Treppe oft mehrfach ein (Konstablerwache: 16 Punkte); Punkte unter 6 m zusammenlegen,
  // sonst stehen mehrere Portale ineinander und ragen bis auf die Fahrbahn (12.11.2026)
  function mergeEntr(E) { const out = []; for (const p of E) { const q = out.find(o => Math.hypot(o[0] / o[2] - p[0], o[1] / o[2] - p[1]) < 6); if (q) { q[0] += p[0]; q[1] += p[1]; q[2]++; } else out.push([p[0], p[1], 1]); } return out.map(o => [o[0] / o[2], o[1] / o[2]]); }
  // ---------- Baukasten ----------
  const M = (col, em = 0.35) => new THREE.MeshLambertMaterial({ color: col, emissive: col, emissiveIntensity: em });
  const box = (g, w, h, d, x, y, z, mat, ry = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(PX + x, y, PZ + z); m.rotation.y = ry; g.add(m); return m; };
  const tileTex = (base, line, stripe) => canvasTex(256, 256, (c, w, h) => { c.fillStyle = base; c.fillRect(0, 0, w, h); c.strokeStyle = line; c.lineWidth = 3; for (let i = 0; i <= 8; i++) { c.beginPath(); c.moveTo(i * 32, 0); c.lineTo(i * 32, h); c.stroke(); c.beginPath(); c.moveTo(0, i * 32); c.lineTo(w, i * 32); c.stroke(); } if (stripe) { c.fillStyle = stripe; c.fillRect(0, 150, w, 34); } });
  const signTex = (txt, bg = '#0a3d8f', fg = '#ffffff', w = 1024, h = 160) => { const t = canvasTex(w, h, (c) => { c.fillStyle = bg; c.fillRect(0, 0, w, h); c.fillStyle = fg; let fs = 96; c.font = `bold ${fs}px Arial, sans-serif`; while (c.measureText(txt).width > w - 60 && fs > 30) { fs -= 4; c.font = `bold ${fs}px Arial, sans-serif`; } c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(txt, w / 2, h / 2 + 4); }); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const panel = (g, tex, w, h, x, y, z, ry) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex })); m.position.set(PX + x, y, PZ + z); m.rotation.y = ry; g.add(m); return m; };
  function room(kind, W2, D2, H, opts) { // Raum mit Boden, Wänden, Decke; Koordinaten relativ zum Taschenraum, Mitte = 0,0
    const g = new THREE.Group(); const o = opts || {};
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W2 * 2, D2 * 2), new THREE.MeshLambertMaterial({ map: o.floorTex || null, color: o.floorCol || 0xffffff, emissive: o.floorCol || 0x888888, emissiveIntensity: 0.25 })); floor.rotation.x = -Math.PI / 2; floor.position.set(PX, 0.01, PZ); if (o.floorTex) { o.floorTex.repeat.set(W2 / 2, D2 / 2); o.floorTex.wrapS = o.floorTex.wrapT = THREE.RepeatWrapping; } g.add(floor);
    const wm = new THREE.MeshLambertMaterial({ map: o.wallTex || null, color: o.wallCol || 0xffffff, emissive: o.wallCol || 0x999999, emissiveIntensity: 0.3, side: THREE.DoubleSide });
    for (const [w, x, z, ry] of [[W2 * 2, 0, -D2, 0], [W2 * 2, 0, D2, Math.PI], [D2 * 2, -W2, 0, Math.PI / 2], [D2 * 2, W2, 0, -Math.PI / 2]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, H), wm); m.position.set(PX + x, H / 2, PZ + z); m.rotation.y = ry; g.add(m); }
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W2 * 2, D2 * 2), M(o.ceilCol || 0xe8e8e8, 0.4)); ceil.rotation.x = Math.PI / 2; ceil.position.set(PX, H, PZ); g.add(ceil);
    for (let x = -W2 + 3; x < W2 - 1; x += 6) for (let z = -D2 + 2.5; z < D2 - 1; z += 5) box(g, 1.6, 0.06, 0.4, x, H - 0.05, z, new THREE.MeshBasicMaterial({ color: 0xfff6e0 }));
    return { g, W2, D2, H, walls: [], triggers: [] };
  }
  function enter(R, spawn, yaw, exit, label, anchor) {
    if (inside) leaveSilent();
    scene.add(R.g); inside = Object.assign(R, { exit, label });
    const pad = 0.35;
    X.setPocket({ x0: PX - R.W2 - 5, x1: PX + R.W2 + 5, z0: PZ - R.D2 - 5, z1: PZ + R.D2 + 5, h: R.H, label, anchor: anchor || [exit.x, exit.z],
      solidH: (x, z, y) => { const lx = x - PX, lz = z - PZ; if (y !== undefined && y > R.H - 0.35) return true; if (Math.abs(lx) > R.W2 - pad || Math.abs(lz) > R.D2 - pad) return true; for (const w of R.walls) if (lx > w[0] && lx < w[2] && lz > w[1] && lz < w[3] && (y === undefined || y < (w[4] ?? 99))) return true; return false; } });
    player.pos.set(PX + spawn[0], 0, PZ + spawn[1]); player.vy = 0; if (player.mesh) player.mesh.position.copy(player.pos); camYaw.v = yaw; camPitch.v = 0.12;
    const mm = $('minimap'); if (mm) mm.style.visibility = 'hidden'; sfx('click', 0.4);
  }
  function leaveSilent() { if (!inside) return; scene.remove(inside.g); for (const n of inside.npc || []) inside.g.remove(n); /* Figurenmodelle teilen Geometrie, nicht freigeben */ disposeHierarchy(inside.g, { preserveShared: false, keep: x => x.isTexture && !x.isCanvasTexture }); /* wie bisher: nur eigene Canvas-Texturen frei, Bild-Texturen aus Caches bleiben */ inside = null; X.setPocket(null); const mm = $('minimap'); if (mm) mm.style.visibility = ''; }
  function leave() { if (!inside) return; const e = inside.exit; if (e.fix) e.fix(); leaveSilent(); const y = e.y ?? TH(e.x, e.z); player.pos.set(e.x, y, e.z); player.vy = 0; if (player.mesh) player.mesh.position.copy(player.pos); camYaw.v = e.yaw ?? camYaw.v; sfx('click', 0.4); }
  const trig = (R, x, z, r, label, act) => R.triggers.push({ x, z, r, label, act });

  // ---------- Treppenhaus mit Aufzug aufs Dach ----------
  function stairwell(b, door) {
    const R = room('stair', 5, 4, 3.4, { floorTex: tileTex('#b9b2a6', '#9d968a'), wallCol: 0xe9e1d2, ceilCol: 0xf0ece4 });
    const g = R.g; const wood = M(0x7a5a3a, 0.25), metal = M(0x9aa0a6, 0.3), dark = M(0x2a2d33, 0.2);
    for (let i = 0; i < 8; i++) box(g, 1.6, 0.2 * (i + 1), 0.32, 3.4, 0.1 * (i + 1), -3.6 + i * 0.32, M(0xcfc6b6, 0.3)); // Treppe nach oben (Kulisse)
    R.walls.push([2.5, -3.9, 4.9, -1.2]); box(g, 0.06, 1.0, 2.6, 2.55, 0.9, -2.5, metal); // Geländer
    for (let i = 0; i < 12; i++) box(g, 0.34, 0.24, 0.12, -4.0 + (i % 6) * 0.38, 1.2 + Math.floor(i / 6) * 0.28, -3.92, i % 3 ? M(0xb8b0a0, 0.3) : M(0x6d7d8f, 0.3)); // Briefkästen
    box(g, 1.3, 2.3, 0.1, -1, 1.15, 3.95, metal); box(g, 0.04, 2.2, 0.12, -1, 1.15, 3.9, dark); // Aufzugtür
    box(g, 0.12, 0.3, 0.05, -0.15, 1.2, 3.9, M(0xffd84a, 0.8));
    box(g, 1.2, 2.2, 0.1, 0, 1.1, -3.95, wood); // Haustür
    const floors = Math.max(2, Math.floor(b.h / 3.2));
    panel(g, signTex(`${b.n || 'Wohnhaus'} · ${floors} Etagen`, '#efe9dc', '#3a3a3a', 1024, 120), 2.6, 0.3, 1.8, 2.6, 3.94, Math.PI);
    trig(R, 0, -3.2, 1.3, 'F · Raus auf die Straße', leave);
    trig(R, -1, 3.2, 1.3, `F · Aufzug: aufs Dach (${floors}. Stock + Dach)`, () => { const top = roofSpot(b); if (!top) { showMsg('DACH NICHT ERREICHBAR', 900); return; } leaveSilent(); player.pos.set(top[0], top[2], top[1]); player.vy = 0; if (player.mesh) player.mesh.position.copy(player.pos); sfx('bell', 0.4); showMsg('DACH', 900); });
    enter(R, [0, -2.2], 0, door, b.n || 'Treppenhaus');
  }
  function roofSpot(b) { const cx = b.p.reduce((a, p) => a + p[0], 0) / b.p.length, cz = b.p.reduce((a, p) => a + p[1], 0) / b.p.length; for (const t of [1, 0.7, 0.5, 0.3]) { const x = b.p[0][0] + (cx - b.p[0][0]) * t, z = b.p[0][1] + (cz - b.p[0][1]) * t; if (WORLD.buildings[solidAt(x, z)] === b) return [x, z, roofHeight(b, x, z) + 0.05]; } return null; }

  // ---------- Zappbar von innen (Fotos 12.11.2026): langer Tresen, Barhocker, Hängelampen, Poster, Schachtisch ----------
  const ZAPP_P = [-1288, 239];
  function kneipe(door) {
    const R = room('pub', 7, 3.5, 3.0, { floorTex: tileTex('#5a2e2a', '#4a2522'), wallCol: 0x6b3a2c, ceilCol: 0x8a5a3a }); const g = R.g; const holz = M(0x3a2216, 0.25), leder = M(0x5a1e1e, 0.3);
    box(g, 9, 1.1, 0.7, 0.5, 0.55, 1.8, holz); R.walls.push([-4.1, 1.4, 5.1, 2.2]); box(g, 9, 0.06, 0.9, 0.5, 1.12, 1.8, M(0x2a1a10, 0.3)); // Tresen
    for (let x = -3.5; x <= 4.5; x += 1.0) { box(g, 0.08, 0.75, 0.08, x, 0.38, 1.1, M(0x1a1a1a, 0.2)); box(g, 0.38, 0.06, 0.38, x, 0.78, 1.1, leder); }
    for (let i = 0; i < 18; i++) box(g, 0.08, 0.3, 0.08, -3.8 + i * 0.5, 1.6, 3.35, M([0x2f6b2f, 0x7a3a12, 0xc8a050, 0x3a4a8a][i % 4], 0.5)); // Flaschenregal
    const lampe = new THREE.MeshBasicMaterial({ color: 0xffb860 }); for (let x = -3; x <= 4; x += 1.75) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), lampe); l.scale.y = 1.5; l.position.set(PX + x, 2.3, PZ + 1.5); g.add(l); }
    const pc = ['#d8b070', '#3a3a3a', '#a03a2a', '#e8d8b8', '#2a4a6a']; for (let i = 0; i < 7; i++) panel(g, signTex(['ROCK', 'BLUES', 'zappbar', 'LIVE', 'VINYL', '1968', 'JAM'][i], pc[i % 5], '#111'), 1.2, 0.9, -6 + i * 1.9, 2.1, -3.48, 0);
    panel(g, signTex('zappbar', '#0e0e10', '#f2f2f2'), 3.2, 0.7, -5, 2.5, 3.48, Math.PI);
    box(g, 1.8, 0.75, 0.9, -4.5, 0.38, -2.2, holz); R.walls.push([-5.4, -2.7, -3.6, -1.7]); // Schachtisch
    const brett = canvasTex(64, 64, (c, w) => { for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { c.fillStyle = (x + y) % 2 ? '#5a3a22' : '#ece4d0'; c.fillRect(x * 8, y * 8, 8, 8); } }, 1, 1);
    for (const x of [-5.0, -4.0]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.6), new THREE.MeshLambertMaterial({ map: brett })); p.rotation.x = -Math.PI / 2; p.position.set(PX + x, 0.77, PZ - 2.2); g.add(p); }
    box(g, 4, 0.5, 0.6, 3, 0.25, -3.1, leder); box(g, 4, 0.8, 0.12, 3, 0.7, -3.4, leder); // Sitzbank
    const wirt = makeHuman(false, { top: 0x111111 }); wirt.position.set(PX + 1, 0, PZ + 2.6); wirt.rotation.y = Math.PI; g.add(wirt); try { playAnim(wirt, 'idle'); } catch (e) {} R.npc = [wirt];
    trig(R, 1, 1.0, 1.4, 'F · Ein Bier bestellen (3 €)', () => { if (player.money >= 3) { player.money -= 3; if (player.hp !== undefined) player.hp = Math.min(100, player.hp + 5); sfx('click', 0.5); } });
    trig(R, 0, -3.5 + 0.9, 1.2, 'F · Raus auf die Straße', leave);
    enter(R, [0, -2.4], 0, door, 'Zappbar');
  }
  // ---------- Laden von innen ----------
  const SIZE = { super: [12, 8, 3.6], kiosk: [3.5, 3, 3], food: [6, 4.5, 3.2], bakery: [4.5, 3.5, 3.1], pharmacy: [5, 4, 3.2], hardware: [11, 8, 4.2], sports: [7, 5, 3.4] };
  const PROD = [0xd94b3b, 0x3f8fd2, 0xf2c94c, 0x5cb85c, 0xe67e22, 0x9b59b6, 0xecf0f1, 0x1abc9c, 0x8e5a3c];
  function shop(s, door) {
    const [W2, D2, H] = SIZE[s.k] || SIZE.food; const R = room('shop', W2, D2, H, { floorTex: tileTex('#d9d4c8', '#c4bdae'), wallCol: s.k === 'pharmacy' ? 0xe8f4ea : /Sonnenblumen/.test(s.name) ? 0xf2c94a : 0xf2efe6 });
    const g = R.g; const shelfM = M(0xd8d8d8, 0.3), counter = M(0x6b4a33, 0.3);
    if (W2 >= 5 && s.k !== 'pharmacy') { // Regalreihen mit Waren (Apotheke hat Vitrinen)
      const items = []; for (let x = -W2 + 2.5; x < W2 - 3.5; x += 3) { box(g, 0.6, 1.9, D2 * 2 - 4.5, x, 0.95, 0.6, shelfM); R.walls.push([x - 0.4, -D2 + 2.6, x + 0.4, D2 - 1.4]);
        for (let z = -D2 + 2.7; z < D2 - 1.6; z += 0.45) for (const y of [0.45, 0.95, 1.45]) for (const sd of [-0.36, 0.36]) items.push([x + sd, y, z]); }
      const pm = new THREE.InstancedMesh(new THREE.BoxGeometry(0.22, 0.32, 0.36), new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x333333 }), items.length); const o = new THREE.Object3D(); const c = new THREE.Color();
      items.forEach(([x, y, z], i) => { o.position.set(PX + x, y, PZ + z); o.scale.set(1, 0.7 + Math.random() * 0.6, 1); o.updateMatrix(); pm.setMatrixAt(i, o.matrix); pm.setColorAt(i, c.setHex(PROD[i % PROD.length]).multiplyScalar(0.8 + Math.random() * 0.3)); }); g.add(pm);
    } else { for (let z = -D2 + 0.6; z < D2 - 0.4; z += 0.6) box(g, 0.4, 1.8, 0.5, W2 - 0.3, 0.9, z, M(PROD[Math.abs(Math.round(z * 7)) % PROD.length], 0.4)); }
    // Kasse vorn
    const kx = -W2 + 1.6, kz = -D2 + 1.4; box(g, 1.6, 1.0, 0.7, kx, 0.5, kz + 0.6, counter); R.walls.push([kx - 0.9, kz + 0.2, kx + 0.9, kz + 1.0]);
    const cash = makeHuman(Math.random() < 0.5, { top: 0xc0392b }); cash.position.set(PX + kx, 0, PZ + kz + 1.4); cash.rotation.y = Math.PI; g.add(cash); try { playAnim(cash, 'idle'); } catch (e) {} R.npc = [cash];
    panel(g, signTex(s.name, '#1d6a3a'), Math.min(W2 * 1.6, 7), 0.9, 0, H - 0.6, D2 - 0.02, Math.PI);
    if (s.k === 'pharmacy') { // Foto Sonnen-Apotheke: Holz-Vitrinen mit Glasböden und bunten Packungen, Schubladenschrank, Tresen mit Glasschutz, Kasse, Glas-Hängelampe
      const holz = M(0x9a6232, 0.3), dunkel = M(0x5a3420, 0.3); const pk = []; const o = new THREE.Object3D(); const c = new THREE.Color();
      for (const x of [-W2 + 1.6, 0, W2 - 1.6]) { box(g, 2.2, 2.0, 0.35, x, 1.9, D2 - 0.2, holz); box(g, 2.0, 1.8, 0.02, x, 1.9, D2 - 0.39, new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.18 }));
        for (let r = 0; r < 6; r++) { box(g, 1.95, 0.02, 0.28, x, 1.1 + r * 0.3, D2 - 0.22, new THREE.MeshLambertMaterial({ color: 0xdfeef0, transparent: true, opacity: 0.6 })); for (let k = 0; k < 9; k++) pk.push([x - 0.9 + k * 0.22, 1.2 + r * 0.3, D2 - 0.25]); } }
      const im = new THREE.InstancedMesh(new THREE.BoxGeometry(0.17, 0.17, 0.12), new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x444444 }), pk.length);
      pk.forEach(([x, y, z], i) => { o.position.set(PX + x, y, PZ + z); o.scale.set(1, 0.7 + Math.random() * 0.5, 1); o.updateMatrix(); im.setMatrixAt(i, o.matrix); im.setColorAt(i, c.setHex([0xffffff, 0x2f9a4a, 0xd8332b, 0x2a6fd1, 0xf2c94c, 0x7fc8e6, 0xe86fa0][(i * 7) % 7])); }); g.add(im);
      box(g, W2 * 1.4, 0.8, 0.5, 0, 0.4, D2 - 0.4, dunkel); for (let k = 0; k < 6; k++) box(g, 0.25, 0.04, 0.02, -W2 * 0.5 + k * W2 * 0.2, 0.55, D2 - 0.66, M(0xe8e0c8, 0.5)); // Schubladen mit Schildern
      box(g, W2 * 1.2, 1.0, 0.7, 0, 0.5, 0.6, holz); box(g, W2 * 1.2, 0.5, 0.02, 0, 1.25, 0.3, new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.2 })); R.walls.push([-W2 * 0.6, 0.2, W2 * 0.6, 1.0]);
      box(g, 0.6, 0.4, 0.04, W2 * 0.35, 1.25, 0.75, new THREE.MeshBasicMaterial({ color: 0xbfe3ff })); box(g, 0.12, 0.2, 0.18, W2 * 0.15, 1.1, 0.6, M(0x222222, 0.2));
      const lm = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, 0.06, 20), new THREE.MeshLambertMaterial({ color: 0xe8f4f4, emissive: 0xfff6e0, emissiveIntensity: 0.6, transparent: true, opacity: 0.8 })); lm.position.set(PX, H - 0.6, PZ - 0.5); g.add(lm); }
    if (/Sonnenblumen/.test(s.name)) { // Foto 12.11.2026: gelbe Wände, Getränkekühlschrank, Korbstühle, Lichterkette, Leuchtschild
      box(g, 0.9, 2.0, 0.7, W2 - 0.6, 1.0, D2 - 1.2, M(0x1d4fa8, 0.4)); box(g, 0.75, 1.7, 0.02, W2 - 0.6, 1.05, D2 - 1.56, new THREE.MeshBasicMaterial({ color: 0xcfe8ff }));
      for (const x of [-1.2, 0.2]) { box(g, 0.5, 0.45, 0.5, x, 0.23, 0.8, M(0xb08850, 0.3)); box(g, 0.5, 0.5, 0.06, x, 0.7, 1.03, M(0xb08850, 0.3)); }
      for (let i = 0; i < 24; i++) box(g, 0.06, 0.06, 0.06, -W2 + 0.3 + i * (W2 * 2 - 0.6) / 24, H - 0.25, -D2 + 0.1, new THREE.MeshBasicMaterial({ color: [0xff3030, 0x30ff60, 0x3070ff, 0xffd030][i % 4] }));
      panel(g, signTex('Coffee to go', '#1a1030', '#ff4fa0'), 1.4, 0.45, -W2 + 1.2, 2.2, -D2 + 0.03, 0); }
    box(g, 1.4, 2.3, 0.08, 0, 1.15, -D2 + 0.02, new THREE.MeshLambertMaterial({ color: 0x9fc4e8, transparent: true, opacity: 0.4 })); // Glastür
    trig(R, kx, kz, 1.6, 'F · Kasse: einkaufen', () => SH.open(s));
    trig(R, 0, -D2 + 0.9, 1.2, 'F · Raus auf die Straße', leave);
    enter(R, [0, -D2 + 1.6], 0, door, s.name);
  }

  // ---------- U-Bahn ----------

  // ---------- U-Bahn-Grafik, von Hand gezeichnet (12.11.2026) ----------
  // Alles als Canvas-Textur auf wenigen Flächen: viel Bild, kaum Geometrie. Unbeleuchtetes Material,
  // damit Schilder und Anzeigen auch nachts lesbar sind.
  const rr = (c, x, y, w, h, r) => { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); };
  const uLogo = (c, x, y, s) => { c.fillStyle = '#0a3d8f'; rr(c, x, y, s, s, s * 0.12); c.fill(); c.strokeStyle = '#ffffff'; c.lineWidth = s * 0.06; rr(c, x + s * 0.07, y + s * 0.07, s * 0.86, s * 0.86, s * 0.08); c.stroke();
    c.fillStyle = '#ffffff'; c.font = `bold ${Math.round(s * 0.72)}px Arial, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('U', x + s / 2, y + s * 0.54); };
  const badge = (c, ref, x, y, h) => { c.font = `bold ${Math.round(h * 0.62)}px Arial, sans-serif`; const w = Math.max(h * 1.5, c.measureText(ref).width + h * 0.5); c.fillStyle = LCOL(ref); rr(c, x, y, w, h, h * 0.22); c.fill();
    c.fillStyle = '#ffffff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(ref, x + w / 2, y + h * 0.54); return w; };
  const fitFont = (c, txt, max, fs, min = 20) => { c.font = `bold ${fs}px Arial, sans-serif`; while (c.measureText(txt).width > max && fs > min) { fs -= 2; c.font = `bold ${fs}px Arial, sans-serif`; } return fs; };
  // S-Bahn-Zeichen: weißes S im grünen Kreis (wie am Mast oberirdischer Halte)
  const sLogo = (c, x, y, s) => { c.fillStyle = '#ffffff'; c.beginPath(); c.arc(x + s / 2, y + s / 2, s / 2, 0, 7); c.fill(); c.fillStyle = '#3a9a4a'; c.beginPath(); c.arc(x + s / 2, y + s / 2, s * 0.44, 0, 7); c.fill();
    c.fillStyle = '#ffffff'; c.font = `bold ${Math.round(s * 0.66)}px Arial, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('S', x + s / 2, y + s * 0.54); };
  // Stationsschild an der Wand: blaues Band, U-Logo, Name, Linien (S-Bahn: grünes Band, S-Logo)
  const stationTex = st => canvasTex(1024, 160, (c, w, h) => { c.fillStyle = st.sLevel ? '#2f7d3c' : '#0a3d8f'; c.fillRect(0, 0, w, h); c.fillStyle = '#ffffff'; c.fillRect(0, 8, w, 4); c.fillRect(0, h - 12, w, 4);
    if (st.sLevel) sLogo(c, 22, 24, 112); else uLogo(c, 22, 24, 112); let bx = w - 24; for (const l of st.lines.slice().reverse()) { c.font = 'bold 50px Arial'; const bw = Math.max(84, c.measureText(l).width + 40); bx -= bw + 10; badge(c, l, bx, 50, 70); }
    c.fillStyle = '#ffffff'; fitFont(c, st.name, bx - 170, 84); c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(st.name, 156, h / 2 + 4); }, 1, 1);
  // Endstation einer Linie als Fahrtziel
  const terminus = (ref, dir) => { const l = metro.lines.find(x => x.ref === ref); if (!l || !l.stops.length) return 'Sonderfahrt'; const id = dir > 0 ? l.stops[l.stops.length - 1] : l.stops[0]; const s = ST.get(id); return s ? s.name : id.replace(/(^|[\s\-/])\S/g, m => m.toUpperCase()); };
  // Zugzielanzeiger: schwarz, bernsteinfarbene Punktschrift, drei Abfahrten
  const boardTex = st => canvasTex(512, 160, (c, w, h) => { c.fillStyle = '#0d0f12'; c.fillRect(0, 0, w, h); c.fillStyle = '#1b1f25'; for (let y = 4; y < h; y += 6) c.fillRect(0, y, w, 1);
    const rows = []; st.lines.forEach((l, i) => { rows.push([l, terminus(l, 1), 2 + i * 3]); rows.push([l, terminus(l, -1), 6 + i * 4]); }); rows.sort((a, b) => a[2] - b[2]);
    c.textBaseline = 'middle'; rows.slice(0, 3).forEach(([l, z, m], i) => { const y = 30 + i * 48; c.fillStyle = '#ffb000'; c.font = 'bold 30px "Courier New", monospace'; c.textAlign = 'left'; c.fillText(l, 14, y);
      c.font = 'bold 28px "Courier New", monospace'; let zz = z; while (c.measureText(zz).width > 330 && zz.length > 4) zz = zz.slice(0, -1); c.fillText(zz, 84, y); c.textAlign = 'right'; c.fillText(i === 0 && m <= 2 ? 'sofort' : m + ' min', w - 14, y); }); }, 1, 1);
  // Fahrkartenautomat: Front als eine Textur (Kopf, Bildschirm mit Zielen, Tarif-Tasten, Münzschlitz, Kartenleser, Ausgabe)
  const automatTex = st => canvasTex(256, 480, (c, w, h) => {
    c.fillStyle = '#d9dde2'; c.fillRect(0, 0, w, h); c.fillStyle = '#0a3d8f'; c.fillRect(0, 0, w, 52); uLogo(c, 10, 8, 36);
    c.fillStyle = '#ffffff'; c.font = 'bold 22px Arial'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText('Fahrkarten', 56, 27);
    c.fillStyle = '#1a2330'; rr(c, 18, 66, w - 36, 150, 8); c.fill(); c.fillStyle = '#2e6fd0'; c.fillRect(26, 74, w - 52, 26); c.fillStyle = '#ffffff'; c.font = 'bold 15px Arial'; c.fillText('Ziel wählen', 34, 88);
    const ziele = [...new Set(st.lines.flatMap(l => [terminus(l, 1), terminus(l, -1)]))].slice(0, 4);
    c.font = '14px Arial'; ziele.forEach((z, i) => { c.fillStyle = i === 0 ? '#3d4b5e' : '#1a2330'; c.fillRect(26, 106 + i * 26, w - 52, 24); c.fillStyle = '#e8eef6'; let zz = z; while (c.measureText(zz).width > w - 100 && zz.length > 4) zz = zz.slice(0, -1); c.fillText(zz, 34, 118 + i * 26); c.textAlign = 'right'; c.fillText('3,00 €', w - 32, 118 + i * 26); c.textAlign = 'left'; });
    [['Kurzstrecke', '#f2c230'], ['Einzelfahrt', '#2e6fd0'], ['Tageskarte', '#2a9d58']].forEach(([s, col], i) => { const y = 232 + i * 40; c.fillStyle = col; rr(c, 18, y, w - 36, 32, 6); c.fill(); c.fillStyle = i ? '#ffffff' : '#1a1a1a'; c.font = 'bold 16px Arial'; c.textAlign = 'center'; c.fillText(s, w / 2, y + 17); });
    c.textAlign = 'left'; c.fillStyle = '#9aa3ad'; rr(c, 22, 360, 90, 44, 6); c.fill(); c.fillStyle = '#20262d'; c.fillRect(40, 378, 54, 7); c.fillStyle = '#4a525c'; c.font = '11px Arial'; c.fillText('Münzen', 42, 396);
    c.fillStyle = '#2b3138'; rr(c, 130, 360, 104, 44, 6); c.fill(); c.fillStyle = '#5fd17a'; c.beginPath(); c.arc(220, 372, 4, 0, 7); c.fill(); c.fillStyle = '#c9d1da'; c.font = '11px Arial'; c.fillText('Karte', 140, 390);
    c.fillStyle = '#20262d'; rr(c, 40, 420, w - 80, 40, 6); c.fill(); c.fillStyle = '#e8e2d0'; c.fillRect(70, 428, 46, 18); c.fillStyle = '#8a929c'; c.font = '10px Arial'; c.fillText('Ausgabe', w - 96, 446); }, 1, 1);
  function automat(g, x, z, ry, st) { // Gehäuse mit schräger Pultfläche, Front als Textur, kleines Vordach
    const grp = new THREE.Group(); const body = M(0x8b96a3, 0.3);
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.85, 0.5), body); b.position.y = 0.925; grp.add(b);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.08, 0.66), M(0x0a3d8f, 0.4)); roof.position.set(0, 1.9, 0.06); grp.add(roof);
    const fr = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 1.62), new THREE.MeshBasicMaterial({ map: automatTex(st) })); fr.position.set(0, 0.98, 0.252); grp.add(fr);
    const tray = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 0.16), M(0x2b3138, 0.2)); tray.position.set(0, 0.62, 0.3); grp.add(tray);
    grp.position.set(PX + x, 0, PZ + z); grp.rotation.y = ry; g.add(grp); return grp; }
  const LCOL = r => (metro.lines.find(l => l.ref === r) || {}).color || '#0a3d8f';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]); // Stations-, Linien- und Farbangaben kommen aus OSM
  // level 'S': S-Bahn-Bahnsteig im City-Tunnel; bei U+S-Stationen (Hauptwache, Konstablerwache, Hbf) eine Ebene unter der U-Bahn
  function station(full, exit, onTrain, level) {
    const sL = level === 'S' || (!level && !!full.sOnly), both = full.sTun && hasU(full);
    const st = Object.assign({}, full, { lines: full.lines.filter(l => (l[0] === 'S') === sL), sLevel: sL }); if (!st.lines.length) st.lines = full.lines.slice();
    const L = 46, H = 7; const R = room('metro', L, 13, H, { floorTex: tileTex('#c9c6bf', '#b2aea6'), wallTex: tileTex('#f3f1ea', '#d8d4c8', sL ? '#3a9a4a' : LCOL(st.lines[0])), ceilCol: 0xd5d8dc });
    const g = R.g; R.H = H; const stTex = stationTex(st);
    // Gleisbetten links und rechts vom Mittelbahnsteig (Bahnsteig z -4..4)
    for (const sd of [-1, 1]) { const bed = new THREE.Mesh(new THREE.PlaneGeometry(L * 2, 5), M(0x3a3632, 0.15)); bed.rotation.x = -Math.PI / 2; bed.position.set(PX, -1.2, PZ + sd * 6.5); g.add(bed);
      box(g, L * 2, 1.2, 0.3, 0, -0.6, sd * 4.1, M(0xb8b4ab, 0.3)); box(g, L * 2, 0.04, 0.35, 0, 0.02, sd * 3.85, M(0xf2d230, 0.6)); // Bahnsteigkante, gelbe Linie
      for (const o of [-0.72, 0.72]) box(g, L * 2, 0.12, 0.08, 0, -1.1, sd * 6.5 + o, M(0x8a8a8a, 0.4));
      for (let x = -L + 4; x < L; x += 15) panel(g, stTex, 6.4, 1.0, x, 3.2, sd * 12.95, sd > 0 ? Math.PI : 0); }
    R.walls.push([-L, -13, L, -4], [-L, 4, L, 13]); // nur der Bahnsteig ist begehbar
    for (let x = -L + 6; x < L - 4; x += 10) { box(g, 0.6, H, 0.6, x, H / 2, 0, M(sL ? '#9aa1a8' : LCOL(st.lines[0]), 0.35)); R.walls.push([x - 0.4, -0.4, x + 0.4, 0.4]); }
    for (let x = -L + 11; x < L - 6; x += 20) { box(g, 1.8, 0.45, 0.5, x, 0.45, 2.6, M(0x5d6d7e, 0.3)); }
    // Linienschild über dem Bahnsteig
    panel(g, stTex, 7.2, 1.12, 0, H - 1.2, 0.36, 0); panel(g, stTex, 7.2, 1.12, 0, H - 1.2, -0.36, Math.PI);
    // Zugzielanzeiger an beiden Enden des Bahnsteigs, an Stangen von der Decke
    { const bt = boardTex(st); for (const bx of [-18, 18]) { box(g, 3.3, 0.85, 0.16, bx, H - 2.3, 0, M(0x22272e, 0.2)); panel(g, bt, 3.1, 0.97 * 0.7, bx, H - 2.3, 0.085, 0); panel(g, bt, 3.1, 0.97 * 0.7, bx, H - 2.3, -0.085, Math.PI); for (const o of [-1.2, 1.2]) box(g, 0.05, 1.9, 0.05, bx + o, H - 0.95, 0, M(0x5a6068, 0.3)); } }
    // Treppe nach oben am Ende
    for (let i = 0; i < 12; i++) box(g, 0.42, 0.25 * (i + 1), 3.2, -L + 6.4 - i * 0.4, 0.125 * (i + 1), 0, M(0x9a958c, 0.3)); box(g, 0.08, 1, 4.6, -L + 4, 3.3, 1.7, M(0x5a6068, 0.3)); box(g, 0.08, 1, 4.6, -L + 4, 3.3, -1.7, M(0x5a6068, 0.3)); panel(g, signTex(sL && both ? 'Ausgang · U-Bahn ↑' : 'Ausgang ↑', sL ? '#2f7d3c' : '#0a3d8f'), 3, 0.6, -L + 3, 4.6, 0, Math.PI / 2);
    R.walls.push([-L, -1.7, -L + 6.6, 1.7]);
    // Fahrkartenautomat
    automat(g, -L + 11.5, -3.45, 0, st); automat(g, -L + 12.7, -3.45, 0, st); R.walls.push([-L + 10.9, -3.8, -L + 13.3, -3.0]);
    if (sL && both) trig(R, -L + 8, 0, 2.2, 'F · Treppe rauf zur U-Bahn', () => station(full, exit, 0, 'U'));
    else trig(R, -L + 8, 0, 2.2, 'F · Treppe rauf zum Ausgang', leave);
    if (!sL && full.sTun) { // Abgang zur S-Bahn am anderen Bahnsteigende
      for (let i = 0; i < 10; i++) box(g, 0.42, 0.04, 3.0, L - 6.4 + i * 0.4, 0.02 - i * 0.002, 0, M(0x6f6a62, 0.3)); box(g, 3.6, 0.5, 3.4, L - 4.4, -0.24, 0, M(0x1a1c20, 0.1));
      for (const zz of [-1.7, 1.7]) box(g, 4.6, 1, 0.08, L - 4.6, 0.5, zz, M(0x5a6068, 0.3));
      panel(g, signTex('S  S-Bahn eine Ebene tiefer ↓', '#2f7d3c'), 4.2, 0.62, L - 3, 4.6, 0, -Math.PI / 2); panel(g, signTex('S-Bahn ↓', '#2f7d3c', '#fff', 512, 160), 2.2, 0.68, L - 8.5, H - 1.4, 0.36, 0);
      R.walls.push([L - 2.2, -1.7, L, 1.7]); trig(R, L - 7, 0, 2.2, 'F · Treppe runter zur S-Bahn', () => station(full, exit, 0, 'S')); }
    /* Zweiter Ausgang am anderen Bahnsteigende (#97): führt zum OSM-Eingang, der am weitesten vom ersten Ausgang liegt.
       Nur aus den entr-Daten; Stationen mit einem Eingang behalten einen. Auf der U-Ebene einer S-Tunnelstation ist das
       Ende von der S-Treppe belegt, dort liegt der zweite Ausgang am anderen Ende der S-Ebene. */
    const ent = full.entr || []; if (ent.length >= 2 && !(!sL && full.sTun)) {
      const far = ent.reduce((m, e) => Math.hypot(e[0] - exit.x, e[1] - exit.z) > Math.hypot(m[0] - exit.x, m[1] - exit.z) ? e : m);
      const ex2 = { x: far[0] + 2, z: far[1] + 2, yaw: camYaw.v, fix: () => { [ex2.x, ex2.z] = exitNear(far[0] + 2, far[1] + 2); } };
      for (let i = 0; i < 12; i++) box(g, 0.42, 0.25 * (i + 1), 3.2, L - 6.4 + i * 0.4, 0.125 * (i + 1), 0, M(0x9a958c, 0.3)); box(g, 0.08, 1, 4.6, L - 4, 3.3, 1.7, M(0x5a6068, 0.3)); box(g, 0.08, 1, 4.6, L - 4, 3.3, -1.7, M(0x5a6068, 0.3)); panel(g, signTex('Ausgang ↑', sL ? '#2f7d3c' : '#0a3d8f'), 3, 0.6, L - 3, 4.6, 0, -Math.PI / 2);
      R.walls.push([L - 6.6, -1.7, L, 1.7]); trig(R, L - 8, 0, 2.2, 'F · Treppe rauf zum zweiten Ausgang', () => { if (inside) inside.exit = ex2; leave(); }); }
    trig(R, -L + 12, -2.6, 1.4, 'F · Fahrkartenautomat: Ziel wählen (3 €)', () => travelMenu(st));
    // Züge auf beiden Gleisen
    R.trains = [-1, 1].map((sd, i) => { const t = sL ? sTrainModel(sd) : trainModel(LCOL(st.lines[i % st.lines.length] || st.lines[0])); g.add(t); return { m: t, sd, x: 140 * (i ? -1 : 1), state: 'away', t: i * 14 + 6, dir: i ? 1 : -1 }; });
    if (onTrain) { const tr = R.trains[0]; tr.state = 'dwell'; tr.x = 0; tr.t = 7; }
    R.update = dt => { for (const tr of R.trains) { tr.t -= dt;
      if (tr.state === 'away' && tr.t <= 0) { tr.state = 'in'; tr.x = -tr.dir * 140; }
      else if (tr.state === 'in') { const d = -tr.x; const v = Math.min(18, Math.max(1.2, Math.abs(d) * 0.45)); tr.x += Math.sign(d) * v * dt; if (Math.abs(d) < 0.3) { tr.x = 0; tr.state = 'dwell'; tr.t = 14; sfx('bell', 0.25); } }
      else if (tr.state === 'dwell' && tr.t <= 0) { tr.state = 'out'; tr.v = 0; }
      else if (tr.state === 'out') { tr.v = Math.min(18, (tr.v || 0) + 3 * dt); tr.x += tr.dir * tr.v * dt; if (Math.abs(tr.x) > 140) { tr.state = 'away'; tr.t = 18 + Math.random() * 20; } }
      tr.m.position.set(PX + tr.x, 0, PZ + tr.sd * 6.5); tr.m.visible = tr.state !== 'away';
      if (tr.m.userData.doors) { const op = tr.state === 'dwell' ? Math.min(1, (14 - tr.t) / 1.2, tr.t / 1.2) : 0; for (const d of tr.m.userData.doors) d.position.x = d.userData.x0 + d.userData.s * 0.62 * Math.max(0, op); } } };
    R.trainNear = () => R.trains.find(tr => tr.state === 'dwell' && Math.sign(player.pos.z - PZ) === tr.sd && Math.abs(player.pos.z - PZ) > 2.6);
    R.station = full;
    const fromBelow = !sL && level === 'U' && full.sTun; // von der S-Bahn heraufgekommen: am Abgang stehen
    enter(R, onTrain ? [4, onTrain === 1 ? 2.4 : -2.4] : fromBelow ? [L - 9, 0] : [-L + 9, 0], onTrain ? Math.PI / 2 : fromBelow ? Math.PI / 2 : -Math.PI / 2, exit, `${sL ? 'S-Bahn' : 'U-Bahn'} ${st.name}`, st.p);
  }
  // S-Bahn Rhein-Main, Baureihe 423/430: vier Wagen, 67,4 m, drei Türen je Wagenseite (de.wikipedia „DB-Baureihe 423“);
  // hellgrauer Wagenkasten, rote Front und Türen, dunkles Fensterband, kein Logo. Türen gleiten beim Halt auf.
  function sTrainModel(sd) {
    const g = new THREE.Group(); const body = M(0xe4e6e8, 0.35), grey = M(0x6e757c, 0.3), win = M(0x26303a, 0.5), red = M(0xc8102e, 0.45); const doors = [];
    const CL = 16.6, n = 4, x0 = -(CL + 0.25) * 1.5; const side = -sd; // Türseite zum Bahnsteig
    for (let k = 0; k < n; k++) { const cx = x0 + k * (CL + 0.25);
      const b = new THREE.Mesh(new THREE.BoxGeometry(CL, 3.1, 2.9), body); b.position.set(cx, 0.55, 0); g.add(b);
      const sk = new THREE.Mesh(new THREE.BoxGeometry(CL, 0.5, 2.92), grey); sk.position.set(cx, -0.75, 0); g.add(sk);
      const w = new THREE.Mesh(new THREE.BoxGeometry(CL - 0.6, 0.95, 2.94), win); w.position.set(cx, 1.05, 0); g.add(w);
      const rf = new THREE.Mesh(new THREE.BoxGeometry(CL, 0.25, 2.6), grey); rf.position.set(cx, 2.2, 0); g.add(rf);
      for (const dx of [-5.2, 0, 5.2]) { for (const s of [-1, 1]) { const d = new THREE.Mesh(new THREE.BoxGeometry(0.66, 2.3, 0.06), red); d.position.set(cx + dx + s * 0.34, 0.3, side * 1.47); d.userData = { x0: d.position.x, s }; doors.push(d); g.add(d); }
        const back = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.3, 0.06), M(0x1a1d22, 0.1)); back.position.set(cx + dx, 0.3, side * 1.44); g.add(back);
        for (const s of [-1, 1]) { const d = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.3, 0.06), red); d.position.set(cx + dx, 0.3, -side * 1.47); g.add(d); } } }
    for (const e of [-1, 1]) { const ex = e * (2 * (CL + 0.25)); const nose = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.9, 2.8), red); nose.position.set(ex + e * 0.5, 0.45, 0); g.add(nose);
      const ws = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.0, 2.3), win); ws.position.set(ex + e * 1.07, 1.2, 0); g.add(ws);
      for (const z of [-0.95, 0.95]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.3), new THREE.MeshBasicMaterial({ color: 0xfff6dc })); l.position.set(ex + e * 1.07, -0.35, z); g.add(l); } }
    g.userData.doors = doors; return g;
  }
  function trainModel(col) {
    const g = new THREE.Group(); const body = M(0xd8dde2, 0.35), win = M(0x8fa6bb, 0.75), stripe = M(new THREE.Color(col).getHex(), 0.5);
    for (const z of [-13, 13]) { const b = new THREE.Mesh(new THREE.BoxGeometry(25, 3.2, 2.65), body); b.position.set(z, 1.6 - 1.2 + 0.2, 0); g.add(b); const w = new THREE.Mesh(new THREE.BoxGeometry(24, 0.9, 2.7), win); w.position.set(z, 2.0 - 1.2 + 0.4, 0); g.add(w); const s = new THREE.Mesh(new THREE.BoxGeometry(25.05, 0.3, 2.7), stripe); s.position.set(z, 0.95 - 1.2 + 0.2, 0); g.add(s);
      for (let d = -9; d <= 9; d += 6) { const door = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.2, 2.72), M(0x8e969e, 0.3)); door.position.set(z + d, 1.3 - 1.2 + 0.3, 0); g.add(door); } }
    return g;
  }
  // Netz: Nachbarn je Linie, Fahrzeit über Breitensuche (Umstieg + 3 Min.)
  let adj = null, adjM = null; // Nachbarschaft nur einmal je geladenem Netz aufbauen
  function planAll(from) {
    if (adjM !== metro) { adjM = metro; adj = new Map(); for (const l of metro.lines) for (let i = 0; i < l.stops.length; i++) { const a = l.stops[i]; if (!adj.has(a)) adj.set(a, []); if (i) adj.get(a).push([l.stops[i - 1], l.ref]); if (i < l.stops.length - 1) adj.get(a).push([l.stops[i + 1], l.ref]); } }
    const best = new Map([[from.id + '|', 0]]); const q = [[0, from.id, '', [from.id]]]; const all = new Map();
    while (q.length) { q.sort((a, b) => a[0] - b[0]); const [c, id, line, path] = q.shift(); if (!all.has(id)) all.set(id, { min: Math.max(2, Math.round(c)), path, line }); /* erster Treffer je Station ist der günstigste */ for (const [n, l] of adj.get(id) || []) { const nc = c + 1.8 + (line && l !== line ? 3 : 0); const k = n + '|' + l; if (nc < (best.get(k) ?? 1e9)) { best.set(k, nc); q.push([nc, n, l, path.concat(n)]); } } }
    return all;
  }
  // Eine Suche liefert alle Ziele (Fahrkarten-Menü); plan() bleibt für ride() und außen
  function plan(from, to) { return planAll(from).get(to.id) || null; }
  const reachable = s => { const k = Math.floor(s.p[0] / X.TS) + '_' + Math.floor(s.p[1] / X.TS); return !!X.WIDX.tiles[k]; };
  let menuEl = null, closeTravel = null;
  function travelMenu(st) {
    if (!menuEl) { menuEl = document.createElement('div'); menuEl.id = 'metromenu'; menuEl.style.cssText = 'position:fixed;inset:0;background:#000b;display:none;align-items:center;justify-content:center;z-index:45;font-family:system-ui,sans-serif'; document.body.appendChild(menuEl); }
    const all = planAll(st); const dests = metro.stations.filter(s => s.id !== st.id && reachable(s)).map(s => ({ s, p: all.get(s.id) })).filter(d => d.p).sort((a, b) => a.p.min - b.p.min);
    const mine = dests.filter(d => d.s.lines.some(l => st.lines.includes(l))), other = dests.filter(d => !d.s.lines.some(l => st.lines.includes(l)));
    const item = d => `<div class="mi" data-id="${esc(d.s.id)}" style="display:flex;justify-content:space-between;gap:10px;padding:6px 8px;border-radius:7px;cursor:pointer"><span>${d.s.lines.map(l => `<b style="background:${esc(LCOL(l))};color:#fff;border-radius:4px;padding:0 5px;font-size:12px;margin-right:4px">${esc(l)}</b>`).join('')}${esc(d.s.name)}</span><span style="color:#aaa">${d.p.min} Min.</span></div>`;
    menuEl.innerHTML = `<div style="background:#16181d;color:#eee;border:1px solid #333;border-radius:12px;padding:16px 18px;width:min(560px,94vw);max-height:86vh;overflow:auto"><h3 style="margin:0 0 4px">🚇 ${esc(st.name)}</h3><div style="color:#aaa;font-size:13px;margin-bottom:8px">Fahrkarte 3 € · Du hast ${player.money} € · Klick aufs Ziel</div>` +
      (mine.length ? `<div style="color:#ffd84a;font-size:13px;margin:6px 0">Direkt (${esc(st.lines.join(', '))})</div>` + mine.map(item).join('') : '') + (other.length ? `<div style="color:#ffd84a;font-size:13px;margin:10px 0 6px">Mit Umstieg</div>` + other.map(item).join('') : '') +
      `<div style="margin-top:10px;text-align:right"><button id="mm_x" style="background:#2a2d35;color:#eee;border:1px solid #444;border-radius:8px;padding:8px 14px;font:600 14px system-ui;cursor:pointer">Abbrechen</button></div></div>`;
    const close = () => { menuEl.style.display = 'none'; X.shopOpen = false; window.__noAutoMenu = false; if (wasLocked) { wasLocked = false; try { X.renderer.domElement.requestPointerLock(); } catch (e) {} } }; closeTravel = close;
    let wasLocked = !!document.pointerLockElement; window.__noAutoMenu = true; if (wasLocked) document.exitPointerLock(); X.shopOpen = true; for (const k in keys) keys[k] = false;
    menuEl.querySelector('#mm_x').onclick = close;
    for (const d of menuEl.querySelectorAll('.mi')) { d.onmouseenter = () => d.style.background = '#2a2d35'; d.onmouseleave = () => d.style.background = ''; d.onclick = () => { close(); ride(st, ST.get(d.dataset.id)); }; }
    menuEl.style.display = 'flex';
  }
  let riding = false;
  async function ride(from, to) {
    if (riding || !to) return; const p = plan(from, to); if (!p) return; riding = true;
    let fine = false; if (player.money >= 3) player.money -= 3; else if (Math.random() < 0.35) fine = true;
    const ov = document.createElement('div'); ov.style.cssText = 'position:fixed;inset:0;background:#05070a;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;z-index:46;font-family:system-ui,sans-serif;transition:opacity .4s'; document.body.appendChild(ov);
    const names = p.path.map(id => (ST.get(id) || {}).name || id);
    ov.innerHTML = `<div style="font-size:14px;color:#aaa">${esc(p.line || to.lines[0])} · Richtung ${esc(to.name)}</div><div id="rnext" style="font-size:30px;font-weight:800;margin:10px 0">${esc(names[1] || to.name)}</div><div style="width:min(420px,80vw);height:6px;background:#222;border-radius:3px"><div id="rbar" style="height:6px;width:0;background:${esc(LCOL(p.line || to.lines[0]))};border-radius:3px"></div></div><div style="font-size:13px;color:#888;margin-top:10px">${p.path.length - 1} Halte · ${p.min} Minuten</div>`;
    sfx('bell', 0.4); const t0 = performance.now(); const exitPt = to.entr && to.entr.length ? to.entr.reduce((m, e) => Math.hypot(e[0] - to.p[0], e[1] - to.p[1]) < Math.hypot(m[0] - to.p[0], m[1] - to.p[1]) ? e : m) : to.p; /* nächster Eingang zum Stationspunkt, nicht der erste aus OSM */
    const loading = X.streamInit(exitPt[0], exitPt[1]); let done = false; loading.then(() => done = true, () => done = true);
    // @ts-ignore -- Baseline #119: DOM-/Zahl-String-Typen, kein X-Fehler
    await new Promise(res => { const tick = () => { const k = Math.min(1, (performance.now() - t0) / 3500); const bar = ov.querySelector('#rbar'); if (bar) bar.style.width = (k * 100) + '%'; const i = Math.min(names.length - 1, 1 + Math.floor(k * (names.length - 1))); const nx = ov.querySelector('#rnext'); if (nx) nx.textContent = names[i]; if (k >= 1 && done) res(); else setTimeout(tick, 60); }; tick(); });
    try { await X.streamInit(exitPt[0], exitPt[1]); } catch (e) { /* Kacheln laden weiter */ } /* #269: nach dem frühen Laden hat die Spielschleife das Ziel während der Anzeige wieder freigeben können */
    { const zv = /** @type {any} */ (X).zeitVor; if (zv) zv(p.min / 60); else world.hour = (world.hour + p.min / 60) % 24; } /* Fahrzeit über Mitternacht zählt den Spieltag (wohnen.js) */
    const [ex, ez] = exitPt; const [fx, fz] = exitNear(ex + 2, ez + 2); const exit = { x: fx, z: fz, yaw: camYaw.v, fix: () => { if (to.sOnly) placeEntr(exitPt, to); [exit.x, exit.z] = exitNear(exitPt[0] + 2, exitPt[1] + 2); } }; /* erst beim Aussteigen festlegen: dann sind die Straßen da */
    if (to.entr && to.entr.length) station(to, exit, 1, to.sTun && (!(p.line || '').startsWith('U')) && hasS(to) ? 'S' : 'U'); else { leaveSilent(); player.pos.set(fx, TH(fx, fz), fz); if (player.mesh) player.mesh.position.copy(player.pos); }
    ov.style.opacity = '0'; setTimeout(() => ov.remove(), 450); riding = false;
    if (fine) { player.money = Math.max(0, player.money - 60); showMsg('FAHRKARTENKONTROLLE: 60 € ERHÖHTES BEFÖRDERUNGSENTGELT', 2600); } else showMsg(to.name.toUpperCase(), 1400);
    if (X.emit) X.emit('metro', player.pos, { to: to.id });
  }

  // ---------- Eingänge an der Oberfläche ----------
  const entrGroups = new Map(); let scanT = 0;
  // Seit 12.11.2026: Geometrie und Material einmal für alle Eingänge (vorher je Eingang neu, und die
  // U-Texturen wurden beim Abbau nie freigegeben). Das Namensschild gibt es je Station einmal, mit Zähler.
  let EG = null; const nameMats = new Map();
  const eg = () => EG || (EG = { metal: M(0x2e3134, 0.2), glass: new THREE.MeshLambertMaterial({ color: 0xdfe8ee, emissive: 0xcfe0ea, emissiveIntensity: 0.35, transparent: true, opacity: 0.45, side: THREE.DoubleSide }), glassG: new THREE.PlaneGeometry(4, 0.8), cubeM: new THREE.MeshBasicMaterial({ map: canvasTex(128, 128, (c) => { c.fillStyle = '#17a589'; c.fillRect(0, 0, 128, 128); c.strokeStyle = '#f4fff8'; c.lineWidth = 18; c.beginPath(); c.moveTo(34, 18); c.lineTo(34, 72); c.arc(64, 72, 30, Math.PI, 0, true); c.lineTo(94, 18); c.stroke(); }, 1, 1) }), cubeG: new THREE.BoxGeometry(0.9, 0.9, 0.9),
    // @ts-ignore -- Baseline #119: DOM-/Zahl-String-Typen, kein X-Fehler
    infoG: new THREE.BoxGeometry(1.2, 1.9, 0.18), infoM: new THREE.MeshBasicMaterial({ map: canvasTex(256, 384, (c, w, h) => { c.fillStyle = '#f3f3ee'; c.fillRect(0, 0, w, h); c.fillStyle = '#16202a'; c.font = 'bold 18px Arial'; c.fillText('Liniennetz', 12, 26); const L = [['#2a6fd1', 40], ['#5aa0e6', 70], ['#c0392b', 100], ['#e67e22', 130], ['#27ae60', 160], ['#8e44ad', 190]]; for (const [col, y] of L) { c.strokeStyle = col; c.lineWidth = 6; c.beginPath(); c.moveTo(14, y + 30); c.bezierCurveTo(90, y - 20, 160, y + 120, 242, y + 60); c.stroke(); } c.fillStyle = '#fff'; c.strokeStyle = '#16202a'; c.lineWidth = 2; for (let i = 0; i < 14; i++) { const x = 20 + (i * 37) % 220, y = 70 + (i * 53) % 260; c.beginPath(); c.arc(x, y, 5, 0, 7); c.fill(); c.stroke(); } }, 1, 1) }), postG: new THREE.BoxGeometry(0.14, 2.7, 0.14), boxG: new THREE.BoxGeometry(2.9, 0.62, 0.22), boxNameG: new THREE.PlaneGeometry(2.7, 0.48), hole: new THREE.PlaneGeometry(2.4, 4), holeM: new THREE.MeshBasicMaterial({ color: 0x0b0c0f }), step: new THREE.BoxGeometry(2.3, 0.02, 0.08), stepM: M(0x777777, 0.3),
    railS: new THREE.BoxGeometry(0.06, 1.0, 4), railB: new THREE.BoxGeometry(2.5, 1.0, 0.06), tube: new THREE.CylinderGeometry(0.035, 0.035, 4, 6), pole: new THREE.CylinderGeometry(0.07, 0.08, 3.3, 8), cap: new THREE.CylinderGeometry(0.1, 0.1, 0.12, 8),
    sign: new THREE.BoxGeometry(1.1, 1.1, 0.1), uM: new THREE.MeshBasicMaterial({ map: canvasTex(128, 128, (c) => { c.fillStyle = '#0a3d8f'; c.fillRect(0, 0, 128, 128); uLogo(c, 0, 0, 128); }, 1, 1) }),
    nameG: new THREE.PlaneGeometry(2.0, 0.46), clamp: new THREE.BoxGeometry(0.12, 0.5, 0.2) });
  const nameMat = st => { let e = nameMats.get(st.id); if (!e) { e = { n: 0, m: new THREE.MeshBasicMaterial({ map: canvasTex(512, 118, (c, w, h) => { c.fillStyle = '#fbfbf8'; c.fillRect(0, 0, w, h); /* Foto Seckbacher Landstraße: weißes Leuchtschild, türkises U, grauer Name */
      if (st.sOnly) sLogo(c, 16, 24, 70); else { c.fillStyle = '#1f9aa8'; c.fillRect(16, 24, 70, 70); c.fillStyle = '#fff'; c.fillRect(30, 34, 12, 40); c.fillRect(60, 34, 12, 40); c.fillRect(30, 64, 42, 12); } let x = 100; c.fillStyle = '#4a4e55'; fitFont(c, st.name, w - x - 16, 58, 18); c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(st.name, x + 6, 60); }, 1, 1) }) }; nameMats.set(st.id, e); } e.n++; return e.m; };
  const dropName = id => { const e = nameMats.get(id); if (e && --e.n <= 0) { e.m.map.dispose(); e.m.dispose(); nameMats.delete(id); } };
  // Oberirdische Station (kein Treppenabgang in OSM): Bahnsteig mit Mast, U-Würfel und Namensschild, F fährt ab
  let SCUBE = null; const sCube = () => SCUBE || (SCUBE = new THREE.MeshLambertMaterial({ map: X.canvasTex(128, 128, (c, w, h) => { c.fillStyle = '#3a9a4a'; c.fillRect(0, 0, w, h); c.beginPath(); c.arc(64, 64, 52, 0, 7); c.fillStyle = '#fff'; c.fill(); c.fillStyle = '#3a9a4a'; c.font = 'bold 84px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('S', 64, 70); }, 1, 1), emissive: 0x224422, emissiveIntensity: 0.5 }));
  function surfaceStopMesh(st) {
    const E = eg(); const g = new THREE.Group(); let p = st.p; if (X.pushOffRoads) { p = X.pushOffRoads(p[0], p[1], 1.5); } const y = TH(p[0], p[1]); g.userData.st = st.id;
    const onlyS = !st.lines.some(r => r[0] === 'U'); // S-Bahn: grünes S am Mast, kein Bahnsteig (Innenstadt im Tunnel)
    if (!onlyS) { const pl = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.3, 40), E.stepM); pl.position.set(0, 0.15, 0); pl.receiveShadow = true; g.add(pl); }
    const pole = new THREE.Mesh(E.pole, E.metal); pole.position.set(1.1, 1.65, 0); g.add(pole); const cu = new THREE.Mesh(E.cubeG, onlyS ? sCube() : E.cubeM); cu.position.set(1.1, 3.75, 0); g.add(cu);
    const zb = onlyS ? 2.2 : 8; const bx = new THREE.Mesh(E.boxG, E.metal); bx.position.set(0, 2.9, zb); g.add(bx); for (const x of [-1.38, 1.38]) { const ps = new THREE.Mesh(E.postG, E.metal); ps.position.set(x, 1.35, zb); g.add(ps); }
    const nm = nameMat(st); for (const ry of [0, Math.PI]) { const n = new THREE.Mesh(E.boxNameG, nm); n.position.set(0, 2.9, zb + (ry ? -0.115 : 0.115)); n.rotation.y = ry; g.add(n); }
    { const ib = new THREE.Mesh(E.infoG, E.infoM); ib.position.set(-1.2, 1.25, -6); ib.rotation.y = Math.PI / 2; g.add(ib); }
    const ne = X.nearestRoadDir ? X.nearestRoadDir(p[0], p[1], 40) : null; if (ne) g.rotation.y = ne.ang;
    g.position.set(p[0], y, p[1]); scene.add(g); return g; }
  function placeEntr(p, st) {
    if (st.sOnly) { p[0] = st.p[0]; p[1] = st.p[1]; p.off = false; } /* S-Halt: jedes Mal neu, die Straßen der Kachel kommen evtl. erst nach der Ankunft */
    if (X.pushOffRoads && !p.off) { if (st.sOnly && solidAt(p[0], p[1]) >= 0) { const [ox, oz] = outside(p[0], p[1]); p[0] = ox; p[1] = oz; } /* S-Halt: Stationspunkt liegt über dem Tunnel, oft unter Haus oder Straße */
      const [qx, qz] = X.pushOffRoads(p[0], p[1], 3.2); if (!Number.isNaN(qx) && Math.hypot(qx - p[0], qz - p[1]) < (st.sOnly ? 60 : 8)) { p[0] = qx; p[1] = qz; } p.off = true; } }
  // Austrittspunkt neben dem Abgang: frei und nicht auf der Fahrbahn
  function exitNear(x, z) { let [fx, fz] = outside(x, z); if (X.pushOffRoads) { const [qx, qz] = X.pushOffRoads(fx, fz, 1.2); if (!Number.isNaN(qx) && Math.hypot(qx - fx, qz - fz) < 15 && solidAt(qx, qz) < 0) { fx = qx; fz = qz; } }
    scanT = 0; // Eingänge sofort nachsehen: in der Station waren sie abgebaut, das Geländer entsteht erst nach der Ankunft
    return ausGelaender(fx, fz); }
  const aufGehweg = (qx, qz) => { if (!X.pushOffRoads) return true; const [ax, az] = X.pushOffRoads(qx, qz, 0.5); return Math.hypot(ax - qx, az - qz) < 0.1; };
  /** Nächster freier Fleck, falls (fx, fz) in einem Geländer liegt; mit (mx, mz) = Mitte des Eingangs mindestens 3,1 m davon entfernt, sonst stünde man zwischen den Brüstungen */
  function ausGelaender(fx, fz, mx, mz) {
    const mitte = mx !== undefined; if (!X.barrierNear || (!mitte && !X.barrierNear(fx, fz, 0.45))) return [fx, fz];
    for (let r = mitte ? 3.1 : 1; r < 7; r += 0.5) { let best = null, bd = 1e9; for (let k = 0; k < 16; k++) { const a = k / 8 * Math.PI, qx = (mitte ? mx : fx) + Math.cos(a) * r, qz = (mitte ? mz : fz) + Math.sin(a) * r, d = Math.hypot(qx - fx, qz - fz); if (d < bd && solidAt(qx, qz) < 0 && !X.barrierNear(qx, qz, 0.45) && aufGehweg(qx, qz)) { bd = d; best = [qx, qz]; } } if (best) return best; }
    return [fx, fz]; }
  function entranceMesh(p, st) {
    // Portal ist gut 5 m breit: Mitte mindestens 3,2 m vom Fahrbahnrand, sonst steht es halb auf der Straße (Konstablerwache)
    placeEntr(p, st);
    const E = eg(); const g = new THREE.Group(); const y = TH(p[0], p[1]); g.userData.st = st.id;

    const hole = new THREE.Mesh(E.hole, E.holeM); hole.rotation.x = -Math.PI / 2; hole.position.set(0, 0.04, 0); g.add(hole);
    for (let i = 0; i < 7; i++) { const s = new THREE.Mesh(E.step, E.stepM); s.position.set(0, 0.05, -1.8 + i * 0.55); g.add(s); }
    for (const [geo, x, z] of [[E.railS, -1.25, 0], [E.railS, 1.25, 0], [E.railB, 0, 2.0]]) { const r = new THREE.Mesh(geo, E.metal); r.position.set(x, 0.3, z); r.scale.y = 0.5; g.add(r); }
    for (const x of [-1.25, 1.25]) { const gl = new THREE.Mesh(E.glassG, E.glass); gl.rotation.y = Math.PI / 2; gl.position.set(x, 0.95, 0); g.add(gl); } // Glasbrüstung
    for (const x of [-1.25, 1.25]) { const h = new THREE.Mesh(E.tube, E.metal); h.rotation.x = Math.PI / 2; h.position.set(x, 1.1, 0); g.add(h); }
    // Mast mit U-Würfel und Namensschild darunter, beidseitig lesbar: von der Straße aus erkennbar
    // Portal wie am Foto: zwei dunkle Stützen über dem Treppenkopf, darauf der Leuchtkasten mit Namen (beidseitig)
    for (const x of [-1.38, 1.38]) { const ps = new THREE.Mesh(E.postG, E.metal); ps.position.set(x, 1.35, -1.9); g.add(ps); }
    const bx = new THREE.Mesh(E.boxG, E.metal); bx.position.set(0, 2.9, -1.9); g.add(bx);
    { const pole = new THREE.Mesh(E.pole, E.metal); pole.position.set(2.1, 1.65, 1.6); g.add(pole); const cu = new THREE.Mesh(E.cubeG, st.sOnly ? sCube() : E.cubeM); cu.position.set(2.1, 3.75, 1.6); g.add(cu); } // leuchtender U-Würfel am Mast (Foto Am Röthenek)
    { const ib = new THREE.Mesh(E.infoG, E.infoM); ib.position.set(-2.0, 0.95, 1.2); ib.rotation.y = Math.PI / 2; g.add(ib); } // Infokasten mit gezeichnetem Liniennetz
    const nm = nameMat(st); for (const ry of [0, Math.PI]) { const n = new THREE.Mesh(E.boxNameG, nm); n.position.set(0, 2.9, -1.9 + (ry ? -0.115 : 0.115)); n.rotation.y = ry; g.add(n); }
    const ne = nearestEdge(p[0], p[1], 20); if (ne) { const e = edgeNormal(ne.b.p, ne.e); g.rotation.y = Math.atan2(e.dx, e.dz); }
    g.position.set(p[0], y, p[1]); scene.add(g);
    if (X.sperre) g.userData.frei = X.sperre(gelaenderSegs(p[0], p[1], g.rotation.y));
    return g;
  }
  function updateEntrances(dt) {
    scanT -= dt; if (scanT > 0) return; scanT = 1;
    let neu = null; const want = new Set(); for (const s of metro.stations) for (let i = 0; i < s.entr.length; i++) { const p = s.entr[i]; if ((p[0] - player.pos.x) ** 2 + (p[1] - player.pos.z) ** 2 < 300 * 300) { const k = s.id + '#' + i; want.add(k); if (!entrGroups.has(k)) { const g = entranceMesh(p, s); entrGroups.set(k, g); if (Math.hypot(g.position.x - player.pos.x, g.position.z - player.pos.z) < 4) neu = g; } } }
    if (neu && !player.car) { // Eingang entstand um die Figur herum (Ankunft mit der U-Bahn): daneben stellen
      const q = player.pos, m = neu.position, c = Math.cos(neu.rotation.y), n = Math.sin(neu.rotation.y), dx = q.x - m.x, dz = q.z - m.z, drin = Math.abs(dx * c - dz * n) < 1.75 && Math.abs(dx * n + dz * c) < 2.5;
      if (drin || (X.barrierNear && X.barrierNear(q.x, q.z, 0.45))) { const [x, z] = ausGelaender(q.x, q.z, m.x, m.z); q.set(x, Math.max(q.y, TH(x, z)), z); } }
    for (const s of metro.stations) { if (s.entr.length || (s.p[0] - player.pos.x) ** 2 + (s.p[1] - player.pos.z) ** 2 > 300 * 300) continue; const k = s.id + '#h'; want.add(k); if (!entrGroups.has(k)) entrGroups.set(k, surfaceStopMesh(s)); }
    for (const [k, g] of entrGroups) if (!want.has(k)) { scene.remove(g); if (g.userData.frei) g.userData.frei(); dropName(g.userData.st); entrGroups.delete(k); } /* Geometrie ist geteilt, nicht freigeben */
  }
  function nearMetro() {
    let best = null, bd = 9; for (const s of metro.stations) { for (const p of s.entr) { const d = (p[0] - player.pos.x) ** 2 + (p[1] - player.pos.z) ** 2; if (d < bd) { bd = d; best = { s, p, under: true }; } } if (!s.entr.length) { const d = (s.p[0] - player.pos.x) ** 2 + (s.p[1] - player.pos.z) ** 2; if (d < 18 * 18 && d < bd * 40) { bd = d / 40; best = { s, p: s.p, under: false }; } } }
    return best;
  }
  function nearHouse() {
    if (player.pos.y > TH(player.pos.x, player.pos.z) + 1.5) return null;
    const ne = nearestEdge(player.pos.x, player.pos.z, 1.6); if (!ne) return null; const b = ne.b; if (b.h < 7 || (b.k && b.k !== 'res' && b.k !== 'house' && b.k !== 'public')) return null; return b;
  }
  function onRoof() { const i = solidAt(player.pos.x, player.pos.z); if (i < 0) return null; const b = WORLD.buildings[i]; if (!b || b.h < 7) return null; return player.pos.y > roofHeight(b, player.pos.x, player.pos.z) - 0.6 ? b : null; }

  // Ausgang ins Freie: liegt der Punkt in einem Gebäude (z. B. Eingang in der Bahnhofshalle), den nächsten Punkt draußen suchen
  function outside(x, z) { if (solidAt(x, z) < 0) return D.freeSpot(x, z, 1.5); for (let r = 3; r < 260; r += 3) for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2; const qx = x + Math.cos(a) * r, qz = z + Math.sin(a) * r; if (solidAt(qx, qz) < 0 && solidAt(qx + 1, qz) < 0 && solidAt(qx - 1, qz) < 0) return [qx, qz]; } return [x, z]; }
  // ---------- Steuerung ----------
  let curT = null; let t = 0;
  function update(dt) {
    t += dt; updateEntrances(dt); curT = null;
    if (inside && !riding && X.inPocket && !X.inPocket(player.pos.x, player.pos.z)) { console.warn('Innenraum ohne leave() verlassen', inside.label || ''); leaveSilent(); } /* Spieler wurde aus dem Innenraum versetzt (Festnahme, Teleport): Zustand aufräumen, sonst hängt Fahren und F */
    if (inside) { if (inside.update) inside.update(dt); for (const n of inside.npc || []) { try { animateWalk(n, t, 0); } catch (e) {} }
      let bd = 1e9; for (const tr of inside.triggers) { const d = Math.hypot(player.pos.x - PX - tr.x, player.pos.z - PZ - tr.z); if (d < tr.r && d < bd) { bd = d; curT = tr; } }
      if (!curT && inside.trainNear && inside.trainNear()) curT = { label: 'F · Einsteigen: Ziel wählen (3 €)', act: () => travelMenu(inside.station) };
      return curT ? curT.label : null; }
    if (player.car || player.dead) return null;
    for (const fh of X.fHooks || []) { const r = fh(); if (r) { curT = r; return r.label; } } /* weitere F-Aktionen (Klinik-Aufzug) */
    const m = nearMetro(); if (m) { curT = { label: `F · ${m.s.sOnly ? 'S-Bahn' : m.under ? 'U-Bahn' : 'Bahn'} ${m.s.name} (${m.s.lines.join(', ')})`, act: () => { if (m.under) { const [fx, fz] = exitNear(m.p[0] + 2.2, m.p[1] + 2.2); station(m.s, { x: fx, z: fz, yaw: camYaw.v + Math.PI }); } else travelMenu(m.s); } }; return curT.label; }
    if (SH.near) { const s = SH.near; curT = { label: `F · ${s.name} betreten`, act: () => { if (player.wanted > 0) { showMsg('POLIZEI SUCHT DICH – KEIN EINKAUF', 1200); return; } shop(s, { x: player.pos.x, z: player.pos.z, yaw: camYaw.v + Math.PI }); } }; return curT.label; }
    const r = onRoof(); if (r) { curT = { label: 'F · Treppenhaus (runter)', act: () => { const ne = nearestEdge(player.pos.x, player.pos.z, 60); let ex = player.pos.x, ez = player.pos.z; if (ne) { const e = edgeNormal(ne.b.p, ne.e); const mx = e.ax + e.dx / 2, mz = e.az + e.dz / 2; const cx = r.p.reduce((a, p) => a + p[0], 0) / r.p.length, cz = r.p.reduce((a, p) => a + p[1], 0) / r.p.length; const sg = (mx - cx) * e.nx + (mz - cz) * e.nz > 0 ? 1 : -1; [ex, ez] = D.freeSpot(mx + e.nx * sg * 1.5, mz + e.nz * sg * 1.5, 1.5); } stairwell(r, { x: ex, z: ez, yaw: camYaw.v }); } }; return curT.label; }
    if (Math.hypot(player.pos.x - ZAPP_P[0], player.pos.z - ZAPP_P[1]) < 7) { curT = { label: 'F · Zappbar betreten', act: () => kneipe({ x: player.pos.x, z: player.pos.z, yaw: camYaw.v + Math.PI }) }; return curT.label; }
    const h = nearHouse(); if (h) { curT = { label: 'F · Hauseingang', act: () => stairwell(h, { x: player.pos.x, z: player.pos.z, yaw: camYaw.v + Math.PI }) }; return curT.label; }
    return null;
  }
  // Esc/F schließt das Fahrkarten-Menü selbst (vorher lief das close() des Ladens, Menü blieb stehen, #132); gehaltenes F zählt nicht
  addEventListener('keydown', e => { if (!menuEl || menuEl.style.display !== 'flex' || !closeTravel) return; if (e.code === 'Escape' || e.code === 'KeyF' && !e.repeat) { closeTravel(); e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  addEventListener('keydown', e => { if (e.code !== 'KeyF' || X.shopOpen || riding || (menuEl && menuEl.style.display === 'flex')) return; if (curT) { e.preventDefault(); curT.act(); } });
  return { update, enter, leave, station, shop, stairwell, travelMenu, ride, plan, get inside() { return inside; }, get metro() { return metro; }, ST, nearMetro };
}
