import * as THREE from 'three';
import { clone as skClone } from 'three/addons/utils/SkeletonUtils.js';
import { CONFIG } from './config.js';
import { TABLES } from './seats.js';

const F = CONFIG.floorY;
const ENTRANCE = new THREE.Vector3(0, F, 19.4);

export const MENU = {
  margherita: { name: 'Pizza Margherita', station: 'oven', time: 12, price: 12 },
  carbonara: { name: 'Spaghetti Carbonara', station: 'stove', time: 11, price: 14 },
  gamberi: { name: 'Gamberi all\'Aglio', station: 'griddle', time: 9, price: 16 },
  fritto: { name: 'Fritto Misto', station: 'fryer', time: 10, price: 13 },
  bistecca: { name: 'Bistecca Fiorentina', station: 'grill', time: 14, price: 28 },
  tiramisu: { name: 'Tiramisù', station: 'prep', time: 7, price: 8 },
};
const DISHES = Object.keys(MENU);
// cooking stations in the kitchen (where Leonardo stands to use them)
export const STATIONS = {
  fryer: { label: 'Fryer', at: [-18.95, 11.6], top: [-19.9, F + 0.95, 11.6] },
  grill: { label: 'Char grill', at: [-18.95, 12.55], top: [-19.9, F + 0.95, 12.55] },
  stove: { label: 'Stove', at: [-18.95, 13.5], top: [-19.9, F + 0.95, 13.5] },
  griddle: { label: 'Griddle', at: [-18.95, 14.4], top: [-19.9, F + 0.95, 14.4] },
  oven: { label: 'Oven', at: [-18.95, 15.4], top: [-19.5, F + 0.55, 15.4] },
  prep: { label: 'Prep island', at: [-16.35, 13.4], top: [-17.6, F + 0.95, 13.4] },
};
export const BIN = new THREE.Vector3(-14.3, F, 15.0);

const PALETTE = {
  jacket: ['#2b3a55', '#5a1f2b', '#2f4a3a', '#6b5a3a', '#1d1d22', '#7a3f5a', '#3a4f6b', '#8a6a4a', '#c9b48a', '#4a2a5a'],
  pants: ['#222222', '#3a3530', '#2a2f3a', '#4a4038', '#5a5048'],
  skin: ['#f1c7a5', '#d9a074', '#a8724e', '#7a4f32', '#e8b58e', '#c48a62'],
  hair: ['#2e1d14', '#6a4a2a', '#c9a050', '#8a8a8a', '#1a1a1a', '#8a3a1a', '#d8d0c0'],
  scarf: ['#c8282e', '#1f4a8a', '#d8a030', '#2f7a4a', '#7a2a6a', '#e8e0d0'],
};
const pick = a => a[(Math.random() * a.length) | 0];
const Q = (x = 0, y = 0, z = 0) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));
const SEATED = { Spine: Q(0.12), LeftUpLeg: Q(-1.5, 0, 0.08), RightUpLeg: Q(-1.5, 0, -0.08), LeftLeg: Q(1.45), RightLeg: Q(1.45), LeftArm: Q(-0.9, 0, -0.35), RightArm: Q(-0.9, 0, 0.35), LeftForeArm: Q(-0.7), RightForeArm: Q(-0.7) };

