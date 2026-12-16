// KI-Verkehr (#273, aus game.js ausgelagert, Verhalten unverändert): Fahrzeuge einsetzen (Autos, Räder, Motorräder,
// Busse, Rettungswagen, Streife), Höhe auf Brücken, Fahrspur und Fahren entlang der Straßen samt Abbiegen.
// Die Steuerung je Bild steht weiter in update() in game.js.
/** @param {any} CTX Objekte aus game.js; player als Getter, weil game.js sie neu zuweist oder erst später anlegt */
export function initVerkehr(CTX) {
  const { BUSLINES, BUS_DISP, CAR_TPL, CITY, TH, THREE, addHelmet, addRider, canvasTex, cars, clamp, makeAmbulance, makeBike, makeCar, makeMoto, nearPoint, nodesNear, onOtherRoad, pick, randomRoadPoint, rnd, roadsDrivable, roadsNear, scene, shootables, signalsNear, solidAt, staticParked } = CTX;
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
        if (onOtherRoad(sx + ex, sz + ez, p.road, 1.5) || onOtherRoad(sx - ex, sz - ez, p.road, 1.5) || nearPoint(sx, sz, signalsNear(sx, sz), 10) || nearPoint(sx, sz, CITY.stops, 12) || nearPoint(sx, sz, CITY.crossings, 7)) return null; } }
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
  return { spawnCar, roadY, snapToLane, advanceAlongRoad, laneK };
}
