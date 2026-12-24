import * as THREE from 'three';

// The title screen's live background: a slow camera swing in front of the snow globe on the mantel,
// seen from out in the living room, with Santa and his team, at their normal size, flying laps in the sky inside it.
export function createTitleView(scene, team, room) {
  const look = new THREE.Vector3();
  if (team) { team.visible = false; scene.add(team); }
  // Fine snow drifting down inside the glass, sized in screen pixels so it shows from out here.
  const N = 700, pos = new Float32Array(N * 3), speed = new Float32Array(N);
  // Spread evenly over the whole floor; a new flake starts just under the glass above its spot, so the dome fills evenly.
  const drop = (i, top) => {
    const r = (room.floorRadius - 3) * Math.sqrt(Math.random()), ang = Math.random() * Math.PI * 2;
    const ceil = room.centerY + Math.sqrt(Math.max(0, room.radius * room.radius - r * r)) - 3;
    pos[i * 3] = Math.cos(ang) * r; pos[i * 3 + 2] = Math.sin(ang) * r;
    pos[i * 3 + 1] = top ? ceil : Math.random() * ceil;
    speed[i] = 4 + Math.random() * 4;
  };
  for (let i = 0; i < N; i++) drop(i, false);
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0.85, depthWrite: false }));
  snow.frustumCulled = false; snow.renderOrder = 2; snow.visible = false; snow.userData.anyZone = snow.userData.noMap = true;
  scene.add(snow);
  let t = 0, on = false;
  const saved = { p: new THREE.Vector3(), q: new THREE.Quaternion(), near: 0, far: 0, fov: 75 };
  return {
    get active() { return on; },
    // Point the game camera at the globe for this frame (undo with end()).
    begin(dt, camera) {
      t += Math.min(dt, 0.1);
      on = true;
      saved.p.copy(camera.position); saved.q.copy(camera.quaternion); saved.near = camera.near; saved.far = camera.far; saved.fov = camera.fov;
      // Straight on, from far enough back to see it all evenly, swaying only a little. The globe is moved to the
      // right of the screen by shifting the lens, not by turning, so it isn't stretched.
      const a = Math.sin(t * 0.045) * 0.32, dist = 365; // a slow drift part way round the front and back
      camera.position.set(Math.sin(a) * dist, room.centerY + 40, Math.cos(a) * dist);
      look.set(0, 42, 0); // close in: the very top of the glass just about touches the top of the screen
      camera.lookAt(look);
      camera.fov = 38; camera.near = 80; camera.far = 4000; camera.updateProjectionMatrix();
      camera.userData.lensShift = -0.42;
      camera.projectionMatrix.elements[8] = -0.42; camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      snow.visible = true;
      const k = Math.min(dt, 0.1);
      for (let i = 0; i < N; i++) {
        const j = i * 3;
        pos[j + 1] -= speed[i] * k;
        pos[j] += Math.sin(t * 0.6 + i * 1.7) * 1.2 * k;
        if (pos[j + 1] < 0.5) drop(i, true);
      }
      snowGeo.attributes.position.needsUpdate = true;
      if (team) {
        // Rising and dipping a little, banking into the turn.
        // Normal size, flying laps in the globe's sky above the town, like he does in the game.
        const s = t * 0.14, R = 40;
        team.visible = true;
        team.position.set(Math.cos(s) * R, 26 + Math.sin(s * 3) * 3, Math.sin(s) * R);
        team.rotation.set(0.12 * Math.cos(s * 2), Math.PI - s, -0.2, 'YXZ'); // faces -z, so this points along the circle
      }
    },
    end(camera) {
      camera.position.copy(saved.p); camera.quaternion.copy(saved.q);
      camera.near = saved.near; camera.far = saved.far; camera.fov = saved.fov; camera.userData.lensShift = 0; camera.updateProjectionMatrix();
    },
    stop() { on = false; snow.visible = false; if (team) team.visible = false; },
  };
}