// ---------- plated dishes (simple low-poly food) ----------
const mat = c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 });
const M = { plate: mat('#f4efe6'), rim: new THREE.MeshStandardMaterial({ color: '#d9b060', metalness: 1, roughness: 0.3 }), red: mat('#b7301f'), cheese: mat('#f2d27a'), basil: mat('#2f8a32'), pasta: mat('#ecd27a'), bacon: mat('#9a4a30'), prawn: mat('#f08a5a'), gold: mat('#d9a040'), steak: mat('#5a2a18'), cream: mat('#efe4cf'), cocoa: mat('#4a2a18'), burnt: mat('#141110'), lemon: mat('#f0d040') };
export function makeDish(key, burnt = false) {
  const g = new THREE.Group();
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.12, 0.02, 20), M.plate); g.add(plate);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.004, 4, 24), M.rim); rim.rotation.x = Math.PI / 2; rim.position.y = 0.011; g.add(rim);
  const add = (geo, m, x = 0, y = 0.02, z = 0, rx = 0, ry = 0) => { const o = new THREE.Mesh(geo, burnt ? M.burnt : m); o.position.set(x, y, z); o.rotation.set(rx, ry, 0); g.add(o); return o; };
  if (key === 'margherita') { add(new THREE.CylinderGeometry(0.12, 0.12, 0.015, 14), M.gold); add(new THREE.CylinderGeometry(0.105, 0.105, 0.017, 14), M.red); for (let i = 0; i < 5; i++) add(new THREE.CylinderGeometry(0.025, 0.025, 0.02, 7), M.cheese, Math.cos(i * 1.3) * 0.06, 0.025, Math.sin(i * 1.3) * 0.06); add(new THREE.OctahedronGeometry(0.02), M.basil, 0, 0.035, 0); }
  else if (key === 'carbonara') { for (let i = 0; i < 9; i++) add(new THREE.TorusGeometry(0.03 + (i % 3) * 0.012, 0.008, 4, 10), M.pasta, (Math.random() - 0.5) * 0.06, 0.03 + i * 0.006, (Math.random() - 0.5) * 0.06, Math.PI / 2 + (Math.random() - 0.5), Math.random() * 3); for (let i = 0; i < 4; i++) add(new THREE.BoxGeometry(0.02, 0.012, 0.012), M.bacon, (Math.random() - 0.5) * 0.08, 0.08, (Math.random() - 0.5) * 0.08); }
  else if (key === 'gamberi') { for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; add(new THREE.TorusGeometry(0.022, 0.01, 4, 8, Math.PI * 1.3), M.prawn, Math.cos(a) * 0.06, 0.03, Math.sin(a) * 0.06, Math.PI / 2, a); } add(new THREE.SphereGeometry(0.02, 8, 6), M.lemon, 0, 0.035, 0); }
  else if (key === 'fritto') { for (let i = 0; i < 11; i++) add(new THREE.IcosahedronGeometry(0.018 + Math.random() * 0.01, 0), M.gold, (Math.random() - 0.5) * 0.14, 0.03 + Math.random() * 0.03, (Math.random() - 0.5) * 0.14); add(new THREE.SphereGeometry(0.02, 8, 6), M.lemon, 0.06, 0.035, 0.05); }
  else if (key === 'bistecca') { add(new THREE.BoxGeometry(0.16, 0.035, 0.1), M.steak, 0, 0.035, 0, 0, 0.3); for (let i = 0; i < 3; i++) add(new THREE.BoxGeometry(0.15, 0.004, 0.01), M.burnt, 0, 0.054, -0.03 + i * 0.03, 0, 0.3); add(new THREE.OctahedronGeometry(0.02), M.basil, 0.08, 0.03, 0.06); }
  else if (key === 'tiramisu') { add(new THREE.BoxGeometry(0.1, 0.025, 0.1), M.cream, 0, 0.03); add(new THREE.BoxGeometry(0.1, 0.02, 0.1), M.cocoa, 0, 0.052); add(new THREE.BoxGeometry(0.1, 0.02, 0.1), M.cream, 0, 0.072); add(new THREE.BoxGeometry(0.102, 0.006, 0.102), M.cocoa, 0, 0.085); }
  return g;
}

