// Ragdoll (#273, aus game.js ausgelagert, Verhalten unverändert): Verlet-Punkte an den Gelenken einer Figur, Knochen
// folgen; Boden und Wände aus floorAt und solidAtH.
/** @param {any} CTX Objekte aus game.js */
export function initRagdoll(CTX) {
  const { THREE, floorAt, solidAtH } = CTX;
  const RD_J = ['Body', 'Neck', 'Head', 'UpperArmL', 'LowerArmL', 'PalmL', 'UpperArmR', 'LowerArmR', 'PalmR', 'UpperLegL', 'LowerLegL', 'FootL', 'UpperLegR', 'LowerLegR', 'FootR'];
  const RD_TORSO = [0, 1, 3, 6, 9, 12];
  const RD_LINKS = [[3, 4], [4, 5], [6, 7], [7, 8], [9, 10], [10, 11], [12, 13], [13, 14], [1, 2], [2, 3, 0.6], [2, 6, 0.6], [4, 0, 0.15], [7, 0, 0.15], [10, 12, 0.2], [13, 9, 0.2], [11, 14, 0.1], [5, 1, 0.05], [8, 1, 0.05]];
  const RD_AIM = [['Neck', 1, 2], ['UpperArmL', 3, 4], ['LowerArmL', 4, 5], ['UpperArmR', 6, 7], ['LowerArmR', 7, 8], ['UpperLegL', 9, 10], ['LowerLegL', 10, 11], ['UpperLegR', 12, 13], ['LowerLegR', 13, 14]];
  const rd_v1 = new THREE.Vector3(), rd_v2 = new THREE.Vector3(), rd_q1 = new THREE.Quaternion(), rd_q2 = new THREE.Quaternion(), rd_m1 = new THREE.Matrix4(), rd_m2 = new THREE.Matrix4();
  function rdBasis(P, m) { const up = rd_v1.subVectors(P[1], P[0]).normalize(), side = rd_v2.subVectors(P[6], P[3]); side.addScaledVector(up, -side.dot(up)).normalize(); const fw = new THREE.Vector3().crossVectors(side, up); return m.makeBasis(side, up, fw); }
  function ragdoll(h, u, dt) {
    if (u.rdFail) return false;
    if (!u.rd) {
      const B = {}; h.traverse(o => { if (o.isBone) B[o.name] = o; }); B.PalmL = B.PalmL || B.WristL; B.PalmR = B.PalmR || B.WristR; if (!RD_J.every(n => B[n])) { u.rdFail = true; return false; }
      if (u.mixer) u.mixer.stopAllAction(); h.updateMatrixWorld(true);
      const P = RD_J.map(n => B[n].getWorldPosition(new THREE.Vector3()));
      if (P[2].distanceTo(P[1]) < 0.05) P[2].add(rd_v1.subVectors(P[1], P[0]).normalize().multiplyScalar(0.25));
      const v0 = (u.fly ? u.fly.clone() : (u.fallDir ? u.fallDir.clone().setY(0).normalize().multiplyScalar(3.2) : new THREE.Vector3())).multiplyScalar(1 / 60);
      const O = P.map((p, i) => p.clone().sub(v0).sub(i === 2 || i === 1 ? v0.clone().multiplyScalar(0.6) : rd_v1.set(0, 0, 0)));
      const C = []; for (let a = 0; a < RD_TORSO.length; a++) for (let b = a + 1; b < RD_TORSO.length; b++) C.push([RD_TORSO[a], RD_TORSO[b], 1]);
      for (const [a, b, k] of RD_LINKS) C.push([a, b, k ?? 1]); for (const c of C) c.push(P[c[0]].distanceTo(P[c[1]]));
      const B0 = rdBasis(P, new THREE.Matrix4()); const bodyQ0 = B.Body.getWorldQuaternion(new THREE.Quaternion());
      const ft = ['FootL', 'FootR'].map(n => B[n].getWorldQuaternion(new THREE.Quaternion())); const ll0 = [rd_v1.subVectors(P[11], P[10]).clone().normalize(), rd_v1.subVectors(P[14], P[13]).clone().normalize()];
      const ld = {}; for (const [n, a, b] of RD_AIM) { const wq = B[n].getWorldQuaternion(new THREE.Quaternion()).invert(); ld[n] = new THREE.Vector3().subVectors(P[b], P[a]).normalize().applyQuaternion(wq); }
      u.rd = { B, P, O, C, B0inv: B0.clone().invert(), bodyQ0, ft, ll0, ld, t: 0 }; u.fly = null; h.rotation.x = 0;
    }
    const R = u.rd; R.t += dt; if (R.t > 7) return true; // liegt still
    // Fester Schritt 1/60 s mit Akkumulator (höchstens 4 Schritte je Bild): Verlet-Dämpfung und Schwerkraft hängen sonst von der Bildrate ab
    const P = R.P, O = R.O, H = 1 / 60; R.acc = Math.min((R.acc || 0) + dt, 4 * H); const F = R.F || (R.F = new Float64Array(P.length));
    while (R.acc >= H - 1e-9) { R.acc -= H;
      for (let i = 0; i < P.length; i++) { const p = P[i], o = O[i]; const vx = (p.x - o.x) * 0.995, vy = (p.y - o.y) * 0.995, vz = (p.z - o.z) * 0.995; o.copy(p); p.x += vx; p.y += vy - 9.8 * H * H; p.z += vz; F[i] = floorAt(p.x, p.z, p.y + 0.3) + (i === 2 ? 0.1 : 0.06); /* Boden je Punkt einmal je Schritt: Brückendeck, Dach, Gelände */ }
      for (let it = 0; it < 8; it++) {
        for (const [a, b, k, L] of R.C) { const pa = P[a], pb = P[b]; rd_v1.subVectors(pb, pa); const d = rd_v1.length() || 1e-4; const f = (d - L) / d * 0.5 * k; pa.addScaledVector(rd_v1, f); pb.addScaledVector(rd_v1, -f); }
        for (let i = 0; i < P.length; i++) { const p = P[i], fy = F[i]; if (p.y < fy) { p.y = fy; const o = O[i]; o.x += (p.x - o.x) * 0.35; o.z += (p.z - o.z) * 0.35; } if (solidAtH(p.x, p.z, p.y) !== -1) { p.x = O[i].x; p.z = O[i].z; } }
      }
    }
    // Knochen nachführen: Rumpf als starrer Körper, Glieder auf ihre Gelenkpunkte ausrichten
    const B = R.B; const D = rd_m1.multiplyMatrices(rdBasis(P, rd_m2), R.B0inv); const dq = rd_q1.setFromRotationMatrix(D);
    const setWorld = (bone, q, pos) => { const par = bone.parent; par.updateMatrixWorld(true); const pq = par.getWorldQuaternion(rd_q2).invert(); bone.quaternion.copy(pq.multiply(q)); if (pos) { bone.position.copy(par.worldToLocal(pos.clone())); } bone.updateMatrixWorld(true); };
    setWorld(B.Body, dq.clone().multiply(R.bodyQ0), P[0]);
    for (const [n, a, b] of RD_AIM) { const bone = B[n]; bone.updateMatrixWorld(true); const wq = bone.getWorldQuaternion(new THREE.Quaternion()); const cur = R.ld[n].clone().applyQuaternion(wq); const tgt = rd_v1.subVectors(P[b], P[a]).normalize(); setWorld(bone, new THREE.Quaternion().setFromUnitVectors(cur, tgt).multiply(wq)); }
    for (const [k, a, b] of [[0, 10, 11], [1, 13, 14]]) { const foot = B[RD_J[b]]; const tgt = new THREE.Vector3().subVectors(P[b], P[a]).normalize(); const dl = new THREE.Quaternion().setFromUnitVectors(R.ll0[k], tgt); const knee = B[RD_J[a]].getWorldPosition(new THREE.Vector3()); setWorld(foot, dl.multiply(R.ft[k].clone()), knee.addScaledVector(tgt, R.C.find(c => c[0] === a && c[1] === b)[3])); }
    return true;
  }
  return { ragdoll };
}
