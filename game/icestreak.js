import * as THREE from 'three';

// The ice sniper's shot: an icy blue streak left hanging along the bullet's path, which thins out from the gun onward.
const LIFE = 0.75, SPEED = 260; // seconds it hangs there, and metres a second its front end flies
const material = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide,
  uniforms: { a: { value: new THREE.Vector3() }, b: { value: new THREE.Vector3() }, head: { value: 0 }, age: { value: 0 } },
  vertexShader: `
    uniform vec3 a, b; varying vec2 vAt; varying float vLong;
    void main() {
      vLong = distance(a, b); vAt = vec2(position.x, position.y);
      vec3 p = mix(a, b, position.x), eye = p - cameraPosition;
      vec3 side = normalize(cross(b - a, eye) + vec3(0.0, 1e-5, 0.0));
      float width = max(0.022, length(eye) * 0.0045) * min(1.0, 1.4 / projectionMatrix[1][1]); // stays visible far off, and slim in the scope
      gl_Position = projectionMatrix * viewMatrix * vec4(p + side * position.y * width, 1.0);
    }`,
  fragmentShader: `
    uniform float head, age; varying vec2 vAt; varying float vLong;
    void main() {
      float along = vAt.x * vLong;
      if (along > head) discard;
      float wob = 0.12 * sin(along * 2.3) + 0.08 * sin(along * 5.1 + 1.0); // a little uneven, like the rest of the world
      float d = abs(vAt.y) / (0.8 + wob);
      float fade = 1.0 - smoothstep(vAt.x * 0.45, vAt.x * 0.45 + 0.55, age);
      float alpha = (1.0 - smoothstep(0.8, 1.0, d)) * fade;
      if (alpha < 0.01) discard;
      gl_FragColor = vec4(mix(vec3(0.85, 0.97, 1.0), vec3(0.03, 0.32, 0.8), smoothstep(0.25, 0.6, d)), alpha);
      #include <colorspace_fragment>
    }`,
});

export function createIceStreak(scene) {
  const geo = new THREE.PlaneGeometry(1, 2, 48, 1).translate(0.5, 0, 0);
  const mesh = new THREE.Mesh(geo, material), u = material.uniforms;
  mesh.frustumCulled = false; mesh.visible = false; mesh.raycast = () => {};
  mesh.userData.noInk = mesh.userData.noMap = true;
  scene.add(mesh);
  let age = LIFE;
  return {
    fire(from, to) { u.a.value.copy(from); u.b.value.copy(to); age = 0; u.age.value = 0; u.head.value = 6; mesh.visible = true; },
    update(dt) {
      if (!mesh.visible) return;
      age += dt; u.age.value = age / LIFE; u.head.value += dt * SPEED;
      if (age >= LIFE) mesh.visible = false;
    },
  };
}