// ---------- guests (recoloured copies of the chef rig: no hat, no apron) ----------
class Guest {
  constructor(svc, table, chair) {
    this.svc = svc; this.table = table; this.chair = chair;
    const src = svc.assets.chef;
    this.model = skClone(src.scene);
    const colors = { jacket: pick(PALETTE.jacket), pants: pick(PALETTE.pants), skin: pick(PALETTE.skin), cheek: null, hair: pick(PALETTE.hair), red: pick(PALETTE.scarf) };
    this.model.traverse(o => {
      o.visible = true;
      if (!o.isMesh) return;
      o.frustumCulled = false;
      const n = o.material.name;
      if (['hat', 'apron', 'green', 'white', 'button'].includes(n)) { o.visible = false; return; }
      if (colors[n] !== undefined || n === 'cheek' || n === 'lips') {
        o.material = o.material.clone();
        if (n === 'pants') o.material.map = null;
        if (colors[n]) o.material.color.set(colors[n]);
        if (n === 'cheek') o.material.color.set(colors.skin).offsetHSL(0, 0.1, -0.05);
      }
    });
    this.scale = THREE.MathUtils.clamp((chair.seatY - F) / 0.82, 1.0, 1.25);
    this.model.scale.setScalar(this.scale);
    this.mixer = new THREE.AnimationMixer(this.model);
    this.walk = this.mixer.clipAction(src.animations.find(a => a.name === 'Walk')); this.walk.play();
    this.bones = {}; this.model.traverse(o => { if (o.isBone) this.bones[o.name] = o; });
    this.pos = ENTRANCE.clone().add(new THREE.Vector3((Math.random() - 0.5) * 1.5, 0, 0));
    this.dish = pick(DISHES);
    this.state = 'walkIn'; this.patience = 1; this.timer = 0;
    this.path = svc.world.findPath(this.pos, new THREE.Vector3(chair.x, F, chair.z)) || [this.pos.clone(), new THREE.Vector3(chair.x, F, chair.z)];
    this.pathI = 1;
    svc.scene.add(this.model);
    this.label = document.createElement('div'); this.label.className = 'tag'; svc.labels.appendChild(this.label);
  }
  get seatPos() { return new THREE.Vector3(this.chair.x, F, this.chair.z); }
  sit() {
    this.state = 'waitOrder'; this.patience = 1; this.timer = 0;
    this.walk.stop();
    for (const [n, q] of Object.entries(SEATED)) this.bones[n]?.quaternion.copy(q);
    this.model.position.set(this.chair.x, this.chair.seatY + 0.04 * this.scale - 0.92 * this.scale, this.chair.z);
    this.model.rotation.y = this.chair.yaw;
  }
  leave(angry = false) {
    this.state = 'walkOut'; this.angry = angry;
    this.path = this.svc.world.findPath(this.seatPos, ENTRANCE) || [this.seatPos, ENTRANCE.clone()]; this.pathI = 1;
    this.pos.copy(this.seatPos); this.walk.reset().play();
    if (this.plate) { this.svc.scene.remove(this.plate); this.plate = null; }
  }
  update(dt) {
    const S = this.svc;
    if (this.state === 'walkIn' || this.state === 'walkOut') {
      const wp = this.path[this.pathI];
      if (!wp) { if (this.state === 'walkIn') this.sit(); else this.state = 'gone'; return; }
      const d = wp.clone().sub(this.pos); d.y = 0; const l = d.length();
      if (l < 0.2) this.pathI++;
      else { this.pos.addScaledVector(d.normalize(), Math.min(l, 1.35 * dt)); this.model.rotation.y = Math.atan2(d.x, d.z); }
      this.model.position.copy(this.pos);
      this.mixer.update(dt * 0.75);
      return;
    }
    const rate = 1 / (this.state === 'waitOrder' ? CONFIG.day.orderPatience : CONFIG.day.foodPatience);
    if (this.state === 'waitOrder' || this.state === 'waitFood') {
      this.patience -= dt * rate;
      if (this.patience <= 0) { S.guestAngry(this); }
    } else if (this.state === 'eating') {
      this.timer += dt;
      const fa = this.bones.RightForeArm; if (fa) fa.quaternion.copy(Q(-0.7 - 0.5 * Math.max(0, Math.sin(this.timer * 3))));
      if (this.timer > CONFIG.day.eatSeconds) S.guestPays(this);
    }
  }
  dispose() { this.svc.scene.remove(this.model); this.label.remove(); if (this.plate) this.svc.scene.remove(this.plate); }
}

