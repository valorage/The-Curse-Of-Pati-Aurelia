// Minimap + full map for The Curse of Pati Aurelia.
// North-up floor plan built from the restaurant's wall grid; the front door is at the bottom.
import { TABLES } from './seats.js';
import { STATIONS, BIN, MENU } from './day.js';

const X0 = -20.8, Z0 = -20.8, SPAN = 42;          // metres covered by the map
const PPM = 28;                                     // base image pixels per metre

const ROOMS = [   // floor tints
  { x0: -20.2, x1: -12.4, z0: 9.6, z1: 20.4, c: '#26323a' },   // kitchen
  { x0: -12.4, x1: -4.4, z0: 11.8, z1: 20.4, c: '#2e2a33' },   // staff + restrooms
  { x0: 11.6, x1: 20.2, z0: 9.6, z1: 20.4, c: '#3a2422' },     // private dining
];
const LABELS = [
  { t: 'DINING ROOM', s: 'DINING', x: 0, z: -11 },
  { t: 'KITCHEN', s: 'KITCHEN', x: -15.4, z: 10.6 },
  { t: 'STAFF', s: 'STAFF', x: -10.8, z: 16.4 },
  { t: 'RESTROOMS', s: 'WC', x: -6.4, z: 13.6 },
  { t: 'LOBBY', s: 'LOBBY', x: 3.2, z: 15.2 },
  { t: 'PRIVATE DINING', s: 'PRIVATE', x: 16.0, z: 11.0 },
  { t: 'RECEPTION', s: 'DESK', x: 8.4, z: 13.4 },
  { t: 'ENTRANCE', s: '', x: 0.2, z: 19.3, big: true },
  { t: 'CENTREPIECE', s: '', x: 0, z: 0.2, big: true },
];

export const ENTITY_STATUS = {
  dormant: ['Silent… for now', '#9a9a9a'],
  roam: ['Wandering the halls', '#e0b050'],
  investigate: ['It heard something!', '#ff8c3a'],
  searchHide: ['Searching hiding spots!', '#ff5a4a'],
  chase: ['HUNTING YOU — RUN!', '#ff2a2a'],
  gone: ['Driven away (for now)', '#7fb2ff'],
};

export class Minimap {
  constructor(world) {
    this.world = world;
    this.base = this.buildBase();
    this.t = 0;
  }

  buildBase() {
    const w = this.world, N = w.n, size = Math.round(SPAN * PPM);
    const c = document.createElement('canvas'); c.width = c.height = size;
    const g = c.getContext('2d');
    const px = x => (x - X0) * PPM, pz = z => (z - Z0) * PPM, cs = w.cell * PPM;
    // floor and walls from the walk grid (walls only, so it reads as a clean plan)
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const p = w.cellPos(i, j);
      if (!w.inside(p.x, p.z)) continue;
      let col;
      if (w.grid[i * N + j]) {
        col = '#2a211b';
        for (const r of ROOMS) if (p.x > r.x0 && p.x < r.x1 && p.z > r.z0 && p.z < r.z1) col = r.c;
      } else col = '#c9a45a';
      g.fillStyle = col; g.fillRect(px(p.x - w.cell / 2) - 0.5, pz(p.z - w.cell / 2) - 0.5, cs + 1, cs + 1);
    }
    // centrepiece
    g.fillStyle = '#5a3550'; g.beginPath(); g.arc(px(0), pz(0.1), 3.0 * PPM, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#e88fb8'; for (let k = 0; k < 9; k++) { const a = k / 9 * Math.PI * 2; g.beginPath(); g.arc(px(Math.cos(a) * 1.6), pz(0.1 + Math.sin(a) * 1.6), 0.55 * PPM, 0, 7); g.fill(); }
    // reception desk
    g.fillStyle = '#8a6a3a'; g.fillRect(px(9.2), pz(14.9), 1.1 * PPM, 3.0 * PPM);
    // kitchen counters along the back wall + island
    g.fillStyle = '#56656e'; g.fillRect(px(-20.1), pz(11.0), 0.9 * PPM, 5.0 * PPM); g.fillRect(px(-17.0), pz(12.6), 1.3 * PPM, 2.6 * PPM);
    // chairs (dining tables are drawn live so they can change colour)
    g.fillStyle = '#4a3a2c';
    for (const t of TABLES) for (const ch of t.chairs) { g.beginPath(); g.arc(px(ch.x), pz(ch.z), 0.32 * PPM, 0, 7); g.fill(); }
    // front door
    g.fillStyle = '#e8c070'; g.fillRect(px(-1.6), pz(20.2), 3.6 * PPM, 0.5 * PPM);
    return c;
  }

