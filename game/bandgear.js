import * as THREE from 'three';
import { wobble, tex, packedSnowTex, mat } from './townkit.js';

// The Big Bulb Band's gear, every piece packed and carved out of snow: a drum kit on a riser,
// amps, a keyboard, guitars on stands, mic stands, monitor wedges and speaker stacks.
// Built in stage-local space (audience at -x, deck top at y = top). `solid(x, z, hw, hd, top)` is stage-local too.
export function addBandGear(st, top, solid) {
  const snow = mat(0xf4f9fc, { map: packedSnowTex, roughness: 0.98 });
  const bright = mat(0xffffff, { roughness: 0.9 });
  const shaded = mat(0xe2ecf3, { roughness: 1 });
  const ice = mat(0xdff0fb, { roughness: 0.35, metalness: 0.05 }); // polished, slightly glassy snow for cymbals
  // Speaker cloth carved into the snow: a tight crosshatch of shallow grooves.
  const grille = mat(0xffffff, { roughness: 1, map: tex(128, 128, (g, w, h) => {
    g.fillStyle = '#dfe8ef'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#b9c8d4'; g.lineWidth = 2;
    for (let i = -h; i < w; i += 8) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + h, h); g.stroke(); g.beginPath(); g.moveTo(i + h, 0); g.lineTo(i, h); g.stroke(); }
  }, [2, 2]) });
  // Piano keys pressed into the snow.
  const keysTex = tex(256, 32, (g, w, h) => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#a9b9c6'; g.lineWidth = 1.5;
    for (let i = 0; i <= 28; i++) { const x = i * w / 28; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    g.fillStyle = '#b8c8d6';
    for (let i = 0; i < 28; i++) if ([0, 1, 3, 4, 5].includes(i % 7)) g.fillRect((i + 0.68) * w / 28, 0, w / 28 * 0.6, h * 0.6);
  });
  const keysM = mat(0xffffff, { map: keysTex, roughness: 0.9 });

  let seed = 200;
  const add = (geo, m, x, y, z, parent = st, wob = 0.01) => {
    const mesh = new THREE.Mesh(wob ? wobble(geo, wob, seed++) : geo, m);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };
  const group = (x, y, z, ry = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; st.add(g); return g; };
  // A thin snow pole between two points.
  const pole = (parent, a, b, r = 0.022) => {
    const d = new THREE.Vector3().subVectors(b, a), len = d.length();
    const m = add(new THREE.CylinderGeometry(r, r * 1.15, len, 6, 3), shaded, 0, 0, 0, parent, 0.004);
    m.position.copy(a).addScaledVector(d, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    return m;
  };
  // Three splayed legs, like a real stand.
  const tripod = (parent, h = 0.35, spread = 0.28) => {
    for (let i = 0; i < 3; i++) {
      const a = i * Math.PI * 2 / 3 + 0.3;
      pole(parent, new THREE.Vector3(0, h, 0), new THREE.Vector3(Math.cos(a) * spread, 0.02, Math.sin(a) * spread), 0.016);
    }
  };
  const V = (x, y, z) => new THREE.Vector3(x, y, z);

  // ---- Drum riser and kit, at the back middle ----
  const RX = 1.7, RH = 0.3;
  add(new THREE.BoxGeometry(2.6, RH, 3.4, 4, 1, 5), snow, RX, top + RH / 2, 0, st, 0.03);
  add(new THREE.CapsuleGeometry(0.1, 3.3, 3, 8).rotateX(Math.PI / 2), bright, RX - 1.3, top + RH, 0, st, 0.015);
  solid(RX, 0, 1.3, 1.7, top + RH);
  const kit = group(RX - 0.1, top + RH, 0, 0);
  const drum = (r, depth, x, y, z, rx = 0, rz = 0) => {
    const d = new THREE.Group(); d.position.set(x, y, z); d.rotation.set(rx, 0, rz); kit.add(d);
    add(new THREE.CylinderGeometry(r, r, depth, 18, 2, true), snow, 0, 0, 0, d, 0.006).material = snow;
    for (const s of [-1, 1]) {
      add(new THREE.CircleGeometry(r * 0.96, 18).rotateX(-s * Math.PI / 2), bright, 0, s * depth / 2, 0, d, 0);
      add(new THREE.TorusGeometry(r, r * 0.06, 5, 20).rotateX(Math.PI / 2), shaded, 0, s * depth / 2, 0, d, 0.003); // hoop
    }
    // Lugs: little snow knobs around the shell.
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3;
      add(new THREE.BoxGeometry(0.03, depth * 0.45, 0.04), shaded, Math.cos(a) * r * 1.02, 0, Math.sin(a) * r * 1.02, d, 0);
    }
    return d;
  };
  // Bass drum on its side, front head facing the audience, with a snowflake carved in it.
  const bass = drum(0.42, 0.45, -0.25, 0.43, 0, 0, Math.PI / 2);
  const flake = new THREE.Group(); flake.position.set(0, 0.235, 0); bass.add(flake);
  for (let i = 0; i < 3; i++) {
    const arm = add(new THREE.BoxGeometry(0.5, 0.015, 0.025), shaded, 0, 0, 0, flake, 0);
    arm.rotation.y = i * Math.PI / 3;
    for (const e of [-1, 1]) for (const b of [-1, 1]) { // little V branches near each tip
      const tw = add(new THREE.BoxGeometry(0.09, 0.015, 0.018), shaded, 0, 0, 0, flake, 0);
      const a = i * Math.PI / 3, px = Math.cos(a) * 0.17 * e, pz = -Math.sin(a) * 0.17 * e;
      tw.position.set(px, 0, pz); tw.rotation.y = a + b * 0.8;
    }
  }
  for (const s of [-1, 1]) pole(kit, V(-0.25, 0.1, s * 0.3), V(-0.5, 0.01, s * 0.42), 0.015); // spurs
  drum(0.17, 0.16, -0.28, 0.95, -0.2, 0, 0.25);        // rack toms on the bass drum
  drum(0.19, 0.18, -0.28, 0.97, 0.22, 0, 0.25);
  drum(0.24, 0.4, 0.05, 0.5, 0.75);                     // floor tom
  for (let i = 0; i < 3; i++) pole(kit, V(0.05 + Math.cos(i * 2.1) * 0.22, 0.32, 0.75 + Math.sin(i * 2.1) * 0.22), V(0.05 + Math.cos(i * 2.1) * 0.28, 0, 0.75 + Math.sin(i * 2.1) * 0.28), 0.013);
  // Snare on its own stand by the drummer's knee.
  const snareStand = group(0.15, 0, -0.55); kit.add(snareStand); tripod(snareStand, 0.3, 0.22); pole(snareStand, V(0, 0.3, 0), V(0, 0.58, 0));
  drum(0.18, 0.12, 0.15, 0.64, -0.55, 0, 0.12);
  // Hi-hat: two dished ice discs on a tall stand.
  const hat = group(0.05, 0, -0.95); kit.add(hat); tripod(hat, 0.3, 0.25); pole(hat, V(0, 0.3, 0), V(0, 0.95, 0), 0.015);
  for (const y of [0.88, 0.93]) add(new THREE.CylinderGeometry(0.2, 0.2, 0.012, 20), ice, 0, y, 0, hat, 0);
  add(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 8), shaded, 0, 0.955, 0, hat, 0);
  // Crash and ride cymbals on boom stands.
  for (const [x, z, h, r, tilt] of [[-0.05, -0.75, 1.45, 0.26, 0.25], [0.0, 0.62, 1.3, 0.3, -0.2]]) {
    const c = group(x + 0.3, 0, z * 1.25); kit.add(c); tripod(c, 0.35, 0.3);
    pole(c, V(0, 0.35, 0), V(0, h - 0.25, 0), 0.016); pole(c, V(0, h - 0.25, 0), V(-0.3, h, 0), 0.013);
    const cym = add(new THREE.ConeGeometry(r, 0.05, 22, 1, true), ice, -0.3, h + 0.02, 0, c, 0);
    cym.material = ice; cym.rotation.set(0, 0, tilt); cym.material.side = THREE.DoubleSide;
    add(new THREE.SphereGeometry(0.035, 8, 6), shaded, -0.3, h + 0.04, 0, c, 0);
  }
  // Drum stool, and two twig drumsticks resting on the snare.
  add(new THREE.CylinderGeometry(0.06, 0.08, 0.42, 8, 2), shaded, 0.6, 0.21, 0, kit, 0.005);
  add(new THREE.CylinderGeometry(0.2, 0.18, 0.1, 14, 1), bright, 0.6, 0.47, 0, kit, 0.008);
  const stickM = mat(0x5b3a22, { roughness: 1 });
  for (const s of [-1, 1]) {
    const d = add(new THREE.CylinderGeometry(0.012, 0.016, 0.42, 6, 2), stickM, 0.15, 0.72, -0.55 + s * 0.05, kit, 0.003);
    d.rotation.set(Math.PI / 2, 0, 0.4 * s); d.rotation.order = 'YXZ'; d.rotation.y = 0.9 + s * 0.15;
  }

  // ---- Amps: chunky snow cabinets with a carved grille and a row of knobs ----
  const amp = (x, z, w, h, ry) => {
    const g = group(x, top + 0.05, z, ry);
    add(new THREE.BoxGeometry(0.55, h, w, 2, 3, 3), snow, 0, h / 2, 0, g, 0.015);
    add(new THREE.PlaneGeometry(w * 0.82, h * 0.62).rotateY(-Math.PI / 2), grille, -0.28, h * 0.4, 0, g, 0);
    add(new THREE.BoxGeometry(0.06, h * 0.16, w * 0.9, 1, 1, 3), shaded, -0.27, h * 0.86, 0, g, 0.004);
    for (let i = 0; i < 5; i++) add(new THREE.CylinderGeometry(0.03, 0.03, 0.04, 8).rotateZ(Math.PI / 2), bright, -0.31, h * 0.86, -w * 0.32 + i * w * 0.16, g, 0);
    add(new THREE.TorusGeometry(0.1, 0.02, 5, 10, Math.PI).rotateX(Math.PI / 2), shaded, 0, h + 0.02, 0, g, 0.004); // handle
    solid(x, z, 0.3, w / 2 + 0.05, top + 0.05 + h);
  };
  amp(1.7, 2.9, 0.9, 1.0, -0.15);

  // ---- Keyboard on an X-stand ----
  {
    const g = group(0.2, top + 0.05, -4.3, 0.35 + Math.PI);
    for (const s of [-1, 1]) {
      pole(g, V(-0.25, 0, s * 0.42), V(0.25, 0.78, s * 0.42), 0.022);
      pole(g, V(0.25, 0, s * 0.42), V(-0.25, 0.78, s * 0.42), 0.022);
    }
    pole(g, V(0, 0.39, -0.42), V(0, 0.39, 0.42), 0.018);
    add(new THREE.BoxGeometry(0.42, 0.1, 1.25, 2, 1, 6), snow, 0, 0.85, 0, g, 0.006);
    add(new THREE.PlaneGeometry(1.12, 0.16).rotateX(-Math.PI / 2).rotateY(Math.PI / 2), keysM, -0.09, 0.905, 0, g, 0);
    for (let i = 0; i < 6; i++) add(new THREE.CylinderGeometry(0.018, 0.018, 0.03, 8), bright, 0.11, 0.91, -0.5 + i * 0.12, g, 0);
    solid(0.2, -4.3, 0.3, 0.65, top + 0.95);
  }

  // ---- Guitars resting on little stands ----
  const guitar = (x, z, ry, bass) => {
    const g = group(x, top + 0.05, z, ry);
    // A-frame stand.
    for (const s of [-1, 1]) pole(g, V(0.18, 0, s * 0.16), V(0.06, 0.55, s * 0.08), 0.014);
    pole(g, V(0.18, 0.02, -0.16), V(0.18, 0.02, 0.16), 0.014);
    const body = new THREE.Group(); body.position.set(-0.02, 0.05, 0); body.rotation.z = -0.22; g.add(body);
    // Figure-of-eight body from two squashed snowballs, sound hole (or pickups), neck and headstock.
    const k = bass ? 1.1 : 1;
    add(new THREE.SphereGeometry(0.24 * k, 14, 10), snow, 0, 0.24 * k, 0, body, 0.008).scale.x = 0.32;
    add(new THREE.SphereGeometry(0.18 * k, 14, 10), snow, 0, 0.55 * k, 0, body, 0.008).scale.x = 0.32;
    if (bass) for (const y of [0.3, 0.42]) add(new THREE.BoxGeometry(0.03, 0.04, 0.2), shaded, -0.08, y, 0, body, 0);
    else add(new THREE.CircleGeometry(0.07, 14).rotateY(-Math.PI / 2), shaded, -0.08, 0.45, 0, body, 0);
    add(new THREE.BoxGeometry(0.04, 0.03, 0.18), shaded, -0.08, 0.2 * k, 0, body, 0); // bridge
    const neckLen = bass ? 0.95 : 0.7;
    add(new THREE.BoxGeometry(0.05, neckLen, 0.07, 1, 4, 1), bright, -0.02, 0.68 * k + neckLen / 2, 0, body, 0.004);
    add(new THREE.BoxGeometry(0.05, 0.17, 0.11, 1, 2, 1), snow, -0.02, 0.68 * k + neckLen + 0.08, 0, body, 0.004);
    for (let i = 0; i < (bass ? 2 : 3); i++) for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.012, 0.012, 0.04, 6).rotateX(Math.PI / 2), shaded, -0.02, 0.68 * k + neckLen + 0.02 + i * 0.05, s * 0.07, body, 0);
    // Strings: fine ridges of icy snow down the neck.
    const n = bass ? 4 : 6;
    for (let i = 0; i < n; i++) {
      const zz = (i - (n - 1) / 2) * 0.01;
      add(new THREE.BoxGeometry(0.004, 0.48 * k + neckLen, 0.003), ice, -0.05 - (i % 2) * 0.002, 0.2 * k + (0.48 * k + neckLen) / 2, zz, body, 0);
    }
    return body;
  };
  const heldGuitar = guitar(0.6, 3.8, 0.3, false); // Bruno picks this one up for the show

  // ---- Mic stands along the front, each with a monitor wedge at its foot ----
  for (const [z, h] of [[0, 1.65]]) {
    const g = group(-1.9, top + 0.05, z, 0);
    // Round snow base, pole, angled boom and a snowball mic with a carved mesh band.
    add(new THREE.CylinderGeometry(0.2, 0.24, 0.06, 16, 1), shaded, 0, 0.03, 0, g, 0.006);
    pole(g, V(0, 0.05, 0), V(0, h - 0.25, 0), 0.018);
    pole(g, V(-0.05, h - 0.3, 0), V(0.25, h, 0), 0.014);
    add(new THREE.SphereGeometry(0.06, 12, 8), grille, 0.29, h + 0.03, 0, g, 0.003);
    add(new THREE.CylinderGeometry(0.03, 0.022, 0.16, 8).rotateZ(0.9), bright, 0.22, h - 0.02, 0, g, 0.002);
    // Wedge monitor, sloped face toward the singer.
    const w = group(-2.6, top + 0.05, z, 0);
    const shape = new THREE.Shape([new THREE.Vector2(-0.25, 0), new THREE.Vector2(0.25, 0), new THREE.Vector2(0.25, 0.14), new THREE.Vector2(-0.18, 0.38), new THREE.Vector2(-0.25, 0.38)]);
    const wedge = add(new THREE.ExtrudeGeometry(shape, { depth: 0.7, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 1 }).translate(0, 0, -0.35), snow, 0, 0, 0, w, 0.006);
    void wedge;
    // Grille on the sloped face (it rises from x = 0.25 to x = -0.18), facing up and toward the singer.
    add(new THREE.PlaneGeometry(0.6, 0.42).rotateY(Math.PI / 2).rotateZ(1.05), grille, 0.05, 0.29, 0, w, 0);
    solid(-2.6, z, 0.26, 0.38, top + 0.45);
  }

  // ---- Speaker stacks in the front corners ----
  for (const s of [-1, 1]) {
    const z = s * 7.2;
    const g = group(-2.2, top + 0.05, z, s * -0.25);
    for (let i = 0; i < 2; i++) {
      const h = i ? 0.75 : 0.95, y = i ? 0.98 : 0;
      add(new THREE.BoxGeometry(0.75, h, 0.95, 2, 3, 3), snow, 0, y + h / 2, 0, g, 0.015);
      add(new THREE.PlaneGeometry(0.8, h * 0.78).rotateY(-Math.PI / 2), grille, -0.38, y + h / 2, 0, g, 0);
      // A big round woofer cone and a small horn on top.
      add(new THREE.TorusGeometry(h * 0.28, 0.035, 6, 18).rotateY(Math.PI / 2), shaded, -0.4, y + h / 2, 0, g, 0.004);
      add(new THREE.SphereGeometry(h * 0.09, 10, 8), bright, -0.39, y + h / 2, 0, g, 0.003).scale.x = 0.5;
    }
    add(new THREE.CylinderGeometry(0.05, 0.16, 0.22, 10, 1, true).rotateZ(Math.PI / 2), shaded, -0.42, 1.48, 0, g, 0.004).material.side = THREE.DoubleSide;
    solid(-2.2, z, 0.45, 0.55, top + 1.8);
  }
  return { guitar: heldGuitar };
}