// ---------- the day service ----------
export class DayService {
  constructor(scene, assets, world, player, audio, ui) {
    Object.assign(this, { scene, assets, world, player, audio, ui });
    this.labels = document.getElementById('labels');
    this.stationTags = {};
    for (const [k, s] of Object.entries(STATIONS)) {
      s.pos = new THREE.Vector3(s.at[0], F, s.at[1]); s.topPos = new THREE.Vector3(...s.top);
      const t = document.createElement('div'); t.className = 'tag station'; this.labels.appendChild(t); this.stationTags[k] = t;
    }
    this.reset();
  }
  reset() {
    for (const g of this.guests || []) g.dispose();
    for (const s of Object.values(this.cook || {})) if (s.mesh) this.scene.remove(s.mesh);
    for (const c of this.carry || []) this.player.model.remove(c.mesh);
    this.guests = []; this.orders = []; this.carry = [];
    this.cook = {}; for (const k of Object.keys(STATIONS)) this.cook[k] = { order: null, t: 0, state: 'idle', mesh: null };
    this.spawnT = 4; this.served = 0; this.angry = 0; this.tips = 0; this.takings = 0; this.stars = []; this.orderSeq = 0;
    this.active = false; this.closing = false;
    for (const t of Object.values(this.stationTags)) t.style.display = 'none';
  }
  start() { this.reset(); this.active = true; }
  end() {   // everyone goes home, kitchen cleared
    this.active = false;
    for (const g of this.guests) g.dispose();
    this.guests = []; this.orders = [];
    for (const s of Object.values(this.cook)) { if (s.mesh) this.scene.remove(s.mesh); s.mesh = null; s.state = 'idle'; s.order = null; }
    for (const c of this.carry) this.player.model.remove(c.mesh); this.carry = [];
    this.player.carrying = 0;
    for (const t of Object.values(this.stationTags)) t.style.display = 'none';
    this.labels.querySelectorAll('.tag:not(.station)').forEach(e => e.remove());
  }
  get rating() { return this.stars.length ? this.stars.reduce((a, b) => a + b, 0) / this.stars.length : 0; }

  // ---------- arrivals ----------
  freeTables() { return TABLES.filter(t => !this.guests.some(g => g.table === t)); }
  spawnParty() {
    const free = this.freeTables(); if (!free.length) return;
    const size = Math.random() < 0.4 ? 1 : Math.random() < 0.75 ? 2 : 3;
    const pool = size >= 3 && Math.random() < 0.5 ? free.filter(t => t.private) : free.filter(t => !t.private);
    const table = pick(pool.length ? pool : free);
    const chairs = [...table.chairs].sort(() => Math.random() - 0.5).slice(0, Math.min(size, table.chairs.length));
    chairs.forEach((c, i) => setTimeout(() => { if (this.active && !this.closing) this.guests.push(new Guest(this, table, c)); }, i * 900));
    this.ui.msg(`New guests heading to ${table.label}.`, 2.5);
  }
  update(dt, progress, camera) {
    if (!this.active) return;
    const hour = 11 + progress * 12;
    // arrivals: busier at lunch (12–2:30) and dinner (7–10), none after last orders
    if (!this.closing && hour < 21.75) {
      const peak = (hour >= 12 && hour < 14.5) || (hour >= 19 && hour < 22) ? 2.2 : 1;
      const occupied = new Set(this.guests.map(g => g.table)).size;
      this.spawnT -= dt;
      if (this.spawnT <= 0 && occupied < CONFIG.day.maxTables) {
        this.spawnParty();
        const base = CONFIG.dayMinutes * 60 * 1.5 / CONFIG.day.groupsPerDay;
        this.spawnT = base * (0.6 + Math.random() * 0.8) / peak;
      }
      if (occupied === 0 && this.spawnT > 8) this.spawnT = 8;   // never leave the room empty for long
    }
    for (const g of this.guests) g.update(dt);
    for (const g of this.guests.filter(g => g.state === 'gone')) g.dispose();
    this.guests = this.guests.filter(g => g.state !== 'gone');
    // cooking
    for (const [k, s] of Object.entries(this.cook)) {
      if (s.state === 'cooking') { s.t += dt; if (s.t >= MENU[s.order.dish].time) { s.state = 'ready'; s.t = 0; this.audio.pickup(); this.ui.msg(`${MENU[s.order.dish].name} is ready at the ${STATIONS[k].label.toLowerCase()}!`, 2.5); this.swapStationMesh(k, false); } }
      else if (s.state === 'ready') { s.t += dt; if (s.t > CONFIG.day.burnSeconds) { s.state = 'burnt'; s.order.state = 'waiting'; this.swapStationMesh(k, true); this.audio.noise(0.6, { freq: 900, gain: 0.15 }); this.ui.msg(`The ${MENU[s.order.dish].name} burnt! Bin it and cook it again.`, 3); } }
      if (s.mesh) s.mesh.rotation.y += dt * 0.3;
    }
    this.updateLabels(camera);
  }
  swapStationMesh(k, burnt) {
    const s = this.cook[k]; if (s.mesh) this.scene.remove(s.mesh);
    s.mesh = makeDish(s.order.dish, burnt); s.mesh.position.copy(STATIONS[k].topPos); this.scene.add(s.mesh);
  }

