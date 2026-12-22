import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { CONFIG } from './config.js';

const F = CONFIG.floorY;
// foliage and tiny props don't block movement
const NON_SOLID = /leaf|fern|palm|ivy|monstera|blossom|stem|branch|stamen|cane|flowers|flame|candle|crystal|basil|pepperoni|cheese|sauce/i;
// structural parts that also stop the ghost (it floats through furniture)
const WALL_NODES = /^(Shell|Interior|Doors|Facade|Planter)$/;

function nodeChain(o) { const names = []; while (o) { names.push(o.name); o = o.parent; } return names; }

// merge world-space triangles of many meshes (instanced meshes expanded) into one BVH
function buildBVH(meshes) {
  let tri = 0;
  for (const m of meshes) { const g = m.geometry, n = (g.index ? g.index.count : g.attributes.position.count) / 3; tri += n * (m.isInstancedMesh ? m.count : 1); }
  const pos = new Float32Array(tri * 9); let o = 0;
  const v = new THREE.Vector3(), M = new THREE.Matrix4(), IM = new THREE.Matrix4();
  for (const m of meshes) {
    const g = m.geometry, p = g.attributes.position, idx = g.index;
    const n = idx ? idx.count : p.count;
    const reps = m.isInstancedMesh ? m.count : 1;
    for (let r = 0; r < reps; r++) {
      if (m.isInstancedMesh) { m.getMatrixAt(r, IM); M.multiplyMatrices(m.matrixWorld, IM); } else M.copy(m.matrixWorld);
      for (let i = 0; i < n; i++) { const k = idx ? idx.getX(i) : i; v.fromBufferAttribute(p, k).applyMatrix4(M); pos[o++] = v.x; pos[o++] = v.y; pos[o++] = v.z; }
    }
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.boundsTree = new MeshBVH(geo, { maxLeafTris: 8 });
  return geo;
}

export class World {
  constructor(scene, gltf) {
    this.scene = scene;
    this.root = gltf.scene;
    scene.add(this.root);
    this.root.updateMatrixWorld(true);
    this.emissive = [];
    const solid = [], walls = [];
    this.root.traverse(o => {
      if (!o.isMesh) return;
      o.frustumCulled = true;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) if (m.emissive && (m.emissive.r + m.emissive.g + m.emissive.b) > 0.01 && !m.userData.base) { m.userData.base = m.emissiveIntensity; this.emissive.push(m); }
      const name = mats[0]?.name || '';
      if (NON_SOLID.test(name)) return;
      solid.push(o);
      if (nodeChain(o).some(n => WALL_NODES.test(n))) walls.push(o);
    });
    this.collider = buildBVH(solid);
    this.walls = buildBVH(walls);
    this.buildGrid();
    this.hideSpots = this.makeHideSpots();
    this.batterySpots = this.makeBatterySpots();
    this.makeLights();
    this.flicker = 0;
  }

  // ---------- lighting ----------
  makeLights() {
    const s = this.scene;
    this.hemi = new THREE.HemisphereLight('#1b2340', '#0a0705', 0.35); s.add(this.hemi);
    this.moon = new THREE.DirectionalLight('#6d82c6', 0.35); this.moon.position.set(-10, 30, 50); s.add(this.moon);
    this.sun = new THREE.DirectionalLight('#ffd7a0', 0); this.sun.position.set(20, 25, 60); s.add(this.sun);
    this.lamps = [
      [-16.6, F + 3.0, 15.0, '#dfe8ff', 4, 9], [8.4, F + 2.8, 16.4, '#ffc98a', 3, 8], [16.2, F + 2.8, 15.0, '#ffc98a', 4, 9],
      [0, F + 10, 0, '#ffb870', 26, 26], [0, F + 4.0, 13.5, '#ffb870', 3, 9],
    ].map(([x, y, z, c, i, d]) => { const l = new THREE.PointLight(c, i, d, 1.6); l.position.set(x, y, z); l.userData.base = i; s.add(l); return l; });
    this.setNight();
  }
  setEmissiveScale(k) { for (const m of this.emissive) m.emissiveIntensity = m.userData.base * k; this._emScale = k; }
  setNight() {
    this.mode = 'night';
    this.scene.background = new THREE.Color('#05060a'); this.scene.fog = new THREE.FogExp2('#05060a', 0.035);
    this.hemi.color.set('#1b2340'); this.hemi.groundColor.set('#0a0705'); this.hemi.intensity = 0.35;
    this.moon.intensity = 0.35; this.sun.intensity = 0;
    for (const l of this.lamps) { l.intensity = l.userData.base; l.visible = true; }
    this.setEmissiveScale(0.45);
  }
  setDay() {
    this.mode = 'day';
    this.scene.background = new THREE.Color('#9ec3ea'); this.scene.fog = new THREE.Fog('#9ec3ea', 60, 160);
    this.hemi.color.set('#fff3e0'); this.hemi.groundColor.set('#6a5a48'); this.hemi.intensity = 1.6;
    this.moon.intensity = 0; this.sun.intensity = 2.6;
    for (const l of this.lamps) l.intensity = l.userData.base * 1.5;
    this.setEmissiveScale(1);
  }
  // 0 = night, 1 = full morning
  setDawn(t) {
    const night = new THREE.Color('#05060a'), dawn = new THREE.Color('#f2b27a');
    this.scene.background = night.clone().lerp(dawn, t);
    this.scene.fog = new THREE.FogExp2(this.scene.background.getHex(), 0.035 * (1 - t) + 0.004);
    this.hemi.color.set('#1b2340').lerp(new THREE.Color('#ffe2c0'), t); this.hemi.intensity = 0.35 + 1.3 * t;
    this.sun.intensity = 3.2 * t; this.moon.intensity = 0.35 * (1 - t);
    this.setEmissiveScale(0.45 + 0.4 * t);
  }
  // lights stutter when the entity is near
  updateFlicker(dt, entityPos, playerPos, active) {
    if (this.mode !== 'night') return;
    const dP = active ? entityPos.distanceTo(playerPos) : 99;
    const strength = THREE.MathUtils.clamp(1 - (dP - 3) / 12, 0, 1);
    this.flicker = Math.max(0, this.flicker - dt);
    const off = strength > 0 && Math.random() < strength * 0.12;
    if (off) this.flicker = 0.05 + Math.random() * 0.15 * strength;
    const k = this.flicker > 0 ? 0.1 : 1;
    for (const l of this.lamps) {
      const near = active ? THREE.MathUtils.clamp(1 - (entityPos.distanceTo(l.position) - 4) / 10, 0, 1) : 0;
      l.intensity = l.userData.base * (this.flicker > 0 && near > 0.2 ? 0.05 : 1 - near * 0.6);
    }
    this.setEmissiveScale(0.45 * k);
  }

  // ---------- spatial queries ----------
  inside(x, z) { return (z >= -0.01 && Math.abs(x) <= 20.15 && z <= 20.35) || (z < 0 && x * x + z * z <= 20.15 * 20.15); }
  lineOfSight(a, b) {   // walls only (furniture doesn't hide you from the entity... much)
    const dir = b.clone().sub(a), len = dir.length(); dir.normalize();
    const ray = new THREE.Ray(a, dir);
    const hit = this.walls.boundsTree.raycastFirst(ray, THREE.DoubleSide);
    return !hit || hit.distance > len - 0.05;
  }
  raycastSolid(origin, dir, far) {
    const hit = this.collider.boundsTree.raycastFirst(new THREE.Ray(origin, dir), THREE.DoubleSide);
    return hit && hit.distance < far ? hit : null;
  }

  // walkable grid for the entity (0.4 m cells), with A*
  buildGrid() {
    const S = this.cell = 0.4, N = this.n = 104, o = this.o = -N * S / 2;
    this.grid = new Uint8Array(N * N);
    const box = new THREE.Box3();
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const x = o + (i + 0.5) * S, z = o + (j + 0.5) * S;
      if (!this.inside(x, z)) continue;
      box.min.set(x - 0.17, F + 0.55, z - 0.17); box.max.set(x + 0.17, F + 2.2, z + 0.17);
      if (this.walls.boundsTree.intersectsBox(box, new THREE.Matrix4())) continue;
      this.grid[i * N + j] = 1;
    }
    this.walkable = []; for (let k = 0; k < N * N; k++) if (this.grid[k]) this.walkable.push(k);
  }
  cellOf(p) { return [Math.floor((p.x - this.o) / this.cell), Math.floor((p.z - this.o) / this.cell)]; }
  cellPos(i, j) { return new THREE.Vector3(this.o + (i + 0.5) * this.cell, F, this.o + (j + 0.5) * this.cell); }
  isWalk(i, j) { return i >= 0 && j >= 0 && i < this.n && j < this.n && this.grid[i * this.n + j] === 1; }
  nearestWalk(p) {
    let [ci, cj] = this.cellOf(p);
    for (let r = 0; r < 12; r++) for (let di = -r; di <= r; di++) for (let dj = -r; dj <= r; dj++) if (Math.max(Math.abs(di), Math.abs(dj)) === r && this.isWalk(ci + di, cj + dj)) return [ci + di, cj + dj];
    return null;
  }
  randomWalkPos(minFrom = null, minDist = 0) {
    for (let t = 0; t < 60; t++) {
      const k = this.walkable[(Math.random() * this.walkable.length) | 0], p = this.cellPos((k / this.n) | 0, k % this.n);
      if (!minFrom || p.distanceTo(minFrom) >= minDist) return p;
    }
    return this.cellPos(52, 30);
  }
  findPath(from, to) {
    const s = this.nearestWalk(from), g = this.nearestWalk(to); if (!s || !g) return null;
    const N = this.n, start = s[0] * N + s[1], goal = g[0] * N + g[1];
    const gScore = new Float32Array(N * N).fill(Infinity), came = new Int32Array(N * N).fill(-1), closed = new Uint8Array(N * N);
    const open = [start]; gScore[start] = 0;
    const h = k => { const di = Math.abs(((k / N) | 0) - g[0]), dj = Math.abs((k % N) - g[1]); return Math.max(di, dj) + 0.414 * Math.min(di, dj); };
    const fS = new Float32Array(N * N).fill(Infinity); fS[start] = h(start);
    let iter = 0;
    while (open.length && iter++ < 12000) {
      let bi = 0; for (let q = 1; q < open.length; q++) if (fS[open[q]] < fS[open[bi]]) bi = q;
      const cur = open[bi]; open[bi] = open[open.length - 1]; open.pop();
      if (cur === goal) break;
      closed[cur] = 1;
      const ci = (cur / N) | 0, cj = cur % N;
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
        if (!di && !dj) continue;
        const ni = ci + di, nj = cj + dj; if (!this.isWalk(ni, nj)) continue;
        if (di && dj && (!this.isWalk(ci + di, cj) || !this.isWalk(ci, cj + dj))) continue;   // no corner cutting
        const nk = ni * N + nj; if (closed[nk]) continue;
        const t = gScore[cur] + (di && dj ? 1.414 : 1);
        if (t < gScore[nk]) { gScore[nk] = t; came[nk] = cur; fS[nk] = t + h(nk); if (!open.includes(nk)) open.push(nk); }
      }
    }
    if (came[goal] === -1 && goal !== start) return null;
    const cells = []; for (let k = goal; k !== -1; k = came[k]) cells.push(k);
    cells.reverse();
    // string-pull: skip cells that are in straight walkable sight
    const pts = cells.map(k => this.cellPos((k / N) | 0, k % N)), out = [pts[0]];
    let a = 0;
    for (let b = 2; b < pts.length; b++) if (!this.gridLine(pts[a], pts[b])) { out.push(pts[b - 1]); a = b - 1; }
    out.push(pts[pts.length - 1]);
    return out;
  }
  gridLine(a, b) {
    const d = a.distanceTo(b), steps = Math.ceil(d / (this.cell * 0.5));
    for (let s = 1; s < steps; s++) { const p = a.clone().lerp(b, s / steps), [i, j] = this.cellOf(p); if (!this.isWalk(i, j)) return false; }
    return true;
  }

  // ---------- places ----------
  makeHideSpots() {
    const spots = [
      { name: 'the walk-in cold room', at: [-17.25, 19.4], view: [-17.6, F + 1.55, 19.4], look: [-12, F + 1.4, 17] },
      { name: 'behind the reception desk', at: [9.55, 16.4], view: [9.35, F + 0.75, 16.4], look: [3, F + 1.0, 16.4] },
      { name: 'behind the velvet curtains', at: [13.0, 19.55], view: [12.85, F + 1.5, 19.95], look: [15, F + 1.2, 12] },
      { name: 'in the staff room corner', at: [-10.0, 19.6], view: [-9.7, F + 1.3, 20.0], look: [-11.0, F + 1.3, 12.5] },
      { name: 'behind the kitchen island', at: [-16.45, 14.4], view: [-16.5, F + 0.7, 14.4], look: [-14, F + 0.9, 10] },
      { name: 'under the private dining table', at: [14.85, 14.6], view: [16.2, F + 0.42, 14.6], look: [12.5, F + 0.5, 11.5] },
    ];
    return spots.map(s => ({ ...s, at: new THREE.Vector3(s.at[0], F, s.at[1]), view: new THREE.Vector3(...s.view), look: new THREE.Vector3(...s.look) }));
  }
  makeBatterySpots() {
    const pts = [
      [-19.05, F + 0.92, 17.2], [-13.3, F + 0.92, 18.9], [8.6, F + 1.1, 15.4], [12.3, F + 0.93, 15.5], [-11.0, F + 0.02, 17.6],
      [0.6, F + 0.02, 18.6], [0, F + 0.02, -17.2], [-18.2, F + 0.02, 0.8], [18.2, F + 0.02, -0.8], [-6.5, F + 0.02, -6.5],
      [6.5, F + 0.02, 6.0], [-13.5, F + 0.02, -12.5], [13.5, F + 0.02, -12.5], [16.2, F + 0.02, 18.8], [-17.6, F + 0.92, 12.9],
    ];
    return pts.map(p => new THREE.Vector3(...p));
  }
}
