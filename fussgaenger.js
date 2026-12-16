// Fußgänger (#273, aus game.js ausgelagert, Verhalten unverändert): Passanten am Gehweg einsetzen und entfernen, nächster
// Gehweg zu einem Punkt, Abstand zu Hauswänden und die Passanten je Bild (Gehen, Polizei zu Fuß, Flucht, Sturz, Nachschub).
/** @param {any} CTX Objekte aus game.js; player, bildNr, POCKET, opts als Getter, weil game.js sie neu zuweist oder erst später anlegt */
export function initFussgaenger(CTX) {
  const { PED_VIS, TH, advanceAlongRoad, animateWalk, copAI, floorAt, freeSkel, lerpAngle, makeHuman, moveWithCollision, nearestRoadSeg, peds, pick, playAnim, ragdoll, randomRoadPoint, rnd, roadsNear, scene, shootables, solidAt, unshoot, waterAt } = CTX;
  function spawnPed(near = null) {
    const pool = roadsNear(CTX.player.pos.x, CTX.player.pos.z, 1, false); if (!pool.length) return null; let r, p, side, x, z, ok = false;
    // im Spiel (near) 40 bis 200 m vom Spieler, sonst tauchen Passanten direkt vor der Kamera auf; bis zu 4 Versuche, vor dem Figurenbau
    for (let k = 0; k < (near ? 4 : 1) && !ok; k++) { r = pick(pool); p = randomRoadPoint(r); side = Math.random() < 0.5 ? 1 : -1; const w = r.w / 2 + 1.5;
      x = p.x + Math.cos(p.heading) * side * w; z = p.z - Math.sin(p.heading) * side * w;
      if (solidAt(x, z) >= 0) continue; const dn = near ? Math.hypot(x - near.x, z - near.z) : 0; ok = !near || (dn <= 200 && dn >= 40); }
    if (!ok) return null;
    const h = makeHuman(Math.random() < 0.5); h.position.set(x, TH(x, z), z);
    Object.assign(h.userData, { road: r, seg: p.seg, dir: p.dir, side, speed: rnd(1.0, 1.7), hp: 100, state: 'walk', t: Math.random() * 10 });
    scene.add(h); peds.push(h); shootables.push(h); return h;
  }
  // nächster Gehweg zu einem Punkt: Straße, Segment, Seite (sonst laufen Figuren quer durch die Stadt zu einer fernen Straße)
  function nearestPedRoad(x, z) { const n = nearestRoadSeg(x, z, false, 25) || nearestRoadSeg(x, z, false); /* kurze Einzelstücke (Durchfahrt, Kachelrest) nur notfalls: sonst Pendeln auf 10 m */ if (!n) return null; const [ax, az] = n.road.p[n.seg], [bx, bz] = n.road.p[n.seg + 1]; n.side = (bx - ax) * (z - az) - (bz - az) * (x - ax) > 0 ? 1 : -1; return n; }
  function rehome(u, pos) { const n = nearestPedRoad(pos.x, pos.z); if (!n) return false; const fwd = Math.random() < 0.5; u.road = n.road; u.dir = fwd ? 1 : -1; u.seg = fwd ? n.seg : n.seg + 1; u.side = n.side; u.offSeg = -1; return true; }
  /* Seitenversatz gegen Hauswände: Gehweg bzw. Fahrspur liegt auf schmalen Straßen laut OSM teils schon im Haus. Dann näher zur Mitte rücken
     (nie unter kMin), zurück nach außen nur, wenn der volle Versatzpunkt frei ist (sonst Pendeln an der Wand). Prüfung alle 12 Bilder.
     W = voller Versatz in m, sgn = Seite (+1 links der Fahrtrichtung). Ergebnis: Faktor u.offK für den Versatz. */
  function sideGuard(u, pos, W, kMin, sgn) {
    if (u.offRoad !== u.road) { u.offRoad = u.road; u.offK = 1; } if ((u.offT = (u.offT || 0) - 1) > 0) return u.offK; u.offT = 12;
    const nx = -Math.cos(u.heading || 0), nz = Math.sin(u.heading || 0); const inWall = (px, pz) => solidAt(px, pz) >= 0 && pos.y < TH(px, pz) + 2;
    if (inWall(pos.x, pos.z)) u.offK = Math.max(kMin, u.offK - 0.25);
    else if (u.offK < 1) { const d = W * (1 - u.offK); if (!inWall(pos.x + nx * sgn * d, pos.z + nz * sgn * d)) u.offK = Math.min(1, u.offK + 0.25); }
    return u.offK;
  }
  const pedSidewalk = (u, h) => { const W = u.road.w / 2 + 1.5, kMin = Math.min(1, u.road.w / 2 * 0.8 / W); const k0 = u.offK; sideGuard(u, h.position, W, kMin, u.side * u.dir);
    /* schon am Fahrbahnrand und trotzdem in der Wand: auf die andere Straßenseite wechseln (höchstens alle 8 s, sonst Pendeln) */ if (k0 !== undefined && k0 <= kMin + 1e-6 && u.offT === 12 && solidAt(h.position.x, h.position.z) >= 0 && (u.sideT || 0) < performance.now()) { u.side = -u.side; u.offK = 1; u.sideT = performance.now() + 8000; } };
  function spawnPedAt(x, z) { if (solidAt(x, z) >= 0) return null; const u0 = {}; if (!rehome(u0, { x, z })) return null; const h = makeHuman(Math.random() < 0.5); h.position.set(x, TH(x, z), z); Object.assign(h.userData, u0, { speed: 1.4, hp: 100, state: 'walk', t: 0 }); scene.add(h); peds.push(h); shootables.push(h); return h; }
  // Passanten je Bild, aus update() herausgelöst (#273)
  function updatePassanten(dt) {
    for (let i = peds.length - 1; i >= 0; i--) {
      const h = peds[i], u = h.userData; const d = h.position.distanceTo(CTX.player.pos); h.visible = d < PED_VIS; u.lod = d > 55; if (d > 200) continue; u.t += dt;
      if (u.state === 'walk') { const fern = !h.visible; /* außer Sicht: nur jedes zweite Bild weiterlaufen (doppelte Zeit), keine Animation */ if (!fern || ((CTX.bildNr + i) & 1) === 0) { pedSidewalk(u, h); advanceAlongRoad(u, h.position, u.speed * (fern ? dt * 2 : dt), u.side * (u.road.w / 2 + 1.5) * (u.offK ?? 1) * u.dir); /* *u.dir: beim Umdrehen auf demselben Gehweg bleiben */ h.rotation.y = u.heading; } if (!fern) animateWalk(h, u.t, u.speed * 2.5); }
      else if (u.state === 'cop') copAI(h, dt);
      else if (u.state === 'flee') { u.fleeT -= dt; if (!u.fleeDir) { const dirx = h.position.x - CTX.player.pos.x, dirz = h.position.z - CTX.player.pos.z, l = Math.hypot(dirx, dirz) || 1; u.fleeDir = [dirx / l, dirz / l]; u.fleeSide = Math.random() < 0.5 ? 1 : -1; } const x0 = h.position.x, z0 = h.position.z, st = 5 * dt; moveWithCollision(h.position, u.fleeDir[0] * st, u.fleeDir[1] * st, 0.3, undefined, (px, pz) => waterAt(px, pz) !== null); const mv = Math.hypot(h.position.x - x0, h.position.z - z0); if (mv < st * 0.3) { u.fleeBlock = (u.fleeBlock || 0) + 1; const [fx, fz] = u.fleeDir; u.fleeDir = [-fz * u.fleeSide, fx * u.fleeSide]; if (u.fleeBlock > 3) u.fleeT = Math.min(u.fleeT, 0.4); } else u.fleeBlock = 0; /* an der Wand/Ufer seitlich ausweichen statt dagegen zu rennen */ h.position.y = floorAt(h.position.x, h.position.z, h.position.y + 0.3); h.rotation.y = lerpAngle(h.rotation.y, Math.atan2(u.fleeDir[0], u.fleeDir[1]), Math.min(1, dt * 8)); animateWalk(h, u.t * 1.6, mv > st * 0.3 ? 7 : 0); if (u.fleeT <= 0) { u.state = 'walk'; u.fleeDir = null; rehome(u, h.position); } }
      else if (u.state === 'dead') { if (u.mixer && ragdoll(h, u, dt)) {} else if (u.fly) { const y0 = h.position.y; if (moveWithCollision(h.position, u.fly.x * dt, u.fly.z * dt, 0.3, h.position.y) === 2) { u.fly.x *= -0.2; u.fly.z *= -0.2; } /* weggeschleudert: nicht durch Wände, auf Brücken und Dächern landen */ h.position.y += u.fly.y * dt; u.fly.y -= 14 * dt; h.rotation.y += (u.spin || 0) * dt; const fy = floorAt(h.position.x, h.position.z, Math.max(y0, h.position.y) + 0.3); if (h.position.y <= fy && u.fly.y < 0) { h.position.y = fy; if (u.fly.length() > 4) { u.fly.multiplyScalar(0.35); u.fly.y = Math.abs(u.fly.y) * 0.3; } else u.fly = null; } } if (u.mixer && !u.rd) { if (!u.dead) { u.dead = true; playAnim(h, 'death', { once: true, fade: 0.1 }); } u.mixer.update(dt); } else h.rotation.x = Math.min(h.rotation.x + dt * 5, Math.PI / 2); u.deadT = (u.deadT || 0) + dt; if (u.deadT > (u.medic ? 75 : 25)) { freeSkel(h); scene.remove(h); peds.splice(i, 1); unshoot(h); } }
    }
    if (!CTX.POCKET) { const pw = Math.round(55 * (CTX.opts.peds ?? 1)); for (let k = 0; k < 2 && peds.length < pw; k++) spawnPed(CTX.player.pos); if (peds.length > pw + 3) { const far = peds.find(p => { const u = p.userData; return !u.cop && !u.demo && !u.keep && !u.follow && !u.medic && u.state !== 'arrested' && u.state !== 'stunned' && p.position.distanceTo(CTX.player.pos) > 90; }); if (far) { freeSkel(far); scene.remove(far); peds.splice(peds.indexOf(far), 1); unshoot(far); } }
      /* weit entfernte Passanten (nach U-Bahn-Fahrt, Reise) nach und nach in die Nähe holen, sonst bleibt die neue Gegend leer */ for (let k = 0, n = 0; k < peds.length && n < 2; k++) { const p = peds[k], u = p.userData; if (u.cop || u.demo || u.keep || u.follow || u.ff || u.medic || u.state === 'arrested' || !(u.state === 'walk' || u.state === 'flee' || u.state === 'dead') || p.position.distanceTo(CTX.player.pos) < 230 /* ab 200 m eingefroren und unsichtbar: Platz gleich freigeben */) continue; freeSkel(p); scene.remove(p); peds.splice(k, 1); unshoot(p); k--; n++; spawnPed(CTX.player.pos); } }
  }
  function despawnPed(h) { freeSkel(h); scene.remove(h); const i = peds.indexOf(h); if (i >= 0) peds.splice(i, 1); const j = shootables.indexOf(h); if (j >= 0) shootables.splice(j, 1); }
  return { spawnPed, rehome, sideGuard, spawnPedAt, updatePassanten, despawnPed };
}
