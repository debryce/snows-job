import * as THREE from 'three';

// Speed, for every scene at once. Imported first by main.js. Seven things happen here:
//
// 1. Lights. three.js writes the number of lights into every shader, so with many lamps each shader was huge (about a
//    second each to build) and all of them were built again whenever that number changed. Here every scene always has
//    the same few light slots. Lamps made with the PointLight / SpotLight below are never drawn with directly: each
//    frame the ones that can reach something in view are copied into the slots, most important first. It looks the
//    same, and lamps may be added, hidden and removed freely.
// 2. Shaders skip a lamp for the pixels it doesn't reach.
// 3. Things that would only be a dot or two on screen are not drawn.
// 4 and 5, copying shapes and moving things, 6, not drawing what can't be seen, and 7, shaders, are explained further down.
const SLOTS = 12, HIDDEN_LAYER = 31;

const edit = (name, from, to) => {
  const s = THREE.ShaderChunk[name];
  if (!s.includes(from)) { console.warn(`gfx.js: ${name} has changed in this version of three.js`); return; }
  THREE.ShaderChunk[name] = s.replace(from, to);
};
{ // An ordinary loop over the point lights, instead of one written-out copy per light.
  const chunk = THREE.ShaderChunk.lights_fragment_begin, head = '#pragma unroll_loop_start', tail = '#pragma unroll_loop_end';
  const a = chunk.indexOf(head, chunk.indexOf('PointLight pointLight;')), b = chunk.indexOf(tail, a);
  if (a > 0 && b > 0) edit('lights_fragment_begin', chunk.slice(a, b + tail.length), `
	for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
		pointLight = pointLights[ i ];
		if ( pointLight.color == vec3( 0.0 ) ) break; // the slots in use come first
		getPointLightInfo( pointLight, geometryPosition, directLight );
		if ( directLight.visible ) RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}`);
}

const lamps = [], spots = [];
export class PointLight extends THREE.PointLight {
  constructor(...a) { super(...a); this.layers.set(HIDDEN_LAYER); lamps.push(this); }
}
export class SpotLight extends THREE.SpotLight {
  constructor(...a) { super(...a); this.layers.set(HIDDEN_LAYER); spots.push(this); }
}

// Anything smaller than this isn't drawn. Outlines are thin, so they go a little sooner than what they surround.
const MIN_SIZE = 1 / 240, MIN_INK_SIZE = 1 / 40; // of the height of the screen
const eye = new THREE.Vector3(), sphere = new THREE.Sphere();
let zoom = 0; // how much of the screen's height something 1 across fills at a distance of 1 (0: draw everything)
THREE.Frustum.prototype.intersectsObject = function (o) {
  if (picky && o._okFor !== o.material && !shaderReady(o)) return false;
  if (o._always || everything) return true;
  const own = o.boundingSphere;
  if (own !== undefined) {
    if (own === null) o.computeBoundingSphere();
    sphere.copy(o.boundingSphere).applyMatrix4(o.matrixWorld);
  } else {
    const g = o.geometry;
    if (g.boundingSphere === null) g.computeBoundingSphere();
    sphere.copy(g.boundingSphere).applyMatrix4(o.matrixWorld);
  }
  if (zoom > 0 && !o.isPoints && tooSmall(o.material)) return false;
  return this.intersectsSphere(sphere);
};
const inFrustum = THREE.Frustum.prototype.intersectsSprite;
THREE.Frustum.prototype.intersectsSprite = function (o) { // embers, sparks and flames far away
  if (picky && o._okFor !== o.material && !shaderReady(o)) return false;
  if (o._always) return true;
  if (zoom > 0 && o.material.sizeAttenuation && o.matrixWorld.getMaxScaleOnAxis() * 1.42 * zoom / MIN_SIZE < at.setFromMatrixPosition(o.matrixWorld).distanceTo(eye)) return false;
  return inFrustum.call(this, o);
};
function tooSmall(m) { // for what is in `sphere`
  const size = sphere.radius * 2 * zoom / (m.side === THREE.BackSide && m.isMeshBasicMaterial ? MIN_INK_SIZE : MIN_SIZE);
  return size * size < sphere.center.distanceToSquared(eye);
}

