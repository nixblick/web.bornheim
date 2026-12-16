// Licht aus dem Himmel (#152, Punkte 1 und 4). Bisher spiegelten Autolack und Fenster ab „Mittel“ einen Innenraum
// (RoomEnvironment), und das Halbkugellicht mischte feste Farben. Jetzt:
// - Halbkugellicht: Oberseite zieht zu einem Teil zur aktuellen Himmelsfarbe, Unterseite zum Boden unter dem Dunst. Kostet nichts.
// - Lichtsonde ab „Hoch“: eine kleine Kugel mit Himmelsverlauf (oben Himmel, Horizont Dunst, unten Asphalt) und Sonnenschein
//   wird als PMREM gebacken, aber nur, wenn sich die Farben merklich geändert haben, und höchstens alle 8 s. „Mittel“ behält den
//   Innenraum, „Niedrig“ hat weiter gar keine Umgebung.
/** @param {{ THREE: any, renderer: any, scene: any, hemi: any, raum: () => any }} X */
export function initLichtsonde(X) {
  const { THREE, renderer, scene, hemi } = X;
  const U = { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, bod: { value: new THREE.Color() }, sonne: { value: new THREE.Color() }, sdir: { value: new THREE.Vector3(0, 1, 0) } };
  const mat = new THREE.ShaderMaterial({ name: 'Lichtsonde', side: THREE.BackSide, depthWrite: false, uniforms: U,
    vertexShader: 'varying vec3 vD; void main() { vD = normalize( position ); gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: `uniform vec3 top; uniform vec3 hor; uniform vec3 bod; uniform vec3 sonne; uniform vec3 sdir; varying vec3 vD;
      void main() { float y = vD.y; vec3 c = y > 0.0 ? mix( hor, top, pow( y, 0.6 ) ) : mix( hor, bod, smoothstep( 0.0, 0.25, -y ) );
        float m = max( dot( vD, sdir ), 0.0 ); c += sonne * ( pow( m, 64.0 ) * 6.0 + pow( m, 6.0 ) * 0.35 ); gl_FragColor = vec4( c, 1.0 ); }` });
  const kugel = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), mat), szene = new THREE.Scene(); szene.add(kugel);
  let pm = null, rt = null, an = false, zuletzt = -1e9; const alt = { top: new THREE.Color(), hor: new THREE.Color(), sonne: new THREE.Color() };
  const _t = new THREE.Color();
  const abstand = (a, b) => Math.abs(a.r - b.r) + Math.abs(a.g - b.g) + Math.abs(a.b - b.b);
  function backen() {
    if (!pm) pm = new THREE.PMREMGenerator(renderer);
    const neu = pm.fromScene(szene, 0, 0.1, 100); scene.environment = neu.texture; if (rt) rt.dispose(); rt = neu;
    alt.top.copy(U.top.value); alt.hor.copy(U.hor.value); alt.sonne.copy(U.sonne.value); zuletzt = performance.now();
  }
  function setStufe(q, lowGfx) {
    const will = !lowGfx && (q === 'hoch' || q === 'ultra');
    if (will === an) return an; an = will;
    if (an) { zuletzt = -1e9; } else { if (rt) { rt.dispose(); rt = null; } if (pm) { pm.dispose(); pm = null; } if (!lowGfx) scene.environment = X.raum(); }
    return an;
  }
  // sky/fog: Himmels- und Dunstfarbe aus applyTime; day 0..1; sun: Richtungslicht (Farbe, Stärke); sunDir: world.sunDir
  function update(sky, fog, day, sun, sunDir) {
    // Halbkugellicht (Punkt 4): ein Drittel Himmelsfarbe oben, unten Dunst über dunklem Asphalt
    hemi.color.lerp(_t.copy(sky).multiplyScalar(1.6), 0.35);
    hemi.groundColor.lerp(_t.copy(fog).multiplyScalar(0.55), 0.25);
    if (!an) return;
    U.top.value.copy(sky); U.hor.value.copy(fog); U.bod.value.copy(fog).multiplyScalar(0.35);
    const hoch = sunDir ? sunDir.y / (Math.hypot(sunDir.x, sunDir.y, sunDir.z) || 1) : 0;
    U.sonne.value.copy(sun.color).multiplyScalar(day > 0.1 && hoch > 0 ? Math.min(1, sun.intensity / 2) : 0);
    if (sunDir) U.sdir.value.copy(sunDir).normalize();
    const t = performance.now();
    if (t - zuletzt < 8000 && zuletzt > 0) return;
    if (zuletzt < 0 || abstand(alt.top, U.top.value) + abstand(alt.hor, U.hor.value) + abstand(alt.sonne, U.sonne.value) > 0.06) backen();
  }
  return { setStufe, update, get an() { return an; }, backen };
}
