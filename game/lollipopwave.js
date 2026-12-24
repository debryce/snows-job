import * as THREE from 'three';

// The lollipop staff's shot: candy-coloured mist that rolls out in a wide fan in front of the player, hangs there for a
// moment and thins away. Everything standing in it is hurt again and again until it is gone.
const RANGE = 6.5, GROW = 1.3, LIFE = 3.3, FADE_FROM = 0.55; // metres, seconds, and the share of its life after which it disperses
const PUFFS = 40, SPREAD = 1.05; // how far the fan opens to each side of straight ahead, in radians
const TICKS = [0.3, 1, 1.7, 2.4]; // when (seconds in) it hurts what is in it
const ANGLES = 14, HEIGHTS = [0.95, 0.4], PER_FRAME = 8; // the lines it feels along for things to hurt, a few each frame
const COLORS = [0xb04ce8, 0x55d66c, 0xff78c2, 0xc98bf5].map((c) => new THREE.Color(c));

const material = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false,
  vertexShader: `
    attribute vec3 puff; attribute vec4 look; attribute vec3 tint; // look: size, alpha, seed, turn
    varying vec2 vUv; varying vec4 vColor; varying vec2 vDrift;
    void main() {
      vUv = position.xy * 2.0; vColor = vec4(tint, look.y); vDrift = vec2(look.z, look.w);
      vec4 p = modelViewMatrix * vec4(puff, 1.0);
      float c = cos(look.w), s = sin(look.w);
      p.xy += mat2(c, s, -s, c) * position.xy * look.x;
      vColor.a *= smoothstep(0.7, 2.4, -p.z); // never a fog right in the player's eyes
      gl_Position = projectionMatrix * p;
    }`,
  fragmentShader: `
    varying vec2 vUv; varying vec4 vColor; varying vec2 vDrift;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.55); }
    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
    }
    void main() {
      vec2 q = vUv * 1.6 + vDrift.x * 17.0 + vDrift.y * 0.5;
      float n = noise(q) * 0.62 + noise(q * 2.3 + 5.0) * 0.38;
      float d = length(vUv);
      float a = (1.0 - smoothstep(0.1, 1.0, d + (n - 0.5) * 0.8)) * (1.0 - smoothstep(0.75, 1.0, d)) * vColor.a;
      if (a < 0.004) discard;
      gl_FragColor = vec4(mix(vColor.rgb, vec3(1.0), 0.3 * smoothstep(0.45, 0.8, n)), a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
const quad = new THREE.PlaneGeometry(1, 1);

const smooth = THREE.MathUtils.smoothstep;
const reachAt = (age) => RANGE * (1 - (1 - Math.min(1, age / GROW)) ** 2.2); // slows down as it goes

export function createLollipopWaves(scene, world) {
  const waves = [], ray = new THREE.Ray();
  ray.wave = true; // not a blow struck by hand: it can't finish Santa off (santaboss.js)
  // How steeply the ground climbs from the middle of the cloud toward this angle.
  const slopeTo = (at, angle) => {
    const y = world.groundY(at.x + Math.cos(angle) * RANGE, at.z + Math.sin(angle) * RANGE);
    return Number.isFinite(y) ? THREE.MathUtils.clamp((y - at.y) / RANGE, -0.35, 0.35) : 0;
  };

  function shape(w) {
    const { puff, look } = w.mesh.geometry.attributes, reach = reachAt(w.age), grown = reach / RANGE;
    w.puffs.forEach((p, i) => {
      const r = reach * p.out * (1 + w.fade * 0.12), a = p.angle + w.age * p.swirl;
      puff.setXYZ(i, Math.cos(a) * r, p.up + p.slope * r + Math.sin(w.age * 1.6 + p.seed * 9) * 0.1 + w.fade * 0.3, Math.sin(a) * r);
      look.setXYZW(i, (0.5 + 1.5 * grown) * p.size * (1 + w.fade * 0.4), 0.5 * (1 - w.fade) * smooth(w.age, 0, 0.15), p.seed, p.angle + w.age * p.turn);
    });
    puff.needsUpdate = look.needsUpdate = true;
  }

  // Hurts whatever stands along one line out from the middle, skipping those this pulse has already hurt.
  function feel(w, line) {
    const pulse = w.pulse, angle = w.facing + ((line % ANGLES + pulse.jitter) / ANGLES * 2 - 1) * SPREAD, reach = reachAt(w.age);
    if (pulse.done.some((a) => Math.cos(a - angle) > 0.85)) return;
    const o = w.mesh.position, cx = Math.cos(angle), cz = Math.sin(angle), slope = slopeTo(o, angle), stretch = Math.hypot(1, slope);
    ray.direction.set(cx, slope, cz).normalize();
    for (let tries = 0; tries < 6; tries++) {
      const skip = [];
      for (const s of pulse.struck) {
        const x = s.x - o.x, z = s.z - o.z, mid = x * cx + z * cz, off = x * cz - z * cx;
        if (Math.abs(off) < s.r) { const half = Math.sqrt(s.r * s.r - off * off); skip.push([mid - half, mid + half]); }
      }
      skip.sort((a, b) => a[0] - b[0]); skip.push([reach, reach]);
      let t = 0, hit = null;
      for (const [start, end] of skip) {
        const stop = Math.min(start, reach);
        if (stop - t > 0.05) {
          ray.origin.set(o.x + cx * t, o.y + HEIGHTS[line < ANGLES ? 0 : 1] + slope * t, o.z + cz * t);
          hit = world.hitWhere(ray, w.damage, (stop - t) * stretch);
          if (hit) break;
        }
        t = Math.max(t, end);
      }
      if (!hit) return;
      if (!Number.isFinite(hit.x + hit.z)) { pulse.done.push(angle); return; } // no telling where it stands: leave this side be
      const same = pulse.struck.find((s) => Math.hypot(s.x - hit.x, s.z - hit.z) < 0.3);
      if (same) same.r += 1; else pulse.struck.push({ x: hit.x, z: hit.z, r: Math.max(1.3, hit.height) });
    }
  }

  return {
    fire(camera, damage) {
      const geo = new THREE.InstancedBufferGeometry();
      geo.index = quad.index; geo.setAttribute('position', quad.attributes.position);
      geo.instanceCount = PUFFS;
      const attribute = (n) => new THREE.InstancedBufferAttribute(new Float32Array(PUFFS * n), n);
      geo.setAttribute('puff', attribute(3).setUsage(THREE.DynamicDrawUsage));
      geo.setAttribute('look', attribute(4).setUsage(THREE.DynamicDrawUsage));
      const mesh = new THREE.Mesh(geo, material);
      mesh.userData.noMap = mesh.userData.noInk = true;
      mesh.frustumCulled = false;
      mesh.position.copy(camera.position); mesh.position.y -= 1.7; // at the player's feet
      const tint = attribute(3), right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
      const facing = Math.atan2(-right.x, right.z); // straight ahead, however far up or down they look
      const puffs = Array.from({ length: PUFFS }, (_, i) => {
        const c = COLORS[i % COLORS.length], angle = facing + (((i + Math.random()) * 0.618034 % 1) * 2 - 1) * SPREAD * 0.92; tint.setXYZ(i, c.r, c.g, c.b);
        return { angle, out: 0.28 + 0.72 * Math.sqrt(Math.random()), up: 0.25 + Math.random() * 1.15, slope: slopeTo(mesh.position, angle), swirl: (Math.random() - 0.5) * 0.12,
          size: 0.8 + Math.random() * 0.6, seed: Math.random(), turn: (Math.random() - 0.5) * 1.2 };
      });
      geo.setAttribute('tint', tint);
      const w = { mesh, facing, damage, puffs, age: 0, fade: 0, ticks: 0, pulse: null, zone: world.zone() };
      shape(w); scene.add(mesh); waves.push(w);
    },
    update(dt) {
      for (let i = waves.length - 1; i >= 0; i--) {
        const w = waves[i];
        w.age += dt;
        w.fade = Math.max(0, (w.age / LIFE - FADE_FROM) / (1 - FADE_FROM));
        if (w.fade >= 1 || w.zone !== world.zone()) { w.mesh.removeFromParent(); w.mesh.geometry.dispose(); waves.splice(i, 1); continue; }
        if (!w.pulse && w.age >= TICKS[w.ticks]) { w.ticks++; w.pulse = { line: 0, jitter: Math.random(), struck: [], done: [] }; }
        for (let n = 0; w.pulse && n < PER_FRAME; n++) {
          feel(w, w.pulse.line++);
          if (w.pulse.line >= ANGLES * HEIGHTS.length) w.pulse = null;
        }
        shape(w);
      }
    },
  };
}
