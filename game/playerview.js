import * as THREE from 'three';
import { buildPlayer } from './npcs.js';
import { makeWornFannyPack } from './fannypack.js';
import { createWardrobe } from './clothes.js';

// The player's own snowman, live in 3D in the top half of the inventory. He looks towards the mouse, like in Minecraft.
// Built the first time the inventory is opened.
const W = 250, H = 250;

export function createPlayerView(box) {
  let renderer = null, scene, camera, me, ready = false, failed = false, pack = null, wearing = false, dress = null;
  const clothes = {}; // what's worn: slot -> name
  let mx = null, my = null, yaw = 0, pitch = 0, last = 0;

  function build() {
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch { failed = true; return; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(W, H, false);
    box.append(renderer.domElement);
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(25, W / H, 0.1, 20);
    camera.position.set(0, 1.35, 5.9);
    // Aim a little higher so tall hats stay in frame and the snowman sits lower in the portrait.
    camera.lookAt(0, 1.2, 0);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x8797b5, 1.7));
    const key = new THREE.DirectionalLight(0xfff3e0, 1.7);
    key.position.set(-2.5, 4, 4);
    scene.add(key);
    me = buildPlayer();
    me.armRest = me.shoulders.map((s) => s.rotation.z);
    pack = makeWornFannyPack(); pack.visible = wearing; me.body.add(pack);
    dress = createWardrobe(me);
    for (const slot in clothes) dress(slot, clothes[slot]);
    scene.add(me.root);
    renderer.compileAsync(scene, camera).then(() => { ready = true; }, () => { ready = true; });
  }

  return {
    look(x, y) { mx = x; my = y; },
    setFannyPack(on) { wearing = on; if (pack) pack.visible = on; },
    setClothes(slot, name) { clothes[slot] = name; dress?.(slot, name); },
    // Called every frame while the inventory is open.
    update() {
      if (failed) return;
      if (!renderer) build();
      if (!ready) return;
      const now = performance.now(), dt = Math.min((now - last) / 1000, 0.1);
      last = now;
      let ty = 0, tp = 0;
      if (mx !== null) {
        const r = box.getBoundingClientRect();
        ty = Math.atan((mx - (r.left + r.width / 2)) / 160);
        tp = Math.atan((my - (r.top + r.height * 0.25)) / 220);
      }
      const k = 1 - Math.exp(-dt * 14);
      yaw += (ty - yaw) * k; pitch += (tp - pitch) * k;
      me.root.rotation.y = yaw * 0.45;
      me.head.rotation.y = yaw * 0.4;
      me.head.rotation.x = pitch * 0.35;
      me.shoulders.forEach((s, i) => { s.rotation.z = me.armRest[i] + Math.sin(now / 900 + i * 0.6) * 0.04; });
      renderer.render(scene, camera);
    },
  };
}