const view = new THREE.Frustum(), viewMatrix = new THREE.Matrix4(), at = new THREE.Vector3();
const near = [];
// Whether a lamp is in this scene and switched on, all the way up.
function lit(light, scene) {
  if (light.intensity <= 0) return false;
  let o = light;
  while (o.parent) { if (!o.visible) return false; o = o.parent; }
  return o === scene && o.visible;
}
function score(light) {
  at.setFromMatrixPosition(light.matrixWorld);
  const reach = light.distance;
  if (reach > 0) {
    sphere.center.copy(at); sphere.radius = reach;
    if (!view.intersectsSphere(sphere)) return 0;
  }
  const c = light.color, d = Math.max(1, at.distanceTo(eye) - (reach || 50) * 0.5);
  return light.intensity * (c.r + c.g + c.b) * (reach || 50) / (d * d) + 1e-9;
}
function fill(slot, light) {
  slot.color.copy(light.color); slot.intensity = light.intensity;
  slot.distance = light.distance; slot.decay = light.decay;
  slot.matrixWorld.copy(light.matrixWorld);
}

// Any other scene (inventory pictures, the hand) draws everything: without this it would be judged by how far the player
// last stood from the middle of the world, and small parts went missing from pictures taken far from there.
THREE.Scene.prototype.onBeforeRender = () => { zoom = 0; picky = null; };

