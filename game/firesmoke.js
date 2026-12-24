import * as THREE from 'three';

// Thick rolling smoke for the bulb fire: lumpy billows that always face the player, churn as they rise, catch the
// orange of the fire on their undersides and thin away at the top. One draw call; the shape is all in the shader.
const material = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false,
  vertexShader: `
    attribute vec4 look; // age 0..1, alpha, seed, turn
    varying vec2 vUv; varying vec4 vLook; varying vec2 vUp;
    void main() {
      vUv = position.xy * 2.0; vLook = look;
      float c = cos(look.w), s = sin(look.w);
      vUp = vec2(s, c); // which way is up on the turned puff
      vec4 p = modelViewMatrix * vec4(instanceMatrix[3].xyz, 1.0);
      p.xy += mat2(c, s, -s, c) * position.xy * vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz));
      vLook.y *= smoothstep(1.0, 4.0, -p.z); // never a black wall right in the player's eyes
      gl_Position = projectionMatrix * p;
    }`,
  fragmentShader: `
    varying vec2 vUv; varying vec4 vLook; varying vec2 vUp;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.55); }
    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
    }
    // How thick the smoke is here: a round heap broken up into rounded lumps.
    float thick(vec2 p) {
      vec2 q = p * 1.7 + vLook.z * 37.0 + vec2(0.0, vLook.x * 1.6);
      q += (noise(q * 0.9 + 9.0) - 0.5) * 0.9;
      float lumps = (1.0 - abs(noise(q) * 2.0 - 1.0)) * 0.55 + noise(q * 2.2 + 4.0) * 0.3 + noise(q * 4.6) * 0.15;
      return 1.0 - length(p) + (lumps - 0.55) * 0.95;
    }
    void main() {
      float edge = 1.0 - smoothstep(0.72, 1.0, length(vUv));
      if (edge <= 0.0) discard;
      float h = thick(vUv), a = smoothstep(0.1, 0.5, h) * edge * vLook.y;
      if (a < 0.004) discard;
      float slope = thick(vUv + vUp * 0.16) - h; // above zero on undersides, below zero on tops
      vec3 col = mix(vec3(0.022, 0.02, 0.024), vec3(0.13, 0.12, 0.125), smoothstep(0.12, -0.25, slope));
      col = mix(col, vec3(0.17, 0.15, 0.15), vLook.x * 0.4);
      float heat = 1.0 - smoothstep(0.0, 0.65, vLook.x);
      col += vec3(1.0, 0.27, 0.05) * smoothstep(-0.05, 0.3, slope) * (0.08 + 0.5 * heat);
      gl_FragColor = vec4(col, a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});

export function createFireSmoke(count) {
  const geo = new THREE.PlaneGeometry(1, 1);
  const look = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('look', look);
  const mesh = new THREE.InstancedMesh(geo, material(), count);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false; mesh.count = 0;
  mesh.raycast = () => {};
  mesh.userData.noInk = mesh.userData.noMap = true;
  const info = Array.from({ length: count }, (_, i) => ({
    a: Math.random() * Math.PI * 2, r: Math.sqrt(Math.random()) * 0.8, o: (i + Math.random()) / count,
    size: 0.75 + Math.random() * 0.6, seed: Math.random(), turn: Math.random() * 6.28, spin: (Math.random() - 0.5) * 1.6, sp: 0.09 + Math.random() * 0.04,
  }));
  const m = new THREE.Matrix4(), smooth = THREE.MathUtils.smoothstep;
  return {
    mesh,
    // time in seconds, the fire's middle, how far it has spread, and 1 → 0 as it dies down.
    update(time, center, fireR, fade) {
      mesh.count = fade > 0 && fireR > 0.5 ? count : 0;
      if (!mesh.count) return;
      const spread = Math.min(18, fireR), start = smooth(fireR, 0.5, 5);
      info.forEach((s, i) => {
        const age = (time * s.sp + s.o) % 1, R = s.r * spread * (1 - age * 0.25); // drawn in together as it climbs
        const size = (1.8 + 6 * Math.pow(age, 0.8)) * s.size * (0.4 + 0.6 * start);
        m.makeScale(size, size, size);
        m.setPosition(center.x + Math.cos(s.a) * R + Math.sin(time * 0.5 + s.seed * 9) * age * 1.2, 1.1 + age * 14,
          center.z + Math.sin(s.a) * R + Math.cos(time * 0.4 + s.seed * 7) * age * 1.2);
        mesh.setMatrixAt(i, m);
        look.setXYZW(i, age, 0.62 * smooth(age, 0, 0.12) * (1 - smooth(age, 0.5, 1)) * start * fade, s.seed, s.turn + age * s.spin);
      });
      mesh.instanceMatrix.needsUpdate = look.needsUpdate = true;
    },
  };
}
