// Kamera hinter der Figur bzw. dem Fahrzeug (#273, aus game.js ausgelagert, Verhalten unverändert): Abstand und Höhe
// nach Fahrzeugmaß, Ankerpunkt rechts neben der Figur, Verdeckung durch Wände und nahe Autos, Mindesthöhe über
// Boden und Brückendeck, Decke im Innenraum, Sichtfeld je Tempo und Blickpunkt, Mausdrehung, Nachführen hinter dem Fahrzeug
// und Wackeln (camShake).

/** @param {any} X Objekte aus game.js; pocket, locked und WPN als Getter, weil game.js POCKET und locked neu zuweist und WPN erst später anlegt */
export function initKamera(X) {
  const { THREE, camera, player, opts, camYaw, camPitch, creative, cars, TH, solidAtH, surfAt, inPocket, rnd, clamp, vibrate, lerpAngle } = X;
  addEventListener('mousemove', e => { if (!X.locked) return; camYaw.lastMove = performance.now(); camYaw.v -= e.movementX * 0.0022 * opts.sens; camPitch.v = clamp(camPitch.v + e.movementY * 0.0018 * opts.sens * (opts.invy ? -1 : 1), player.car ? -0.5 : -1.25, 1.1); /* zu Fuß steil nach oben zielen (Hubschrauber, Dächer; André 12.11.2026) */ });
  // Wackeln bei Treffern und Explosionen, abklingend; auf dem Handy dazu Vibration
  let shakeT = 0; function camShake(t) { shakeT = Math.max(shakeT, t); if (t >= 0.3) vibrate(Math.min(80, Math.round(t * 95))); }
  /** nach update(): Wackeln auf die gesetzte Kamera legen. @param {number} dt */
  function wackeln(dt) { if (shakeT > 0 && opts.shake !== false) { shakeT = Math.max(0, shakeT - dt); const a = shakeT * 0.35; camera.position.x += rnd(-a, a); camera.position.y += rnd(-a, a); camera.position.z += rnd(-a, a); } }
  const _nearCars = [], _camWant = new THREE.Vector3();

  /** Kamera für dieses Bild setzen. @param {number} dt */
  function update(dt) {
    const POCKET = X.pocket;
    const camY0 = player.swim ? player.pos.y + 1.1 : player.pos.y;
    const cd = opts.camdist || 1; const cdim = player.car?.userData.dims;
    const back = (player.car ? Math.max(9, (cdim?.l || 4.4) * 1.7) : 3.6) * cd,
      up = (player.car ? Math.max(3.2, (cdim?.h || 1.5) + 2.2) : 1.9) * (0.6 + 0.4 * cd), side = player.car ? 0 : 0.8;
    const sy = Math.sin(camYaw.v), cy0 = Math.cos(camYaw.v);
    const ax = player.pos.x + cy0 * side * -1, az = player.pos.z - sy * side * -1; // Ankerpunkt rechts neben der Figur
    const cx = ax - sy * Math.cos(camPitch.v) * back, cz = az - cy0 * Math.cos(camPitch.v) * back,
      cy = camY0 + up + Math.sin(camPitch.v) * back;
    let t = 1;
    if (!(creative.on && player.pos.y > TH(player.pos.x, player.pos.z) + 2)) {
      _nearCars.length = 0;
      for (let i = 0; i < cars.length; i++) {
        const c = cars[i];
        if (c !== player.car && (c.position.x - player.pos.x) ** 2 + (c.position.z - player.pos.z) ** 2 < 225) _nearCars.push(c);
      }
      for (let k = 0.1; k <= 1.001; k += 0.05) {
        const x = ax + (cx - ax) * k, z = az + (cz - az) * k, y = camY0 + up * k + Math.sin(camPitch.v) * back * k;
        let blocked = solidAtH(x, z, y - 0.3) !== -1;
        if (!blocked) for (let i = 0; i < _nearCars.length; i++) {
          const c = _nearCars[i], u = c.userData, fx = Math.sin(u.heading), fz = Math.cos(u.heading);
          const dx = x - c.position.x, dz = z - c.position.z; const along = dx * fx + dz * fz, across = dx * fz - dz * fx;
          if (Math.abs(along) < (u.dims ? u.dims.l / 2 : 2.2) + 0.3 && Math.abs(across) < 1.25
            && y < c.position.y + (u.dims ? Math.min(u.dims.h, 1.7) : 1.6) + 0.25) { blocked = true; break; }
        }
        if (blocked) { t = Math.max(0.08, k - 0.08); break; }
      }
    }
    /* Mindesthöhe kennt Brückendecks (nur das Deck, auf dem die Figur steht, nicht eines darüber) */
    const want = _camWant.set(ax + (cx - ax) * t,
      Math.max(cy, surfAt(ax + (cx - ax) * t, az + (cz - az) * t, camY0 + 1) + 0.6), az + (cz - az) * t);
    if (POCKET && POCKET.h && inPocket(player.pos.x, player.pos.z)) want.y = Math.min(want.y, POCKET.h - 0.3); // Innenraum: nie über die Decke (Ticket 264)
    if (!camera.userData.init || want.distanceTo(camera.position) > 30) { camera.position.copy(want); camera.userData.init = true; }
    else if (t < 1 && Math.hypot(want.x - ax, want.z - az) < Math.hypot(camera.position.x - ax, camera.position.z - az)) camera.position.copy(want);
    else camera.position.lerp(want, player.car ? 1 - Math.pow(0.001, dt) : 1 - Math.pow(0.00001, dt));
    const fovQ = opts.fov || 65;
    const fov0 = camera.aspect < 1
      ? Math.min(95, 2 * Math.atan(Math.tan(fovQ * 0.42 * Math.PI / 180) / camera.aspect) * 180 / Math.PI) /* hochkant: Blick zur Seite halten */
      : fovQ;
    const fovWant = player.car ? fov0 + Math.min(Math.abs(player.car.userData.speed) / 30, 1) * 12 : fov0;
    if (Math.abs(camera.fov - fovWant) > 0.1) { camera.fov += (fovWant - camera.fov) * Math.min(1, dt * 3); camera.updateProjectionMatrix(); }
    const look = player.car ? 0 : 6; // zu Fuß: Blick auf einen Punkt vor der Figur, damit Fadenkreuz und Waffe eine Linie bilden
    /* nach oben: Zielpunkt stärker anheben, sonst endet der Blick bei ~35° */
    camera.lookAt(ax + sy * look,
      camY0 + 1.5 + (player.car ? 0 : -Math.sin(camPitch.v) * look * (camPitch.v < 0 ? 0.6 + 2.2 * Math.min(1, -camPitch.v / 1.25) : 0.6)),
      az + cy0 * look);
  }
  /** im Fahrzeug: ohne Zielen und ohne Mausbewegung seit 1,5 s dreht die Kamera hinter das Fahrzeug. @param {number} dt */
  function nachfuehren(dt) { if (player.car && !(player.aimHold || player.aimT > 0 || X.WPN.trigger) && performance.now() - (camYaw.lastMove || 0) > 1500 && Math.abs(player.car.userData.speed) > 2) { camYaw.v = lerpAngle(camYaw.v, player.car.userData.heading + (player.car.userData.speed < 0 ? Math.PI : 0), Math.min(1, dt * 2.5)); camPitch.v += (0.22 - camPitch.v) * Math.min(1, dt); } }
  return { update, camShake, wackeln, nachfuehren };
}