  // ---------- player interaction ----------
  nearestGuestTable(p) {
    let best = null, bd = 2.3;
    for (const g of this.guests) { if (g.state === 'walkIn' || g.state === 'walkOut') continue; const d = g.seatPos.distanceTo(p); if (d < bd) { bd = d; best = g; } }
    return best;
  }
  nearestStation(p) { let best = null, bd = 1.35; for (const [k, s] of Object.entries(STATIONS)) { const d = s.pos.distanceTo(p); if (d < bd) { bd = d; best = k; } } return best; }
  prompt(p) {
    const g = this.nearestGuestTable(p);
    if (g) {
      const t = g.table, here = this.guests.filter(x => x.table === t);
      if (here.some(x => x.state === 'waitOrder')) return `E · take ${t.label}'s order`;
      const match = this.carry.find(c => here.some(x => x.state === 'waitFood' && x.dish === c.order.dish));
      if (match) return `E · serve the ${MENU[match.order.dish].name}`;
      const waiting = here.filter(x => x.state === 'waitFood').map(x => MENU[x.dish].name);
      if (waiting.length) return `${t.label} is waiting for: ${waiting.join(', ')}`;
    }
    const k = this.nearestStation(p);
    if (k) {
      const s = this.cook[k];
      if (s.state === 'ready') return this.carry.length < 2 ? `E · plate up the ${MENU[s.order.dish].name}` : 'Your hands are full';
      if (s.state === 'burnt') return 'E · scrape the burnt dish into the bin';
      if (s.state === 'cooking') return `${STATIONS[k].label}: ${MENU[s.order.dish].name} ${Math.round(s.t / MENU[s.order.dish].time * 100)}%`;
      const o = this.nextOrderFor(k);
      if (o) return `E · cook ${MENU[o.dish].name} for ${o.table.label}`;
      const dishes = DISHES.filter(d => MENU[d].station === k).map(d => MENU[d].name).join(' / ');
      return `${STATIONS[k].label} · makes ${dishes}`;
    }
    if (this.carry.length && BIN.distanceTo(p) < 1.6) return `E · bin the ${MENU[this.carry[0].order.dish].name}`;
    return '';
  }
  nextOrderFor(k) { return this.orders.find(o => o.state === 'waiting' && MENU[o.dish].station === k); }
  interact(p) {
    const g = this.nearestGuestTable(p);
    if (g) {
      const here = this.guests.filter(x => x.table === g.table);
      const toOrder = here.filter(x => x.state === 'waitOrder');
      if (toOrder.length) {
        for (const x of toOrder) { x.state = 'waitFood'; x.patience = Math.min(1, x.patience * 0.3 + 0.7); this.orders.push({ id: ++this.orderSeq, guest: x, dish: x.dish, table: x.table, state: 'waiting' }); }
        this.audio.click(); this.ui.msg(`${g.table.label} ordered: ${toOrder.map(x => MENU[x.dish].name).join(', ')}`, 3.5); return true;
      }
      const ci = this.carry.findIndex(c => here.some(x => x.state === 'waitFood' && x.dish === c.order.dish));
      if (ci >= 0) {
        const c = this.carry[ci], guest = here.find(x => x.state === 'waitFood' && x.dish === c.order.dish);
        this.player.model.remove(c.mesh); this.carry.splice(ci, 1); this.player.carrying = this.carry.length;
        this.orders = this.orders.filter(o => o !== c.order);
        // if this guest had their own ticket, hand it to whoever the plate was cooked for
        const own = this.orders.find(o => o.guest === guest);
        if (own) { const owner = c.order.guest; if (owner !== guest && owner.state === 'waitFood') own.guest = owner; else this.orders = this.orders.filter(o => o !== own); }
        guest.state = 'eating'; guest.timer = 0; guest.satisfaction = guest.patience;
        const tbl = guest.table, cp = guest.seatPos, tp = new THREE.Vector3(tbl.x, 0, tbl.z);
        c.mesh.position.copy(cp.clone().lerp(tp, 0.42)).setY(tbl.topY + 0.012); c.mesh.rotation.set(0, 0, 0); c.mesh.scale.setScalar(Math.max(1, tbl.scale * 0.75));
        this.scene.add(c.mesh); guest.plate = c.mesh;
        this.audio.pickup(); this.ui.msg(`Buon appetito! ${MENU[guest.dish].name} served.`, 2); return true;
      }
    }
    if (this.carry.length && BIN.distanceTo(p) < 1.6) {
      const c = this.carry.shift(); this.player.model.remove(c.mesh); this.orders = this.orders.filter(o => o !== c.order);
      this.attachCarry(); this.audio.noise(0.3, { freq: 400, gain: 0.15 }); return true;
    }
    const k = this.nearestStation(p);
    if (k) {
      const s = this.cook[k];
      if (s.state === 'ready' && this.carry.length < 2) {
        this.scene.remove(s.mesh); const mesh = s.mesh; s.mesh = null;
        s.order.state = 'carried'; this.carry.push({ order: s.order, mesh }); s.state = 'idle'; s.order = null;
        this.attachCarry(); this.audio.click(); return true;
      }
      if (s.state === 'burnt') { this.scene.remove(s.mesh); s.mesh = null; s.state = 'idle'; s.order = null; this.audio.noise(0.3, { freq: 400, gain: 0.15 }); return true; }
      if (s.state === 'idle') {
        const o = this.nextOrderFor(k);
        if (o) { o.state = 'cooking'; s.order = o; s.state = 'cooking'; s.t = 0; this.audio.noise(0.8, { type: 'highpass', freq: 2500, gain: 0.12 }); this.ui.msg(`Cooking ${MENU[o.dish].name}…`, 2); return true; }
      }
    }
    return false;
  }
  attachCarry() {
    this.carry.forEach((c, i) => { this.player.model.add(c.mesh); c.mesh.position.set(this.carry.length === 1 ? 0 : (i ? -0.17 : 0.17), 1.2, 0.42); c.mesh.rotation.set(0, 0, 0); c.mesh.scale.setScalar(1); });
    this.player.carrying = this.carry.length;
  }