// 7. Never waiting for a shader. The first time a kind of thing comes into view, its shader has to be made, which used to stop
//    the game for up to a quarter of a second. Now it is made in the background and the thing appears a moment later.
let picky = null; // the scene being drawn, if its things may be left out until their shaders are ready
const MAPS = ['map', 'normalMap', 'bumpMap', 'emissiveMap', 'alphaMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'envMap', 'lightMap', 'displacementMap', 'specularMap', 'gradientMap', 'clearcoatMap', 'transmissionMap'];
function looksOf(m) { // everything about a material that ends up in the code of its shader
  return [m.constructor.name, m.type, m.side, m.transparent, m.blending, m.flatShading, m.vertexColors, m.fog, m.toneMapped, m.alphaTest > 0, m.alphaHash, m.dithering, m.premultipliedAlpha,
    m.sizeAttenuation, m.forceSinglePass, m.clearcoat > 0, m.transmission > 0, m.iridescence > 0, m.sheen > 0, m.anisotropy > 0, m.dispersion > 0, m.ior, m.combine,
    ...MAPS.map((k) => (m[k] ? `${m[k].channel}${m[k].mapping}${m[k].colorSpace}` : 0)), m.isShaderMaterial ? m.vertexShader + m.fragmentShader + JSON.stringify(m.defines ?? 0) : 0,
    Object.hasOwn(m, 'onBeforeCompile') ? m.customProgramCacheKey() : 0].join('|');
}
function shapeOf(o) {
  const g = o.geometry;
  return `${o.isBatchedMesh ? 'B' : o.isInstancedMesh ? 'I' : o.isSkinnedMesh ? 'S' : o.type}${!!o.instanceColor}${!!o.morphTexture}${Object.keys(g.attributes).map((n) => n + g.attributes[n].itemSize)}${Object.keys(g.morphAttributes).map((n) => n + g.morphAttributes[n].length)}`;
}
const needs = (o) => { const shape = shapeOf(o); return [].concat(o.material).filter(Boolean).map((m) => looksOf(m) + shape); };
// Draws with fn while nothing is left out, wherever it is: everything a place has is then on the graphics card for good.
let everything = false;
export function drawEverything(fn) { everything = true; try { fn(); } finally { everything = false; } }
// Things that are always drawn (frustumCulled = false) would skip that question, so they are marked here instead.
// See-through things seen from both sides are drawn in one go: two goes rebuilt their shader twice every frame.
function settle(o) {
  if (!o.frustumCulled) o._always = o.frustumCulled = true;
  const m = o.material;
  if (o.isMesh && m.transparent && m.side === THREE.DoubleSide && !m.depthWrite) m.forceSinglePass = true;
}
const culled = (o) => o.frustumCulled && !o._always;
const made = new WeakMap(); // scene -> the kinds of shader it has ready
function shaderReady(o) {
  const ready = picky.ready, kinds = needs(o);
  if (kinds.every((k) => ready.has(k))) {
    // An outline waits for whatever it goes round, or that would be a black shape for a moment.
    if (o.material.side === THREE.BackSide && o.material.isMeshBasicMaterial && (picky.busy || picky.wanted.length)) return false;
    o._okFor = o.material; return true;
  }
  if (!picky.asked.has(kinds.join())) { picky.asked.add(kinds.join()); picky.wanted.push([o, kinds]); }
  return false;
}
// Asks for the ones that were missing, a few at a time, once the picture is finished.
function makeWanted(renderer, scene, camera, s) {
  if (!s.wanted.length || s.busy) return;
  s.busy = true;
  queueMicrotask(() => {
    const some = s.wanted.splice(0, 4);
    const done = () => { clearTimeout(late); for (const [, kinds] of some) for (const k of kinds) s.ready.add(k); s.busy = false; };
    const late = setTimeout(done, 4000); // never leave something out for good
    try {
      renderer.compileAsync({ traverse: (fn) => some.forEach(([o]) => fn(o)), traverseVisible() {} }, camera, scene).then(done, done);
    } catch { done(); }
  });
}

// Gives a scene its light slots. Call once for every scene drawn with the main renderer.
export function setUpScene(scene) {
  const fixed = (l) => { l.matrixAutoUpdate = l.matrixWorldAutoUpdate = false; l.intensity = 0; scene.add(l); return l; };
  const slots = Array.from({ length: SLOTS }, () => fixed(new THREE.PointLight(0xffffff, 0, 1)));
  const spot = fixed(new THREE.SpotLight(0xffffff, 0, 1));
  const culler = createCuller(scene);
  spot.target.matrixAutoUpdate = spot.target.matrixWorldAutoUpdate = false;
  const shaders = { ready: new Set(), asked: new Set(), wanted: [], busy: false };
  made.set(scene, shaders);
  scene.onAfterRender = (renderer, _scene, camera) => { culler.after(); picky = null; makeWanted(renderer, scene, camera, shaders); };
  scene.onBeforeRender = (renderer, _scene, camera) => {
    culler.after(); // (only does anything if the last picture was cut short)
    eye.setFromMatrixPosition(camera.matrixWorld);
    view.setFromProjectionMatrix(viewMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    zoom = camera.isPerspectiveCamera ? camera.projectionMatrix.elements[5] * 0.5 : 0;
    picky = shaders.ready.size && !everything ? shaders : null; // (not before the first ones were made)
    near.length = 0;
    for (const light of lamps) {
      if (!lit(light, scene)) continue;
      const s = score(light);
      if (s > 0) near.push([s, light]);
    }
    near.sort((a, b) => b[0] - a[0]);
    for (let i = 0; i < SLOTS; i++) { if (i < near.length) fill(slots[i], near[i][1]); else slots[i].intensity = 0; }
    spot.intensity = 0;
    for (const light of spots) {
      if (!lit(light, scene) || !score(light)) continue;
      fill(spot, light); spot.angle = light.angle; spot.penumbra = light.penumbra;
      spot.target.matrixWorld.copy(light.target.matrixWorld);
      break;
    }
    culler.before(renderer, camera); // last: the lamps above count even when what they hang on is out of sight
  };
  return culler;
}

// Makes the shaders for everything that can be seen from here ready in the background, without freezing the game.
// Whole places that are hidden now (marked userData.place) are left out: they get their turn when the player goes there.
export function compileScene(renderer, scene, camera) {
  scene._crowds?.();
  const seen = new Set(), kinds = [];
  const visit = (o, fn) => {
    if (!o.visible && (o.userData.place || o.userData.castleInterior)) return;
    if (o.material && o.geometry) { // things that share a material usually share its shader: asking once is enough
      settle(o);
      const g = o.geometry, kind = `${o.type}${!!o.isBatchedMesh}${!!o.instanceColor}${Object.keys(g.attributes).map((n) => n + g.attributes[n].itemSize)}${Object.keys(g.morphAttributes)}`;
      const key = [].concat(o.material).map((m) => m.uuid).join() + kind;
      if (!seen.has(key)) { seen.add(key); kinds.push(...needs(o)); fn(o); }
    }
    for (const c of o.children) visit(c, fn);
  };
  return renderer.compileAsync({ traverse: (fn) => visit(scene, fn), traverseVisible() {} }, camera, scene)
    .then((r) => { for (const k of kinds) made.get(scene)?.ready.add(k); return r; });
}

// The same for one place that is still hidden, a few things per step (for ahead.js), so going there later doesn't wait for
// anything. Its pictures are sent to the graphics card as well.
export function* compileAhead(renderer, scene, camera, place) {
  const seen = new Set(), some = [], pictures = new Set();
  const all = [];
  place.traverse((o) => { if (o.material && o.geometry) all.push(o); });
  for (const o of all) {
    settle(o);
    const kinds = needs(o);
    for (const m of [].concat(o.material)) for (const k of MAPS) if (m[k]?.image && !m[k].isRenderTargetTexture) pictures.add(m[k]);
    if (kinds.every((k) => seen.has(k) || made.get(scene).ready.has(k))) continue;
    for (const k of kinds) seen.add(k);
    some.push([o, kinds]);
  }
  yield;
  while (some.length) {
    const few = some.splice(0, 2);
    renderer.compileAsync({ traverse: (fn) => few.forEach(([o]) => fn(o)), traverseVisible() {} }, camera, scene)
      .then(() => { for (const [, kinds] of few) for (const k of kinds) made.get(scene).ready.add(k); }).catch(() => {});
    yield;
  }
  for (const t of pictures) { if (t.version > 0) renderer.initTexture(t); yield; }
}

// 3b. The order solid things are drawn in: everything that uses the same shader together, then the same material, then
//     front to back. Going to and fro between shaders was over a quarter of the work of drawing a view outdoors.
const kinds = new Map();
function kindOf(m) {
  if (m._kind !== undefined && m._kindOf === m.version) return m._kind;
  const key = [m.constructor.name, m.type, m.side, m.flatShading, m.vertexColors, m.fog, m.toneMapped, m.alphaTest > 0, m.dithering, m.map?.colorSpace, m.normalMap, m.bumpMap,
    m.emissiveMap, m.alphaMap, m.roughnessMap, m.metalnessMap, m.aoMap, m.envMap, m.type === 'ShaderMaterial' && m.fragmentShader,
    Object.hasOwn(m, 'onBeforeCompile') && m.customProgramCacheKey()].map((v) => (v?.isTexture ? 1 : v ?? 0)).join('|');
  // Things with a picture on them come last: signs and labels lie a hair in front of a board, and from far off, where the
  // graphics card can't tell which of the two is nearer, the later one shows.
  if (!kinds.has(key)) kinds.set(key, kinds.size + (m.map || m.isShaderMaterial ? 1e5 : 0));
  m._kindOf = m.version;
  return (m._kind = kinds.get(key));
}
export function byShader(a, b) {
  if (a.groupOrder !== b.groupOrder) return a.groupOrder - b.groupOrder;
  if (a.renderOrder !== b.renderOrder) return a.renderOrder - b.renderOrder;
  const p = a.material, q = b.material;
  if (p !== q) return kindOf(p) - kindOf(q) || p.id - q.id;
  if (a.materialVariant !== b.materialVariant) return a.materialVariant - b.materialVariant;
  return a.z - b.z || a.id - b.id;
}

// 4. Copying a shape. three.js's own clone() first builds a whole default sphere (or cylinder...) only to throw it away,
//    which was most of the work in loading, baking and building the castle.
const slowClone = THREE.BufferGeometry.prototype.clone;
THREE.BufferGeometry.prototype.clone = function () {
  if (this.isInstancedBufferGeometry) return slowClone.call(this);
  const g = new THREE.BufferGeometry().copy(this);
  if (this.parameters !== undefined) g.parameters = { ...this.parameters };
  return g;
};

// 4b. Many things of one material, of whatever shapes, drawn in one go: know(shape) prepares for it; then for each picture
//     put(shape, where) for every one there is to be drawn, and done(). It has its own copy of the material (used both ways, a
//     material is slow), which follows the original's colour and glow.
export function createBatch(parent, from) {
  const material = from.clone(), parts = new Map(); // layout of the shapes' data -> one mesh for them all
  const layoutOf = (g) => (g._layout ??= !!g.index + Object.entries(g.attributes).map(([n, a]) => n + a.itemSize + a.array.constructor.name + a.normalized).sort().join());
  function know(g) {
    const layout = layoutOf(g), verts = g.attributes.position.count, index = g.index ? g.index.count : 0;
    let p = parts.get(layout);
    if (!p) {
      const mesh = new THREE.BatchedMesh(16, verts * 2, index * 2, material);
      mesh.perObjectFrustumCulled = mesh.sortObjects = mesh.frustumCulled = mesh.matrixAutoUpdate = mesh.matrixWorldAutoUpdate = mesh.visible = false;
      mesh.raycast = () => {}; settle(mesh);
      mesh.userData.noInk = mesh.userData.outline = true;
      parts.set(layout, p = { mesh, shapes: new Map(), n: 0 }); parent.add(mesh);
    }
    let e = p.shapes.get(g);
    if (!e) {
      const m = p.mesh;
      if (m.unusedVertexCount < verts || m.unusedIndexCount < index) m.setGeometrySize((m._maxVertexCount + verts) * 2, (m._maxIndexCount + index) * 2);
      p.shapes.set(g, e = { p, shape: m.addGeometry(g), copies: [], n: 0, shown: 0 });
    }
    return e;
  }
  return {
    know,
    put(g, matrix) {
      const e = parts.get(layoutOf(g))?.shapes.get(g) ?? know(g), m = e.p.mesh;
      if (e.n === e.copies.length) {
        if (m.instanceCount === m.maxInstanceCount) m.setInstanceCount(m.maxInstanceCount * 2);
        e.copies.push(m.addInstance(e.shape));
      }
      m.setMatrixAt(e.copies[e.n++], matrix); e.p.n++;
    },
    done() {
      for (const p of parts.values()) {
        p.mesh.visible = p.n > 0;
        if (p.n > 0) for (const e of p.shapes.values()) {
          while (e.shown < e.n) p.mesh.setVisibleAt(e.copies[e.shown++], true);
          while (e.shown > e.n) p.mesh.setVisibleAt(e.copies[--e.shown], false);
          e.n = 0;
        }
        p.n = 0;
      }
      material.color.copy(from.color);
      if (from.emissive) { material.emissive.copy(from.emissive); material.emissiveIntensity = from.emissiveIntensity; }
    },
  };
}

// 5. Still things keep their place in the world without working it out again every frame. Normally three.js rebuilds
//    the matrices of all of its thousands of objects each frame, though only a few of them move.
//    Whole groups that have been still for a while ("asleep"), or are out of sight, are only looked at every few frames.
let moves = 0, tick = 0, drawing = false;
const REST = 4;
THREE.Object3D.prototype.updateMatrixWorld = function (force) {
  if (this.matrixAutoUpdate) {
    const p = this.position, q = this.quaternion, s = this.scale, was = this._was;
    if (was === undefined || was[0] !== p.x || was[1] !== p.y || was[2] !== p.z
      || was[3] !== q._x || was[4] !== q._y || was[5] !== q._z || was[6] !== q._w
      || was[7] !== s.x || was[8] !== s.y || was[9] !== s.z || this._wasIn !== this.parent || this.pivot) {
      this.updateMatrix(); // also marks the world matrix as out of date
      const w = was || (this._was = new Float64Array(10));
      w[0] = p.x; w[1] = p.y; w[2] = p.z; w[3] = q._x; w[4] = q._y; w[5] = q._z; w[6] = q._w; w[7] = s.x; w[8] = s.y; w[9] = s.z;
      this._wasIn = this.parent;
      moves++;
    }
  } else if (this._was !== undefined) this._was = undefined; // set by hand: start afresh once it isn't any more
  if (this.matrixWorldNeedsUpdate || force) {
    if (this.matrixWorldAutoUpdate === true) {
      if (this.parent === null) this.matrixWorld.copy(this.matrix);
      else this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix);
    }
    this.matrixWorldNeedsUpdate = false;
    force = true;
  }
  const children = this.children;
  for (let i = 0, l = children.length; i < l; i++) {
    const child = children[i];
    if (!force && !child.visible) continue; // hidden things catch up when they are shown
    const c = drawing && !force ? child._cluster : undefined;
    if (c === undefined || child.userData.rushing) child.updateMatrixWorld(force);
    else if (child.resting === true && c.seen && c.measured > 0) continue; // (set by whoever moves it)
    else if ((c.seen && (c.awake > tick || child.resting === false)) || (tick + c.turn) % REST === 0) {
      const before = moves;
      child.updateMatrixWorld(false);
      if (moves !== before) c.awake = tick + 40;
      c.late = false;
    } else c.late = true;
  }
};


// 6. Not drawing what can't be seen. The scene is divided into clusters: a house, a creature, a stall. A cluster that is
//    out of view is skipped in one go instead of part by part. One that is in view but behind something (a wall, a
//    building) is found by asking the graphics card: after everything solid is drawn, an invisible box around the
//    cluster is tested against the picture, and if not one pixel of the box would show, the cluster isn't drawn until
//    one does. Boxes are a bit bigger than what's inside, so things are back before they come round a corner.
//    Clusters are found by themselves, so anything added to the scene joins in without doing anything for it.
const MIN_MESHES = 3, BIG = 26, MANY = 40, LOOK_AGAIN = 45, MARGIN = 0.6;
const boxShape = new THREE.BoxGeometry(1, 1, 1);
const box3 = new THREE.Box3(), inverse = new THREE.Matrix4(), relative = new THREE.Matrix4(), point = new THREE.Vector3();
let ids = 0;

function createCuller(scene) {
  let mine = 0, clusters = [], tests = null, sky = null, gl = null, round = 0;
  const hidden = [], lastEye = new THREE.Vector3(1e9, 0, 0), lastTurn = new THREE.Quaternion(), spare = [];
  let turned = 0, drift = 0;
  const invisible = { colorWrite: false, depthWrite: false };

  const update = scene.updateMatrixWorld;
  scene.updateMatrixWorld = function (force) {
    tick = ++mine; drawing = true;
    try { update.call(this, force); } finally { drawing = false; }
  };

  // Crowds: creatures that are copies of each other (`userData.crowd` on each one's root) aren't drawn one by one. All the
  // heads that are the same are drawn together, all the left arms, and so on, each where its own creature has it now.
  const crowds = new THREE.Group(), batches = new Map(), inCrowd = [];
  crowds.name = 'crowds'; crowds.userData.anyZone = crowds.userData.noInk = true; crowds.matrixWorldAutoUpdate = false;
  scene.add(crowds);
  const ordinary = (o) => o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && !Array.isArray(o.material) && !o.material.transparent && !o.renderOrder
    && culled(o) && !o.morphTargetInfluences?.length && !Object.hasOwn(o, 'onBeforeRender') && !Object.hasOwn(o.material, 'onBeforeCompile');
  function batchOf(o) {
    if (!batches.has(o.material)) batches.set(o.material, createBatch(crowds, o.material));
    return batches.get(o.material);
  }
  // Makes them ready beforehand, so that their shaders are too.
  scene._crowds = () => {
    const ready = (o) => { if (ordinary(o)) batchOf(o).know(o.geometry); for (const k of o.children) ready(k); };
    const look = (o) => { if (o.userData.crowd) ready(o); else for (const k of o.children) look(k); };
    look(scene);
  };
  const isOrdinary = (o) => { if ((o.isMesh || o.isSprite || o.isLine || o.isPoints) && !ordinary(o)) return false; for (const k of o.children) if (!isOrdinary(k)) return false; return true; };
  function join(c, o) {
    if (!o.visible) return;
    if (o.isMesh || o.isSprite || o.isLine || o.isPoints) {
      if (!ordinary(o)) { c.crowd = false; return; } // something special was put on it: it is drawn by itself from now on
      const g = o.geometry;
      if (g.boundingSphere === null) g.computeBoundingSphere();
      sphere.copy(g.boundingSphere).applyMatrix4(o.matrixWorld);
      if (zoom <= 0 || !tooSmall(o.material)) {
        batchOf(o).put(g, o.matrixWorld);
      }
    }
    for (const k of o.children) join(c, k);
  }
  function drawCrowds() {
    for (const c of inCrowd) {
      let up = c.o; while (up !== null && up.visible) up = up.parent;
      if (up !== null) continue; // it, or the place it is in, is hidden
      join(c, c.o);
      c.o.visible = false; hidden.push(c.o);
    }
    inCrowd.length = 0;
    for (const b of batches.values()) b.done();
  }

  const sphereOf = (c) => at.setFromMatrixPosition(c.o.matrixWorld).distanceToSquared(eye);
  // The size of a cluster, in its own space (so it can walk about without being measured again).
  function measure(c) {
    c.box.makeEmpty(); c.fixed = true;
    inverse.copy(c.o.matrixWorld).invert();
    const add = (o) => {
      if (!o.visible) return;
      if (o.userData.within) { /* measured with the rest of what it hangs on */ }
      else if (o.isMesh || o.isLine || o.isPoints) {
        const g = o.geometry;
        if (o.isInstancedMesh) { o.computeBoundingBox(); box3.copy(o.boundingBox); }
        else { if (g.boundingBox === null) g.computeBoundingBox(); box3.copy(g.boundingBox); }
        if (!box3.isEmpty()) c.box.union(box3.applyMatrix4(relative.multiplyMatrices(inverse, o.matrixWorld)));
      } else if (o.isSprite) {
        const s = o.matrixWorld.getMaxScaleOnAxis() / Math.max(1e-6, c.o.matrixWorld.getMaxScaleOnAxis());
        point.setFromMatrixPosition(o.matrixWorld).applyMatrix4(inverse);
        c.box.expandByPoint(point.addScalar(s)); c.box.expandByPoint(point.addScalar(-2 * s));
      }
      for (const k of o.children) add(k);
    };
    add(c.o);
    c.count = c.meshes; c.measured = tick;
  }

  // Divides what is visible now into clusters. Ones that already exist are kept.
  function find() {
    const next = [];
    const sizes = new Map();
    const count = (o) => { // how many things to draw are in here; NaN when one of them must always be drawn
      if (!o.visible) return 0;
      let n = 0;
      if (o.isMesh || o.isLine || o.isPoints || o.isSprite) { settle(o); n = culled(o) || o.userData.within ? 1 : NaN; } // within: never leaves what it hangs on
      for (const c of o.children) n += count(c);
      sizes.set(o, n);
      return n;
    };
    count(scene);
    const visit = (o, parent) => {
      const n = sizes.get(o);
      if (n === undefined || o === tests || o === crowds || (n < MIN_MESHES && !(n > 0 && o.userData.crowd))) { if (o._cluster) o._cluster = undefined; return; }
      let c = o._cluster;
      if (!Number.isNaN(n) && o.parent !== null && !o.userData.place) {
        if (!c) {
          c = o._cluster = { o, id: ids++, turn: 0, box: new THREE.Box3(), sphere: new THREE.Sphere(), awake: tick + 40, seen: true, late: false,
            count: -1, measured: 0, meshes: n, behind: false, misses: 0, query: null, asked: false, parent, mesh: null, inView: false, solid: true };
          measureLater.push(c);
        }
        c.meshes = n; c.parent = parent;
        c.crowd = o.userData.crowd === true && isOrdinary(o);
        c.turn = parent ? parent.turn : c.id; // the same turn as what it is inside, or its turn would never come
        if (c.count >= 0) {
          const s = c.box.isEmpty() ? 0 : c.box.min.distanceTo(c.box.max) * o.matrixWorld.getMaxScaleOnAxis();
          c.solid = s < BIG * 2; c.big = s > BIG;
          if (!c.crowd && (s > BIG || n > MANY)) { next.push(c); for (const k of o.children) visit(k, c); return; }
        }
        next.push(c);
        const clear = (k) => { for (const q of k.children) { if (q._cluster) q._cluster = undefined; clear(q); } };
        if (c.count < 0) clear(o);
        return;
      }
      if (c) o._cluster = undefined;
      for (const k of o.children) visit(k, parent);
    };
    const measureLater = [];
    visit(scene, null);
    for (const c of measureLater) measure(c);
    for (const c of clusters) if (c.o._cluster !== c) drop(c);
    clusters = next.filter((c) => c.o._cluster === c);
    round = tick + (measureLater.length ? 2 : LOOK_AGAIN); // new big ones are divided further next time
  }
  function drop(c) {
    if (c.mesh) { c.mesh.visible = false; spare.push(c.mesh); c.mesh = null; }
    if (c.query) { gl.deleteQuery(c.query); c.query = null; }
  }

  // The invisible boxes. Drawn after everything solid and before anything see-through, so windows never hide things.
  function setUp(renderer) {
    gl = renderer.getContext();
    tests.visible = true;
  }
  const boxMat = new THREE.MeshBasicMaterial({ ...invisible, side: THREE.DoubleSide, fog: false });
  tests = new THREE.Object3D();
  tests.userData.anyZone = tests.userData.noMap = tests.userData.noInk = true; tests.name = 'cullTests';
  const ask = (m, c) => {
    m.onBeforeRender = () => { if (!gl || c().asked) return; const t = c(); t.query ||= gl.createQuery(); gl.beginQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE, t.query); t.open = true; };
    m.onAfterRender = () => { const t = c(); if (t.open) { gl.endQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE); t.open = false; t.asked = true; t.askedAt = tick; } };
  };
  function testMesh() {
    if (spare.length) return spare.pop();
    const m = new THREE.Mesh(boxShape, boxMat);
    m.renderOrder = 1e6; m.frustumCulled = false; m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false; m.visible = false; m.raycast = () => {};
    m.userData.noInk = true;
    ask(m, () => m.cluster);
    tests.add(m);
    return m;
  }
  // The same question about whatever is outside this whole scene: is there a gap left in the picture to see it through?
  const gap = { query: null, asked: false, misses: 0, behind: false };
  sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ ...invisible, side: THREE.DoubleSide,
    vertexShader: 'void main() { gl_Position = vec4( position.xy, 1.0, 1.0 ); }', fragmentShader: 'void main() { gl_FragColor = vec4( 1.0 ); }' }));
  sky.renderOrder = 1e6; sky.frustumCulled = false; sky.raycast = () => {}; sky.userData.noInk = true;
  ask(sky, () => gap);
  tests.add(sky, testMesh());
  scene.add(tests);

  // Creatures in the middle of a leap (`userData.rushing`) move too fast for answers that are a few frames old: they are never
  // taken to be behind something.
  const rushing = (c) => { for (let k = c; k; k = k.parent) if (k.o.userData.rushing) return true; return false; };
  // Whether something in view is partly past the left, right, top or bottom of the screen.
  const cutOff = (s) => { for (let i = 0; i < 4; i++) if (view.planes[i].distanceToPoint(s.center) < s.radius) return true; return false; };
  function answer(t) {
    if (!t.asked || !gl.getQueryParameter(t.query, gl.QUERY_RESULT_AVAILABLE)) return;
    t.asked = false;
    if (gl.getQueryParameter(t.query, gl.QUERY_RESULT)) { t.behind = false; t.misses = 0; }
    else if (++t.misses >= 2) t.behind = true;
  }

  const culler = {
    on: true, occlusion: true,
    get outsideHidden() { return culler.on && culler.occlusion && gap.behind; },
    get stats() { return { clusters: clusters.length, inView: clusters.filter((c) => c.inView).length, behind: clusters.filter((c) => c.inView && c.behind).length }; },
    before(renderer, camera) {
      if (!culler.on) { tests.visible = crowds.visible = false; return; }
      crowds.visible = true;
      const main = camera.isPerspectiveCamera && renderer.getRenderTarget() === null;
      if (!gl) setUp(renderer);
      if (main && tick >= round) find();
      const occlusion = main && culler.occlusion;
      const jumped = occlusion && lastEye.distanceToSquared(eye) > 6;
      // Turning brings things in from the edge of the screen, and all that is known about something cut off by the edge is
      // that the part in view was covered. So while the view turns those are drawn anyway.
      // (It counts as turning for a little longer: a mouse doesn't report every frame.)
      if (main && Math.abs(lastTurn.dot(camera.quaternion)) < 0.999999) turned = tick;
      const turning = occlusion && tick - turned < 10;
      // Walking brings things out from behind others, the sooner the further away they are. The answers from the graphics
      // card are a few frames old, so the boxes grow by about as much as could have come out since.
      if (main && !jumped) drift = Math.max(Math.min(0.5, lastEye.distanceTo(eye)), drift * 0.85);
      const moving = drift > 0.004;
      if (main) { lastEye.copy(eye); lastTurn.copy(camera.quaternion); }
      tests.visible = occlusion;
      if (occlusion) {
        answer(gap);
        if (jumped || turning || gap.misses < 12) { gap.behind = false; if (jumped || turning) gap.misses = 0; }
        sky.visible = !gap.asked;
      }
      for (const c of clusters) {
        const o = c.o;
        if (main && c.mesh) c.mesh.visible = false;
        if (!o.visible || o._cluster !== c || (c.parent && c.parent.gone === tick && main)) { if (main) { c.seen = false; c.gone = tick; } continue; }
        if (main && c.count >= 0 && (c.count !== c.meshes || (c.awake > tick && (tick + c.id) % (sphereOf(c) > 1600 ? 24 : 8) === 0))) measure(c);
        if (c.box.isEmpty()) { if (main) c.seen = true; continue; }
        c.box.getBoundingSphere(sphere);
        const scale = o.matrixWorld.getMaxScaleOnAxis();
        sphere.center.applyMatrix4(o.matrixWorld); sphere.radius = sphere.radius * scale + (c.big ? 3 : MARGIN);
        let show = view.intersectsSphere(sphere);
        // `userData.upTo`: things inside a building, which can't be made out from further away than this.
        if (show && o.userData.upTo && zoom > 0 && sphere.center.distanceTo(eye) - sphere.radius > o.userData.upTo) show = false;
        if (show && zoom > 0) { const size = sphere.radius * 2 * zoom / MIN_SIZE; show = size * size >= sphere.center.distanceToSquared(eye); }
        if (main) {
          if (show && occlusion && c.solid && !c.crowd) {
            answer(c);
            if (jumped || !c.inView) { c.behind = false; c.misses = c.inView ? 0 : 1; }
            if (turning && c.behind && cutOff(sphere)) { c.behind = false; c.misses = 1; }
            // From inside the box (or right up against it) there is nothing to test.
            point.copy(eye).applyMatrix4(inverse.copy(o.matrixWorld).invert());
            const wide = MARGIN + Math.min(12, sphere.center.distanceTo(eye) * drift * 0.75), room = (wide + 0.4) / scale;
            if (c.box.distanceToPoint(point) < room || rushing(c)) { c.behind = false; c.misses = 0; }
            else if (!c.asked && c.meshes > 3 && (c.behind ? moving || (tick + c.id) % 3 === 0 : c.misses || (tick + c.id) % 8 === 0)) {
              const m = c.mesh ||= testMesh(); m.cluster = c;
              c.box.getSize(m.scale).addScalar(2 * wide / scale); c.box.getCenter(m.position);
              m.matrix.makeScale(m.scale.x, m.scale.y, m.scale.z).setPosition(m.position);
              m.matrixWorld.multiplyMatrices(o.matrixWorld, m.matrix);
              m.visible = true;
            }
          }
          c.inView = show;
          if (show && c.behind && occlusion && !c.crowd) show = false;
          c.seen = show;
          if (!show) c.gone = tick;
          else if (c.late && c.awake > tick) { drawing = true; o.updateMatrixWorld(false); drawing = false; c.late = false; }
        }
        if (!show) { o.visible = false; hidden.push(o); } else if (c.crowd) inCrowd.push(c);
      }
      drawCrowds();
    },
    after() {
      for (const o of hidden) o.visible = true;
      hidden.length = 0;
    },
  };
  return culler;
}
