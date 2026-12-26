// Fahren (#273, aus game.js ausgelagert, Verhalten unverändert): Gelände unter dem Fahrzeug, Räder, Rauch und
// Bremsspuren, Lenken und Beschleunigen samt Zusammenstößen mit Wänden, Autos und Passanten, umgefahrene Laternen
// und Ampeln. Einsteigen, Aussteigen und Schäden (dentCar) bleiben in game.js, das dünne Hüllen behält.
// Der Kontext heißt hier CTX, weil game.js selbst ein Objekt X hat, das dieser Code liest.
/** @param {any} CTX Objekte aus game.js; LAMP_G, LAMP_HEAD_G, SIG_BOX_G, SIG_POLE_G, WPN, X als Getter, weil game.js sie neu zuweist oder erst später anlegt */
export function initFahren(CTX) {
  const { barrierHit, THREE, weather, sfx, scene, camera, world, lampSpots, rnd, clamp, TH, solidAt, waterAt, moveWithCollision, shLambert, shBasic, onMotorway, signalPoles, staticParked, deckAt, surfAt, cars, peds, dropRider, player, opts, showMsg, damage, explode, smoke, burst, camShake, raiseWanted, exitCar, dentCar } = CTX;
  function carTerrain(c) { const u = c.userData; const fx = Math.sin(u.heading), fz = Math.cos(u.heading); const cy = c.position.y;
    const hf = surfAt(c.position.x + fx * 1.5, c.position.z + fz * 1.5, cy), hb = surfAt(c.position.x - fx * 1.5, c.position.z - fz * 1.5, cy);
    c.position.y = (hf + hb) / 2; c.rotation.x = Math.atan2(hb - hf, 3); }
  function carFx(c, dt, braking) {
    const u = c.userData; if (!u.wheels) return;
    if (Math.abs(u.speed) > 0.05 && c.position.distanceToSquared(camera.position) < 4900) for (const w of u.wheels) w.rotation.x += u.speed * dt / 0.34;
    if (u.tlMat.isMeshBasicMaterial) u.tlMat.color.setHex(braking ? 0xff3030 : 0x8a1010);
    if (u.blMat) { u.blinkT = Math.max(0, (u.blinkT || 0) - dt); const on = u.blinkT > 0 && Math.floor(performance.now() / 350) % 2 === 0;
      u.blMat[0].color.setHex(on && u.blink === 0 ? 0xffa500 : 0x553300); u.blMat[1].color.setHex(on && u.blink === 1 ? 0xffa500 : 0x553300); }
    if (u.hp < 40 && u.mode !== 'wreck' && !u.bike) { u.smokeT = (u.smokeT || 0) + dt; if (u.smokeT > 0.12) { u.smokeT = 0; const p = c.position.clone();
        p.y += 1.0; p.x += Math.sin(u.heading) * 1.8; p.z += Math.cos(u.heading) * 1.8; smoke(p, u.hp < 15 ? 0x222222 : 0x888888); } }
    u.cone.visible = u.mode !== 'parked' && u.mode !== 'wreck' && (c === player.car && u.lightsForce !== undefined ? u.lightsForce : world.night);
    if (u.heads) for (const hm of u.heads) { const on = u.cone.visible; if (hm.emissive) { hm.emissive.setHex(on ? 0xfff0c8 : 0x000000);
        hm.emissiveIntensity = on ? 2.2 : 0; } }
    if (u.tlMat && u.tlMat.emissive) { u.tlMat.emissive.setHex(braking ? 0xff2020 : (world.night && u.mode !== 'parked' ? 0x601010 : 0x000000)); }
  }
  const skids = { mesh: null, i: 0 };
  function addSkid(x, z, h) { if (!skids.mesh) { const g = new THREE.PlaneGeometry(0.24, 0.7); g.rotateX(-Math.PI / 2);
      skids.mesh = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: 0x111111, transparent: true, opacity: 0.55, depthWrite: false }), 600);
      const z0 = new THREE.Object3D(); z0.scale.setScalar(0); z0.updateMatrix(); for (let i = 0; i < 600; i++) skids.mesh.setMatrixAt(i, z0.matrix);
      skids.mesh.frustumCulled = false; scene.add(skids.mesh); }
    const o = new THREE.Object3D(); o.position.set(x, TH(x, z) + 0.06, z); o.rotation.y = h; o.updateMatrix(); skids.mesh.setMatrixAt(skids.i, o.matrix);
    skids.i = (skids.i + 1) % 600; skids.mesh.instanceMatrix.needsUpdate = true; }
  const _want = new THREE.Vector2(); // Scratch für driveCar (Soll-Geschwindigkeit)
  function driveCar(c, dt, ctrl) {
    if (c.userData.heli) { if (CTX.X.heliDrive) CTX.X.heliDrive(c, dt, ctrl); return; } /* Hubschrauber: eigene Flugphysik in heli.js */
    const u = c.userData; if (c === player.car && !u.bike && ((u.mwT = (u.mwT || 0) - 1) <= 0)) { u.mwT = 15; u.onMw = onMotorway(c.position.x, c.position.z);
      } const maxS = (u.maxS || (u.police ? 30 : 26)) * (c === player.car && u.onMw ? (u.moto ? 1.25 : 1.7) : 1); /* Autobahn: bis ~160 km/h */ const prev = u.speed, h0 = u.heading;
    if (ctrl.fwd) u.speed += (u.speed < 0 ? 18 : (u.accel || 12) * (1 - 0.55 * Math.max(0, u.speed) / maxS)) * dt;
    else if (ctrl.back) u.speed -= (u.speed > 0 ? 11 : 6) * dt; else { u.speed *= Math.pow(u.bike ? 0.8 : 0.88, dt);
      if (Math.abs(u.speed) < 0.3 && !(c === player.car && Math.abs(TH(c.position.x - Math.sin(u.heading) * 6, c.position.z - Math.cos(u.heading) * 6) - TH(c.position.x + Math.sin(u.heading) * 6, c.position.z + Math.cos(u.heading) * 6)) / 12 > 0.05)) u.speed = 0;
      } // Ausrollen statt Vollbremsung; das eigene Auto rollt erst ab 5 % Gefälle über 12 m von selbst los (André 13.11.: flach wirkende Wiese soll stehen)
    { const fx = Math.sin(u.heading), fz = Math.cos(u.heading), px = c.position.x, pz = c.position.z; const onDeck = deckAt(px, pz, c.position.y, 1.0) !== null;
      /* Neigung für den Hangabtrieb über 12 m statt aus dem Kippwinkel (±1,5 m, carTerrain): das 4-m-Raster hat 3–8 cm Buckel, die man auf der Wiese nicht sieht, die aber über 3 m Basis 8–14 % der Strecke über 4 % Neigung bringen (Günthersburgpark, 13.11.2026). Auf Brücken weiter der Kippwinkel */
      const sl = onDeck ? Math.sin(c.rotation.x || 0) : (TH(px - fx * 6, pz - fz * 6) - TH(px + fx * 6, pz + fz * 6)) / 12; /* Hangabtrieb: g·sin(Neigung) entlang der Fahrtrichtung minus Rollwiderstand (1,2 % g); KI erst in Fahrt, damit wartende Autos nicht wegrollen */ if (Math.abs(sl) > 0.015 && !(ctrl.brake && Math.abs(u.speed) < 1) && (c === player.car || Math.abs(u.speed) > 0.5)) u.speed += 9.81 * (sl - Math.sign(sl) * 0.012) * dt; }
    const hand = ctrl.brake && c === player.car; if (ctrl.brake) u.speed *= Math.pow(hand ? 0.35 : 0.05, dt);
    u.speed = clamp(u.speed, u.bike ? -1.5 : -8, maxS);
    // Lenken: bei hohem Tempo weniger Einschlag, mit Handbremse mehr; am Handy/Tablet stufenlos über Stick oder Gyro
    const steer = (c === player.car && player.touchSteer) ? player.touchSteer : ((ctrl.left ? 1 : 0) - (ctrl.right ? 1 : 0)); const sp = Math.abs(u.speed);
    const sRate = steer === 0 || Math.sign(steer) !== Math.sign(u.steerS || 0) ? 9 : 4.2;
    u.steerS = (u.steerS || 0) + (steer - (u.steerS || 0)) * Math.min(1, dt * sRate);
    if (c === player.car) { const wb = u.bike ? 1.1 : Math.max(2.3, (u.dims ? u.dims.l : 4.4) * 0.6);
      const maxA = (u.bike ? 0.75 : 0.6) / (1 + 0.009 * sp * sp) * (hand ? 2.4 : 1); /* Einschlag sinkt mit Tempo: wendig in der Stadt, ruhig bei Tempo; Handbremse: Heck kommt */ u.heading += u.speed / wb * Math.tan(Math.min(0.7, u.steerS * maxA)) * dt; }
    else u.heading += u.steerS * clamp(sp / 6, 0, 1) * (2.3 - 1.0 * Math.min(1, sp / maxS)) * dt * Math.sign(u.speed || 1); // KI-Fahrzeuge (Polizei, Wasserwerfer, Feuerwehr): bewährte Lenkung
    // Geschwindigkeit als Vektor: Haftung zieht ihn zur Fahrtrichtung, Handbremse und Tempo lassen das Heck kommen
    if (!u.vel) u.vel = new THREE.Vector2(Math.sin(u.heading) * u.speed, Math.cos(u.heading) * u.speed);
    const want = _want.set(Math.sin(u.heading) * u.speed, Math.cos(u.heading) * u.speed);
    const grip = (hand ? 1.6 : 7.5) * (opts.grip || 1) * (1 - weather.rain * 0.35) * (u.bike ? 2.5 : 1); u.vel.lerp(want, Math.min(1, grip * dt));
    const slip = Math.hypot(want.x - u.vel.x, want.y - u.vel.y);
    if (slip > 3.2 && sp > 6 && !u.bike) { u.skidAt = performance.now(); u.skidT = (u.skidT || 0) + dt; if (u.skidT > 0.035) { u.skidT = 0;
        const rx = Math.cos(u.heading) * 0.8, rz = -Math.sin(u.heading) * 0.8, bx = -Math.sin(u.heading) * 1.4, bz = -Math.cos(u.heading) * 1.4;
        addSkid(c.position.x + bx + rx, c.position.z + bz + rz, u.heading); addSkid(c.position.x + bx - rx, c.position.z + bz - rz, u.heading); }
      if (c === player.car) { u.scrT = (u.scrT || 0) - dt; if (u.scrT <= 0) { u.scrT = 0.16; sfx('screech', clamp(slip / 10, 0.2, 0.7)); } } }
    // Karosserie neigt sich in Kurven und beim Bremsen/Beschleunigen
    const body = c.children[0]; if (body) { const acc = (u.speed - prev) / Math.max(dt, 1e-3); if (u.by0 === undefined) { u.by0 = body.position.y;
        u.rollS = u.pitchS = u.heave = u.rv = u.pv = u.hv = 0; }
      const tRoll = -u.steerS * Math.min(1, sp / 18) * 0.075, tPitch = clamp(-acc * 0.0045, -0.06, 0.06);
      const h = Math.min(dt, 1 / 30), K = 140, C = 12; // gedämpfte Feder, leicht unterkritisch
      u.rv += (K * (tRoll - u.rollS) - C * u.rv) * h; u.pv += (K * (tPitch - u.pitchS) - C * u.pv) * h; u.hv += (180 * -u.heave - 14 * u.hv) * h;
      const gy = c.position.y; if (u.lastY !== undefined) { const vy = (gy - u.lastY) / Math.max(dt, 1e-3);
        if (u.lastVy !== undefined) u.hv -= clamp((vy - u.lastVy) * 0.04, -0.6, 0.6); u.lastVy = vy; } u.lastY = gy;
      u.rollS += u.rv * h; u.pitchS += u.pv * h; u.heave = clamp(u.heave + u.hv * h, -0.12, 0.1);
      body.rotation.z = u.rollS; body.rotation.x = u.pitchS; body.position.y = u.by0 + u.heave; }
    const dx = u.vel.x * dt, dz = u.vel.y * dt;
    const dmgK = c === player.car ? 0.35 * ((CTX.X.perks && CTX.X.perks.car) || 1) : 1; // eigenes Auto hält mehr aus, andere bleiben empfindlich
    const p = c.position; const px0 = p.x, pz0 = p.z; const D = u.dims || { l: 4.2, w: 1.9 }; const rr = Math.min(1.05, D.w / 2 + 0.1);
    // Fahrzeug-Hülle gegen Gebäude: Seitenpunkte alle 1,5 m (Wasserwerfer 7,6 m) plus Front/Heck-Mitte, als Zusatztest im Kollisionsschritt (Gleiten bleibt möglich)
    const L2 = D.l / 2 - 0.15, W2 = D.w / 2 - 0.05; const nSide = Math.max(1, Math.ceil(2 * L2 / 1.5));
    const inBoxH = (x, z, fx, fz) => { for (let i = 0; i <= nSide; i++) { const a = -L2 + 2 * L2 * i / nSide;
        if (solidAt(x + fx * a + fz * W2, z + fz * a - fx * W2) >= 0 || solidAt(x + fx * a - fz * W2, z + fz * a + fx * W2) >= 0) return true;
        } return solidAt(x + fx * L2, z + fz * L2) >= 0 || solidAt(x - fx * L2, z - fz * L2) >= 0; };
    let bfx = Math.sin(u.heading), bfz = Math.cos(u.heading); const inBox = (x, z) => inBoxH(x, z, bfx, bfz);
    // Eigenes Auto: auch Bug und Heck halten an Zaun, Poller und Bank (#376). Es prüft nur das Ende, das vorausfährt: sonst käme rückwärts niemand von einem
    // Poller unter der Haube weg. Der Kreis ist so breit wie der Wagen, reicht bis zur Stoßstange und bleibt innerhalb von parkplatzFrei (hindernis.js), sonst
    // stünden Parkautos wieder fest
    // Ausweg: je 0,7 s vor und zurück versucht und keine 1,5 m weit gekommen: bis man frei ist, zählt nur die Mitte wie früher
    if (c === player.car && !u.bike) { const k = u.klemm; if (!k || Math.hypot(px0 - k.x, pz0 - k.z) > 1.5) u.klemm = { x: px0, z: pz0, vor: 0, zur: 0 }; else if (ctrl.fwd) k.vor += dt; else if (ctrl.back) k.zur += dt; }
    const klemmt = !!u.klemm && u.klemm.vor > 0.7 && u.klemm.zur > 0.7;
    const bugR = Math.max(0.4, D.w / 2 - 0.35), bug = c === player.car && !u.bike && !klemmt && !barrierHit(px0, pz0, rr) /* steht schon in einem Hindernis: nur hinaus */ ? Math.max(0, D.l / 2 - bugR - 0.15) : 0;
    const ende = (x, z) => { const vor = (x - px0) * bfx + (z - pz0) * bfz; return vor > 1e-6 ? bug : vor < -1e-6 ? -bug : 0; };
    const bugZu = (x, z) => { const a = ende(x, z); return !!a && barrierHit(x + bfx * a, z + bfz * a, bugR, undefined, px0 + bfx * a, pz0 + bfz * a); };
    if (bug && u.heading !== h0) { const a = ende(px0 + dx, pz0 + dz), ax = Math.sin(h0) * a, az = Math.cos(h0) * a; // die Lenkung dreht das vordere Ende in den Zaun: Kurs halten; wegdrehen geht immer
      if (a && barrierHit(px0 + bfx * a, pz0 + bfz * a, bugR, undefined, px0 + ax, pz0 + az)) { u.heading = h0; bfx = Math.sin(h0); bfz = Math.cos(h0); } }
    const huelle = bug ? (x, z) => inBox(x, z) || bugZu(x, z) : inBox;
    let hit = moveWithCollision(p, dx, dz, rr, undefined, huelle);
    if (hit === 2 && bug && bugZu(px0 + bfx * 0.05, pz0 + bfz * 0.05) && bugZu(px0 - bfx * 0.05, pz0 - bfz * 0.05)) { p.x = px0; p.z = pz0; hit = moveWithCollision(p, dx, dz, rr, undefined, inBox); } // vorn und hinten zu: nur die Mitte zählt, wie vor #376
    const freischieben = () => { /* steckt fest: entlang der kürzesten freien Richtung herausschieben */ let done = false; for (let d = 0.4; d <= 3.01 && !done; d += 0.4) for (let a = 0; a < 8 && !done; a++) { const ox = Math.sin(a * Math.PI / 4) * d, oz = Math.cos(a * Math.PI / 4) * d; if (!inBox(px0 + ox, pz0 + oz) && !barrierHit(px0 + ox, pz0 + oz, rr + 0.25)) { /* mit etwas Luft, sonst hängt es gleich wieder */ p.x = px0; p.z = pz0; if (moveWithCollision(p, ox, oz, rr, undefined, inBox) !== 2) done = true; } } if (!done) { /* keine freie Richtung: wie früher nur mit dem Kreis weiterfahren, statt stehen zu bleiben */ p.x = px0; p.z = pz0; hit = moveWithCollision(p, dx, dz, rr); } else { u.speed *= 0.5; hit = 0; /* Versetzen ist kein Aufprall: sonst zählten 1,2 m in einem Bild als 170 m/s und sprengten das Auto (K11) */ } };
    if (hit === 2 && inBox(px0, pz0)) { const fx0 = Math.sin(h0), fz0 = Math.cos(h0);
      if (!inBoxH(px0, pz0, fx0, fz0)) { /* die Lenkung hat eine Ecke in die Wand gedreht: altes Heading zurück und erneut versuchen */ u.heading = h0; u.steerS = 0; bfx = fx0; bfz = fz0; hit = moveWithCollision(p, dx, dz, rr, undefined, inBox); }
      else freischieben(); }
    else if (hit === 2 && barrierHit(px0, pz0, rr)) { // steht in Bank, Poller, Zaun: meist geht es rückwärts oder vorwärts hinaus (hindernis.js); nur wenn beides zu ist, freischieben
      const zu = s => barrierHit(px0 + bfx * s, pz0 + bfz * s, rr, undefined, px0, pz0); if (zu(0.05) && zu(-0.05)) freischieben(); }
    // Aufprallwucht = Tempo, das die Wand geschluckt hat (Streifen kostet wenig, frontal viel)
    const impact = hit ? Math.hypot(dx - (p.x - px0), dz - (p.z - pz0)) / Math.max(dt, 1e-3) : 0;
    { const pre = (D.l / 2 + 2.6) ** 2, PA = D.l / 2 + 2.15, PC = D.w / 2 + 0.93; /* geparkte Reihe: Kasten aus Fahrzeuglänge + Parkerhälfte (4,3 × 1,85 m) */
    for (const sp of staticParked) { if (!sp.active) continue; const ox = p.x - sp.x, oz = p.z - sp.z; if (ox * ox + oz * oz > pre) continue;
      const hx = Math.sin(sp.h), hz = Math.cos(sp.h); const al = ox * hx + oz * hz, ac = ox * hz - oz * hx;
      const pa = PA - Math.abs(al), pc = PC - Math.abs(ac);
      if (pa > 0 && pc > 0) { const quer = Math.sin(u.heading) * hz - Math.cos(u.heading) * hx; /* wie weit die Nase aus der Reihe zeigt */ const vorbei = (!!u.bike || (c === player.car && Math.abs(quer) > 0.12)) && pc >= pa && Math.abs(u.speed) < 6; /* Eigenes Auto mit eingeschlagenem Lenkrad: ebenso, aus der engen Parklücke in Lenkrichtung heraus. Zweirad langsam auf Front/Heck (Start aus der Parkspur): mit 2,5 m/s seitlich an der Ecke vorbei statt festzuhängen */ if (pc < pa) { const sg = Math.sign(ac) || 1; moveWithCollision(p, hz * pc * sg, -hx * pc * sg, rr); } else { const sg = Math.sign(al) || 1; moveWithCollision(p, hx * pa * sg, hz * pa * sg, rr); if (vorbei) { const s2 = u.bike ? Math.sign(ac) || 1 : Math.sign(quer) * (Math.sign(u.speed) || 1), sv = Math.min(pc, 2.5 * dt); moveWithCollision(p, hz * sv * s2, -hx * sv * s2, rr); } } const streif = pc < pa || vorbei; /* seitlich gestreift (nicht Front/Heck getroffen) oder Zweirad drückt sich vorbei */ if (Math.abs(u.speed) > 5 && (u.dents || 0) < 12 && (!streif || Math.random() < dt * 3)) { const sg = Math.sign(u.speed) || 1; const fx = Math.sin(u.heading) * sg, fz = Math.cos(u.heading) * sg; const L = (u.dims ? u.dims.l : 4.2) / 2; dentCar(c, new THREE.Vector3(p.x + fx * (L - 0.15), p.y + 0.6, p.z + fz * (L - 0.15)), new THREE.Vector3(-fx, 0, -fz), Math.min(0.28, Math.abs(u.speed) * 0.012)); if (c === player.car) camShake(Math.min(0.5, Math.abs(u.speed) / 40)); } if (Math.abs(u.speed) > 9 && !streif) { u.hp -= (Math.abs(u.speed) - 6) * 1.2 * dmgK; if (c === player.car) sfx('crash', 0.6); if (u.hp <= 0) explode(c); } if (streif) u.speed *= Math.pow(0.45, dt); /* entlang gleiten wie an der Hauswand: das frühere Umdrehen des Tempos in jedem Bild ließ Räder an der Parkreihe kleben (Bug-Jäger 13.11.2026) */ else { u.speed *= -0.2; if (u.vel) u.vel.multiplyScalar(0.3); } } } }
    if (hit === 1 || (hit && impact < 3.5)) { // Streifen: an der Wand entlang gleiten, etwas Tempo verlieren
      const mv = Math.hypot(p.x - px0, p.z - pz0) / Math.max(dt, 1e-3);
      if (u.vel && mv > 0.01) u.vel.set((p.x - px0) / Math.max(dt, 1e-3), (p.z - pz0) / Math.max(dt, 1e-3)); u.speed *= Math.pow(0.55, dt);
      if (impact > 1.5 && c === player.car && Math.random() < dt * 6) sfx('bump', 0.2); }
    else if (hit) { if (impact > 5 && (u.dents || 0) < 12) { const sg = Math.sign(u.speed) || 1;
        const fx = Math.sin(u.heading) * sg, fz = Math.cos(u.heading) * sg; const L = (u.dims ? u.dims.l : 4.2) / 2; const side = (Math.random() - 0.5) * 1.2;
        const wp = new THREE.Vector3(c.position.x + fx * (L - 0.15) + fz * side, c.position.y + 0.65, c.position.z + fz * (L - 0.15) - fx * side);
        dentCar(c, wp, new THREE.Vector3(-fx, 0, -fz), Math.min(0.32, impact * 0.013)); } u.pv = (u.pv || 0) + clamp(u.speed * 0.05, -1.2, 1.2);
      u.rv = (u.rv || 0) + (Math.random() - 0.5) * impact * 0.03; u.hv = (u.hv || 0) + impact * 0.015; if (u.vel) u.vel.multiplyScalar(-0.12);
      if (impact > 6 && c === player.car) camShake(Math.min(0.5, impact / 45));
      if (impact > 11) { if (c === player.car) sfx('crash', clamp(impact / 30, 0.3, 1)); u.hp -= (impact - 8) * 2.2 * dmgK;
        burst(p.clone().setY(p.y + 0.8), 0xaaaaaa, 4, 2); if (u.hp <= 0) explode(c); } else if (impact > 5 && c === player.car) sfx('bump', 0.5);
      u.speed = -Math.sign(u.speed) * Math.min(2.5, impact * 0.12); }
    c.rotation.y = u.heading; carFx(c, dt, ctrl.brake || (ctrl.back && u.speed > 0)); carTerrain(c);
    if (Math.abs(u.speed) > 3) { const kl = u.dims ? u.dims.l : 4.4, kw = u.dims ? u.dims.w : 1.9, ksg = Math.sign(u.speed) || 1, khx = Math.sin(u.heading) * ksg, khz = Math.cos(u.heading) * ksg; /* Fahrzeugkasten einmal vor der Schleife statt Closure je Passant */
     for (const ped of peds) { if (ped.userData.state === 'dead') continue; if (ped.position.distanceTo(p) >= 3.5) continue;
       const prx = ped.position.x - p.x, prz = ped.position.z - p.z, pal = prx * khx + prz * khz, pac = prx * khz - prz * khx;
       if (pal > -kl / 2 + 0.6 && pal < kl / 2 + 0.3 && Math.abs(pac) < kw / 2 + 0.25) { const dir = new THREE.Vector3(dx, 0, dz).normalize();
         if (c !== player.car) { /* KI-Fahrer weichen aus und schubsen nur */ const sx = ped.position.x - p.x, sz = ped.position.z - p.z, sl = Math.hypot(sx, sz) || 1; moveWithCollision(ped.position, sx / sl * 1.2, sz / sl * 1.2, 0.3); if (ped.userData.state !== 'stunned' && ped.userData.state !== 'cop') CTX.WPN.stun(ped, 'hit', 1.5); u.speed *= 0.5; continue; } damage(ped, u.bike ? 35 : 100, dir); const v = Math.abs(u.speed); ped.userData.fly = new THREE.Vector3(dir.x * v * 0.75 + rnd(-1, 1), 2.5 + v * 0.22, dir.z * v * 0.75 + rnd(-1, 1)); ped.userData.spin = rnd(-6, 6); sfx('hit', 0.9, ped.position); if (c === player.car) raiseWanted(0.5, 2); } } }
    { const D = u.dims || { l: 4.4, w: 1.9 }; const hx = Math.sin(u.heading), hz = Math.cos(u.heading);
      for (const o of cars) { if (o === c || o.userData.mode === 'tram' || o.userData.heli || Math.abs(o.position.y - p.y) > 2.5) continue;
        const rx = o.position.x - p.x, rz = o.position.z - p.z; if (rx * rx + rz * rz > 49) continue; const ou = o.userData, OD = ou.dims || { l: 4.4, w: 1.9 };
        // Zwei gedrehte Rechtecke (Trennachsen-Test über die vier Kantenrichtungen): Stoßrichtung = Achse mit der kleinsten Überlappung.
        // Vorher zählte vom anderen Auto nur min(Länge, 1,6 × Breite): beim Auffahren steckten 0,7 m Blech ineinander
        const oh = o.rotation.y, ohx = Math.sin(oh), ohz = Math.cos(oh); let nx = 0, nz = 0, pen = 1e9;
        for (let a = 0; a < 4; a++) { const axx = a === 0 ? hx : a === 1 ? hz : a === 2 ? ohx : ohz, axz = a === 0 ? hz : a === 1 ? -hx : a === 2 ? ohz : -ohx;
          const ra = D.l / 2 * Math.abs(hx * axx + hz * axz) + D.w / 2 * Math.abs(hz * axx - hx * axz), rb = OD.l / 2 * Math.abs(ohx * axx + ohz * axz) + OD.w / 2 * Math.abs(ohz * axx - ohx * axz);
          const dd = rx * axx + rz * axz, ov = ra + rb - Math.abs(dd); if (ov < pen) { pen = ov; const sg = Math.sign(dd) || 1; nx = axx * sg; nz = axz * sg;
            } }
        if (pen <= 0) continue;
        const mvx = u.vel ? u.vel.x : hx * u.speed, mvz = u.vel ? u.vel.y : hz * u.speed, ovx = ou.vel ? ou.vel.x : Math.sin(ou.heading || 0) * (ou.speed || 0), ovz = ou.vel ? ou.vel.y : Math.cos(ou.heading || 0) * (ou.speed || 0);
        const closing = (mvx - ovx) * nx + (mvz - ovz) * nz; // > 0: wir fahren aufeinander zu
        const share = ou.mode === 'wreck' || ou.mode === 'parked' && !ou.unitCar ? 0.35 : 0.5;
        moveWithCollision(p, -nx * pen * (1 - share), -nz * pen * (1 - share), rr);
        if (ou.mode !== 'wreck') moveWithCollision(o.position, nx * pen * share, nz * pen * share, Math.min(1.05, OD.w / 2 + 0.1)); /* Schuebe ueber die Kollision: nicht in Waende */
        if (closing > 0.5) { /* Impuls nach Masse (Grundfläche): ein Kleinwagen prallt am Wasserwerfer ab, ein stehendes Auto wird weggeschoben statt nur 0,2 m */ const mA = D.l * D.w, mB = OD.l * OD.w * (ou.cannon ? 2.5 : 1), kA = closing * 1.1 * mB / (mA + mB), kB = closing * 1.1 * mA / (mA + mB);
          if (u.vel) { u.vel.x -= nx * kA; u.vel.y -= nz * kA; } u.speed -= (nx * hx + nz * hz) * kA;
          if (ou.mode === 'parked' || ou.mode === 'wreck') { if (!ou.shove) ou.shove = new THREE.Vector2(); ou.shove.x += nx * kB; ou.shove.y += nz * kB;
            ou.shoveSpin = (ou.shoveSpin || 0) + clamp((rx * nz - rz * nx) * kB * 0.04, -1.5, 1.5); }
          else { if (ou.vel) { ou.vel.x += nx * kB * 0.8; ou.vel.y += nz * kB * 0.8; } ou.speed = (ou.speed || 0) * 0.6; }
          if (closing > 6) { const oK = o === player.car ? 0.35 : 1; u.hp -= (closing - 5) * 1.4 * dmgK; ou.hp -= (closing - 5) * 2.4 * oK;
            if (c === player.car || o === player.car) { sfx('crash', clamp(closing / 25, 0.3, 1)); camShake(Math.min(0.5, closing / 40));
              } if ((u.dents || 0) < 12) dentCar(c, new THREE.Vector3(p.x + nx * (D.w / 2), p.y + 0.6, p.z + nz * (D.w / 2)), new THREE.Vector3(-nx, 0, -nz), Math.min(0.3, closing * 0.012));
            if (ou.hp <= 0) explode(o); if (u.hp <= 0) explode(c); } else if (closing > 2 && (c === player.car || o === player.car)) sfx('bump', 0.4);
        }
        if (o === player.car && u.police) player.hp -= 120 * dt; /* Polizei drängt: Schaden pro Sekunde, bildratenunabhängig */ } }
    checkPoles(c);
    const wy = waterAt(p.x, p.z, p.y);
    if (wy !== null) {
      u.speed *= Math.pow(0.02, dt); if (u.vel) u.vel.multiplyScalar(Math.pow(0.02, dt));
      p.y = wy - (u.bike ? 0.65 : 1.05); c.rotation.x *= 0.5;
      if (!u.sunk) {
        u.sunk = true; u.hp = 0; u.mode = 'wreck'; if (u.cone) u.cone.visible = false;
        burst(new THREE.Vector3(p.x, wy + 0.15, p.z), 0xd8eeff, 24, 5.5); sfx('splat', 0.9);
        if (c === player.car) { showMsg('IM MAIN ABGESOFFEN!', 1800); exitCar(); }
        else if (u.bike && u.rider) dropRider(c, false);
      }
    }
  }

  // Umgefahrene Laternen und Ampeln: Instanz ausblenden und als kippendes 3D-Modell wegschleudern (gefahrlos für das Auto)
  const fallenPoles = [], _zeroM4 = new THREE.Matrix4().makeScale(0, 0, 0);
  function knockPole(sp, isSig, c) {
    if (sp.down) return; sp.down = true;
    const x = sp[0], z = sp[1], ty = TH(x, z), u = c.userData, sg = Math.sign(u.speed) || 1;
    const fx = Math.sin(u.heading) * sg, fz = Math.cos(u.heading) * sg, v = Math.abs(u.speed);
    if (isSig) {
      if (sp.pm) { sp.pm.setMatrixAt(sp.i, _zeroM4); sp.pm.instanceMatrix.needsUpdate = true; }
      if (sp.bm) { sp.bm.setMatrixAt(sp.i, _zeroM4); sp.bm.instanceMatrix.needsUpdate = true; }
      if (sp.lm) { for (let k = 0; k < 3; k++) sp.lm.setMatrixAt(sp.i * 3 + k, _zeroM4); sp.lm.instanceMatrix.needsUpdate = true;
        const L = sp.lm.userData.lights; if (L) for (let k = 0; k < 3; k++) if (L[sp.i * 3 + k]) L[sp.i * 3 + k].down = true; }
    } else {
      if (sp.lm) { sp.lm.setMatrixAt(sp.i, _zeroM4); sp.lm.instanceMatrix.needsUpdate = true; }
      if (sp.hm) { sp.hm.setMatrixAt(sp.i, _zeroM4); sp.hm.instanceMatrix.needsUpdate = true; }
      if (sp.spotM) { sp.spotM.setMatrixAt(sp.i, _zeroM4); sp.spotM.instanceMatrix.needsUpdate = true; }
      if (sp.pts) { const pa = sp.pts.geometry.attributes.position; pa.setY(sp.i, -999); pa.needsUpdate = true; }
    }
    const g = new THREE.Group(); g.userData.noChunk = true; g.position.set(x, ty, z);
    if (isSig && CTX.SIG_POLE_G && CTX.SIG_BOX_G) {
      const pm = new THREE.Mesh(CTX.SIG_POLE_G, shLambert(0x5a5d60)), bm = new THREE.Mesh(CTX.SIG_BOX_G, shLambert(0x1c1c1c));
      bm.rotation.y = sp.rot || 0; g.add(pm, bm);
    } else if (CTX.LAMP_G && CTX.LAMP_HEAD_G) {
      const lm = new THREE.Mesh(CTX.LAMP_G, shLambert(0x333333)), hm = new THREE.Mesh(CTX.LAMP_HEAD_G, shBasic(0xffe3a0));
      lm.position.y = 2.5; hm.position.y = 5.0; g.add(lm, hm);
    }
    scene.add(g);
    fallenPoles.push({ g, vx: fx * v * 0.45 + rnd(-0.8, 0.8), vy: Math.min(3.2, 0.9 + v * 0.12), vz: fz * v * 0.45 + rnd(-0.8, 0.8), ax: fz, az: -fx, ang: 0, vang: Math.max(3.5, v * 0.42), t: 0, y0: ty });
    burst(new THREE.Vector3(x, ty + 0.9, z), 0xffcc55, 8, 4);
    if (c === player.car) sfx('bump', 0.4);
  }
  function checkPoles(c) {
    const u = c.userData; if ((u.bike && !u.moto) || Math.abs(u.speed) < 3.5) return;
    const p = c.position, D = u.dims || { l: 4.4, w: 1.9 }, hx = Math.sin(u.heading), hz = Math.cos(u.heading);
    const L2 = D.l / 2 + 0.35, W2 = D.w / 2 + 0.35, R2 = (L2 + 0.6) ** 2;
    for (let pass = 0; pass < 2; pass++) {
      const list = pass ? signalPoles : lampSpots;
      for (let i = 0; i < list.length; i++) {
        const sp = list[i]; if (sp.down) continue;
        const rx = sp[0] - p.x, rz = sp[1] - p.z; if (rx * rx + rz * rz > R2) continue;
        if (Math.abs(rx * hx + rz * hz) < L2 && Math.abs(rx * hz - rz * hx) < W2) knockPole(sp, pass === 1, c);
      }
    }
  }
  function updateFallenPoles(dt) {
    for (let i = fallenPoles.length - 1; i >= 0; i--) {
      const f = fallenPoles[i]; f.t += dt;
      if (f.ang < Math.PI / 2) {
        f.g.position.x += f.vx * dt; f.g.position.z += f.vz * dt;
        f.g.position.y = Math.max(f.y0 + 0.08, f.g.position.y + f.vy * dt); f.vy -= 14 * dt;
        f.ang = Math.min(Math.PI / 2, f.ang + f.vang * dt);
        f.g.setRotationFromAxisAngle(new THREE.Vector3(f.ax, 0, f.az).normalize(), -f.ang);
      } else if (f.t > 15) { scene.remove(f.g); fallenPoles.splice(i, 1); }
    }
  }

  return { carTerrain, carFx, skids, driveCar, updateFallenPoles };
}
