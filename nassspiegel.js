// Nasse Straßen spiegeln (#312, André 14.12.2026): Spiegelung aus dem Bild selbst (Screen-Space Reflections), nur auf nassem,
// fast waagrechtem Boden, in halber Auflösung, nur ab „Hoch“ und nur, wenn der AO-Durchgang ohnehin Tiefe und Normalen zeichnet
// (GTAOPass): so kostet die Spiegelung keinen zusätzlichen Szenen-Durchgang, nur einen Strahlengang je halbem Pixel.
// Trocken ist der Durchgang aus (enabled = false) und kostet nichts. Was nicht im Bild ist (Himmel, hinter der Kamera),
// spiegelt weiter die Umgebung aus dem Material.

const VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }';
const FS_STRAHL = `uniform sampler2D tDepth; uniform sampler2D tNormal; uniform sampler2D tColor; uniform mat4 proj; uniform mat4 invProj; uniform vec3 upV; varying vec2 vUv;
float tiefe( vec2 uv ) { return texture2D( tDepth, uv ).x; }
vec3 sicht( vec2 uv, float d ) { vec4 v = invProj * vec4( uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0 ); return v.xyz / v.w; }
vec2 bild( vec3 q ) { vec4 c = proj * vec4( q, 1.0 ); return c.xy / c.w * 0.5 + 0.5; }
void main() {
  gl_FragColor = vec4( 0.0 );
  float d = tiefe( vUv ); if ( d >= 0.9999 ) return;
  vec3 P = sicht( vUv, d ); float weit = - P.z; if ( weit > 140.0 ) return;
  vec3 N = normalize( texture2D( tNormal, vUv ).xyz * 2.0 - 1.0 ); float oben = dot( N, upV ); if ( oben < 0.85 ) return;
  vec3 V = normalize( P ), R = normalize( reflect( V, N ) );
  float schritt = 0.35 + weit * 0.015; vec3 Q = P + N * 0.05; vec2 treffer = vec2( -1.0 );
  for ( int i = 0; i < 24; i ++ ) {
    Q += R * schritt; schritt *= 1.13;
    vec2 uv = bild( Q ); if ( uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0 || Q.z > -0.1 ) break;
    float diff = sicht( uv, tiefe( uv ) ).z - Q.z;
    if ( diff > 0.0 && diff < schritt * 2.5 + 0.4 ) {
      vec3 a = Q - R * schritt, b = Q;
      for ( int j = 0; j < 4; j ++ ) { vec3 m = ( a + b ) * 0.5; vec2 um = bild( m ); if ( sicht( um, tiefe( um ) ).z - m.z > 0.0 ) b = m; else a = m; }
      treffer = bild( b ); break;
    }
  }
  if ( treffer.x < 0.0 ) return;
  vec2 rand = min( treffer, 1.0 - treffer ); float w = smoothstep( 0.0, 0.08, min( rand.x, rand.y ) );
  w *= ( 1.0 - smoothstep( 80.0, 140.0, weit ) ) * smoothstep( 0.85, 0.95, oben );
  float f = 0.04 + 0.96 * pow( 1.0 - max( dot( - V, N ), 0.0 ), 5.0 ); // Schlick, Wasserfilm
  gl_FragColor = vec4( min( texture2D( tColor, treffer ).rgb, vec3( 16.0 ) ), clamp( w * f, 0.0, 1.0 ) );
}`;
const FS_MISCH = 'uniform sampler2D tSpiegel; uniform float uNass; varying vec2 vUv; void main() { vec4 s = texture2D( tSpiegel, vUv ); gl_FragColor = vec4( s.rgb, s.a * uNass ); }';

// Pass und FullScreenQuad reicht game.js herein (wie ShaderPass an look.js), Module importieren three nicht selbst
/** @param {{ THREE: any, camera: any, Pass: any, FullScreenQuad: any }} X */
export function initNassSpiegel(X) {
  const { THREE, camera, Pass, FullScreenQuad } = X;
  const halb = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
  const mS = new THREE.ShaderMaterial({ name: 'NassStrahl', vertexShader: VS, fragmentShader: FS_STRAHL, depthTest: false, depthWrite: false,
    uniforms: { tDepth: { value: null }, tNormal: { value: null }, tColor: { value: null }, proj: { value: new THREE.Matrix4() }, invProj: { value: new THREE.Matrix4() }, upV: { value: new THREE.Vector3() } } });
  const mM = new THREE.ShaderMaterial({ name: 'NassMisch', vertexShader: VS, fragmentShader: FS_MISCH, transparent: true, blending: THREE.NormalBlending, depthTest: false, depthWrite: false,
    uniforms: { tSpiegel: { value: halb.texture }, uNass: { value: 0 } } });
  const q1 = new FullScreenQuad(mS), q2 = new FullScreenQuad(mM);
  let ao = null; const _m = new THREE.Matrix3();
  class NassPass extends Pass {
    constructor() { super(); this.needsSwap = false; this.enabled = false; }
    setSize(w, h) { halb.setSize(Math.max(1, w >> 1), Math.max(1, h >> 1)); }
    render(r, _w, rb) {
      if (!ao || !ao.depthTexture || !ao.normalTexture) return;
      const u = mS.uniforms; u.tDepth.value = ao.depthTexture; u.tNormal.value = ao.normalTexture; u.tColor.value = rb.texture;
      u.proj.value.copy(camera.projectionMatrix); u.invProj.value.copy(camera.projectionMatrixInverse);
      u.upV.value.set(0, 1, 0).applyMatrix3(_m.setFromMatrix4(camera.matrixWorldInverse)).normalize();
      const ac = r.autoClear; r.setRenderTarget(halb); q1.render(r); r.autoClear = false; r.setRenderTarget(rb); q2.render(r); r.autoClear = ac; // ohne autoClear: sonst löschte das Mischen das Bild (Lauf 49794054710)
    }
    dispose() { /* Materialien und Ziel gehören dem Modul, sie überleben den Neubau des Composers */ }
  }
  const pass = new NassPass();
  // Nach dem AO-Durchgang einhängen; ohne AO (Intel-iGPU, AO aus) bleibt die Spiegelung aus
  function attach(composer, aoPass) { ao = aoPass || null; if (!ao) return false; composer.addPass(pass); const s = composer.renderTarget1; if (s) pass.setSize(s.width, s.height); return true; }
  function update(nass) { const w = Math.max(0, Math.min(1, nass || 0)); mM.uniforms.uNass.value = Math.min(1, w * 0.85); pass.enabled = !!ao && w > 0.05; }
  return { attach, update, pass, get an() { return pass.enabled; } };
}
