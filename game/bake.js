import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Speed: merges the still parts of a finished model (after its ink outlines are added) into one mesh per material,
// so a house costs a handful of draw calls instead of hundreds. It looks exactly the same.
// Left alone, so they can still move, hide or be found: anything in `keep` (and what's inside it), named objects,
// hidden ones, transparent materials, and anything that isn't a plain mesh.
// Only call this on things that never change after they are built.
//
// Parts that differ only in colour, glow, roughness, metalness and the (small, repeating) picture on them are merged too: all
// of that goes into the mesh itself and they all share one material (`Paint`). Changing the colour, glow or picture of a part's
// own material later still works (see `repaint`), but its other settings don't, and nor does sliding its picture along. For
// that, or if the code looks for a part by its material after baking, set `material.userData.own = true` to keep it apart.
// See-through materials, and big pictures (signs), are only merged with their own kind.
const PICTURES = ['map', 'normalMap', 'bumpMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'alphaMap', 'aoMap', 'lightMap', 'displacementMap', 'envMap', 'gradientMap', 'specularMap'];
// All the small pictures live on one stack of sheets, so that changing picture doesn't need another draw call. Sheet 0 is plain.
const SHEET = 256, SHEETS = 200;
const stack = new THREE.DataArrayTexture(new Uint8Array(SHEET * SHEET * 4 * SHEETS), SHEET, SHEET, SHEETS);
stack.data = stack.image.data; stack.data.fill(255, 0, SHEET * SHEET * 4);
stack.colorSpace = THREE.SRGBColorSpace; stack.wrapS = stack.wrapT = THREE.RepeatWrapping; stack.anisotropy = 2;
stack.magFilter = THREE.LinearFilter; stack.minFilter = THREE.LinearMipmapLinearFilter; stack.generateMipmaps = true; stack.addLayerUpdate(0); stack.needsUpdate = true;
const sheets = new Map(); // picture (its canvas) -> number of its sheet
let used = 1, pen = null;
const canStack = (t) => t.isCanvasTexture && t.wrapS === THREE.RepeatWrapping && t.wrapT === THREE.RepeatWrapping && t.magFilter === THREE.LinearFilter && t.colorSpace === THREE.SRGBColorSpace
  && !t.channel && t.flipY && t.image?.width > 0 && t.image.width <= SHEET && t.image.height <= SHEET && (sheets.has(t.image) || used < SHEETS);
function drawSheet(t, n) {
  if (!pen) { const c = document.createElement('canvas'); c.width = c.height = SHEET; pen = c.getContext('2d', { willReadFrequently: true }); pen.setTransform(1, 0, 0, -1, 0, SHEET); }
  pen.clearRect(0, 0, SHEET, SHEET); pen.drawImage(t.image, 0, 0, SHEET, SHEET);
  stack.data.set(pen.getImageData(0, 0, SHEET, SHEET).data, n * SHEET * SHEET * 4);
  stack.addLayerUpdate(n); stack.needsUpdate = true;
}
function sheetOf(t) {
  if (!sheets.has(t.image)) { sheets.set(t.image, used); drawSheet(t, used++); }
  return sheets.get(t.image);
}
// An ordinary material, except that these come from the mesh, like its colour: how rough and metallic it is and which
// picture it has (`surf`), and how it glows (`glow`).
class Paint extends THREE.MeshStandardMaterial {
  onBeforeCompile(s) {
    s.uniforms.stack = { value: stack };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 surf, glow;\nvarying vec3 vSurf, vGlow;\nvarying vec2 vAt;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf = surf; vGlow = glow; vAt = uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSurf, vGlow;\nvarying vec2 vAt;\nuniform highp sampler2DArray stack;')
      .replace('#include <map_fragment>', 'diffuseColor *= texture(stack, vec3(vAt, floor(vSurf.z + 0.5)));')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vGlow;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vSurf.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurf.y;');
  }
  customProgramCacheKey() { return 'paint'; }
}
function paintKind(m) {
  if (m.userData.own || (m.type !== 'MeshStandardMaterial' && m.type !== 'MeshBasicMaterial')) return null;
  if (m.transparent || m.opacity !== 1 || !m.visible || m.wireframe || m.alphaTest || m.blending !== THREE.NormalBlending || !m.depthTest || !m.depthWrite
    || !m.colorWrite || m.stencilWrite || !m.fog || !m.toneMapped || m.clippingPlanes || Object.hasOwn(m, 'onBeforeCompile') || PICTURES.some((k) => m[k] && k !== 'map')) return null;
  if (m.map && (m.isMeshBasicMaterial || !canStack(m.map))) return null;
  if (m.map) sheetOf(m.map); // it has its place from here on
  return `${m.type}|${m.side}|${m.polygonOffset ? `${m.polygonOffsetFactor},${m.polygonOffsetUnits}` : ''}`;
}
const paints = new Map(); // kind -> the one material they share
function paintOf(kind, m) {
  if (!paints.has(kind)) {
    const c = m.isMeshBasicMaterial ? m.clone() : new Paint().copy(m);
    c.name = 'paint'; c.color.set(0xffffff); c.vertexColors = true; c.map = null; c.flatShading = false;
    if (c.emissive) { c.emissive.set(0); c.emissiveIntensity = 1; }
    paints.set(kind, c);
  }
  return paints.get(kind);
}
// Only what a painted part needs: positions, normals, its colour, glow and picture, and how rough and metallic it is.
function strip(g, m) {
  const plain = m.isMeshBasicMaterial, again = m instanceof Paint && g.attributes.surf; // (merged before)
  for (const n of Object.keys(g.attributes)) if (n !== 'position' && n !== 'color' && (plain || (n !== 'normal' && !(n === 'uv' && (m.map || again)) && !(again && (n === 'surf' || n === 'glow'))))) g.deleteAttribute(n);
  const n = g.attributes.position.count, own = m.vertexColors ? g.attributes.color : null, out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    out[i * 3] = m.color.r * (own ? own.getX(i) : 1); out[i * 3 + 1] = m.color.g * (own ? own.getY(i) : 1); out[i * 3 + 2] = m.color.b * (own ? own.getZ(i) : 1);
  }
  g.setAttribute('color', new THREE.BufferAttribute(out, 3));
  if (plain || again) return;
  const surf = new Float32Array(n * 3), glow = new Float32Array(n * 3), k = m.emissiveIntensity, uv = new Float32Array(n * 2);
  const sheet = m.map && g.attributes.uv ? sheetOf(m.map) : 0;
  for (let i = 0; i < n; i++) {
    surf[i * 3] = m.roughness; surf[i * 3 + 1] = m.metalness; surf[i * 3 + 2] = sheet;
    glow[i * 3] = m.emissive.r * k; glow[i * 3 + 1] = m.emissive.g * k; glow[i * 3 + 2] = m.emissive.b * k;
  }
  if (sheet) {
    if (m.map.matrixAutoUpdate) m.map.updateMatrix();
    const e = m.map.matrix.elements, a = g.attributes.uv;
    for (let i = 0; i < n; i++) { const x = a.getX(i), y = a.getY(i); uv[i * 2] = e[0] * x + e[3] * y + e[6]; uv[i * 2 + 1] = e[1] * x + e[4] * y + e[7]; }
  }
  g.setAttribute('surf', new THREE.BufferAttribute(surf, 3)); g.setAttribute('glow', new THREE.BufferAttribute(glow, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}
// If the game changes the colour, glow or picture of a part's own material, that part of the merged mesh is painted over.
function repaint(mesh, parts) {
  const seen = new Map();
  let at = 0;
  for (const { material: m, count } of parts) {
    if (!seen.has(m)) seen.set(m, { m, r: m.color.r, g: m.color.g, b: m.color.b, k: m.emissiveIntensity ?? 0, er: m.emissive?.r ?? 0, eg: m.emissive?.g ?? 0, eb: m.emissive?.b ?? 0, pic: m.map && sheets.has(m.map.image) ? m.map : null, v: m.map?.version, runs: [] });
    seen.get(m).runs.push([at, count]); at += count;
  }
  const list = [...seen.values()], before = mesh.onBeforeRender;
  mesh.onBeforeRender = function (...a) {
    for (const p of list) {
      const c = p.m.color, l = p.m.emissive;
      if (p.pic !== null && p.pic.version !== p.v) { p.v = p.pic.version; drawSheet(p.pic, sheets.get(p.pic.image)); }
      if (l !== undefined && (p.m.emissiveIntensity !== p.k || l.r !== p.er || l.g !== p.eg || l.b !== p.eb)) {
        const k = p.k = p.m.emissiveIntensity, a = mesh.geometry.attributes.glow;
        p.er = l.r; p.eg = l.g; p.eb = l.b;
        for (const [from, n] of p.runs) { for (let i = from; i < from + n; i++) a.setXYZ(i, l.r * k, l.g * k, l.b * k); a.addUpdateRange(from * 3, n * 3); }
        a.needsUpdate = true;
      }
      if (c.r === p.r && c.g === p.g && c.b === p.b) continue;
      const col = mesh.geometry.attributes.color;
      for (const [from, n] of p.runs) for (let i = from; i < from + n; i++) {
        col.setXYZ(i, p.r ? col.getX(i) / p.r * c.r : c.r, p.g ? col.getY(i) / p.g * c.g : c.g, p.b ? col.getZ(i) / p.b * c.b : c.b);
      }
      p.r = c.r; p.g = c.g; p.b = c.b; col.needsUpdate = true;
    }
    before.apply(this, a);
  };
}
// `set`: its own name for things in another scene (the room outside), as materials shared between scenes are slow.
export function bake(root, keep = [], set = '') {
  const skip = new Set(keep.filter(Boolean));
  const plain = (o) => o.type === 'Mesh' && !Array.isArray(o.material) && !o.material.transparent && !o.renderOrder
    && !Object.keys(o.geometry.morphAttributes || {}).length;
  // A mesh can be merged only if everything inside it can be merged too (removing it removes its children).
  const ok = new Map();
  const check = (o) => {
    let good = !skip.has(o) && !o.name && o.visible && (o === root || plain(o) || o.type === 'Group' || o.type === 'Object3D');
    for (const c of o.children) good = check(c) && good;
    ok.set(o, good);
    return good;
  };
  check(root);
  root.updateMatrixWorld(true);
  const toRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const sets = new Map(); // material + attribute layout -> meshes
  const collect = (o) => {
    for (const c of o.children) {
      if (!c.visible || skip.has(c) || c.name) continue;
      if (c.isMesh && ok.get(c)) {
        const g = c.geometry, layout = Object.entries(g.attributes)
          .map(([n, a]) => `${n}:${a.itemSize}:${a.array.constructor.name}:${a.normalized}`).sort().join(',');
        const kind = g.attributes.normal || c.material.isMeshBasicMaterial ? paintKind(c.material) : null;
        const key = kind && g.attributes.color?.itemSize !== 4 ? kind : `${c.material.uuid}|${layout}`;
        if (!sets.has(key)) sets.set(key, []);
        sets.get(key).push(c);
        collect(c); // its outline child is merged too
      } else collect(c);
    }
  };
  collect(root);
  const out = [], gone = new Set();
  for (const [key, meshes] of sets) {
    const kind = meshes[0].material.uuid !== key.slice(0, 36) ? key : null;
    if (meshes.length < 2) continue;
    // Things with a picture on them last: signs lie a hair in front of a board, and from far off the later one shows.
    if (kind) meshes.sort((a, b) => !!a.material.map - !!b.material.map);
    const geos = meshes.map((m) => {
      let g = m.geometry.clone();
      for (const n of Object.keys(g.attributes)) if (g.attributes[n].isInterleavedBufferAttribute) return null;
      if (kind && m.material.flatShading && g.attributes.normal) { if (g.index) g = g.toNonIndexed(); g.computeVertexNormals(); } // its facets become part of the shape
      if (!g.index) { const n = g.attributes.position.count, ix = new Uint32Array(n); for (let i = 0; i < n; i++) ix[i] = i; g.setIndex(new THREE.BufferAttribute(ix, 1)); }
      const mx = new THREE.Matrix4().multiplyMatrices(toRoot, m.matrixWorld);
      g.applyMatrix4(mx);
      if (mx.determinant() < 0) { // mirrored: keep the faces pointing out
        const ix = g.index.array;
        for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; }
      }
      g.groups = [];
      if (kind) strip(g, m.material);
      return g;
    });
    if (geos.includes(null)) continue;
    const geo = mergeGeometries(geos, false);
    if (!geo) continue;
    const mesh = new THREE.Mesh(geo, kind ? paintOf(set + kind, meshes[0].material) : meshes[0].material);
    if (kind) repaint(mesh, meshes.map((m, i) => ({ material: m.material, count: geos[i].attributes.position.count })));
    mesh.userData.noInk = mesh.userData.outline = true; // already outlined
    mesh.userData.baked = true;
    out.push(mesh);
    for (const m of meshes) gone.add(m);
  }
  // Anything left inside a merged mesh moves onto the root first, keeping where it is.
  for (const m of gone) for (const c of [...m.children]) if (!gone.has(c)) root.attach(c);
  for (const m of gone) m.parent.remove(m);
  for (const mesh of out) root.add(mesh);
  return gone.size;
}
