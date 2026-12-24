import * as THREE from 'three';
import { makeWorkshopKey } from './workshopkey.js';
import { playBigThud, playMagicCharge, playForgeRumble, playForgeSpin, playForgeBurst } from './sound.js';

// The castle garden's crafting table at work: once all five parts are in their slots everything shakes, the parts
// rise, whirl together into a ball of energy, and the Workshop Key bursts out and settles into its engraving.
// Every pose follows from the time `t`, so a live swap can carry on in the middle.
const SHAKE = 0.5, LIFT = 2.0, SPIN = 3.7, MERGED = 6.2, BURST = 7.1, DROP = 8.7, LAND = 9.8, END = 10.8;
const RING = 0.98, ORB_H = 1.0, KEY_SCALE = 4.7, COUNT = 150;
const { smoothstep, clamp, lerp } = THREE.MathUtils;
const TAU = Math.PI * 2;

function dotTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 1, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.75)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

// A wobbling ball of energy: hard-edged cartoon bands of light swirling over it, with a dark blue rim.
function makeOrb(dot) {
  const orb = new THREE.Group();
  const wobble = `
    uniform float time; uniform float grow; varying vec3 vP; varying vec3 vN; varying vec3 vV;
    void main() {
      vP = position;
      float w = sin(position.x * 5.0 + time * 7.0) + sin(position.y * 6.0 - time * 9.0) + sin(position.z * 5.5 + time * 8.0);
      vec4 mv = modelViewMatrix * vec4(position * (1.0 + w * 0.035 + grow), 1.0);
      vN = normalMatrix * normal; vV = -mv.xyz;
      gl_Position = projectionMatrix * mv;
    }`;
  const uniforms = { time: { value: 0 }, grow: { value: 0 } };
  const ball = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 28), new THREE.ShaderMaterial({
    uniforms, vertexShader: wobble, fragmentShader: `
    uniform float time; varying vec3 vP; varying vec3 vN; varying vec3 vV;
    void main() {
      float a = time * 2.5 + vP.y * 3.5, c = cos(a), s = sin(a);
      vec3 p = vec3(vP.x * c - vP.z * s, vP.y, vP.x * s + vP.z * c);
      float n = sin(p.x * 5.0 + sin(p.y * 7.0 + time * 4.0) * 1.4) + sin(p.z * 6.0 - time * 5.0 + sin(p.x * 4.0) * 1.5);
      vec3 col = mix(vec3(0.10, 0.36, 1.0), vec3(0.22, 0.78, 1.0), step(-0.5, n));
      col = mix(col, vec3(1.0, 0.82, 0.30), step(0.45, n));
      col = mix(col, vec3(1.0, 0.98, 0.88), step(1.05, n));
      float f = dot(normalize(vN), normalize(vV));
      col = mix(col, vec3(1.0, 0.99, 0.93), smoothstep(0.72, 0.98, f) * 0.75);
      gl_FragColor = vec4(col, 1.0);
      #include <colorspace_fragment>
    }` }));
  const rim = new THREE.Mesh(ball.geometry, new THREE.ShaderMaterial({
    uniforms: { time: uniforms.time, grow: { value: 0.07 } }, vertexShader: wobble, side: THREE.BackSide,
    fragmentShader: 'void main() { gl_FragColor = vec4(0.04, 0.07, 0.22, 1.0); }' }));
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: 0x8fd0ff, transparent: true, opacity: 0.6, depthWrite: false }));
  halo.scale.setScalar(4.2); halo.renderOrder = -1;
  orb.add(halo, rim, ball);
  orb.userData.time = uniforms.time;
  return orb;
}