  // canvas: target <canvas>; info: { phase, player, camera, day, entity, batteries, nearestHide, big }
  draw(canvas, info, dt = 0) {
    this.t += dt;
    const dpr = Math.min(2, window.devicePixelRatio || 1), css = canvas.clientWidth || 200;
    if (canvas.width !== Math.round(css * dpr)) { canvas.width = canvas.height = Math.round(css * dpr); }
    const big = !!info.big, night = info.phase === 'night', g = canvas.getContext('2d');
    // the minimap is a zoomed window that follows Leonardo; the full map shows everything
    const W = big ? SPAN : 24, pl0 = info.player.pos;
    const vx = big ? X0 : Math.min(X0 + SPAN - W, Math.max(X0, pl0.x - W / 2));
    const vz = big ? Z0 : Math.min(Z0 + SPAN - W, Math.max(Z0, pl0.z - W / 2));
    const k = css / W, P = (x, z) => [(x - vx) * k, (z - vz) * k];
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, css, css);
    g.globalAlpha = night ? 0.8 : 0.95;
    g.drawImage(this.base, (vx - X0) * PPM, (vz - Z0) * PPM, W * PPM, W * PPM, 0, 0, css, css);
    g.globalAlpha = 1;
    const pulse = 0.5 + 0.5 * Math.sin(this.t * 6);
    const font = (px, w = 700) => `${w} ${px}px "Comic Neue", system-ui, sans-serif`;
    const dot = (x, z, r, fill, stroke) => { const [a, b] = P(x, z); g.beginPath(); g.arc(a, b, r, 0, 7); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = 1.5; g.stroke(); } };
    const text = (s, x, z, px, col = '#f3e6c8', align = 'center') => { const [a, b] = P(x, z); g.font = font(px); g.textAlign = align; g.textBaseline = 'middle'; g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,.85)'; g.strokeText(s, a, b); g.fillStyle = col; g.fillText(s, a, b); };

    // room labels
    for (const l of LABELS) { if (l.big && !big) continue; const s = big ? l.t : l.s; if (s) text(s, l.x, l.z, big ? 12 : 9, 'rgba(243,230,200,.75)'); }

    if (!night && info.day) this.drawDay(g, info, P, k, big, pulse, dot, text);
    if (night) this.drawNight(g, info, P, k, big, pulse, dot, text);

    // player arrow, pointing where the camera looks
    const pl = info.player, dir = info.heading || [0, -1];
    const [ax, az] = P(pl.pos.x, pl.pos.z), ang = Math.atan2(dir[1], dir[0]);
    if (night && pl.flashOn) {   // flashlight cone
      const r = 8 * k, sp = 0.42;
      const grd = g.createRadialGradient(ax, az, 0, ax, az, r); grd.addColorStop(0, 'rgba(255,240,180,.45)'); grd.addColorStop(1, 'rgba(255,240,180,0)');
      g.fillStyle = grd; g.beginPath(); g.moveTo(ax, az); g.arc(ax, az, r, ang - sp, ang + sp); g.closePath(); g.fill();
    }
    const s = big ? 11 : 9;
    g.save(); g.translate(ax, az); g.rotate(ang);
    g.beginPath(); g.moveTo(s, 0); g.lineTo(-s * 0.7, s * 0.65); g.lineTo(-s * 0.35, 0); g.lineTo(-s * 0.7, -s * 0.65); g.closePath();
    g.fillStyle = '#ffffff'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#1a1a1a'; g.stroke();
    g.restore();
    if (big) text('YOU', pl.pos.x, pl.pos.z + 1.4, 11, '#fff');
  }

  drawDay(g, info, P, k, big, pulse, dot, text) {
    const day = info.day;
    // tables, coloured by what the guests there need
    for (const t of TABLES) {
      const here = day.guests.filter(x => x.table === t && x.state !== 'walkIn' && x.state !== 'walkOut' && x.state !== 'gone');
      let fill = '#6b5640', ring = null, tag = '', minPat = 1;
      if (here.some(x => x.state === 'waitOrder')) { fill = '#f2c230'; tag = '!'; }
      else if (here.some(x => x.state === 'waitFood')) { fill = '#f08a2c'; }
      else if (here.length) { fill = '#5cc46a'; }
      for (const x of here) if (x.state === 'waitOrder' || x.state === 'waitFood') minPat = Math.min(minPat, x.patience);
      const [cx, cz] = P(t.x, t.z), r = (t.private ? 1.3 : 0.95) * k + (tag ? pulse * 1.5 : 0);
      g.beginPath();
      if (t.private) g.roundRect(cx - r * 1.6, cz - r * 0.8, r * 3.2, r * 1.6, r * 0.4); else g.arc(cx, cz, r, 0, 7);
      g.fillStyle = fill; g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#1a120c'; g.stroke();
      if (minPat < 1) {   // patience ring: shrinks and goes red as they lose patience
        g.beginPath(); g.arc(cx, cz, r + 3, -Math.PI / 2, -Math.PI / 2 + minPat * Math.PI * 2);
        g.lineWidth = 2.5; g.strokeStyle = minPat < 0.35 ? '#ff3b30' : '#ffe9a8'; g.stroke();
      }
      const num = t.private ? 'P' : t.label.replace('Table ', '');
      text(tag ? '!' : num, t.x, t.z, big ? 12 : 10, '#1a120c');
      if (big) text(t.label, t.x, t.z + (t.private ? 2.0 : 1.75), 10, '#f3e6c8');
    }
    // guests on the move
    for (const x of day.guests) if (x.state === 'walkIn' || x.state === 'walkOut') dot(x.model.position.x, x.model.position.z, big ? 4 : 2.5, x.angry ? '#ff5a4a' : '#9fd3ff', '#000');
    // kitchen stations
    for (const [key, st] of Object.entries(STATIONS)) {
      const s = day.cook[key], [sx, sz] = P(st.at[0], st.at[1]), h = (big ? 9 : 5);
      let fill = '#7d8a92';
      if (s.state === 'cooking') fill = '#ff9a3a';
      else if (s.state === 'ready') fill = pulse > 0.5 ? '#6dff7a' : '#2f9a3c';
      else if (s.state === 'burnt') fill = '#d23a2a';
      else if (day.nextOrderFor(key)) fill = '#f2c230';   // an order is waiting for this station
      g.fillStyle = fill; g.fillRect(sx - h / 2, sz - h / 2, h, h); g.lineWidth = 1; g.strokeStyle = '#000'; g.strokeRect(sx - h / 2, sz - h / 2, h, h);
      if (s.state === 'cooking') { const f = s.t / MENU[s.order.dish].time; g.beginPath(); g.arc(sx, sz, h, -Math.PI / 2, -Math.PI / 2 + f * Math.PI * 2); g.lineWidth = 2; g.strokeStyle = '#ffe2a0'; g.stroke(); }
      if (big) text(st.label, st.at[0] + (key === 'prep' ? 0 : 1.0), st.at[1] + (key === 'prep' ? -1.0 : 0), 9, '#f3e6c8', key === 'prep' ? 'center' : 'left');
    }
    const [bx, bz] = P(BIN.x, BIN.z), bh = big ? 8 : 5;
    g.fillStyle = '#3a3a3a'; g.fillRect(bx - bh / 2, bz - bh / 2, bh, bh); g.strokeStyle = '#999'; g.lineWidth = 1; g.strokeRect(bx - bh / 2, bz - bh / 2, bh, bh);
    if (big) text('Bin', BIN.x, BIN.z + 0.9, 9);
  }

  drawNight(g, info, P, k, big, pulse, dot, text) {
    // hiding spots
    for (const h of this.world.hideSpots) {
      const near = h === info.nearestHide, [hx, hz] = P(h.at.x, h.at.z), r = big ? 8 : 6;
      if (near) { g.beginPath(); g.arc(hx, hz, r + 3 + pulse * 4, 0, 7); g.strokeStyle = 'rgba(110,255,140,.9)'; g.lineWidth = 2; g.stroke(); }
      g.beginPath(); g.roundRect(hx - r, hz - r, r * 2, r * 2, 3); g.fillStyle = '#2fae55'; g.fill(); g.strokeStyle = '#062'; g.lineWidth = 1.2; g.stroke();
      g.font = `900 ${big ? 11 : 9}px system-ui, sans-serif`; g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('H', hx, hz + 0.5);
      if (big) text(h.name.replace(/^(the|in the|behind the|under the) /, ''), h.at.x, h.at.z - 1.2, 10, '#bfffcf');
    }
    // batteries
    for (const b of info.batteries || []) {
      const [x, z] = P(b.pos.x, b.pos.z), w = big ? 6 : 4, h = big ? 10 : 6;
      g.fillStyle = '#ffd23a'; g.fillRect(x - w / 2, z - h / 2, w, h); g.fillRect(x - w / 4, z - h / 2 - 2, w / 2, 2);
      g.strokeStyle = '#000'; g.lineWidth = 1; g.strokeRect(x - w / 2, z - h / 2, w, h);
    }
    // the entity: only shown when Leonardo can actually see it, or while it hunts him
    const e = info.entity;
    if (e && e.active && info.entitySeen) {
      const r = (big ? 7 : 4.5) + pulse * 2;
      dot(e.pos.x, e.pos.z, r + 4, 'rgba(255,30,30,.25)');
      dot(e.pos.x, e.pos.z, r, '#ff2a2a', '#300');
      if (big) text('IT', e.pos.x, e.pos.z - 1.5, 11, '#ff7a7a');
    }
  }
}

// legend for the full map
export function legendHTML(phase) {
  const sw = (c, shape = 'dot') => `<i class="sw ${shape}" style="background:${c}"></i>`;
  if (phase === 'night') return `
    <span>${sw('#fff', 'arrow')} You</span>
    <span>${sw('#2fae55', 'sq')} Hiding spot (E)</span>
    <span>${sw('#ffd23a', 'bat')} Battery (E)</span>
    <span>${sw('#ff2a2a')} The entity (when you can see it)</span>`;
  return `
    <span>${sw('#fff', 'arrow')} You</span>
    <span>${sw('#f2c230')} Ready to order</span>
    <span>${sw('#f08a2c')} Waiting for food</span>
    <span>${sw('#5cc46a')} Eating</span>
    <span>${sw('#6b5640')} Free table</span>
    <span>${sw('#9fd3ff')} Guest walking</span>
    <span>${sw('#ff9a3a', 'sq')} Cooking</span>
    <span>${sw('#6dff7a', 'sq')} Dish ready</span>
    <span>${sw('#d23a2a', 'sq')} Burnt</span>`;
}
