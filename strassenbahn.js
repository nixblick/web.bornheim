// Straßenbahn (#273, aus game.js ausgelagert, Verhalten unverändert): Modell der Frankfurter Straßenbahn (auch für die
// sichtbare Bahnfahrt in bus.js), Bahnen auf den Tramgleisen verteilen, fahren, klingeln, an Haltestellen warten und
// überfahren, was im Weg steht.
/** @param {any} CTX Objekte aus game.js; player, WPN als Getter, weil game.js sie neu zuweist oder erst später anlegt */
export function initStrassenbahn(CTX) {
  const { CITY, THREE, _tv, advanceAlongRoad, canvasTex, cars, clamp, explode, moveWithCollision, peds, pick, rnd, roadY, scene, sfx, shootables, trams } = CTX;
  function makeTram() {
    const g = new THREE.Group(); const paint = new THREE.MeshLambertMaterial({ color: 0x3aa8b8 }); /* Foto 12.11.2026: türkis wie die Frankfurter Straßenbahn */ const glass = new THREE.MeshLambertMaterial({ color: 0x182030, emissive: 0x2a3a50 });
    for (const z of [-7.2, 7.2]) { const b = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.2, 13.8), paint); b.position.set(0, 1.7, z); b.castShadow = true; g.add(b); const w = new THREE.Mesh(new THREE.BoxGeometry(2.44, 0.9, 13.0), glass); w.position.set(0, 2.1, z); g.add(w); const roof = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.3, 13.6), new THREE.MeshLambertMaterial({ color: 0xcfd3d8 })); roof.position.set(0, 2.95, z); g.add(roof); }
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.25, 28.2), new THREE.MeshLambertMaterial({ color: 0xe8e8e8 })); stripe.position.set(0, 1.0, 0); g.add(stripe);
    const hl = new THREE.MeshBasicMaterial({ color: 0xfff6d0 }); for (const x of [-0.7, 0.7]) for (const z of [14.1, -14.1]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.2, 0.06), hl); l.position.set(x, 1.3, z); g.add(l); }
    { const d = new THREE.MeshBasicMaterial({ map: canvasTex(256, 40, (c, w, h) => { c.fillStyle = '#0a1408'; c.fillRect(0, 0, w, h); c.fillStyle = '#7cff5a'; c.font = 'bold 28px monospace'; c.fillText(pick(['12 Schwanheim', '11 Fechenheim', '14 Bornheim Ernst-May', '18 Preungesheim']).slice(0, 15), 6, 30); }, 1, 1) }); for (const z of [14.12, -14.12]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.3), d); p.position.set(0, 2.55, z); if (z < 0) p.rotation.y = Math.PI; g.add(p); } } // Linienanzeige grün
    g.userData = { speed: 0, heading: 0, hp: 1000, mode: 'tram', road: null, seg: 0, dir: 1, isCar: false, stopT: 0 }; return g;
  }
  function spawnTrams(n) {
    const all = CITY.rails.filter(r => r.p.length >= 4 && r.k !== 'platform'), tr = all.filter(r => r.k === 'tram'); // Straßenbahn auf Tramgleise, ersatzweise Stadtbahn, nie auf Eisenbahn oder U-Bahn
    const lines = (tr.length ? tr : all.filter(r => r.k !== 'rail' && r.k !== 'subway')).sort((a, b) => b.p.length - a.p.length).slice(0, 12); if (!lines.length) return;
    for (let i = 0; i < n; i++) { const r = lines[i % lines.length]; const t = makeTram(); const seg = Math.floor(Math.random() * (r.p.length - 1)); const [ax, az] = r.p[seg]; t.position.set(ax, roadY(r, ax, az), az); Object.assign(t.userData, { road: r, seg, dir: Math.random() < 0.5 ? 1 : -1, speed: 6 }); scene.add(t); trams.push(t); shootables.push(t); }
  }
  function updateTrams(dt) {
    for (const t of trams) { const u = t.userData; const d = t.position.distanceTo(CTX.player.pos); t.visible = d < 300; if (d > 500) continue;
      const tfx = Math.sin(u.heading), tfz = Math.cos(u.heading); const ahead = (x, z, w) => { const rx = x - t.position.x, rz = z - t.position.z; const a = rx * tfx + rz * tfz; return a > 13.5 && a < 26 + u.speed * 1.8 && Math.abs(rx * tfz - rz * tfx) < w; };
      let blocked = !CTX.player.car && ahead(CTX.player.pos.x, CTX.player.pos.z, 2.2); if (!blocked) for (const p of peds) { if (p.userData.state !== 'dead' && ahead(p.position.x, p.position.z, 2)) { blocked = true; break; } } if (!blocked) for (const c of cars) { if (c.userData.mode !== 'wreck' && ahead(c.position.x, c.position.z, 2.3)) { blocked = true; break; } }
      if (blocked) { u.speed = Math.max(0, u.speed - 6 * dt); u.bellT = (u.bellT || 0) - dt; if (u.bellT <= 0 && d < 90) { u.bellT = rnd(2.5, 4); sfx('bell', clamp(1 - d / 90, 0.1, 0.7), t.position); } }
      u.stopT -= dt; if (u.stopT > 0 || blocked) { u.speed = Math.max(0, u.speed - 3 * dt); } else u.speed = Math.min(u.speed + 1.5 * dt, 9);
      if (Math.random() < dt * 0.03) u.stopT = 6; // Haltestelle
      if (u.speed > 0.05) advanceAlongRoad(u, t.position, u.speed * dt, 0); t.rotation.y = u.heading;
      const fx = Math.sin(u.heading), fz = Math.cos(u.heading); const hf = roadY(u.road, t.position.x + fx * 8, t.position.z + fz * 8), hb = roadY(u.road, t.position.x - fx * 8, t.position.z - fz * 8); t.position.y = (hf + hb) / 2; t.rotation.x = Math.atan2(hb - hf, 16);
      // Überfahren
      u.hitCD = Math.max(0, (u.hitCD || 0) - dt);
      if (u.speed > 2) { const rel = new THREE.Vector3().subVectors(CTX.player.pos, t.position); const along = rel.x * fx + rel.z * fz, side = Math.abs(rel.x * fz - rel.z * fx); if (!CTX.player.car && Math.abs(along) < 14.5 && side < 1.6 && (u.hitCD || 0) <= 0) { u.hitCD = 1.2; CTX.player.hp -= 40; moveWithCollision(CTX.player.pos, -fz * 3 * Math.sign(rel.x * fz - rel.z * fx || 1), fx * 3 * Math.sign(rel.x * fz - rel.z * fx || 1), 0.35); sfx('hit'); }
        for (const p of peds) { if (p.userData.state === 'dead' || !p.visible) continue; const r2 = _tv.subVectors(p.position, t.position); const a2 = r2.x * fx + r2.z * fz, s2 = Math.abs(r2.x * fz - r2.z * fx); if (Math.abs(a2) < 14.5 && s2 < 1.5) { const sg = Math.sign(r2.x * fz - r2.z * fx) || 1; moveWithCollision(p.position, fz * 1.4 * sg, -fx * 1.4 * sg, 0.3); if (p.userData.state !== 'stunned' && !p.userData.cop) CTX.WPN.stun(p, 'hit', 1.5); } }
        for (const c of cars) { if (c.userData.mode === 'wreck') continue; const r2 = _tv.subVectors(c.position, t.position); const a2 = r2.x * fx + r2.z * fz, s2 = Math.abs(r2.x * fz - r2.z * fx); if (Math.abs(a2) < 15 && s2 < 2.2) { c.userData.hp -= 60 * dt; const sg = Math.sign(r2.x * fz - r2.z * fx || 1); moveWithCollision(c.position, fz * 6 * dt * sg, -fx * 6 * dt * sg, 0.9); if (c.userData.hp <= 0) explode(c); } }
      }
    }
  }
  return { makeTram, spawnTrams, updateTrams };
}
