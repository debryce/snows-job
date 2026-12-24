import * as THREE from 'three';

// Round map in the top right. Every few seconds the world the player is in is photographed straight down
// (ceilings and sky cut away), so every building ever added shows up on it without listing them anywhere.
// view() returns { cx, cz, half, top, bottom, key } for the current world.
export function createMinimap(room, renderer, scene, view) {
  const SMALL = 240, RES = 512;
  let SIZE = SMALL, big = false;
  const c = document.createElement('canvas');
  const place = () => {
    SIZE = big ? Math.round(Math.min(innerWidth * 0.5, innerHeight * 0.82)) : SMALL;
    c.width = SIZE * devicePixelRatio; c.height = SIZE * devicePixelRatio;
    c.style.cssText = big
      ? `position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);width:${SIZE}px;height:${SIZE}px;pointer-events:none;z-index:11`
      : `position:fixed;top:16px;right:16px;width:${SIZE}px;height:${SIZE}px;pointer-events:none;z-index:5`;
  };
  place();
  addEventListener('resize', () => { if (big) { dirty = true; place(); } });
  c.classList.add('minimap-canvas');
  document.body.append(c);
  const g = c.getContext('2d');

  // The last finished photo of each world, so changing worlds shows the right map at once instead of the old one.
  const shots = new Map();
  let shot = null;
  function store(key, img) {
    let s = shots.get(key);
    if (!s) { s = document.createElement('canvas'); s.width = s.height = RES; shots.set(key, s); }
    s.getContext('2d').putImageData(img, 0, 0);
    if (key === lastKey) { shot = s; dirty = true; }
  }
  const img = new ImageData(RES, RES);
  const pixels = new Uint8Array(RES * RES * 4);
  const rt = new THREE.WebGLRenderTarget(RES, RES);
  rt.texture.colorSpace = THREE.SRGBColorSpace; // same colours as the screen
  rt.isXRRenderTarget = true; // makes three.js use the very same shaders as for the screen, instead of a second set
  rt.texture.internalFormat = 'RGBA8'; // those already write finished screen colours: store them as they are
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
  cam.up.set(0, 0, -1); // north (-z) at the top of the map
  const clear = new THREE.Color();
  let v = null, lastKey = null, lastShot = -1e9, again = false, shotLight = 1;

  let dirty = true, pending = false, lastX, lastZ, lastYaw;
  function aim() {
    cam.left = -v.half; cam.right = v.half; cam.top = v.half; cam.bottom = -v.half;
    cam.near = 0.01; cam.far = v.top - v.bottom;
    cam.position.set(v.cx, v.top, v.cz);
    cam.lookAt(v.cx, v.bottom, v.cz);
    cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  }
  // The photo is taken in small squares, one per frame: the whole world in one go made the game hitch every time.
  const PARTS = 4, PART = RES / PARTS;
  let part = -1, hidden = [], shown = [];
  function collect(o) {
    if (!o.visible) { if (o.userData.mapOnly) shown.push(o); return; }
    if (o.userData.noMap) { hidden.push(o); return; }
    for (const child of o.children) collect(child);
  }
  function snapPart() {
    if (part === 0) { hidden = []; shown = []; collect(scene); }
    const x = part % PARTS * PART, y = Math.floor(part / PARTS) * PART;
    aim();
    cam.setViewOffset(RES, RES, x, y, PART, PART);
    const back = []; // only what is changed here is put back afterwards
    for (const o of hidden) if (o.visible) { o.visible = false; back.push(o); }
    for (const o of shown) if (!o.visible) { o.visible = true; back.push(o); } // things only the map shows
    renderer.getClearColor(clear); const alpha = renderer.getClearAlpha();
    // The main pass just updated these matrices. Reuse them for the overhead view.
    const autoUpdate = scene.matrixWorldAutoUpdate;
    rt.viewport.set(x, RES - y - PART, PART, PART); rt.scissor.copy(rt.viewport); rt.scissorTest = true;
    try {
      scene.matrixWorldAutoUpdate = false;
      renderer.setRenderTarget(rt);
      renderer.setClearColor(v.around ?? 0xdde6f2, 1); // around: what lies outside this world
      renderer.clear();
      renderer.render(scene, cam);
    } finally {
      scene.matrixWorldAutoUpdate = autoUpdate;
      for (const o of back) o.visible = !o.visible;
      renderer.setRenderTarget(null);
      renderer.setClearColor(clear, alpha);
      cam.clearViewOffset();
    }
    if (++part < PARTS * PARTS) return;
    part = -1; hidden = []; shown = [];
    pending = true;
    const key = lastKey;
    renderer.readRenderTargetPixelsAsync(rt, 0, 0, RES, RES, pixels).then(() => {
      for (let y = 0; y < RES; y++) img.data.set(pixels.subarray((RES - 1 - y) * RES * 4, (RES - y) * RES * 4), y * RES * 4);
      store(key, img);
    }, () => {}).finally(() => { pending = false; });
  }

  return {
    get big() { return big; },
    setBig(b) { if (big === !!b) return; big = !!b; dirty = true; place(); },
    // Called right after the world is drawn, so only the visible world is photographed.
    // rush: the player's eyes are shut, so a world without a photo yet is taken in one go.
    // light: how bright the world is. A photo from when it was much darker or brighter is taken again soon.
    capture(active, rush = false, light = 1) {
      v = view();
      const now = performance.now();
      // The second photo of a place comes soon: some of it may still have been on its way in the first.
      if (v.key !== lastKey || (active && !pending && part < 0 && now - lastShot > (again || Math.abs(light - shotLight) > 0.15 ? 1500 : big ? 4000 : 10000))) {
        shotLight = light;
        again = v.key !== lastKey;
        dirty = true; lastKey = v.key; lastShot = now; part = 0;
        shot = shots.get(lastKey) || null;
      }
      if (pending) return;
      if (part > 0 && Math.abs(light - shotLight) > 0.15) { part = 0; shotLight = light; } // it changed halfway: start over
      if (part >= 0) try { do snapPart(); while (rush && !shot && part >= 0); } catch { part = -1; /* try again next time */ }
    },
    update(pos, yaw) {
      if (!dirty && lastX === pos.x && lastZ === pos.z && lastYaw === yaw) return;
      dirty = false; lastX = pos.x; lastZ = pos.z; lastYaw = yaw;
      const s = devicePixelRatio, r = SIZE / 2 - 4;
      g.setTransform(s, 0, 0, s, 0, 0);
      g.clearRect(0, 0, SIZE, SIZE);
      if (big) {
        // Big map: a square with a lettered grid, like a battle-royale map.
        const L = 26, w = SIZE - L * 2;
        g.fillStyle = 'rgba(225,235,250,1)';
        g.fillRect(L, L, w, w);
        if (shot) g.drawImage(shot, L, L, w, w);
        g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 1;
        g.fillStyle = '#fff'; g.font = 'bold 15px "Trebuchet MS",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        for (let i = 0; i <= 10; i++) {
          const t = L + w * i / 10;
          g.beginPath(); g.moveTo(t, L); g.lineTo(t, L + w); g.moveTo(L, t); g.lineTo(L + w, t); g.stroke();
          if (i < 10) {
            const m = t + w / 20;
            g.fillText('ABCDEFGHIJ'[i], m, L / 2);
            g.fillText(String(i + 1), L / 2, m);
          }
        }
        g.lineWidth = 4; g.strokeStyle = '#fff'; g.strokeRect(L, L, w, w);
      } else {
      g.save();
      g.beginPath();
      g.arc(SIZE / 2, SIZE / 2, r, 0, Math.PI * 2);
      g.fillStyle = 'rgba(225,235,250,0.85)';
      g.fill();
      g.clip();
      if (shot) { g.globalAlpha = 0.92; g.drawImage(shot, SIZE / 2 - r, SIZE / 2 - r, r * 2, r * 2); g.globalAlpha = 1; }
      g.restore();
      g.beginPath();
      g.arc(SIZE / 2, SIZE / 2, r, 0, Math.PI * 2);
      g.lineWidth = 3;
      g.strokeStyle = 'rgba(40,50,70,0.8)';
      g.stroke();
      }
      const cv = v || { cx: 0, cz: 0, half: room.floorRadius };
      const half = big ? SIZE / 2 - 26 : r;
      const k = half / cv.half;
      let px = (pos.x - cv.cx) * k, pz = (pos.z - cv.cz) * k;
      const d = Math.hypot(px, pz);
      if (big) { px = Math.max(-half + 6, Math.min(half - 6, px)); pz = Math.max(-half + 6, Math.min(half - 6, pz)); }
      else if (d > r - 6) { px *= (r - 6) / d; pz *= (r - 6) / d; }
      g.translate(SIZE / 2 + px, SIZE / 2 + pz);
      g.rotate(-yaw);
      if (big) g.scale(1.8, 1.8);
      g.beginPath();
      g.moveTo(0, -8); g.lineTo(5, 5); g.lineTo(0, 2.5); g.lineTo(-5, 5); g.closePath();
      g.fillStyle = '#1e88e5';
      g.fill();
      g.lineWidth = 1;
      g.strokeStyle = 'white';
      g.stroke();
    },
  };
}
