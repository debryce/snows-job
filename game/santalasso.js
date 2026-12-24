import * as THREE from 'three';

// A pooled strand of Christmas lights for Santa's lasso.  The short cord pieces and
// bulbs are instanced, so the moving rope remains cheap while it bends every frame.
export function createSantaLasso(room) {
  const group = new THREE.Group();
  group.name = 'santaLightLasso'; group.visible = false; group.userData.noMap = true;
  room.add(group);
  const N = 28, bulbColors = [0xff3b30, 0x35df65, 0xffd23f, 0x399cff];
  const cord = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.025, 0.025, 1, 6),
    new THREE.MeshStandardMaterial({ color: 0x164f2a, roughness: 0.9 }), N,
  );
  const bulbs = bulbColors.map((color) => new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.075, 7, 5).scale(0.78, 1.25, 0.78),
    new THREE.MeshBasicMaterial({ color }), Math.ceil(N / bulbColors.length),
  ));
  for (const o of [cord, ...bulbs]) { o.frustumCulled = false; o.userData.noInk = o.userData.noMap = true; group.add(o); }
  const up = new THREE.Vector3(0, 1, 0), a = new THREE.Vector3(), b = new THREE.Vector3();
  const mid = new THREE.Vector3(), dir = new THREE.Vector3(), q = new THREE.Quaternion();
  const mx = new THREE.Matrix4(), scale = new THREE.Vector3(), points = Array.from({ length: N + 1 }, () => new THREE.Vector3());

  function hide() { group.visible = false; }
  function draw(start, end, amount, time, loop = false) {
    group.visible = true;
    const reach = Math.max(0.01, Math.min(1, amount)), ex = THREE.MathUtils.lerp(start.x, end.x, reach);
    const ey = THREE.MathUtils.lerp(start.y, end.y, reach), ez = THREE.MathUtils.lerp(start.z, end.z, reach);
    const length = Math.hypot(ex - start.x, ey - start.y, ez - start.z);
    for (let i = 0; i <= N; i++) {
      const u = i / N, sag = Math.sin(Math.PI * u) * Math.min(1.2, length * 0.09);
      points[i].set(
        THREE.MathUtils.lerp(start.x, ex, u),
        THREE.MathUtils.lerp(start.y, ey, u) + Math.sin(u * Math.PI * 3 + time * 10) * 0.045 - sag,
        THREE.MathUtils.lerp(start.z, ez, u),
      );
      if (loop && i > N - 7) {
        const v = (i - (N - 7)) / 7 * Math.PI * 2, r = 0.72;
        points[i].x = ex + Math.cos(v) * r; points[i].y = ey + Math.sin(v) * r; points[i].z = ez;
      }
    }
    const counts = [0, 0, 0, 0];
    for (let i = 0; i < N; i++) {
      a.copy(points[i]); b.copy(points[i + 1]); dir.subVectors(b, a);
      mid.addVectors(a, b).multiplyScalar(0.5); q.setFromUnitVectors(up, dir.clone().normalize());
      cord.setMatrixAt(i, mx.compose(mid, q, scale.set(1, dir.length(), 1)));
      if (i % 2 === 0) {
        const k = (i / 2) % 4, n = counts[k]++;
        bulbs[k].setMatrixAt(n, mx.compose(a, q, scale.setScalar(0.72 + 0.12 * Math.sin(time * 14 + i))));
      }
    }
    cord.count = N; cord.instanceMatrix.needsUpdate = true;
    bulbs.forEach((o, i) => { o.count = counts[i]; o.instanceMatrix.needsUpdate = true; });
  }
  return { draw, hide };
}