  // ---------- results ----------
  guestPays(g) {
    const price = MENU[g.dish].price, frac = THREE.MathUtils.clamp(g.satisfaction ?? 0.5, 0, 1);
    const tip = Math.round(price * (0.05 + 0.3 * frac));
    const stars = Math.max(1, Math.min(5, Math.round(1.5 + frac * 3.5)));
    this.takings += price; this.tips += tip; this.served++; this.stars.push(stars);
    this.ui.msg(`${g.table.label} paid €${price} and tipped you €${tip}. ${'★'.repeat(stars)}${'☆'.repeat(5 - stars)}`, 3);
    this.audio.tone(880, 0.1, { type: 'triangle', gain: 0.1 }); this.audio.tone(1320, 0.15, { type: 'triangle', gain: 0.08, when: 0.08 });
    g.leave(false);
  }
  guestAngry(g) {
    this.angry++; this.stars.push(1);
    this.orders = this.orders.filter(o => !(o.guest === g && o.state === 'waiting'));
    this.ui.msg(`A guest at ${g.table.label} got tired of waiting and stormed out!`, 3);
    this.audio.tone(220, 0.4, { type: 'sawtooth', gain: 0.08, slide: 0.7 });
    g.leave(true);
  }
  // ---------- floating labels ----------
  updateLabels(camera) {
    const v = new THREE.Vector3(), W = innerWidth, H = innerHeight;
    const place = (el, pos, html) => {
      v.copy(pos).project(camera);
      const dist = camera.position.distanceTo(pos);
      if (v.z > 1 || dist > 26 || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1) { el.style.display = 'none'; return; }
      el.style.display = 'block'; el.innerHTML = html;
      el.style.transform = `translate(-50%,-100%) translate(${(v.x * 0.5 + 0.5) * W}px,${(-v.y * 0.5 + 0.5) * H}px)`;
      el.style.opacity = dist > 18 ? 0.6 : 1;
    };
    const bar = (f, c) => `<i class="pb"><b style="width:${Math.round(f * 100)}%;background:${c}"></b></i>`;
    for (const g of this.guests) {
      const head = g.state === 'walkIn' || g.state === 'walkOut' ? g.pos.clone().setY(F + 2.0 * g.scale) : new THREE.Vector3(g.chair.x, g.chair.seatY + 0.95 * g.scale, g.chair.z);
      const pc = g.patience > 0.5 ? '#7bd46a' : g.patience > 0.25 ? '#e8c34e' : '#e0483e';
      if (g.state === 'waitOrder') place(g.label, head, `Ready to order${bar(g.patience, pc)}`);
      else if (g.state === 'waitFood') place(g.label, head, `${MENU[g.dish].name}${bar(g.patience, pc)}`);
      else if (g.state === 'eating') place(g.label, head, 'Mmm…');
      else if (g.state === 'walkOut' && g.angry) place(g.label, head, '<span style="color:#ff7a6a">Disgraceful!</span>');
      else g.label.style.display = 'none';
    }
    for (const [k, s] of Object.entries(this.cook)) {
      const el = this.stationTags[k], pos = STATIONS[k].topPos.clone().add(new THREE.Vector3(0, 0.8, 0));
      if (s.state === 'cooking') place(el, pos, `${STATIONS[k].label}: ${MENU[s.order.dish].name}${bar(s.t / MENU[s.order.dish].time, '#e8c37e')}`);
      else if (s.state === 'ready') place(el, pos, `<b style="color:#9dff9d">READY</b> ${MENU[s.order.dish].name}${bar(1 - s.t / CONFIG.day.burnSeconds, '#e0483e')}`);
      else if (s.state === 'burnt') place(el, pos, '<b style="color:#ff7a6a">BURNT</b>');
      else el.style.display = 'none';
    }
  }
  ordersHTML() {
    const rows = this.orders.filter(o => o.state !== 'served').map(o => {
      const st = o.state === 'waiting' ? `cook at the ${STATIONS[MENU[o.dish].station].label.toLowerCase()}` : o.state === 'cooking' ? 'cooking' : o.state === 'carried' ? 'in your hands' : o.state;
      return `<li><b>${o.table.label}</b> · ${MENU[o.dish].name} <span>${st}</span></li>`;
    });
    return rows.length ? `<h3>Orders</h3><ul>${rows.join('')}</ul>` : '<h3>Orders</h3><p>No open orders. Check the tables.</p>';
  }
}
