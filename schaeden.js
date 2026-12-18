// Schäden an Fahrzeugen (#273, aus game.js ausgelagert, Verhalten unverändert): Blechschaden (Dellen in der Karosserie),
// angestoßene Autos und Wracks rutschen aus, Fahrzeug-Ressourcen freigeben.
/** @param {any} CTX Objekte aus game.js */
export function initSchaeden(CTX) {
  const { THREE, carTerrain, freeSkel, moveWithCollision } = CTX;
  // Blechschaden: Karosserie an der Aufprallstelle eindrücken (Geometrie wird beim ersten Schaden je Auto kopiert)
  // Fahrzeug-Ressourcen freigeben: nur eigene (geklonte) Geometrien/Materialien, Vorlagen bleiben
  function disposeCar(c) { freeSkel(c); c.traverse(o => { if (!o.isMesh) return; if (o.geometry && o.geometry.userData.own) o.geometry.dispose(); const ms = Array.isArray(o.material) ? o.material : [o.material]; for (const m of ms) if (m && m.userData.own) m.dispose(); }); }
  function dentCar(c, wp, dir, strength) {
    if (c.userData.bike) return; // Räder bekommen keine Dellen (dünne Rohre, das Verbiegen erzeugte NaN-Geometrie)
    const u = c.userData; const wheelSet = new Set(); for (const w of u.wheels || []) w.traverse(o => wheelSet.add(o));
    c.updateMatrixWorld(true); let n = 0;
    c.traverse(m => { if (!m.isMesh || wheelSet.has(m) || m.isInstancedMesh || !m.visible) return;
      if (!m.userData.ownGeo) { m.geometry = m.geometry.clone(); m.geometry.userData.own = true; m.userData.ownGeo = true; }
      const inv = new THREE.Matrix4().copy(m.matrixWorld).invert(); const lp = wp.clone().applyMatrix4(inv); const ld = dir.clone().transformDirection(inv).normalize();
      const sc = new THREE.Vector3().setFromMatrixScale(m.matrixWorld).x || 1; const R = 0.9 / sc, S = strength / sc;
      const pos = m.geometry.attributes.position; const v = new THREE.Vector3();
      for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i); const d = v.distanceTo(lp); if (d > R) continue; const f = (1 - d / R) ** 2 * S; v.addScaledVector(ld, f); v.y -= f * 0.15 * Math.random(); pos.setXYZ(i, v.x, v.y, v.z); n++; }
      pos.needsUpdate = true; m.geometry.computeVertexNormals(); m.geometry.computeBoundingSphere(); });
    u.dents = (u.dents || 0) + 1; return n; }
  // Angestoßenes stehendes Auto oder Wrack rutscht mit Reibung aus (nicht durch Wände), dreht sich etwas
  function shoveCar(c, dt) { const u = c.userData, v = u.shove, sp = v.length(); if (sp < 0.05 || (u.mode !== 'parked' && u.mode !== 'wreck')) { u.shove = null; u.shoveSpin = 0; return; }
    const D = u.dims || { l: 4.4, w: 1.9 }; if (moveWithCollision(c.position, v.x * dt, v.y * dt, Math.min(1.05, D.w / 2 + 0.1)) === 2) v.multiplyScalar(0.2);
    v.multiplyScalar(Math.max(0, sp - 9 * dt) / sp); u.heading += (u.shoveSpin || 0) * dt; u.shoveSpin = (u.shoveSpin || 0) * Math.pow(0.05, dt); c.rotation.y = u.heading; carTerrain(c); }
  return { disposeCar, dentCar, shoveCar };
}
