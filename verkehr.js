// KI-Verkehr (#273, aus game.js ausgelagert, Verhalten unverändert): Fahrzeuge einsetzen (Autos, Räder, Motorräder,
// Busse, Rettungswagen, Streife), Höhe auf Brücken, Fahrspur und Fahren entlang der Straßen samt Abbiegen, die KI-Fahrzeuge
// je Bild (Fahren, Ampeln, Wracks wegräumen, ferne Autos recyceln, Nachschub).
import { parkplatzFrei } from './hindernis.js';
/** @param {any} CTX Objekte aus game.js; player, bildNr, worldT, POCKET, opts als Getter, weil game.js sie neu zuweist oder erst später anlegt */
export function initVerkehr(CTX) {
  const { BUSLINES, BUS_DISP, CAR_TPL, CAR_VIS, CITY, TH, THREE, addHelmet, addRider, aheadOf, barrierHit, camera, canvasTex, carFx, carInstBegin, carInstTake, carTerrain, cars, clamp, disposeCar, lerpAngle, makeAmbulance, makeBike, makeCar, makeMoto, moveWithCollision, nearPoint, nodesNear, onOtherRoad, peds, pick, policeAI, poseBikeRider, randomRoadPoint, rnd, roadsDrivable, roadsNear, scene, sfx, shootables, shoveCar, showMsg, sideGuard, signalRed, signalsNear, solidAt, staticParked, unshoot } = CTX;
  function spawnCar(police = false, near = null, minD = 60, maxD = 220, bike = false) {
    const pool = near ? roadsNear(near.x, near.z, 1, true) : roadsDrivable; if (!pool.length) return null; let p, ok = !near; for (let k = 0; k < 40; k++) { p = randomRoadPoint(pick(pool)); const d = near ? Math.hypot(p.x - near.x, p.z - near.z) : 0; if (!near || (d < maxD && d > minD)) { ok = true; break; } }
    if (!ok) return null; // kein Punkt im Abstandsfenster: lieber kein Fahrzeug als eines neben dem Spieler oder weit außerhalb
    let wantBus = !police && !bike && !near && CAR_TPL.bus && BUSLINES.length && Math.random() < 0.06, line = null, li = 0;
    if (wantBus) { const cx = CTX.player.pos.x, cz = CTX.player.pos.z; for (let k = 0; k < 12 && !line; k++) { const L = pick(BUSLINES); for (let i = 0; i < L.p.length - 1; i += 3) { const d = Math.hypot(L.p[i][0] - cx, L.p[i][1] - cz); if (d > minD && d < maxD) { line = L; li = i; break; } } } if (line) p = { x: line.p[li][0], z: line.p[li][1], heading: Math.atan2(line.p[li + 1][0] - line.p[li][0], line.p[li + 1][1] - line.p[li][1]), road: { p: line.p, w: 8, o: 1, s: line.s }, seg: li, dir: 1 }; else wantBus = false; }
    const moto = bike && Math.random() < 0.35, amb = !police && !bike && Math.random() < 0.035; if (bike && !moto && (p.road.mw || p.road.ry)) return null; // keine Fahrräder auf Autobahn und Hochstraße (Motorräder schon)
    const minGap = bike ? 9 : 64; for (const o of cars) if ((o.position.x - p.x) ** 2 + (o.position.z - p.z) ** 2 < minGap) return null; // nicht in ein anderes Fahrzeug setzen
    // Modus, Parkplatz und Hauswand-Probe zuerst nur mit Koordinaten: abgelehnte Plätze kosten keinen Fahrzeugbau mehr (GLB-Klon samt Materialien)
    let sh = p.heading, sx = p.x, sz = p.z; const sdir = p.road.o ? p.road.o : p.dir; if (sdir < 0) sh += Math.PI;
    const smode = police ? 'police' : (Math.random() < (bike ? 0.65 : 0.55) || p.road.mw || p.road.ry ? 'ai' : 'parked');
    if (smode === 'parked') { const side = p.road.o && Math.random() < 0.5 ? 1 : -1; /* #102: (cos h, -sin h) zeigt links; Rechtsverkehr parkt rechts in Fahrtrichtung, nur in Einbahnstraßen auch links */ const w = p.road.w / 2 + (bike ? 0.7 : 0.55); sx += Math.cos(sh) * side * w; sz -= Math.sin(sh) * side * w; if (bike) sh += side * Math.PI / 2 * (Math.random() < 0.5 ? 1 : -1) * 0.5;
      if (!bike) { // Autos parken wie die festen Reihen (buildParked): gleicher Randabstand, nur auf 5 bis 9,5 m breiten Straßen, nicht in einem Reihenauto, nicht in Einmündungen, an Ampeln, Haltestellen und Überwegen
        if (p.road.ped || p.road.w < 5 || p.road.w > 9.5) return null;
        for (const sp of staticParked) if (sp.active && (sp.x - sx) ** 2 + (sp.z - sz) ** 2 < 30) return null;
        const ex = Math.sin(sh) * 2.2, ez = Math.cos(sh) * 2.2;
        if (onOtherRoad(sx + ex, sz + ez, p.road, 1.5) || onOtherRoad(sx - ex, sz - ez, p.road, 1.5) || nearPoint(sx, sz, signalsNear(sx, sz), 10) || nearPoint(sx, sz, CITY.stops, 12) || nearPoint(sx, sz, CITY.crossings, 7)) return null; }
      if (bike ? barrierHit(sx, sz, 0.4) : !parkplatzFrei(barrierHit, sx, sz, sh)) return null; } // nicht in Bänke, Poller, Zäune stellen
    const fr = bike ? 0.8 : 1.8;
    if (solidAt(sx, sz) >= 0 || solidAt(sx + fr, sz) >= 0 || solidAt(sx - fr, sz) >= 0 || solidAt(sx, sz + fr) >= 0 || solidAt(sx, sz - fr) >= 0) return null;
    const c = moto ? makeMoto() : bike ? makeBike() : amb ? makeAmbulance() : makeCar(police, wantBus ? 'bus' : null); c.position.set(sx, roadY(p.road, p.x, p.z), sz);
    const u = c.userData; u.heading = sh; u.road = p.road; u.seg = p.seg; u.dir = sdir;
    if (line) { u.line = line.ref; let m = BUS_DISP.get(line.ref); if (!m) { m = new THREE.MeshBasicMaterial({ map: canvasTex(256, 40, (cx2, w, h) => { cx2.fillStyle = '#111'; cx2.fillRect(0, 0, w, h); cx2.fillStyle = '#ffa020'; cx2.font = 'bold 30px monospace'; cx2.fillText(`${line.ref} ${line.n}`.slice(0, 15), 6, 31); }, 1, 1) }); BUS_DISP.set(line.ref, m); } c.traverse(o => { if (o.material && o.material.name === 'Display') o.material = m; }); } // Liniennummer vorn
    u.mode = smode; u.maxv = moto ? Math.min((p.road.v || 50) / 3.6, 22) * rnd(0.9, 1.15) : bike ? rnd(3.8, 6.2) : Math.min((p.road.v || 50) / 3.6, 15) * rnd(0.8, 1.05);
    if (u.mode === 'ai') { u.isCar = true; snapToLane(u, c.position, u.road.w * laneK(u)); u.vh = u.heading; if (solidAt(c.position.x, c.position.z) >= 0) return null; if (bike) { const rd = addRider(c); if (moto) addHelmet(rd); } }
    c.rotation.y = u.heading; scene.add(c); cars.push(c); shootables.push(c); return c;
  }
  function roadY(r, x, z) { if (!r || !r.ry) return TH(x, z); let bd = 1e18, by = TH(x, z);
    for (let i = 0; i < r.p.length - 1; i++) { const [ax, az] = r.p[i], [bx, bz] = r.p[i + 1]; const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1; const t = clamp(((x - ax) * dx + (z - az) * dz) / L2, 0, 1); const ex = x - ax - dx * t, ez = z - az - dz * t; const d = ex * ex + ez * ez;
      if (d < bd) { bd = d; const ya = r.el[i] ? r.ry[i] : TH(ax, az), yb = r.el[i + 1] ? r.ry[i + 1] : TH(bx, bz); by = (r.el[i] || r.el[i + 1]) ? Math.max(TH(x, z), ya + (yb - ya) * t) : TH(x, z); } }
    return by; }
  const laneK = u => u.bike && !u.moto ? 0.4 : 0.25; // Spurversatz: Autos fahren rechts der Mitte, Räder am rechten Rand
  function snapToLane(u, pos, offset) {
    const r = u.road; let i = u.seg, j = i + u.dir; if (j < 0 || j >= r.p.length) { if (r.o && r.p.length > 1) { i = u.seg = u.dir < 0 ? i + 1 : i - 1; j = i + u.dir; /* Einbahnstraße: Abschnitt verschieben, nie wenden */ } else { u.dir *= -1; j = i + u.dir; } if (i < 0 || i >= r.p.length || j < 0 || j >= r.p.length) return; }
    const [ax, az] = r.p[i], [bx, bz] = r.p[j]; const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz) || 0.001; const nx = -dz / l, nz = dx / l; const tx = ax + nx * offset, tz = az + nz * offset;
    const pr = clamp(((pos.x - tx) * dx + (pos.z - tz) * dz) / (l * l), 0, 1); pos.x = tx + dx * pr; pos.z = tz + dz * pr; pos.y = roadY(u.road, pos.x, pos.z); u.heading = Math.atan2(dx, dz);
  }
  function advanceAlongRoad(u, pos, dist, offset) {
    if (u.respawn) return;
    // bewegt Objekt entlang Polylinie u.road, Segment u.seg, Richtung u.dir; offset = seitlicher Versatz
    for (let guard = 0; guard < 5 && dist > 0; guard++) {
      const r = u.road; const i = u.seg, j = i + u.dir; if (j < 0 || j >= r.p.length) { if (u.isCar && !u.police && (r.o || Math.hypot(pos.x - CTX.player.pos.x, pos.z - CTX.player.pos.z) > 70)) { u.respawn = true; return; } u.dir *= -1; u.seg = clamp(u.seg, 0, r.p.length - 1); u.vh = undefined; continue; }
      const [ax, az] = r.p[i], [bx, bz] = r.p[j]; const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz) || 0.001;
      const nx = -dz / l, nz = dx / l; const tx = ax + nx * offset, tz = az + nz * offset;
      const rawProj = ((pos.x - tx) * dx + (pos.z - tz) * dz) / (l * l);
      if (rawProj < 0) { // hinter dem Segmentanfang (nach dem Abbiegen): weich auf den Startpunkt zufahren statt springen
        const gx = tx - pos.x, gz = tz - pos.z, gl = Math.hypot(gx, gz); if (gl > 0.05) { const mv = Math.min(dist, gl); pos.x += gx / gl * mv; pos.z += gz / gl * mv; pos.y = roadY(u.road, pos.x, pos.z); u.heading = Math.atan2(gx, gz); dist -= mv; continue; } }
      const proj = clamp(rawProj, 0, 1); const remain = (1 - proj) * l;
      const step = Math.min(dist, remain + 0.01);
      pos.x = tx + dx * proj + dx / l * step; pos.z = tz + dz * proj + dz / l * step; pos.y = roadY(u.road, pos.x, pos.z);
      u.heading = Math.atan2(dx, dz); dist -= step;
      if (step >= remain) { u.seg = j;
        // Kreuzung: Abbiegen, Einbahnstraßen beachten; am Ende einer Einbahnstraße muss abgebogen werden
        const atEnd = (j === 0 || j === r.p.length - 1);
        const tram = u.mode === 'tram'; // Tram wechselt nur am Gleisende, nur auf Tramgleise (oder die eigene Gleisart) und nimmt die geradeste Fortsetzung
        let near = null;
        if (u.isCar && !tram) { near = nodesNear(bx, bz); let ends = 0; // bei jeder Knotenüberfahrt (auch geradeaus, auch Busse) Straßenenden zählen
          for (const [q, k] of near) { if (q === r || q.w === undefined || q.w < 5 || q.ped) continue; for (const d of [1, -1]) if (k + d >= 0 && k + d < q.p.length) ends++; }
          if (ends >= 2) { u.sigX = bx; u.sigZ = bz; } } // echte Kreuzung (mindestens drei Straßenenden): ihre Ampeln gelten für die Zufahrt, nicht mehr für die Ausfahrt (siehe KI-Schleife)
        if (!u.line && (tram ? atEnd : (Math.random() < 0.3 || (atEnd && (r.o || u.isCar)) || u.goal))) { const opts = [];
          for (const [q, k] of (near || nodesNear(bx, bz))) { if (q === r) continue; if (tram ? (q.w !== undefined || (q.k !== 'tram' && q.k !== r.k)) : (q.w === undefined || (u.isCar ? q.w < 5 || q.ped : (q.mw || q.ry)) /* Autos nicht in Fußgängerzonen (Zeil, Nordwestzentrum) */)) continue;
            for (const d of [1, -1]) { if (k + d < 0 || k + d >= q.p.length) continue; if (u.isCar && !u.police && q.o && q.o !== d) continue; opts.push([q, k, d]); } }
          if (tram) { let bo = null, bt = 1.05; for (const o of opts) { const q2 = o[0].p[o[1] + o[2]]; const tn = Math.abs(((Math.atan2(q2[0] - bx, q2[1] - bz) - u.heading + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI); if (tn < bt) { bt = tn; bo = o; } }
            if (bo) { u.road = bo[0]; u.seg = bo[1]; u.dir = bo[2]; } else { u.dir *= -1; u.speed = 0; u.stopT = 6; } /* keine Fortsetzung unter 60 Grad: Endhaltestelle, 6 s halten und zurück statt in voller Fahrt umzuspringen */ return; }
          if (opts.length) { let choice = pick(opts); if (u.goal) { let best = 1e9; for (const o of opts) { const [q, k, d] = o; const q2 = q.p[k + d]; const dd = Math.hypot(q2[0] - u.goal.x, q2[1] - u.goal.z); if (dd < best) { best = dd; choice = o; } } } const [nr, k, d] = choice; const [nx2, nz2] = nr.p[k + d]; const nh = Math.atan2(nx2 - bx, nz2 - bz); const turn = ((nh - u.heading + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI; if (Math.abs(turn) > 0.5) { u.blink = turn > 0 ? 0 : 1; u.blinkT = 2.5; } u.road = nr; u.seg = k; u.dir = d; return; } }
      }
    }
  }
  // KI-Autos je Bild, aus update() herausgelöst (#273)
  function updateKiVerkehr(dt) {
    carInstBegin();
    for (const c of cars) {
      const u = c.userData;
      const dc = c.position.distanceTo(CTX.player.pos); u.inst = carInstTake(c, dc); c.visible = dc < CAR_VIS && !u.inst; /* u.inst: unsichtbar, aber da (Treffer, Lichtstreifen) */
      if (u.shove && c !== CTX.player.car) shoveCar(c, dt);
      if (u.mode === 'ai') { const d = dc; if (d > 350) continue;
        // Hindernis voraus? (Spieler, Passanten, andere Autos innerhalb 9 m im Fahrkegel)
        const fx = Math.sin(u.heading), fz = Math.cos(u.heading); let block = false;
        const pc = CTX.player.car; const yieldS = !!(pc && pc.userData.siren && c !== pc && d < 50 && ((c.position.x - pc.position.x) * Math.sin(pc.userData.heading) + (c.position.z - pc.position.z) * Math.cos(pc.userData.heading)) > 0); // Einsatzfahrzeug hinter mir: rechts ran
        const aReach = 9 + u.speed * 0.4; // u.speed ändert sich erst nach den Hindernisprüfungen
        if (!CTX.player.car && aheadOf(c, fx, fz, aReach, CTX.player.pos.x, CTX.player.pos.z, 1.6)) block = true;
        if (!block && u.speed > 0.2 && barrierHit(c.position.x + fx * 4, c.position.z + fz * 4, 0.9)) block = true; // vor Bauzaun halten
        if (u.type === 'bus') { if ((u.haltT || 0) > 0) { u.haltT -= dt; block = true; } else if ((u.haltT || 0) > -6) u.haltT = (u.haltT || 0) - dt; else if (u.road.s) { for (const q of u.road.s) { const dd = (q[0] - c.position.x) ** 2 + (q[1] - c.position.z) ** 2; if (dd < 64) { u.haltT = 8; block = true; break; } } } else for (const st of CITY.stops) { if (st.k !== 'bus') continue; const dd = (st.x - c.position.x) ** 2 + (st.z - c.position.z) ** 2; if (dd < 64) { u.haltT = 8; block = true; break; } } } // Bus hält an der Haltestelle
        let blk = null; const passO = u.passT > 0 ? u.passO : null; const hVoll = d < 45 || u.hB === undefined || ((CTX.bildNr + (u.hk === undefined ? (u.hk = Math.random() < 0.5 ? 1 : 0) : u.hk)) & 1) === 0; /* weiter weg genügt jedes zweite Bild (bei 9 m/s rund 0,2 m später), das Ergebnis bleibt solange stehen */ if (!block && !hVoll) { block = u.hB; blk = u.hB && u.hO && u.hO.parent ? u.hO : null; } if (!block && hVoll) for (const o of cars) { if (o !== c && o !== passO && (o.visible || o.userData.inst) && Math.abs(o.position.y - c.position.y) < 2.5 && aheadOf(c, fx, fz, aReach, o.position.x, o.position.z, 1.8)) { block = true; blk = o; break; } }
        if (!block && hVoll) for (const p of peds) { if (p.visible && p.userData.state !== 'dead' && aheadOf(c, fx, fz, aReach, p.position.x, p.position.z, 1.4)) { block = true; break; } }
        if (hVoll) { u.hB = block; u.hO = blk; }
        const sf = u.sigX !== undefined && (c.position.x - u.sigX) ** 2 + (c.position.z - u.sigZ) ** 2 < 900; // gerade über eine Kreuzung gefahren: deren Ampeln (25 m um den Knoten) stehen jetzt an der Ausfahrt und gelten dem Gegenverkehr
        if (!block) for (const sg of signalsNear(c.position.x, c.position.z)) { if (sf && (sg[0] - u.sigX) ** 2 + (sg[1] - u.sigZ) ** 2 < 625) continue; const rx = sg[0] - c.position.x, rz = sg[1] - c.position.z; const along = rx * fx + rz * fz; if (along > 1 && along < 7 + u.speed * 0.6 && Math.abs(rx * fz - rz * fx) < 7 && signalRed(u.heading, CTX.worldT)) { block = true; break; } }
        u.isCar = true; u.speed = block ? Math.max(0, u.speed - 18 * dt) : Math.min(u.speed + (u.bike && !u.moto ? 2.2 : 6) * dt, yieldS ? 2.5 : (u.maxv || 9)); if (yieldS && u.speed > 2.5) u.speed = Math.max(2.5, u.speed - 8 * dt);
        u.stuckT = block && u.speed < 0.5 ? (u.stuckT || 0) + dt : 0; if (u.stuckT > rnd(2.5, 6) && d < 80) { u.stuckT = -rnd(4, 10); sfx('horn', clamp(1 - d / 80, 0.1, 0.8)); }
        u.jamT = block ? (u.jamT || 0) + dt : 0; if (u.jamT > 12 && d > 130) { u.jamT = 0; u.respawn = true; } // Dauerstau außer Sicht löst sich auf statt für immer zu stehen
        // steht ein Fahrzeug dauerhaft in der Spur (Streifenwagen nach der Fahndung, abgestelltes Spielerauto, Wrack): nach 6 s zur Fahrbahnmitte hin vorbeifahren, nie auf die Gegenspur; in schmalen Straßen stattdessen hinter der Kamera umsetzen
        if (u.passT > 0) { u.passT -= dt; if (u.passT <= 0) u.passO = null; } else if (blk && blk !== CTX.player.car && u.jamT > 6) { const bu = blk.userData; if ((bu.mode === 'parked' || bu.mode === 'wreck' || bu.mode === 'player') && Math.abs(bu.speed || 0) < 0.5) { if (u.road.w >= 6) { u.passT = 5; u.passO = blk; } else if (d > 60) { const ce = camera.matrixWorld.elements; if ((c.position.x - camera.position.x) * ce[8] + (c.position.z - camera.position.z) * ce[10] > 0) { u.jamT = 0; u.respawn = true; } } } }
        if (u.passT > 0 || u.passA) u.passA = clamp((u.passA || 0) + (u.passT > 0 ? dt : -dt) * 1.2, 0, 1); // Versatz weich hin und zurück, kein Seitensprung
        // Rechtsverkehr: die Normale in advanceAlongRoad dreht sich mit der Fahrtrichtung schon um, ein zusätzliches *u.dir hob das auf und ließ Gegenverkehr auf derselben Spur fahren (Frontalstaus)
        if (u.speed > 0.05) { const lk = yieldS ? Math.max(0.42, laneK(u)) : u.passA ? laneK(u) - (laneK(u) - 0.05) * u.passA : laneK(u); const k = sideGuard(u, c.position, u.road.w * lk, 0, 1); /* Versatz +W = rechts (Normale (-dz,dx) zeigt bei x Ost/z Süd nach rechts; Rechtsverkehr, #99) ohne u.dir: die Normale dreht schon mit der Fahrtrichtung */ advanceAlongRoad(u, c.position, u.speed * dt, u.road.w * lk * k); }
        if (u.vh === undefined) u.vh = u.heading; u.vh = lerpAngle(u.vh, u.heading, Math.min(1, dt * Math.max(2.5, u.speed * 0.9))); const hh = u.heading; u.heading = u.vh; c.rotation.y = u.vh; if (c.visible) carFx(c, dt, block); /* unsichtbare und instanzierte Autos: Lichter sieht keiner */ if (d < 80 || !u.ctOk || ((CTX.bildNr + (u.hk | 0)) & 1) === 0) { carTerrain(c); u.ctOk = 1; } /* ab 80 m Höhe und Neigung nur jedes zweite Bild, das erste Mal immer */ u.heading = hh;
        if (u.respawn) { u.respawn = false; let q = null; const pool = roadsNear(CTX.player.pos.x, CTX.player.pos.z, 1, true); for (let k = 0; k < 6 && pool.length; k++) { const t = randomRoadPoint(pick(pool)); if (Math.hypot(t.x - CTX.player.pos.x, t.z - CTX.player.pos.z) > 120) { q = t; break; } } if (q) { u.road = q.road; u.seg = q.seg; u.dir = q.road.o || q.dir; u.heading = q.heading + (u.dir < 0 ? Math.PI : 0); c.position.set(q.x, TH(q.x, q.z), q.z); u.speed = 0; snapToLane(u, c.position, u.road.w * laneK(u)); u.vh = u.heading; c.rotation.y = u.heading; } else if (u.road.o) { u.respawn = true; u.speed = 0; /* Einbahnstraße: nie wenden (Geisterfahrer), am Ende warten bis ein Ersatzpunkt frei ist */ } else { u.dir *= -1; } }
        if (!CTX.player.car && d < 4 && u.speed > 1) { const D = u.dims || { l: 4.4, w: 1.9 }; const rx = CTX.player.pos.x - c.position.x, rz = CTX.player.pos.z - c.position.z; const al = rx * fx + rz * fz, ac = rx * fz - rz * fx; if (al > 0 && al < D.l / 2 + 0.35 && Math.abs(ac) < D.w / 2 + 0.25) { const sg = Math.sign(ac) || 1; moveWithCollision(CTX.player.pos, fz * sg * 1.2, -fx * sg * 1.2, 0.35); if (u.speed > 4) { CTX.player.hp -= clamp(u.speed * 2.2, 8, 55); CTX.player.vy = 3; showMsg('ANGEFAHREN', 700); sfx('hit'); } u.speed = 0; } }
        if (u.rider && c.visible) { u.rt = (u.rt || 0) + dt * (u.speed > 0.2 ? Math.max(0.5, u.speed * 0.5) : 0); poseBikeRider(u.rider, !!u.moto, u.rt); }
      }
      else if (u.mode === 'police') policeAI(c, dt);
      if ((u.police || u.ambulance || u.cannon || u.type === 'evkdow') && u.bar) { const sOn = u.mode === 'police' || u.mode === 'fireAI' || u.mode === 'medicAI' || !!u.siren; u.bar.material.color.setHex(!sOn ? 0x2a2f3a : Math.floor(performance.now() / 250) % 2 ? 0x3b7bff : (u.ambulance ? 0xffffff : 0xff3b3b)); }
    }
    // Wracks nach einer Weile wegräumen
    for (let i = cars.length - 1; i >= 0; i--) { const c = cars[i]; if (c.userData.mode === 'wreck') { c.userData.wreckT = (c.userData.wreckT || 0) + dt; if (c.userData.wreckT > 45 && c.position.distanceTo(CTX.player.pos) > 60) { disposeCar(c); scene.remove(c); cars.splice(i, 1); unshoot(c); } } }
    // weit entfernte Autos recyceln (nicht im Innenraum: dort ist alles weit weg)
    if (!CTX.POCKET) for (let i = cars.length - 1; i >= 0; i--) { const c = cars[i], cu = c.userData; if (c === CTX.player.car) { cu.drv = true; cu.polRest = false; continue; } if (cu.unitCar || cu.cannon || cu.medic || cu.keep) continue; const cd = c.position.distanceTo(CTX.player.pos);
      if (cd > (cu.mode === 'parked' && !cu.drv ? 340 : 450)) { disposeCar(c); scene.remove(c); cars.splice(i, 1); unshoot(c); spawnCar(false, CTX.player.pos, 120, 260, !!c.userData.bike); } // nie gefahrene Parker schon ab 340 m: sie halten sonst ihren Platz, während die Straße voraus leer bleibt
      else if (cu.polRest && cd > 90) { const ce = camera.matrixWorld.elements; if ((c.position.x - camera.position.x) * ce[8] + (c.position.z - camera.position.z) * ce[10] > 0) { disposeCar(c); scene.remove(c); cars.splice(i, 1); unshoot(c); } } } // nach der Fahndung in der Spur stehengebliebener Streifenwagen: hinter der Kamera wegräumen
    if (!CTX.POCKET) { let nb = 0; for (const c of cars) if (c.userData.bike) nb++; const wantB = Math.round(10 * CTX.opts.traffic); if (nb < wantB && Math.random() < dt * 0.8) spawnCar(false, CTX.player.pos, 50, 200, true);
      const want = Math.round(60 * CTX.opts.traffic) + wantB; if (cars.length < want && Math.random() < dt) spawnCar(false, CTX.player.pos, 120, 260); else if (cars.length > want + 5) { const far = cars.filter(c => c !== CTX.player.car && !c.userData.police && !c.userData.medic && !c.userData.keep && c.position.distanceTo(CTX.player.pos) > 200)[0]; if (far) { disposeCar(far); scene.remove(far); cars.splice(cars.indexOf(far), 1); unshoot(far); } } }
  }
  return { spawnCar, roadY, advanceAlongRoad, updateKiVerkehr };
}
