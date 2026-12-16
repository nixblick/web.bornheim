// Partikel-Pool (#273, aus game.js ausgelagert, Verhalten unverändert): Rauch, Spray, Funken und Explosionen als ein
// instanziertes Quad = ein Draw-Call, dazu die Kurzformen puff, smoke und burst. game.js behält dünne Hüllen.
/** @param {any} X Objekte aus game.js */
export function initPartikel(X) {
  const { THREE, WEAK_GPU, scene, world, rnd, TH, canvasTex } = X;
  const FX = (() => {
    const N = WEAK_GPU ? 150 : 600;
    const tex = canvasTex(64, 64, (ctx, w, h) => { const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(0.45, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h); });
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping; tex.anisotropy = 1;
    const quad = new THREE.PlaneGeometry(1, 1); const geo = new THREE.InstancedBufferGeometry(); geo.index = quad.index;
    geo.setAttribute('position', quad.attributes.position); geo.setAttribute('uv', quad.attributes.uv);
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
    const aPos = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3), aCol = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4), aPar = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3); // iCol: rgb + additiv, iPar: Größe, Deckkraft, Drehung
    for (const a of [aPos, aCol, aPar]) a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('iPos', aPos); geo.setAttribute('iCol', aCol);
    geo.setAttribute('iPar', aPar); geo.instanceCount = 0;
    const mat = new THREE.ShaderMaterial({ uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { map: { value: null } }]), fog: true, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation,
      vertexShader: `attribute vec3 iPos; attribute vec4 iCol; attribute vec3 iPar; varying vec2 vUv; varying vec4 vCol; varying float vA;
      #include <fog_pars_vertex>
      void main() { vUv = uv; vCol = iCol; vA = iPar.y; float c = cos(iPar.z), s = sin(iPar.z); vec2 q = vec2(position.x * c - position.y * s, position.x * s + position.y * c) * iPar.x;
        vec4 mvPosition = modelViewMatrix * vec4(iPos, 1.0); mvPosition.xy += q; gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
      }`,
      fragmentShader: `uniform sampler2D map; varying vec2 vUv; varying vec4 vCol; varying float vA;
      #include <fog_pars_fragment>
      void main() { float a = texture2D(map, vUv).a * vA; if (a < 0.004) discard; vec3 rgb = vCol.rgb;
      #ifdef USE_FOG
        float ff = smoothstep(fogNear, fogFar, vFogDepth); rgb = mix(rgb, fogColor * (1.0 - vCol.a), ff);
      #endif
        gl_FragColor = vec4(rgb, 1.0);
      #include <colorspace_fragment>
        gl_FragColor = vec4(gl_FragColor.rgb * a, a * (1.0 - vCol.a)); }` });
    mat.uniforms.map.value = tex;
    const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 10; mesh.visible = false; mesh.userData.fxPool = true;
    mesh.userData.noChunk = true; scene.add(mesh);
    const F = () => new Float32Array(N);
    const px = F(), py = F(), pz = F(), vx = F(), vy = F(), vz = F(), tt = F(), lf = F(), sz = F(), gr = F(), op = F(), rt = F(), cr = F(), cg = F(), cb = F();
    const kind = new Uint8Array(N), addv = new Uint8Array(N); let n = 0; const C = new THREE.Color();
    const ALL = [px, py, pz, vx, vy, vz, tt, lf, sz, gr, op, rt, cr, cg, cb, kind, addv];
    // kind 0 = Puff (treibt, wächst, blendet ein und aus), 1 = Motorrauch (steigt, wächst, verblasst), 2 = Funke (fällt, prallt am Boden)
    function spawn(k, x, y, z, ux, uy, uz, size, life, grow, maxOp, color, additive) {
      let i; if (n < N) i = n++; else { let bi = 0, bk = -1; for (let j = 0; j < N; j++) { const f = tt[j] / lf[j]; if (f > bk) { bk = f; bi = j; } } i = bi; }
      C.setHex(color);
      if (!additive && k !== 2) C.multiplyScalar((0.22 + 0.78 * (world.day ?? 1)) * (0.75 + Math.random() * 0.35)); // Rauch ist nicht selbstleuchtend
      px[i] = x; py[i] = y; pz[i] = z; vx[i] = ux; vy[i] = uy; vz[i] = uz; tt[i] = 0; lf[i] = Math.max(0.05, life); sz[i] = size; gr[i] = grow; op[i] = maxOp;
      rt[i] = Math.random() * 6.28; cr[i] = C.r; cg[i] = C.g; cb[i] = C.b; kind[i] = k; addv[i] = additive ? 1 : 0; return i;
    }
    function update(dt) {
      const damp = Math.pow(0.55, dt);
      for (let i = 0; i < n; i++) {
        tt[i] += dt; if (tt[i] >= lf[i]) { n--; if (i !== n) for (const a of ALL) a[i] = a[n]; i--; continue; }
        const k = kind[i];
        if (k === 0) { vx[i] *= damp; vy[i] = vy[i] * damp + 0.25 * dt; vz[i] *= damp; const q = tt[i] / lf[i]; sz[i] += gr[i] * dt * (1 - q * 0.6); }
        else if (k === 2) vy[i] -= 9 * dt; else sz[i] += gr[i] * dt;
        px[i] += vx[i] * dt; py[i] += vy[i] * dt; pz[i] += vz[i] * dt;
        if (k !== 0) { const gy = TH(px[i], pz[i]); if (py[i] < gy) { py[i] = gy; vx[i] *= 0.3; vy[i] *= 0.3; vz[i] *= 0.3; } }
      }
      const P = aPos.array, Q = aCol.array, R = aPar.array;
      for (let i = 0; i < n; i++) { const q = tt[i] / lf[i], k = kind[i];
        const a = k === 0 ? op[i] * Math.min(1, tt[i] * 4) * (1 - q) * (1 - q * 0.3) : k === 1 ? Math.min(0.5, (lf[i] - tt[i]) * 0.35) : (q < 0.75 ? 1 : (1 - q) * 4);
        P[i * 3] = px[i]; P[i * 3 + 1] = py[i]; P[i * 3 + 2] = pz[i]; Q[i * 4] = cr[i]; Q[i * 4 + 1] = cg[i]; Q[i * 4 + 2] = cb[i]; Q[i * 4 + 3] = addv[i];
        R[i * 3] = sz[i]; R[i * 3 + 1] = a; R[i * 3 + 2] = rt[i]; }
      geo.instanceCount = n; mesh.visible = n > 0;
      if (n) { for (const [a, w] of [[aPos, 3], [aCol, 4], [aPar, 3]]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * w); a.needsUpdate = true; } }
    }
    return { spawn, update, mesh, get count() { return n; }, max: N };
  })();
  function puff(pos, color, size, life, vel, grow, maxOp, additive) { return FX.spawn(0, pos.x, pos.y, pos.z, vel.x, vel.y, vel.z, size, life, grow, maxOp, color, additive);
    }
  function smoke(pos, color) { FX.spawn(1, pos.x, pos.y, pos.z, rnd(-0.4, 0.4), rnd(1.2, 2.2), rnd(-0.4, 0.4), 0.4, rnd(0.8, 1.6), 0.6, 0.5, color, false); }
  function burst(pos, color, n, spread) { for (let i = 0; i < n; i++) FX.spawn(2, pos.x, pos.y, pos.z, rnd(-1, 1) * spread, rnd(0.5, 2) * spread, rnd(-1, 1) * spread, 0.3, rnd(0.4, 1.2), 0, 1, color, false);
    }
  return { FX, puff, smoke, burst };
}
