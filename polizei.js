// Polizei (#273, aus game.js ausgelagert, Verhalten unverändert): Polizeihubschrauber ab 4 Sternen samt Scharfschütze,
// Sterne mit Obergrenze je Tat, Streifenbeamte (aussteigen, festnehmen, schießen) und Streifenwagen auf dem Straßennetz.
// game.js behält dünne Hüllen mit den alten Namen, damit alle Aufrufer gleich bleiben.
/** @param {any} X Objekte aus game.js; DEMO, HELI, POCKET, WPN als Getter, weil game.js sie neu zuweist oder erst später anlegt */
export function initPolizei(X) {
  const { THREE, sfx, scene, world, rnd, pick, clamp, distSegSq, CITY, TH, solidAt, floorAt, moveWithCollision, _aiTo, makeHuman, makeGun, animateWalk, peds, shootables, randomRoadPoint, advanceAlongRoad, player, opts, creative, showMsg, _shotFrom, _shotTo, tracer, explode, burst, camShake, carTerrain, carFx, driveCar, roadsNear, despawnPed } = X;
  // Polizeihubschrauber (#63): ab 4 Sternen kreist er über dem Spieler, bei 5 Sternen und unerreichbarem Spieler (Dach) schießt der Scharfschütze
  const PHELI = [];
  let PHELI_WAIT = 0, PHELI_SPARE = null; // PHELI_SPARE: abgezogener Hubschrauber wartet auf den nächsten Einsatz (kein Neubau, nichts bleibt auf der GPU liegen)
  function makePoliceHeli() { const g = X.HELI.makeHeli(); const seen = new Map();
    g.traverse(o => { if (!o.isMesh || !o.material || !o.material.color) return; const hx = o.material.color.getHex(); if (hx !== 0xc8102e && hx !== 0xf4f4f2) return; if (!seen.has(o.material)) { const m = o.material.clone(); m.color.setHex(hx === 0xc8102e ? 0x1d4f9e : 0xc4c9d0); seen.set(o.material, m); } o.material = seen.get(o.material); });
    const rotor = g.children.find(c => c.isGroup && Math.abs(c.position.y - 3.2) < 0.01);
    const laser = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 1), new THREE.MeshBasicMaterial({ color: 0xff2020, transparent: true, opacity: 0.7 }));
    laser.visible = false; scene.add(laser);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.25, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffee })); lamp.position.set(0, 0.2, 2.2);
    g.add(lamp);
    g.userData = { pheli: true, hp: 450, ang: Math.random() * 6.28, aimT: 0, shotT: 2.5, rotor, laser, lamp, hitT: 0 }; return g; }
  function dropPoliceHeli(h) { scene.remove(h); h.userData.laser.visible = false; scene.remove(h.userData.laser); const i = shootables.indexOf(h);
    if (i >= 0) shootables.splice(i, 1); PHELI.splice(PHELI.indexOf(h), 1); PHELI_SPARE = h; }
  function policeHeli(dt) {
    const off = opts.police === false || creative.on || X.POCKET || player.dead || player.wanted < 4 || !X.HELI.makeHeli;
    if (off) { while (PHELI.length) dropPoliceHeli(PHELI[0]); PHELI_WAIT = 0; return; }
    const want = 1; /* immer nur ein Hubschrauber (André 12.11.2026) */ PHELI_WAIT -= dt;
    if (PHELI.length < want && PHELI_WAIT <= 0) { let h = PHELI_SPARE; if (h) { PHELI_SPARE = null;
        Object.assign(h.userData, { hp: 450, ang: Math.random() * 6.28, aimT: 0, shotT: 2.5, hitT: 0 }); scene.add(h.userData.laser);
        } else h = makePoliceHeli(); const a = Math.random() * 6.28;
      h.position.set(player.pos.x + Math.cos(a) * 260, player.pos.y + 70, player.pos.z + Math.sin(a) * 260); scene.add(h); shootables.push(h); PHELI.push(h);
      PHELI_WAIT = 4; showMsg('POLIZEIHUBSCHRAUBER IM ANFLUG', 1500); }
    const ground = TH(player.pos.x, player.pos.z); const high = player.pos.y > ground + 4; const night = world.hour < 6.5 || world.hour > 19;
    for (const h of [...PHELI]) { const u = h.userData;
      if (u.hp <= 0) { try { burst(h.position.clone(), 0xff8a30, 40);
          } catch (e) { /* nur Effekt */ } sfx('explosion', 1); dropPoliceHeli(h); PHELI_WAIT = 30; raiseWanted(1, 5); showMsg('HUBSCHRAUBER ABGESCHOSSEN', 1600); continue; }
      u.ang += dt * 0.35;
      const R = 45, tx = player.pos.x + Math.cos(u.ang + PHELI.indexOf(h) * 3.14) * R, tz = player.pos.z + Math.sin(u.ang + PHELI.indexOf(h) * 3.14) * R, ty = Math.max(player.pos.y, ground) + 32;
      const dx = tx - h.position.x, dy = ty - h.position.y, dz = tz - h.position.z, L = Math.hypot(dx, dy, dz) || 1, sp = Math.min(L, 30 * dt);
      h.position.x += dx / L * sp; h.position.y += dy / L * sp; h.position.z += dz / L * sp;
      h.rotation.y = Math.atan2(player.pos.x - h.position.x, player.pos.z - h.position.z); h.rotation.x = 0.12; if (u.rotor) u.rotor.rotation.y += dt * 40;
      u.lamp.material.color.setHex(night ? 0xffffee : 0x666666);
      if (u.hitT > 0) u.hitT -= dt;
      const snipe = player.wanted >= 5 && high; if (snipe) u.aimT += dt; else u.aimT = Math.max(0, u.aimT - dt);
      const lz = u.laser; lz.visible = snipe && u.aimT > 2; if (lz.visible) { const a = h.position.clone(); a.y -= 0.5; const b = player.pos.clone();
        b.y += 1.3; const d = a.distanceTo(b); lz.scale.z = d; lz.position.copy(a).lerp(b, 0.5); lz.lookAt(b); }
      if (snipe && u.aimT > 8) { u.shotT -= dt; if (u.shotT <= 0) { u.shotT = 2.5; const from = h.position.clone(); from.y -= 0.5;
          const target = player.pos.clone(); target.y += 1.3; const hit = Math.random() < Math.min(0.9, 0.35 + (u.aimT - 8) * 0.05);
          if (!hit) { target.x += rnd(-2, 2); target.z += rnd(-2, 2); }
          tracer(from, target, 0.05, 120); sfx('shot', 0.8);
          if (hit && !opts.god) { player.hp -= 45; camShake(0.4); showMsg('SCHARFSCHÜTZE!', 900); } } } } }
  // Sterne wie in GTA (André 12.11.2026): jede Tat hat eine Obergrenze (Passant geschlagen/getötet höchstens 1–2 Sterne, Polizist 3–4,
  // Hubschrauber 5); über der Grenze nur Fahndung verlängern. Höchstens ein Stern Zuwachs je 8 s, damit drei Schüsse nicht hochtreiben.
  let WANT_GAIN = 0, WANT_GAIN_T = 0;
  function raiseWanted(n, cap = 5) { if (opts.police === false) return; player.wantedTimer = 15; const now = performance.now() / 1000;
    if (now - WANT_GAIN_T > 8) { WANT_GAIN = 0; WANT_GAIN_T = now; }
    if (player.wanted >= cap) return; const add = Math.min(n, 1 - WANT_GAIN, cap - player.wanted); if (add <= 0) return; WANT_GAIN += add;
    player.wanted = clamp(player.wanted + add, 0, 5); }
  function copCount() { let n = 0; for (const p of peds) if (p.userData.cop && p.userData.state !== 'dead') n++; return n; }
  function spawnOfficer(car) {
    // erst die Wand prüfen, dann das Modell bauen (sonst alle paar Sekunden ein weggeworfener Klon); steht vorn eine Wand, steigt er hinten aus
    const u = car.userData; let x = car.position.x + Math.cos(u.heading) * 2.2, z = car.position.z - Math.sin(u.heading) * 2.2;
    if (solidAt(x, z) >= 0) { x = car.position.x - Math.cos(u.heading) * 2.2; z = car.position.z + Math.sin(u.heading) * 2.2;
      if (solidAt(x, z) >= 0) return null; }
    const h = makeHuman(false, { model: 'swat', keepColors: true, top: 0x1f3a6b, pants: 0x1a2e52, style: 'jacket', hair: 'cap' });
    h.position.set(x, TH(x, z), z); const gun = makeGun(); h.userData.hand.add(gun); h.userData.gun = gun; h.userData.aiming = true;
    Object.assign(h.userData, { road: pick(CITY.roads), seg: 0, dir: 1, side: 1, speed: 2.6, hp: 100, state: 'cop', t: 0, cop: true, shotT: rnd(0.5, 1.5), car, grab: 0, hotT: 0, shots: 0 });
    scene.add(h); peds.push(h); shootables.push(h); u.officer = h; return h;
  }
  function copAI(h, dt) {
    const u = h.userData; const to = _aiTo.subVectors(player.pos, h.position); const d = to.length();
    // Fahndung vorbei: Beamter verschwindet (steigt ein). Vorher wurde er zum Passanten mit Pistole, das Auto bekam sofort den nächsten – hunderte „Polizisten“ in Sekunden (Issues #1, #2)
    if (player.wanted <= 0 || player.dead) { if (u.car) { u.car.userData.officer = null; u.car.userData.officerT = 6; } despawnPed(h); return; }
    const dirx = to.x / (d || 1), dirz = to.z / (d || 1); h.rotation.y = Math.atan2(dirx, dirz);
    // Unter 2 Sternen wird festgenommen statt geschossen. Schusswaffe nur ab 2 Sternen oder wenn der Spieler selbst eine in der Hand hat (wirkt 6 s nach)
    if (X.WPN.DEF[X.WPN.cur].kind === 'gun') u.hotT = 6; else if (u.hotT > 0) u.hotT -= dt;
    const fire = player.wanted >= 2 || u.hotT > 0; u.aiming = fire;
    if (!fire) { // Festnahme: hinlaufen (schneller als Streife, langsamer als ein rennender Spieler), Waffe unten, 1,4 s festhalten wie die Demo-Polizei
      if (!u.warned) { u.warned = true; showMsg('POLIZEI · Stehen bleiben!', 2500); }
      if (d > (player.car ? 4 : 1.1)) { moveWithCollision(h.position, dirx * 5 * dt, dirz * 5 * dt, 0.3);
        h.position.y = floorAt(h.position.x, h.position.z, h.position.y + 0.3); animateWalk(h, u.t, 5.5); }
      else animateWalk(h, u.t, 0);
      if (!player.car && !(player.bustedT > 0) && d < 1.35) { u.grab += dt; if (u.grab > 1.4) { u.grab = 0; X.DEMO.busted();
          } } else u.grab = Math.max(0, u.grab - dt);
      return;
    }
    if (d > 9) { moveWithCollision(h.position, dirx * u.speed * dt, dirz * u.speed * dt, 0.3);
      h.position.y = floorAt(h.position.x, h.position.z, h.position.y + 0.3); animateWalk(h, u.t, 4); }
    else animateWalk(h, u.t, 0);
    u.armR.rotation.x = -Math.PI / 2; u.armL.rotation.x = -Math.PI / 2; u.armL.rotation.z = -0.35;
    u.shotT -= dt; if (u.shotT <= 0 && d < 28) { u.shotT = rnd(0.9, 1.6); u.shots++; const from = _shotFrom; u.gun.userData.muzzle.getWorldPosition(from);
      const hit = Math.random() < (player.car ? 0.25 : 0.4); const target = _shotTo.copy(player.pos); target.y += 1.2; if (!hit) { target.x += rnd(-2, 2);
        target.y += rnd(-1, 1.5); target.z += rnd(-2, 2); }
      tracer(from, target, 0.04, 90); sfx('shot', clamp(1 - d / 40, 0.2, 0.7));
      if (hit) { if (player.car) { player.car.userData.hp -= 6; if (player.car.userData.hp <= 0) explode(player.car); } else player.hp -= 9; } }
  }
  const roadLen = r => r._len ?? (r._len = r.p.reduce((a, p, i) => i ? a + Math.hypot(p[0] - r.p[i - 1][0], p[1] - r.p[i - 1][1]) : 0, 0));
  function nearestRoadSeg(x, z, car = true, minLen = 0) { let best = 1e9, res = null;
    for (const r of roadsNear(x, z, 1, car)) if ((car || !(r.mw || r.ry)) && (!minLen || roadLen(r) >= minLen)) for (let i = 0; i < r.p.length - 1; i++) { const d = distSegSq(x, z, r.p[i][0], r.p[i][1], r.p[i + 1][0], r.p[i + 1][1]);
      if (d < best) { best = d; res = { road: r, seg: i }; } } return res; }
  function policeAI(c, dt) {
    const u = c.userData; const to = _aiTo.subVectors(player.pos, c.position); const d = to.length();
    if (d > 380) { const q = (() => { for (let k = 0; k < 30; k++) { const rr = randomRoadPoint(pick(roadsNear(player.pos.x, player.pos.z, 1, true))); const dd = Math.hypot(rr.x - player.pos.x, rr.z - player.pos.z); if (dd > 110 && dd < 200) return rr; } return null; })();
      if (q) { c.position.set(q.x, TH(q.x, q.z), q.z); u.onRoad = false; u.speed = 0; } return; }
    // Weit weg: über das Straßennetz Richtung Spieler, nah: direkt
    if (d > 40 && (!u.directT || u.directT <= 0)) {
      if (!u.onRoad) { const ns = nearestRoadSeg(c.position.x, c.position.z); if (ns) { const a = ns.road.p[ns.seg], b = ns.road.p[ns.seg + 1];
          const toB = Math.hypot(b[0] - player.pos.x, b[1] - player.pos.z) < Math.hypot(a[0] - player.pos.x, a[1] - player.pos.z); u.road = ns.road;
          u.dir = toB ? 1 : -1; u.seg = toB ? ns.seg : ns.seg + 1; u.onRoad = true; } }
      if (u.onRoad) { u.goal = player.pos; u.isCar = true; u.speed = Math.min(u.speed + 7 * dt, 15); const before = c.position.clone();
        advanceAlongRoad(u, c.position, u.speed * dt, u.road.w * 0.25 /* rechts, #99 */); if (c.position.distanceTo(before) > 12) { c.position.copy(before); u.onRoad = false; u.directT = 3; } c.rotation.y = u.heading; carFx(c, dt, false); carTerrain(c); if (u.respawn) { u.respawn = false; u.onRoad = false; u.directT = 3; } return; }
    }
    u.onRoad = false; u.goal = null; u.directT = Math.max(0, (u.directT || 0) - dt);
    const want = Math.atan2(to.x, to.z); const diff = ((want - u.heading + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
    const onFoot = !player.car;
    const ctrl = { fwd: onFoot ? d > 14 : d > 6, back: !onFoot && d < 4, left: diff > 0.1, right: diff < -0.1, brake: onFoot && d <= 14 };
    if (Math.abs(u.speed) < 1 && d > 8) { u.stuck = (u.stuck || 0) + dt; if (u.stuck > 1.5) { ctrl.fwd = false; ctrl.back = true; ctrl.left = !ctrl.left;
        if (u.stuck > 3) u.stuck = 0; } } else u.stuck = 0;
    driveCar(c, dt, ctrl);
    if (!player.car && d < 2.6 && Math.abs(u.speed) > 4) player.hp -= 12 * dt;
    u.officerT = Math.max(0, (u.officerT || 0) - dt);
    if (player.wanted > 0 && !player.dead && !player.car && d < 24 && Math.abs(u.speed) < 3 && !u.officer && u.officerT <= 0 && copCount() < 4) { spawnOfficer(c);
      u.officerT = 4; }
  }
  return { policeHeli, raiseWanted, spawnOfficer, copAI, nearestRoadSeg, policeAI };
}
