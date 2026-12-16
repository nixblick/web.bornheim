// Schatten in Stufen (#314, André 14.12.2026: „sichtbar bis ans Straßenende“) und weiche Ränder (#152, Punkt 2).
// Zwei Stufen statt Cascaded-Shadow-Maps-Zusatz (liegt nicht in vendor/three): die nahe Karte bleibt die Sonne aus game.js,
// dazu kommt ab „Hoch“ ein zweites Richtungslicht ohne eigene Helligkeit (Farbe schwarz), das nur eine grobe Karte für die Ferne
// zeichnet, vor die Kamera geschoben und nur alle paar Bilder neu. Im Shader nimmt die Sonne innerhalb ihrer Karte deren Schatten,
// am Rand weich überblendet in die ferne Karte, dahinter nur die ferne: kein harter Sprung zwischen den Stufen.
// „Mittel“ und „Niedrig“ haben nur ein schattenwerfendes Richtungslicht; dann ist der Shader Zeichen für Zeichen der alte.
/** @param {{ THREE: any, scene: any, sun: any }} X */
export function initSchatten(X) {
  const { THREE, scene, sun } = X;
  const C = THREE.ShaderChunk;
  const ALT = 'directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;';
  // Zwei Karten nur, wenn die ferne Stufe in der Szene hängt (sonst NUM_DIR_LIGHT_SHADOWS == 1, alter Weg)
  const NEU = `#if ( NUM_DIR_LIGHT_SHADOWS > 1 ) && ( UNROLLED_LOOP_INDEX == 0 )
		if ( directLight.visible && receiveShadow ) {
			vec3 bhN = vDirectionalShadowCoord[ 0 ].xyz / vDirectionalShadowCoord[ 0 ].w;
			vec2 bhE = min( bhN.xy, 1.0 - bhN.xy );
			float bhW = smoothstep( 0.0, 0.14, min( bhE.x, bhE.y ) );
			float bhNah = bhW > 0.0 ? getShadow( directionalShadowMap[ 0 ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ 0 ] ) : 1.0;
			float bhFern = bhW < 1.0 ? getShadow( directionalShadowMap[ 1 ], directionalLightShadows[ 1 ].shadowMapSize, directionalLightShadows[ 1 ].shadowIntensity, directionalLightShadows[ 1 ].shadowBias, directionalLightShadows[ 1 ].shadowRadius, vDirectionalShadowCoord[ 1 ] ) : 1.0;
			directLight.color *= mix( bhFern, bhNah, bhW );
		}
		#elif ( NUM_DIR_LIGHT_SHADOWS > 1 ) && ( UNROLLED_LOOP_INDEX == 1 )
		#else
		${ALT}
		#endif`;
  // Index 1 (schwarz) überspringt auch RE_Direct: sonst rechnete jedes Fragment eine BRDF für nichts
  const RE = '\n\t\t#endif\n\t\tRE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
  const RE_NEU = '\n\t\t#endif\n\t\t#if !( ( NUM_DIR_LIGHT_SHADOWS > 1 ) && ( UNROLLED_LOOP_INDEX == 1 ) )\n\t\tRE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );\n\t\t#endif';
  if (C.lights_fragment_begin.split(ALT + RE).length === 2) C.lights_fragment_begin = C.lights_fragment_begin.replace(ALT + RE, NEU + RE_NEU);
  else console.warn('Schattenstufen: three.js-Shader unerwartet, ferne Stufe bleibt aus');
  const ok = C.lights_fragment_begin.includes('bhFern');

  // Ferne Stufe: schwarz (trägt kein Licht bei), wirft nur Schatten. Nach der Sonne in die Szene, damit sie Index 1 bekommt.
  const fern = new THREE.DirectionalLight(0x000000, 0); fern.name = 'SchattenFern';
  fern.castShadow = true; fern.shadow.autoUpdate = false;
  fern.shadow.bias = -0.00015; fern.shadow.normalBias = 0.45; // Tiefe ≈ 1,1 km: Bias ≈ 0,17 m wie nah; normalBias etwa ein Texel (≈ 0,47 m)
  const fc = fern.shadow.camera; fc.near = 1; fc.far = 1200;
  let an = false, e = 240, n = 0, zuletzt = -99; let jedesBild = false; const snap = { x: NaN, z: NaN }; // jedesBild: Messung des ungünstigsten Falls (Probe)
  function setStufe(q, weak) {
    const ultra = q === 'ultra', will = ok && !weak && (q === 'hoch' || ultra);
    // Weiche Ränder (#152): PCF-Radius je Stufe, gleiche 17 Abgriffe, also ohne Mehrkosten; Kartengröße bleibt 1024/2048/4096
    sun.shadow.radius = ultra ? 2.5 : q === 'hoch' ? 1.6 : 1;
    if (will) { e = ultra ? 300 : 240; const m = ultra ? 2048 : 1024; if (fern.shadow.mapSize.x !== m) { fern.shadow.mapSize.set(m, m); if (fern.shadow.map) { fern.shadow.map.dispose(); fern.shadow.map = null; } }
      fc.left = -e; fc.right = e; fc.top = e; fc.bottom = -e; fc.far = e * 3.5 + 400; fc.updateProjectionMatrix(); fern.shadow.radius = 1; }
    if (will && !an) { scene.add(fern, fern.target); an = true; snap.x = NaN; }
    else if (!will && an) { scene.remove(fern, fern.target); if (fern.shadow.map) { fern.shadow.map.dispose(); fern.shadow.map = null; } an = false; }
    return an;
  }
  // camera: Blickrichtung; px/py/pz: Spieler; sunDir: world.sunDir (aus updateSky)
  const _d = new THREE.Vector3();
  function update(camera, px, py, pz, sunDir) {
    if (!an || !sunDir) return;
    camera.getWorldDirection(_d); const l = Math.hypot(_d.x, _d.z) || 1;
    const k = e * 0.6, g = 16; // Mitte 60 % der Kartenbreite vor die Figur, auf 16 m gerastert (kein Flimmern beim Gehen)
    const cx = Math.round((px + _d.x / l * k) / g) * g, cz = Math.round((pz + _d.z / l * k) / g) * g;
    const moved = cx !== snap.x || cz !== snap.z; snap.x = cx; snap.z = cz; n++;
    // Abstand entlang der Lichtrichtung: deckt auch bei tiefer Sonne alles bis 1,4·e vor der Mitte ab (Tiefe der Karte = e·3,5 + 400)
    const sl = Math.hypot(sunDir.x, sunDir.y, sunDir.z) || 1, D = (e * 1.5 + 200) / sl;
    fern.position.set(cx + sunDir.x * D, py + sunDir.y * D, cz + sunDir.z * D); fern.target.position.set(cx, py, cz);
    fern.target.updateMatrixWorld(); fern.updateMatrixWorld();
    // Sonne wandert langsam: jedes 8. Bild reicht; bei Bewegung (Drehen verschiebt die Mitte schnell) höchstens jedes 3. Bild
    if (jedesBild || (moved && n - zuletzt >= 3) || n - zuletzt >= 8) { fern.shadow.needsUpdate = true; zuletzt = n; }
  }
  return { setStufe, update, get an() { return an; }, get ok() { return ok; }, set jedesBild(v) { jedesBild = !!v; }, fern };
}
