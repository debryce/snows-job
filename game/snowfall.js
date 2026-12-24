import * as THREE from 'three';

// A sparse field of flakes fixed inside the globe. The flakes live in world space,
// so walking around no longer drags the weather along with the player.
export function createSnowfall(scene) {
  const LOW = 4000, COUNT = 7600, RADIUS = 118, HEIGHT = 28, TOP = 150; // the last few hundred drift high up, toward the top of the globe
  const positions = new Float32Array(COUNT * 3);
  const speeds = new Float32Array(COUNT);

  const scatter = (i) => {
    const high = i >= LOW, y = high ? HEIGHT + Math.random() * (TOP - HEIGHT) : Math.random() * HEIGHT;
    const r = (high ? Math.max(5, Math.sqrt(Math.max(0, 118 * 118 - (y - 48) ** 2)) - 2) : RADIUS) * Math.sqrt(Math.random()), a = Math.random() * Math.PI * 2;
    positions[i * 3] = Math.cos(a) * r;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = Math.sin(a) * r;
    speeds[i] = 0.75 + Math.random() * 0.85;
  };
  for (let i = 0; i < COUNT; i++) scatter(i);

  const flake = document.createElement('canvas');
  flake.width = flake.height = 32;
  const cx = flake.getContext('2d');
  const glow = cx.createRadialGradient(16, 16, 1, 16, 16, 15);
  glow.addColorStop(0, 'rgba(255,255,255,1)');
  glow.addColorStop(0.35, 'rgba(255,255,255,.9)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  cx.fillStyle = glow;
  cx.fillRect(0, 0, 32, 32);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  // The graphics card moves the flakes: each one's place follows from the time, so nothing is sent over every frame.
  geometry.setAttribute('speed', new THREE.BufferAttribute(speeds, 1));
  const clock = { value: 0 };
  const material = new THREE.PointsMaterial({
    color: 0xffffff,
    map: new THREE.CanvasTexture(flake),
    size: 0.11,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
    sizeAttenuation: true,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.clock = clock;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float speed;\nuniform float clock;\nfloat rand(float n) { return fract(sin(n) * 43758.5453); }')
      .replace('#include <begin_vertex>', `
        float id = float(gl_VertexID);
        bool high = id >= ${LOW}.0;
        float low = high ? ${HEIGHT}.0 : 0.0, top = high ? ${TOP}.0 : ${HEIGHT + 1}.0, span = top - low;
        float fallen = (top - position.y) + clock * speed, lap = floor(fallen / span), since = (fallen - lap * span) / speed;
        vec3 transformed = vec3(position.x, top - (fallen - lap * span), position.z);
        if (lap > 0.5) { // back at the top, somewhere new
          float seed = id * 0.0137 + mod(lap, 97.0) * 1.317;
          float reach = high ? 58.0 : ${RADIUS}.0, angle = rand(seed + 2.7) * 6.2831853;
          reach *= sqrt(rand(seed));
          transformed.x = cos(angle) * reach; transformed.z = sin(angle) * reach;
        } else since = clock;
        transformed.x += 0.18 * since + sin(clock * 0.7 + mod(id * 1.91, 6.2831853)) * 0.11;
        transformed.z += sin(clock * 0.45 + mod(id * 2.37, 6.2831853)) * 0.1;`)
      .replace('#include <fog_vertex>', `#include <fog_vertex>
        if (length(transformed.xz) > ${RADIUS}.0) gl_Position = vec4(0.0, 0.0, 2.0, 1.0); // outside the glass`);
  };
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 2;
  scene.add(points);

  return {
    update(dt, _player, active) {
      points.visible = active;
      if (!active) return;
      clock.value += dt;
    },
  };
}
