// Ein- und Aussteigen (#273, aus game.js ausgelagert, Verhalten unverändert): E/F am Fahrzeug, Rad wieder aufstellen,
// Voi bezahlen, Fahrer aus dem Wagen holen, Fahrzeugname einblenden und Aussteigen an eine freie Stelle neben dem Fahrzeug.
import { radZuerst } from './kulissenrad.js';
/** @param {any} CTX Objekte aus game.js; started als Getter, weil game.js sie neu zuweist oder erst später anlegt */
export function initEinsteigen(CTX) {
  const { KRAD, THREE, activateParked, addHelmet, barrierHit, cars, dropRider, floorAt, hurtPlayer, playAnim, player, raiseWanted, remountable, sfx, showMsg, solidAt, spawnPedAt, staticParked, surfAt, tipBike } = CTX;
  /** Was E gerade nehmen würde: { c } echtes Fahrzeug, { sp } Auto der Parkreihe, { rad } abgestelltes Rad, sonst null */
  function ziel() {
    let best = null, bd = 4, sb = null, sd = 3.6;
    for (const c of cars) { if (c.userData.mode === 'wreck' && !remountable(c.userData)) continue; const d = c.position.distanceTo(player.pos) - (c.userData.cannon ? 3 : c.userData.heli ? 4.5 : 0); if (d < bd) { bd = d; best = c; } }
    for (const sp of staticParked) { if (!sp.active) continue; const dx = sp.x - player.pos.x; if (dx > sd || dx < -sd) continue; const d = Math.hypot(dx, sp.z - player.pos.z); if (d < sd) { sd = d; sb = sp; } }
    if (sb && best && sd < bd && !best.userData.bike) best = null; // das Auto direkt vor der Nase, nicht das fahrbare vier Meter weiter
    const r = KRAD.naechstes(player.pos.x, player.pos.z, player.pos.y), bu = best && best.userData;
    if (r && (best ? (bu.bike || bu.cannon || bu.heli ? r.d < bd : radZuerst(r.d, bd)) : !sb || radZuerst(r.d, sd))) return { rad: r.rad };
    return best ? { c: best } : sb ? { sp: sb } : null;
  }
  function toggleCar(key) {
    if (!CTX.started || player.dead) return;
    if (player.car) { const c = player.car, u = c.userData; if (u.heli) { if (!u.landed) { showMsg('ERST LANDEN', 900); return; } exitCar(); return; }
      // Aussteigen bei Fahrt: das Fahrzeug rollt aus (u.shove) statt in einem Bild zu stehen. Sturz und Schaden nur per Taste (key), Werkzeuge über G.toggleCar() bleiben heil
      const v = u.speed || 0, av = Math.abs(v);
      if (key && u.bike && av > 4) { tipBike(c, 'player'); return; }
      exitCar(); u.speed = 0; if (u.vel) u.vel.set(0, 0);
      u.shove = av > 3 && !u.sunk ? new THREE.Vector2(Math.sin(u.heading) * v, Math.cos(u.heading) * v) : null; u.shoveSpin = 0;
      if (key && !u.bike && av > 8 && !u.sunk) { hurtPlayer('boom', Math.min(30, (av - 8) * 1.5)); showMsg('ABSPRUNG BEI FAHRT', 900); }
      return; }
    const zl = ziel(); if (!zl) return; const best = zl.c || (zl.rad ? KRAD.nimm(zl.rad) : activateParked(zl.sp));
    const u = best.userData;
    if (remountable(u)) { best.rotation.z = 0; u.hp = u.moto ? 90 : 40; u.wreckT = 0; u.speed = 0; showMsg(u.moto ? 'MOTORRAD AUFGESTELLT' : 'RAD AUFGESTELLT', 900); }
    if (u.voi) { if (player.money < 1) { showMsg('VOI: ZU WENIG GELD', 1200); return; } player.money -= 1; u.voiT = 0; showMsg('VOI ENTSPERRT · 1 € + 2 € JE MINUTE', 1600); }
    if (u.mode === 'ai' || u.mode === 'police' || u.mode === 'medicAI') {
      if (u.bike) dropRider(best, true); else { const d = spawnPedAt(best.position.x + Math.cos(u.heading) * 2.2, best.position.z - Math.sin(u.heading) * 2.2); if (d) { d.userData.state = 'flee'; d.userData.fleeT = 8; } }
      raiseWanted(u.police ? 1 : u.ambulance ? 1 : u.bike && !u.moto ? 0.3 : 0.5, u.police ? 3 : u.ambulance ? 2 : 1); showMsg(u.police ? 'STREIFENWAGEN GEKLAUT' : u.ambulance ? 'RETTUNGSWAGEN GEKLAUT' : u.moto ? 'MOTORRAD GEKLAUT' : u.bike ? 'RAD GEKLAUT' : 'AUTO GEKLAUT', 1200);
    }
    if (u.ambulance && !u.healedPlayer && player.hp < 100) { player.hp = Math.min(100, player.hp + 35); u.healedPlayer = true; showMsg('+35 LEBEN (VERBANDKASTEN)', 1200, 'ok'); }
    sfx(u.bike && !u.moto ? 'bell' : 'door'); player.car = best; if (u.moto && !player.mesh.userData.helmet) addHelmet(player.mesh, 0x111111); if (player.mesh.userData.helmet) player.mesh.userData.helmet.visible = !!u.moto; u.mode = 'player'; u.driver = 'player'; player.mesh.visible = !!u.bike; player.pos.copy(best.position); vehName(best);
  }
  // Fahrzeugname beim Einsteigen unten rechts einblenden (wie in den Vorbildern)
  const VEH_NAMES = { sedan: 'Limousine', small: 'Kleinwagen', suv: 'SUV', taxi: 'Taxi', police: 'Streifenwagen', hatchback: 'Kompaktwagen', wagon: 'Kombi', bike: 'Fahrrad', moto: 'Motorrad', heli: 'Christoph 2', cannon: 'Wasserwerfer', firetruck: 'Löschfahrzeug', ambulance: 'Rettungswagen' };
  function vehName(c) { const u = c.userData; const n = u.heli ? 'Christoph 2' : u.ambulance ? 'Rettungswagen' : u.cannon ? (u.fireTruck ? 'Löschfahrzeug' : 'Wasserwerfer') : u.police && !u.bike ? 'Streifenwagen' : VEH_NAMES[u.type] || 'Auto'; let el = /** @type {any} */ (document.getElementById('vehname')); if (!el) { el = document.createElement('div'); el.id = 'vehname'; el.style.cssText = 'position:fixed;right:28px;bottom:140px;z-index:15;font:italic 900 34px system-ui,sans-serif;color:#fff;letter-spacing:1px;text-shadow:0 2px 0 #000,0 0 12px #000a;pointer-events:none;transition:opacity .6s;opacity:0'; document.body.appendChild(el); } el.textContent = n; el.style.opacity = '1'; clearTimeout(el._t); el._t = setTimeout(() => el.style.opacity = '0', 2200); }
  function exitCar() {
    const c = player.car; if (!c) return; const u = c.userData; sfx(u.bike ? 'click' : 'door'); u.mode = u.sunk ? 'wreck' : 'parked'; u.driver = null; if (player.mesh.userData.helmet) player.mesh.userData.helmet.visible = false;
    if (u.heli) { player.pos.set(c.position.x + Math.cos(u.heading) * 2.6, 0, c.position.z - Math.sin(u.heading) * 2.6); player.pos.y = floorAt(player.pos.x, player.pos.z, c.position.y + 1); player.vy = 0; player.car = null; player.mesh.visible = true; player.mesh.position.copy(player.pos); return; }
    const hs = Math.sin(u.heading), hc = Math.cos(u.heading), cx = c.position.x, cz = c.position.z;
    const cand = [[hc * 2.2, -hs * 2.2], [-hc * 2.2, hs * 2.2], [-hs * 3.5, -hc * 3.5], [hs * 3.5, hc * 3.5], [hc * 1.4, -hs * 1.4], [-hc * 1.4, hs * 1.4]];
    // rechts, links, hinten, vorn, dann eng am Fahrzeug: erst ohne Zaun, dann nur hausfrei; ist alles zu, bleibt die Figur am Fahrzeug stehen statt im Haus
    const spot = cand.find(([ox, oz]) => solidAt(cx + ox, cz + oz) < 0 && !barrierHit(cx + ox, cz + oz, 0.35)) || cand.find(([ox, oz]) => solidAt(cx + ox, cz + oz) < 0) || [0, 0];
    player.pos.set(cx + spot[0], 0, cz + spot[1]);
    player.pos.y = surfAt(player.pos.x, player.pos.z, c.position.y + 0.5); player.vy = 0; // Brücken/Hochstraßen: auf dem Deck aussteigen, nicht darunter
    player.car = null; player.mesh.visible = true; player.mesh.position.copy(player.pos);
    if (player.mesh.userData.hand) player.mesh.userData.hand.rotation.set(0, Math.PI, 0);
    player.mesh.userData.curAnim = null; playAnim(player.mesh, 'idle', { fade: 0 });
  }
  return { ziel, toggleCar, exitCar };
}