export function createKeyForge(castleGarden, gnomePad, saved) {
  const { root, top, meshes } = castleGarden.table;
  // 'idle' (parts still missing), 'forging', 'key' (lying on the table) or 'taken'
  let state = 'idle', t = 0, stage = null;
  const tmp = new THREE.Vector3(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);

  // Built the first time it's needed.
  const build = () => {
    if (stage) return stage;
    const group = new THREE.Group(); group.userData.noMap = true; root.add(group);
    const dot = dotTexture(), orb = makeOrb(dot), key = makeWorkshopKey(true);
    key.scale.setScalar(KEY_SCALE); key.rotation.order = 'YXZ';
    const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: 0xfff6d8, transparent: true, depthWrite: false }));
    const geo = new THREE.BufferGeometry(), colors = new Float32Array(COUNT * 3), col = new THREE.Color();
    const tints = [0xffc53d, 0xff5a5a, 0x58b9ff, 0xffffff, 0x8be0ff];
    for (let i = 0; i < COUNT; i++) col.set(tints[i % tints.length]).toArray(colors, i * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(COUNT * 3), 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const sparks = new THREE.Points(geo, new THREE.PointsMaterial({ map: dot, size: 0.07, vertexColors: true, transparent: true, depthWrite: false }));
    sparks.frustumCulled = false;
    group.add(orb, key, flash, sparks);
    // The five parts, each with the pose it rests in. The controller belongs to gnomepad.js, so a copy stands in for it.
    const pad = gnomePad.mesh.clone(); pad.position.set(0, top + 0.009, RING); pad.rotation.set(0, 0, 0); pad.scale.setScalar(1.6); pad.visible = false;
    root.add(pad);
    const parts = [pad, meshes.paper, meshes.gumdrop, meshes.mallow, meshes.tooth].map((mesh, k) => ({
      mesh, a: k / 5 * TAU, pos: mesh.position.clone(), quat: mesh.quaternion.clone(), scale: mesh.scale.x,
    }));
    stage = { group, orb, key, flash, sparks, parts };
    return stage;
  };
  const restParts = () => { for (const p of stage?.parts ?? []) { p.mesh.position.copy(p.pos); p.mesh.quaternion.copy(p.quat); p.mesh.scale.setScalar(p.scale); } };
  // The parts are used up, and the key lies in its engraving (until it's taken).
  const hideParts = () => {
    for (const m of Object.values(meshes)) m.visible = false;
    if (stage) stage.parts[0].mesh.visible = false;
    if (gnomePad.placed) gnomePad.mesh.visible = false;
  };
  const layKey = (key) => { key.position.set(0, top + 0.035, 0); key.rotation.set(-Math.PI / 2, 0.18, 0); key.scale.setScalar(KEY_SCALE); };

  const pose = () => {
    const { orb, key, flash, sparks, parts } = build(), cy = top + ORB_H;
    const shaking = smoothstep(t, SHAKE, LIFT), u = clamp((t - SPIN) / (MERGED - SPIN), 0, 1);
    const turn = TAU * 3.4 * u ** 2.2, r = RING * (1 - smoothstep(u, 0.05, 1));
    gnomePad.mesh.visible = false;
    parts.forEach((p, k) => {
      const m = p.mesh, lift = smoothstep(t, LIFT + k * 0.16, LIFT + 1 + k * 0.16), j = 0.012 * shaking * (1 - lift);
      m.visible = u < 1;
      const a = p.a + turn, hover = lift * 0.72 + Math.sin(t * 3 + k * 1.7) * 0.04 * lift;
      m.position.set(Math.sin(a) * r, lerp(p.pos.y + hover, cy, smoothstep(u, 0.1, 0.9)), Math.cos(a) * r);
      m.position.x += Math.sin(t * 71 + k * 2) * j; m.position.z += Math.cos(t * 83 + k * 3) * j; m.position.y += Math.abs(Math.sin(t * 47 + k)) * j * 1.6;
      q.setFromAxisAngle(UP, turn + lift * Math.sin(t * 1.3 + k) * 0.5);
      q2.setFromAxisAngle(tmp.set(Math.sin(k * 2.3), 0.3, Math.cos(k * 2.3)).normalize(), lift * Math.sin(t * 2 + k) * 0.25 + u * u * 9);
      m.quaternion.copy(q).multiply(q2).multiply(p.quat);
      m.scale.setScalar(p.scale * (1 - 0.85 * u ** 3));
    });
    // The ball swells as the parts go in, trembles, then bursts.
    const size = 0.04 + 0.24 * smoothstep(u, 0.35, 1) + 0.12 * smoothstep(t, MERGED + 0.3, BURST);
    const tremble = 1 + Math.sin(t * 38) * 0.05 * smoothstep(t, MERGED, BURST);
    orb.visible = u > 0.3 && t < BURST;
    orb.position.set(0, cy, 0); orb.scale.setScalar(size * tremble); orb.userData.time.value = t;
    const fl = t - BURST;
    flash.visible = fl > -0.06 && fl < 0.7;
    flash.position.set(0, cy, 0); flash.scale.setScalar(1.2 + Math.max(0, fl) * 7);
    flash.material.opacity = clamp(1 - fl / 0.7, 0, 1);
    // Sparks spiral up off the table into the ball, then fly out of it.
    const p = sparks.geometry.attributes.position, sucked = smoothstep(t, LIFT, SPIN + 1);
    sparks.visible = t > LIFT && fl < 1.4;
    for (let i = 0; i < COUNT; i++) {
      const h1 = (i * 0.61803) % 1, h2 = (i * 0.41421 + 0.13) % 1, h3 = (i * 0.73205 + 0.37) % 1;
      if (fl < 0) {
        if (h3 > sucked) { p.setXYZ(i, 0, -5, 0); continue; } // not flying yet
        const f = (t * (0.45 + h2 * 0.5) + h1) % 1, a = h1 * TAU + f * 5 + t * 1.5, d = (1 - f) ** 1.3 * (0.7 + h2 * 0.6);
        p.setXYZ(i, Math.sin(a) * d, lerp(top + 0.03, cy, f ** 0.8) + Math.sin(f * 9 + i) * 0.04, Math.cos(a) * d);
      } else {
        const a = h1 * TAU, up = h2 * 2 - 1, flat = Math.sqrt(1 - up * up), d = 0.3 + (1 - Math.exp(-fl * 3)) * (0.7 + h3 * 1.1);
        p.setXYZ(i, Math.sin(a) * flat * d, Math.max(top + 0.02, cy + up * d - fl * fl * 0.9), Math.cos(a) * flat * d);
      }
    }
    p.needsUpdate = true;
    sparks.material.opacity = clamp(1 - fl / 1.4, 0, 1);
    // The key pops out spinning, slows, and sinks flat into its engraving.
    key.visible = fl >= 0;
    if (key.visible) {
      const down = smoothstep(t, DROP, LAND), pop = Math.min(1, fl / 0.35), s = KEY_SCALE * (pop + Math.sin(pop * Math.PI) * 0.3);
      key.scale.setScalar(Math.max(0.01, s));
      key.position.set(0, lerp(cy + Math.sin(fl * 2.5) * 0.04, top + 0.035, down * down), 0);
      key.rotation.set(-Math.PI / 2 * down, 0.18 + TAU * 3 * (1 - clamp(fl / (LAND - 0.3 - BURST), 0, 1)) ** 2, 0);
    }
  };
  const finish = () => {
    state = 'key'; castleGarden.setForged(true);
    const s = build(); restParts(); hideParts(); layKey(s.key);
    s.key.visible = true; s.orb.visible = s.flash.visible = s.sparks.visible = false;
  };
  const api = {
    get active() { return state === 'forging'; },
    get done() { return state === 'key' || state === 'taken'; },
    // How hard the view shakes right now, 0 to 1.
    get shake() {
      if (state !== 'forging') return 0;
      return Math.max(t < BURST ? smoothstep(t, SHAKE, LIFT) * (0.45 + 0.55 * smoothstep(t, MERGED, BURST)) : clamp(1 - (t - BURST) / 0.6, 0, 1), t > LAND ? clamp(1 - (t - LAND) / 0.3, 0, 1) * 0.4 : 0);
    },
    // Ready once every part is in its slot and the player is at the table.
    ready(p) {
      return state === 'idle' && gnomePad.placed && Object.keys(meshes).every((k) => castleGarden.isPlaced(k)) && root.position.distanceTo(p) < 6;
    },
    start() { state = 'forging'; t = 0; castleGarden.setForged(true); pose(); },
    // What the player watches: the table, then the ball above it, then the key coming down.
    lookTarget(out) {
      const up = smoothstep(t, LIFT, SPIN + 0.6) * (1 - 0.75 * smoothstep(t, DROP, LAND));
      return root.localToWorld(out.set(0, top + 0.1 + up * (ORB_H - 0.15), 0));
    },
    center: root.position,
    update(dt) {
      if (state === 'key' || state === 'taken') { hideParts(); return; }
      if (state !== 'forging') return;
      const before = t; t += dt;
      const at = (m) => before < m && t >= m;
      if (at(SHAKE)) playForgeRumble(BURST - SHAKE);
      if (at(LIFT)) playMagicCharge();
      if (at(SPIN)) playForgeSpin(BURST - SPIN);
      if (at(BURST)) playForgeBurst();
      if (at(LAND)) playBigThud(0.3);
      if (t >= END) finish(); else pose();
    },
    lookKey(ray) {
      if (state !== 'key') return false;
      root.localToWorld(tmp.set(0, top + 0.03, 0));
      const along = tmp.clone().sub(ray.origin).dot(ray.direction);
      return along > 0 && along < 3.5 && ray.distanceSqToPoint(tmp) < 0.45 * 0.45;
    },
    take() { if (state !== 'key') return false; state = 'taken'; stage.key.visible = false; return true; },
    restore(s) {
      const k = s?.keyForge, want = ['forging', 'key', 'taken'].includes(k?.state) ? k.state : 'idle';
      restParts();
      if (stage) stage.parts[0].mesh.visible = stage.orb.visible = stage.flash.visible = stage.sparks.visible = stage.key.visible = false;
      castleGarden.setForged(want !== 'idle');
      if (want === 'forging') { state = want; t = Number.isFinite(k.t) ? clamp(k.t, 0, END) : 0; pose(); }
      else if (want === 'key') finish();
      else {
        state = want;
        if (want === 'taken') hideParts();
        else {
          for (const [kind, m] of Object.entries(meshes)) m.visible = castleGarden.isPlaced(kind);
          if (gnomePad.placed) gnomePad.mesh.visible = true;
        }
      }
    },
    save: () => ({ keyForge: { state, t } }),
  };
  if (saved?.keyForge) api.restore(saved);
  return api;
}
