// Fahrradständer, Voi und Radler (#273, aus game.js ausgelagert, Verhalten unverändert): Räder an den Ständern aus der
// Karte, Voi-E-Scooter am Straßenrand, Helme, Radler auf KI-Rädern, Umkippen.
/** @param {any} CTX Objekte aus game.js; POCKET, player, WPN als Getter, weil game.js sie neu zuweist oder erst später anlegt */
export function initFahrradstaender(CTX) {
  const { TH, THREE, WORLD, barrierHit, camShake, cars, exitCar, freeSkel, makeBike, makeHuman, makeMoto, nearestRoadDir, onOtherRoad, pick, poseBikeRider, pushOffRoads, randomRoadPoint, roadsNear, scene, sfx, shootables, showMsg, solidAt, spawnPedAt, surfAt } = CTX;
  // Fahrradständer aus der Karte: dort stehen Räder (selten ein Motorrad) zum Mitnehmen bereit, solange man in der Nähe ist
  let rackT = 0;
  function updateBikeRacks(dt) { if (CTX.POCKET || (rackT -= dt) > 0) return; rackT = 2; voiSpawn(); let n = 0; const px = CTX.player.pos.x, pz = CTX.player.pos.z; let have = 0; for (const c of cars) if (c.userData.rack && (c.position.x - px) ** 2 + (c.position.z - pz) ** 2 < 200 * 200) have++; if (have >= 8) return;
    for (const f of WORLD.furniture) { if (f.k !== 'bicycle_parking') continue; if (!f.off) { const [qx, qz] = pushOffRoads(f.x, f.z, 0.7); if (Number.isNaN(qx) || Math.hypot(qx - f.x, qz - f.z) > 12) f.skip = true; else { f.x = qx; f.z = qz; } f.off = true; } if (f.skip) continue; const d2 = (f.x - px) ** 2 + (f.z - pz) ** 2; if (d2 > 160 * 160 || d2 < 25 * 25) continue; if (f._v && cars.includes(f._v)) continue; if (f._t && performance.now() - f._t < 60000) continue; f._t = performance.now(); if (Math.random() < 0.5) continue; /* nur jeder zweite Ständer */ if (++n > 2 || have + n > 8) break;
      if (solidAt(f.x, f.z) >= 0 || barrierHit(f.x, f.z, 0.4)) { f._t = performance.now(); continue; } const ne = nearestRoadDir(f.x, f.z, 20); const c = Math.random() < 0.15 ? makeMoto() : makeBike(); c.position.set(f.x, surfAt(f.x, f.z, TH(f.x, f.z) + 2), f.z); const h = (ne ? ne.ang : 0) + Math.PI / 2; c.userData.heading = h; c.rotation.y = h; c.userData.mode = 'parked'; c.userData.rack = true;
      scene.add(c); cars.push(c); shootables.push(c); f._v = c; f._t = performance.now(); } }
  function voiSpawn() { const px = CTX.player.pos.x, pz = CTX.player.pos.z; let have = 0; for (const c of cars) if (c.userData.voi && c.userData.mode === 'parked' && (c.position.x - px) ** 2 + (c.position.z - pz) ** 2 < 180 * 180) have++; if (have >= 6) return;
    const rs = roadsNear(px, pz, 1, true); if (!rs.length) return; const p = randomRoadPoint(pick(rs)); const d = Math.hypot(p.x - px, p.z - pz); if (d < 30 || d > 160 || p.road.mw) return; const sd = Math.random() < 0.5 ? 1 : -1; const x = p.x + Math.cos(p.heading) * (p.road.w / 2 + 1.4) * sd, z = p.z - Math.sin(p.heading) * (p.road.w / 2 + 1.4) * sd; if (solidAt(x, z) >= 0 || barrierHit(x, z, 0.4) || onOtherRoad(x, z, null, 0.6)) return; /* Roller nicht auf die Nachbarstraße */
    const c = makeVoi(); c.position.set(x, surfAt(x, z, TH(x, z) + 2), z); c.userData.heading = p.heading; c.rotation.y = p.heading; c.userData.mode = 'parked'; scene.add(c); cars.push(c); shootables.push(c); }
  // Voi-Aufbau und Helme: je eine geteilte Geometrie und geteilte Materialien statt neuer je Fahrzeug (disposeCar gab sie nie frei). Räder bekommen weder Dellen noch Wrackfarbe, also bleibt Geteiltes unverändert
  const VOI_M = new THREE.MeshLambertMaterial({ color: 0xf26d5b }), VOI_DECK_G = new THREE.BoxGeometry(0.17, 0.06, 1.0), VOI_ST_G = new THREE.CylinderGeometry(0.025, 0.025, 1.0, 6);
  const HELMET_G = new THREE.SphereGeometry(0.15, 12, 10), HELMET_M = new Map();
  function makeVoi() { // Voi-E-Scooter (Fotos): lachsfarbenes Trittbrett und Lenkstange auf dem Rad-Fahrwerk
    const c = makeBike(0xf26d5b); const fm = c.userData.bodyMats[0]; c.traverse(o => { if (o.isMesh && (o.material === fm || (o.geometry.parameters && (o.geometry.parameters.width === 0.12 || o.geometry.parameters.width === 0.3)))) o.visible = false; });
    const body = c.children[0], vm = VOI_M; const deck = new THREE.Mesh(VOI_DECK_G, vm); deck.position.set(0, 0.16, 0); body.add(deck); const st = new THREE.Mesh(VOI_ST_G, vm); st.position.set(0, 0.62, 0.42); st.rotation.x = -0.15; body.add(st);
    c.userData.voi = true; c.userData.type = 'voi'; return c; }
  function addHelmet(h, col) { const hc = col ?? pick([0x111111, 0xeeeeee, 0xc0392b, 0x2d6fd8]); let hm = HELMET_M.get(hc); if (!hm) { hm = new THREE.MeshLambertMaterial({ color: hc }); HELMET_M.set(hc, hm); } const m = new THREE.Mesh(HELMET_G, hm); m.scale.set(1, 1.05, 1.1);
    /* Am Kopfknochen statt fest auf 1,68 m: Fahrer beugt sich auf dem Motorrad vor (poseBikeRider), der Helm blieb hinter dem Kopf (André 12.11.2026).
       Knochen-Y zeigt nach oben aus dem Hals (aimB), Maßstab des Knochens herausrechnen */
    const hb = h.userData.bones && h.userData.bones.Head;
    if (hb) { h.updateMatrixWorld(true); const bs = new THREE.Vector3(), hs = new THREE.Vector3(); hb.getWorldScale(bs); h.getWorldScale(hs); const k = (hs.y || 1) / (bs.y || 1); m.scale.multiplyScalar(k); m.position.set(0, 0.1 * k, 0.01 * k); hb.add(m); }
    else { m.position.set(0, 1.68, 0.01); h.add(m); }
    h.userData.helmet = m; return m; }
  // Radler auf einem KI-Rad: eine Figur als Kind des Rads (nicht in peds), beim Klauen steigt sie ab und flieht
  function addRider(c) { const h = makeHuman(Math.random() < 0.5), m = !!c.userData.moto; h.position.set(0, m ? -0.02 : 0.05, m ? -0.22 : -0.24); c.add(h); c.userData.rider = h; poseBikeRider(h, m, Math.random() * 6); return h; }
  function dropRider(c, flee = true) { const u = c.userData; if (!u.rider) return null; const r = u.rider; c.remove(r); u.rider = null; freeSkel(r); /* Figur wird verworfen: Knochen-Textur freigeben, disposeCar erreicht sie nicht mehr */ const d = spawnPedAt(c.position.x + Math.cos(u.heading) * 1.1, c.position.z - Math.sin(u.heading) * 1.1); if (d) { d.userData.state = flee ? 'flee' : 'stunned'; d.userData.fleeT = 8; if (!flee) CTX.WPN.stun(d, 'hit', 2.5); } return d; }
  // Umgekipptes Rad/Motorrad (nicht versunken) bleibt nutzbar: E stellt es wieder auf (André 13.11.2026, #101)
  const remountable = u => u.mode === 'wreck' && u.bike && !u.sunk;
  function tipBike(c, src) { const u = c.userData; if (c === CTX.player.car) { CTX.player.hp -= 15; camShake(0.3); showMsg('GESTÜRZT', 900); exitCar(); } const d = dropRider(c, false); u.hp = 0; u.speed = 0; u.mode = 'wreck'; u.wreckT = 0; c.rotation.z = Math.PI / 2 * 0.92; c.position.y += 0.1; sfx('crash', 0.35, c.position); return d; }
  return { updateBikeRacks, addHelmet, addRider, dropRider, tipBike, remountable };
}
