// Abgestellte Räder an den Fahrradständern (25.12.2026). Bisher waren sie reine Kulisse, in ein Netz verschmolzen: E davor
// tat nichts oder nahm das nächste Auto (Probe losfahren: 0 von 12 Ständern). Jetzt je Kachel ein InstancedMesh; wer
// eines nimmt, blendet die Instanz aus und bekommt an derselben Stelle ein echtes Rad.
/** Greifweite in m: bis hierhin zählt ein abgestelltes Rad als „davor“ */
export const GREIF = 2.6;

/** Nächstes noch stehendes Rad in Greifweite: { rad, d } oder null. */
export function naechstesRad(liste, x, z, y, weite = GREIF) {
  let best = null, bd = weite * weite;
  for (const r of liste) { if (!r.active) continue; const dx = r.x - x; if (dx > weite || dx < -weite) continue; const dz = r.z - z, d2 = dx * dx + dz * dz; if (d2 < bd && !(Math.abs(r.y - y) > 2)) { bd = d2; best = r; } } // Höhe: kein Rad unter der Brücke greifen
  return best && { rad: best, d: Math.sqrt(bd) };
}

/** Steht ein Rad bei (x, z) im Kasten eines geparkten Autos? */
export function imAuto(s, x, z) { const dx = x - s.x, dz = z - s.z, fx = Math.sin(s.h), fz = Math.cos(s.h); return Math.abs(dx * fx + dz * fz) < 3 && Math.abs(dx * fz - dz * fx) < 1.7; }

/** Rad oder Auto? Das Nähere (beim Auto bis zur Mitte), bei Gleichstand das Rad (André 26.12.2026). */
export function radZuerst(dRad, dAuto) { return dRad <= dAuto; }

/** @param {any} CTX Objekte aus game.js */
export function initKulissenrad(CTX) {
  const { THREE, TH, cars, makeBike, mergeGeometries, scene, shLambert, shootables, solidAt, staticParked, surfAt } = CTX;
  /** @type {any[]} Einträge { x, y, z, h, active, weg() }; Einträge einer Kachel räumt unbuildTile ab (OWN_LISTS) */
  const liste = [];
  const NULL4 = new THREE.Matrix4().makeScale(0, 0, 0);
  let geo = null;
  // Ein Rad um den Ursprung, vorn = +x: zwei Reifen und ein Rahmen
  function geometrie() {
    if (geo) return geo; const R = 0.34, teile = [];
    for (const a of [0.55, -0.55]) { const g = new THREE.TorusGeometry(R, 0.035, 5, 12); g.translate(a, R, 0); teile.push(g); }
    for (const [w, h, x, y] of [[1.0, 0.03, 0, 0.62], [0.03, 0.6, -0.2, 0.6], [0.03, 0.55, 0.3, 0.62]]) { const g = new THREE.BoxGeometry(w, h, 0.03); g.translate(x, y, 0); teile.push(g); }
    geo = mergeGeometries(teile); geo.userData.shared = true; for (const g of teile) g.dispose(); return geo;
  }
  /** Räder einer Kachel zeichnen; plaetze: [x, y, z, ang] (vorn = (cos ang, -sin ang)) */
  function baue(alle) {
    // Parkautos der Nachbarkachel können schon dort stehen (sie kennen die Möbel dieser Kachel nicht)
    const plaetze = alle.filter(([x, , z]) => !staticParked.some(s => s.active && imAuto(s, x, z)));
    if (!plaetze.length) return;
    const im = new THREE.InstancedMesh(geometrie(), shLambert(0x777777), plaetze.length), o = new THREE.Object3D();
    plaetze.forEach(([x, y, z, ang], i) => { o.position.set(x, y, z); o.rotation.set(0, ang, 0); o.updateMatrix(); im.setMatrixAt(i, o.matrix);
      dazu({ x, y, z, h: ang + Math.PI / 2, weg: () => { im.setMatrixAt(i, NULL4); im.instanceMatrix.needsUpdate = true; } }); });
    im.castShadow = false; im.receiveShadow = true; im.userData.noChunk = true; im.computeBoundingSphere(); scene.add(im);
  }
  /** Ein einzelnes Rad anmelden (Vorzeigeviertel); gibt die Funktion zum Abmelden zurück */
  function dazu(r) { r.active = true; liste.push(r); return () => { const i = liste.indexOf(r); if (i >= 0) liste.splice(i, 1); }; }
  /** Aus der Kulisse wird ein echtes Rad; steht vorn eine Wand, zeigt es in die andere Richtung */
  function nimm(r) {
    r.active = false; r.weg();
    const zu = h => [1, 1.8, 2.6].some(a => solidAt(r.x + Math.sin(h) * a, r.z + Math.cos(h) * a) >= 0), h = zu(r.h) && !zu(r.h + Math.PI) ? r.h + Math.PI : r.h;
    const c = makeBike(); c.position.set(r.x, surfAt(r.x, r.z, TH(r.x, r.z) + 2), r.z); c.userData.heading = h; c.rotation.y = h; c.userData.mode = 'parked';
    scene.add(c); cars.push(c); shootables.push(c); return c;
  }
  return { liste, baue, dazu, nimm, naechstes: (x, z, y) => naechstesRad(liste, x, z, y) };
}
