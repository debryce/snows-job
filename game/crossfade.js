import * as THREE from 'three';

// A clean crossfade between two finished pictures of the world: grab() keeps what was just drawn on the canvas, and
// paint() lays it back over whatever is drawn next. Nothing in the world ever turns see-through itself, so no
// material changes, no shader is rebuilt and no ink outline shows through.
export function createCrossfade(renderer) {
  const size = new THREE.Vector2(), scene = new THREE.Scene(), camera = new THREE.Camera();
  let shot = null;
  const mat = new THREE.ShaderMaterial({
    uniforms: { shot: { value: null }, amount: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'uniform sampler2D shot; uniform float amount; varying vec2 vUv; void main() { gl_FragColor = vec4(texture2D(shot, vUv).rgb, amount); }',
    transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false; scene.add(quad);
  return {
    grab() {
      renderer.getDrawingBufferSize(size);
      if (!shot || shot.image.width !== size.x || shot.image.height !== size.y) {
        shot?.dispose();
        shot = new THREE.FramebufferTexture(size.x, size.y);
        mat.uniforms.shot.value = shot;
      }
      renderer.copyFramebufferToTexture(shot);
    },
    paint(amount) { mat.uniforms.amount.value = amount; renderer.render(scene, camera); },
  };
}
