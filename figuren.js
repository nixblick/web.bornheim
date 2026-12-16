// Figuren (#273, aus game.js ausgelagert, Verhalten unverändert): Modell-Figuren laden und einfärben, Animationen
// abspielen, Hand an den Knochen hängen, Figur auf dem Rad, Ersatz-Kastenfigur, Pistole, Gehen und Stehen.
// game.js behält dünne Hüllen mit den alten Namen; ANIM_DT und player kommen als Getter (neu zugewiesen bzw. später angelegt).
/** @param {any} X Objekte aus game.js; ANIM_DT, player als Getter, weil game.js sie neu zuweist oder erst später anlegt */
export function initFiguren(X) {
  const { THREE, SkeletonUtils, camera, rnd, pick, clamp, PEOPLE_FILES, gPeople, gPistol, canvasTex, _v1, _v2, _q1, _q2, _q3 } = X;
  const SKIN = [0xf1c9a5, 0xe0ac7e, 0xc68642, 0x8d5524, 0xffdbac];
  const CLOTH = [0x2b3a67, 0x7a2e2e, 0x2f6b3a, 0x444444, 0xd9d1c0, 0x9b4f96, 0x1e6f8c, 0xcc7722, 0x222222];
  const HAIRCOL = [0x1a1a1a, 0x3b2a1a, 0x7a4a1a, 0xd9b36a, 0x8a8a8a, 0xb0343c, 0x2a1a10];
  // --- Modell-Figuren (Quaternius, CC0) ---
  const CHAR = {};
  function shortClip(n) { return n.split('|').pop().replace(/^(Man|Female)_/, ''); }
  PEOPLE_FILES.forEach((name, i) => { const g = gPeople[i]; if (!g) return; const s = g.scene; s.updateMatrixWorld(true); const box = new THREE.Box3().setFromObject(s); const hgt = box.max.y - box.min.y; const female = /woman/.test(name);
    const target = name === 'swat' ? 1.82 : female ? 1.68 : 1.80; const k = target / (hgt || 1); const clips = {};
    for (const a of g.animations) clips[shortClip(a.name)] = a;
    let hand = null; s.traverse(o => { if (o.isBone && /^(Wrist\.?R|MiddleHand\.?R|Hand\.?R)$/i.test(o.name)) hand = o.name; });
    CHAR[name] = { scene: s, k, yOff: -box.min.y * k, clips, hand, family: clips.Idle_Gun_Pointing ? 'hero' : 'human' }; });
  const PED_MALE = ['man', 'man_suit', 'man', 'business_man'].filter(n => CHAR[n]), PED_FEMALE = ['woman_casual', 'woman_tanktop', 'woman_dress', 'woman_jacket'].filter(n => CHAR[n]);
  const RECOLOR = { Shirt: [0x2b3a67, 0x7a2e2e, 0x2f6b3a, 0x444444, 0xd9d1c0, 0x9b4f96, 0x1e6f8c, 0xcc7722, 0xe8e2d0, 0x6b1f2a], Pants: [0x1f2a44, 0x222222, 0x4a3b2a, 0x5a5a5a, 0x2d3e5a], Jacket: [0x1d1d1d, 0x3d2b1f, 0x5a1e1e, 0x23324a], LightJacket: [0xb9a27a, 0x7d8a5a, 0x2d3e5a], Dress: [0x7a2e8e, 0xb03a3a, 0x1e6f8c, 0x2f6b3a, 0x222222], Hair: [0x1a1a1a, 0x3b2a1a, 0x6a4520, 0xc8a050, 0x8a8a8a], HairBase: null };
  function playAnim(h, key, opts = {}) {
    const u = h.userData; if (!u.mixer) return; const T = CHAR[u.charName]; const fam = T.family;
    const map = { idle: fam === 'hero' ? 'Idle_Neutral' : 'Idle', walk: 'Walk', run: 'Run', death: 'Death', aim: fam === 'hero' ? 'Idle_Gun_Pointing' : 'Idle', aimRun: fam === 'hero' ? 'Run_Shoot' : 'Run', shoot: fam === 'hero' ? 'Idle_Gun_Shoot' : 'Punch' };
    const clipName = map[key] || key; if (u.curAnim === clipName) return; const clip = T.clips[clipName] || T.clips.Idle || Object.values(T.clips)[0];
    if (!clip) return;
    const next = u.mixer.clipAction(clip); next.reset(); next.enabled = true; next.setEffectiveWeight(1);
    if (opts.once) { next.setLoop(THREE.LoopOnce, 1); next.clampWhenFinished = true; } else next.setLoop(THREE.LoopRepeat, Infinity);
    next.play(); if (u.curAction) u.curAction.crossFadeTo(next, opts.fade ?? 0.22, false); u.curAction = next; u.curAnim = clipName;
  }
  function syncHand(h) { const u = h.userData; if (!u.handBone) return; u.handBone.getWorldPosition(_v1); h.worldToLocal(_v1); u.hand.position.copy(_v1);
    u.hand.position.z += 0.11; u.hand.position.y += 0.02; }
  const _pedMatCache = new Map();
  function makeHumanModel(name, opts = {}) {
    const T = CHAR[name]; const model = SkeletonUtils.clone(T.scene); model.scale.multiplyScalar(T.k); model.position.y = T.yOff;
    const g = new THREE.Group(); g.add(model); const dummy = () => new THREE.Object3D();
    // Feste Hülle für Frustum-Culling: 2,4 m um den Figurenursprung, in Mesh-Einheiten (die GLTF-Knoten sind intern stark skaliert)
    g.updateMatrixWorld(true);
    model.traverse(o => { if (o.isSkinnedMesh) { const s = o.getWorldScale(_v1).x || 1; o.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 2.4 / s); } });
    model.traverse(o => { if (!o.isMesh) return; o.castShadow = !!opts.shadow; o.receiveShadow = false; o.frustumCulled = true;
      const mn = o.material.name; const pal = RECOLOR[mn]; if (pal && !opts.keepColors) { const hex = pick(pal), ck = o.material.uuid + '|' + hex;
        let pm = _pedMatCache.get(ck); if (!pm) { pm = o.material.clone(); pm.color.setHex(hex).convertSRGBToLinear(); pm.userData.shared = true;
          _pedMatCache.set(ck, pm); } o.material = pm; } });
    const mixer = new THREE.AnimationMixer(model); let handBone = null; const bones = {};
    model.traverse(o => { if (o.isBone) { bones[o.name] = o; if (T.hand && o.name === T.hand) handBone = o; } });
    const hand = new THREE.Object3D(); hand.rotation.y = Math.PI; g.add(hand);
    g.userData = { female: /woman/.test(name), charName: name, mixer, handBone, bones, hand, legL: dummy(), legR: dummy(), armL: dummy(), armR: dummy(), torso: dummy() };
    playAnim(g, 'idle'); mixer.update(Math.random() * 2); g.updateMatrixWorld(true); syncHand(g);
    return g;
  }
  function poseBikeRider(h, moto, pedT = 0, aiming = false, relYaw = 0, pitch = 0) {
    const u = h.userData, B = u.bones;
    if (u.mixer) {
      if (u.actT > 0) { u.actT -= X.ANIM_DT; if (u.actT <= 0) u.curAnim = null; }
      else playAnim(h, aiming ? 'aim' : 'idle', { fade: 0.1 });
      u.mixer.update(X.ANIM_DT);
    }
    if (!B || !B.UpperLegL || !B.LowerLegL) {
      const ph = pedT * 4.5, s = moto ? 0 : Math.sin(ph) * 0.35;
      u.legL.rotation.x = -1.05 + s; u.legR.rotation.x = -1.05 - s;
      u.armL.rotation.set(-1.1, 0, -0.15);
      u.armR.rotation.set(aiming ? -Math.PI / 2 + pitch : -1.1, aiming ? relYaw : 0, 0.15);
      return;
    }
    h.updateMatrixWorld(true);
    const hq = h.getWorldQuaternion(_q1);
    const aimB = (b, lx, ly, lz) => {
      if (!b) return;
      b.parent.updateWorldMatrix(true, false); b.updateWorldMatrix(false, false);
      const tgt = _v1.set(lx, ly, lz).normalize().applyQuaternion(hq);
      const wq = b.getWorldQuaternion(_q2);
      const cur = _v2.set(0, 1, 0).applyQuaternion(wq);
      wq.premultiply(_q3.setFromUnitVectors(cur, tgt));
      b.quaternion.copy(b.parent.getWorldQuaternion(_q3).invert().multiply(wq));
      b.updateMatrixWorld(true);
    };
    if (aiming) {
      const sy = Math.sin(relYaw * 0.45), cy = Math.cos(relYaw * 0.45);
      aimB(B.Abdomen, sy * 0.18, 0.96, cy * 0.22);
      aimB(B.Torso || B.Chest, sy * 0.26, 0.94, cy * 0.26);
      aimB(B.Head, Math.sin(relYaw * 0.65) * 0.25, 0.97, Math.cos(relYaw * 0.65) * 0.25);
    } else {
      aimB(B.Abdomen, 0, 0.92, moto ? 0.36 : 0.40);
      aimB(B.Torso || B.Chest, 0, 0.90, moto ? 0.40 : 0.44);
      aimB(B.Head, 0, 0.99, 0.14);
    }
    if (moto) {
      aimB(B.UpperLegL, 0.24, -0.32, 0.92); aimB(B.LowerLegL, 0.10, -0.92, -0.36);
      aimB(B.UpperLegR, -0.24, -0.32, 0.92); aimB(B.LowerLegR, -0.10, -0.92, -0.36);
    } else {
      const ph = pedT * 4.5, sL = Math.sin(ph), cL = Math.cos(ph);
      aimB(B.UpperLegL, 0.14, -0.30 + 0.26 * sL, 0.90); aimB(B.LowerLegL, 0.06, -0.95, 0.05 + 0.22 * cL);
      aimB(B.UpperLegR, -0.14, -0.30 - 0.26 * sL, 0.90); aimB(B.LowerLegR, -0.06, -0.95, 0.05 - 0.22 * cL);
    }
    for (const [f, e] of [[B.FootL, B.LowerLegL_end], [B.FootR, B.LowerLegR_end]]) {
      if (f && e) { e.getWorldPosition(_v1); f.parent.updateWorldMatrix(true, false); f.position.copy(f.parent.worldToLocal(_v1)); f.updateMatrixWorld(true); }
    }
    aimB(B.UpperArmL, -0.12, -0.46, 0.88); aimB(B.LowerArmL, -0.08, -0.14, 0.98);
    if (aiming && u.actT <= 0) {
      const p = clamp(pitch - (u.recoil || 0) * 0.8, -0.9, 0.9);
      const ax = Math.sin(relYaw) * Math.cos(p), ay = -Math.sin(p), az = Math.cos(relYaw) * Math.cos(p);
      aimB(B.UpperArmR, ax, ay - 0.06, az); aimB(B.LowerArmR, ax, ay + 0.04, az);
      syncHand(h); u.hand.rotation.set(p, Math.PI + relYaw, 0, 'YXZ');
    } else {
      if (u.actT <= 0) { aimB(B.UpperArmR, 0.12, -0.46, 0.88); aimB(B.LowerArmR, 0.08, -0.14, 0.98); }
      syncHand(h); u.hand.rotation.set(0, Math.PI, 0);
    }
  }
  function makeHuman(female, opts = {}) {
    let name = opts.model; if (!name) name = female ? pick(PED_FEMALE) : pick(PED_MALE); if (name && CHAR[name]) return makeHumanModel(name, opts);
    return makeHumanBox(female, opts);
  }
  function makeHumanBox(female, opts = {}) {
    const g = new THREE.Group(); g.userData.female = female;
    const lam = c => new THREE.MeshLambertMaterial({ color: c });
    const skin = lam(opts.skin ?? pick(SKIN)), top = lam(opts.top ?? pick(CLOTH)), pants = lam(opts.pants ?? pick(CLOTH)), hair = lam(pick(HAIRCOL));
    const shoe = lam(pick([0x111111, 0x3a2a1a, 0xf0f0f0, 0x7a1f1f])), dark = lam(0x161616);
    const box = (w, h, d, m, x, y, z) => { const mm = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); mm.position.set(x, y, z);
      mm.castShadow = !!opts.shadow; g.add(mm); return mm; };
    const style = opts.style ?? pick(female ? ['shirt', 'jacket', 'hoodie', 'dress', 'skirt'] : ['shirt', 'jacket', 'hoodie', 'shirt']);
    const sw = female ? 0.36 : 0.46, hip = female ? 0.4 : 0.4;
    const legMat = (style === 'dress' || style === 'skirt') ? (Math.random() < 0.5 ? skin : dark) : pants;
    // Beine + Schuhe (Drehpunkt an der Hüfte)
    const leg = (x) => { const l = new THREE.Group(); l.position.set(x, 0.85, 0); const m = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.8, 0.18), legMat);
      m.position.y = -0.42; m.castShadow = !!opts.shadow; l.add(m); const sh = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.1, 0.26), shoe);
      sh.position.set(0, -0.82, 0.04); l.add(sh); g.add(l); return l; };
    g.userData.legL = leg(-0.11); g.userData.legR = leg(0.11);
    if (style === 'dress') { box(hip + 0.1, 0.35, 0.34, top, 0, 0.7, 0); box(hip, 0.25, 0.28, top, 0, 0.98, 0); }
    else if (style === 'skirt') { box(hip + 0.06, 0.32, 0.32, pants, 0, 0.78, 0); }
    else box(hip, 0.22, 0.24, pants, 0, 0.9, 0);
    // Oberkörper
    const torso = box(sw, 0.6, 0.26, top, 0, 1.3, 0); g.userData.torso = torso;
    if (style === 'jacket') { const inner = lam(pick([0xffffff, 0xdddddd, 0x222222, 0xc0392b])); box(sw * 0.4, 0.5, 0.05, inner, 0, 1.32, 0.14);
      box(sw + 0.06, 0.62, 0.3, top, 0, 1.3, -0.02).material = top; torso.visible = false; }
    if (style === 'hoodie') { box(0.3, 0.16, 0.16, top, 0, 1.64, -0.14); }
    // Arme (Drehpunkt an der Schulter)
    const arm = (x) => { const a = new THREE.Group(); a.position.set(x, 1.56, 0);
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.6, 0.12), style === 'dress' && Math.random() < 0.5 ? skin : top); m.position.y = -0.3;
      m.castShadow = !!opts.shadow; a.add(m); const h = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.1, 0.11), skin); h.position.y = -0.64; a.add(h); g.add(a);
      return a; };
    g.userData.armL = arm(-(sw / 2 + 0.08)); g.userData.armR = arm(sw / 2 + 0.08);
    // Hals, Kopf, Gesicht
    box(0.1, 0.12, 0.1, skin, 0, 1.66, 0);
    box(0.26, 0.28, 0.26, skin, 0, 1.86, 0);
    box(0.03, 0.03, 0.02, dark, -0.06, 1.89, 0.13); box(0.03, 0.03, 0.02, dark, 0.06, 1.89, 0.13);
    // Frisur / Kopfbedeckung
    const hs = opts.hair ?? pick(female ? ['long', 'long', 'bun', 'short', 'cap'] : ['short', 'short', 'bald', 'cap', 'beanie', 'long']);
    if (hs === 'long') { box(0.3, 0.14, 0.3, hair, 0, 1.98, -0.01); box(0.3, 0.42, 0.12, hair, 0, 1.78, -0.14); box(0.1, 0.3, 0.26, hair, -0.14, 1.8, 0);
      box(0.1, 0.3, 0.26, hair, 0.14, 1.8, 0); }
    else if (hs === 'bun') { box(0.3, 0.14, 0.3, hair, 0, 1.98, -0.01); box(0.14, 0.14, 0.14, hair, 0, 2.02, -0.14); }
    else if (hs === 'short') box(0.28, 0.1, 0.28, hair, 0, 2.0, 0);
    else if (hs === 'cap') { const c = lam(pick([0xc0392b, 0x2c3e50, 0x111111, 0x27ae60])); box(0.3, 0.12, 0.3, c, 0, 1.99, 0);
      box(0.26, 0.03, 0.14, c, 0, 1.95, 0.2); }
    else if (hs === 'beanie') { box(0.3, 0.18, 0.3, lam(pick([0x7f8c8d, 0x8e44ad, 0x111111])), 0, 2.0, 0); }
    if (Math.random() < 0.2) box(0.28, 0.04, 0.03, dark, 0, 1.89, 0.14); // Brille
    if (!opts.shadow && Math.random() < 0.25) box(0.12, 0.26, 0.2, lam(pick([0x3b2a1a, 0x111111, 0x8e44ad])), -(sw / 2 + 0.18), 1.1, 0); // Tasche
    g.userData.hand = new THREE.Object3D(); g.userData.hand.position.set(0, -0.62, 0); g.userData.armR.add(g.userData.hand);
    g.scale.setScalar(opts.shadow ? 1 : rnd(0.92, 1.08) * (female ? 0.97 : 1));
    return g;
  }
  function makeGun() {
    if (gPistol) { const g = new THREE.Group(); const m = gPistol.scene.clone(true); m.updateMatrixWorld(true); const box = new THREE.Box3().setFromObject(m);
      const sz = box.getSize(new THREE.Vector3());
      const L = Math.max(sz.x, sz.y, sz.z); const wrap = new THREE.Group(); wrap.add(m); if (sz.x === L) wrap.rotation.y = Math.PI / 2;
      else if (sz.y === L) wrap.rotation.x = Math.PI / 2;
      wrap.scale.setScalar(0.24 / L); wrap.updateMatrixWorld(true); const b2 = new THREE.Box3().setFromObject(wrap);
      const c2 = b2.getCenter(new THREE.Vector3()); wrap.position.sub(c2); g.add(wrap);
      m.traverse(o => { if (o.isMesh) { o.castShadow = true; } });
      const flashTex = canvasTex(64, 64, (ctx, w, h) => { const gr = ctx.createRadialGradient(32, 32, 2, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,220,1)'); gr.addColorStop(0.3, 'rgba(255,200,80,0.9)'); gr.addColorStop(1, 'rgba(255,120,0,0)'); ctx.fillStyle = gr; ctx.fillRect(0, 0, w, h); });
      const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: flashTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
      flash.position.set(0, 0.03, -0.17); flash.scale.set(0.5, 0.5, 1); flash.visible = false; g.add(flash); g.userData.flash = flash;
      g.userData.muzzle = new THREE.Object3D(); g.userData.muzzle.position.set(0, 0.03, -0.14); g.add(g.userData.muzzle); g.userData.model = wrap;
      return g; }
    const g = new THREE.Group(); const m = new THREE.MeshLambertMaterial({ color: 0x1a1a1a }); const m2 = new THREE.MeshLambertMaterial({ color: 0x3a3a3a });
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.18, 0.1), m); grip.position.set(0, -0.04, 0.04);
    const slide = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.42), m2); slide.position.set(0, 0.1, -0.14);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.12, 8), m); barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 0.1, -0.4);
    g.add(grip, slide, barrel);
    const flashTex = canvasTex(64, 64, (ctx, w, h) => { const gr = ctx.createRadialGradient(32, 32, 2, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,220,1)'); gr.addColorStop(0.3, 'rgba(255,200,80,0.9)'); gr.addColorStop(1, 'rgba(255,120,0,0)'); ctx.fillStyle = gr; ctx.fillRect(0, 0, w, h); });
    const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: flashTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    flash.position.set(0, 0.1, -0.5); flash.scale.set(0.6, 0.6, 1); flash.visible = false; g.add(flash); g.userData.flash = flash;
    g.userData.muzzle = new THREE.Object3D(); g.userData.muzzle.position.set(0, 0.1, -0.48); g.add(g.userData.muzzle);
    return g;
  }
  function animateWalk(h, t, speed) {
    const u = h.userData;
    if (u.mixer) { if (u.dead) return; if (u.actT > 0) { u.actT -= X.ANIM_DT; u.mixer.update(X.ANIM_DT); syncHand(h); if (u.actT <= 0) u.curAnim = null; return;
        } const run = speed > 4.6; const key = speed <= 0.05 ? (u.aiming ? 'aim' : 'idle') : (u.aiming ? (run ? 'aimRun' : 'aimRun') : (run ? 'run' : 'walk'));
      playAnim(h, key);
      if (u.curAction) u.curAction.timeScale = speed <= 0.05 ? 1 : clamp(speed / (run ? 6.5 : 3.2), 0.6, 1.6);
      if (!u.lod) { u.acc = (u.acc || 0) + X.ANIM_DT;
        if (h !== X.player.mesh && h.position.distanceToSquared(camera.position) > 900 && ((u.fr = (u.fr || 0) + 1) & 1)) return; u.mixer.update(u.acc);
        u.acc = 0; if (u.hand.children.length) syncHand(h); } return; }
    if (speed <= 0.01) { // Stand: leichtes Atmen, Arme hängen
      const b = Math.sin(t * 1.6) * 0.02; u.legL.rotation.x = 0; u.legR.rotation.x = 0;
      if (!u.aiming) { u.armL.rotation.x = b; u.armR.rotation.x = -b; u.armL.rotation.z = 0.08; u.armR.rotation.z = -0.08; }
      return;
    }
    const s = Math.min(speed / 4, 1.3), a = Math.sin(t * 9) * 0.7 * s;
    u.legL.rotation.x = a; u.legR.rotation.x = -a;
    if (!u.aiming) { u.armL.rotation.x = -a * 0.8; u.armR.rotation.x = a * 0.8; u.armL.rotation.z = 0.08; u.armR.rotation.z = -0.08; }
  }
  return { CHAR, playAnim, syncHand, poseBikeRider, makeHuman, makeGun, animateWalk };
}
