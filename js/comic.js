import * as THREE from 'three';
import { clone as skClone } from 'three/addons/utils/SkeletonUtils.js';
import { OutlineEffect } from 'three/addons/effects/OutlineEffect.js';
import { CONFIG } from './config.js';

const F = CONFIG.floorY;
const E = (x = 0, y = 0, z = 0) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));

function paperTexture(lines, stamp, rot = 0) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 340; const g = c.getContext('2d');
  g.fillStyle = '#f3ecd8'; g.fillRect(0, 0, 256, 340);
  g.fillStyle = '#333'; g.font = 'bold 22px serif'; g.fillText(lines[0], 18, 40);
  g.font = '14px serif'; for (let i = 1; i < lines.length; i++) g.fillText(lines[i], 18, 70 + i * 22);
  g.fillStyle = '#999'; for (let i = 0; i < 7; i++) g.fillRect(18, 180 + i * 16, 180 + Math.random() * 40, 3);
  if (stamp) { g.save(); g.translate(128, 250); g.rotate(-0.3 + rot); g.strokeStyle = '#c8282e'; g.lineWidth = 5; g.strokeRect(-95, -28, 190, 56); g.fillStyle = '#c8282e'; g.font = 'bold 30px sans-serif'; g.textAlign = 'center'; g.fillText(stamp, 0, 11); g.restore(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function pose(chef, p) { chef.traverse(o => { if (o.isBone && p[o.name]) o.quaternion.copy(E(...p[o.name])); }); }

export class Comic {
  constructor(renderer, assets, world, hideGameModels) {
    this.r = renderer; this.assets = assets; this.world = world; this.hide = hideGameModels;
    this.effect = new OutlineEffect(renderer, { defaultThickness: 0.004, defaultColor: [0.05, 0.03, 0.02] });
    this.images = null;
  }
  chef() {
    const c = skClone(this.assets.chef.scene);
    c.visible = true;   // the game's copy may be hidden while panels render
    c.traverse(o => { o.visible = true; if (o.isMesh) o.frustumCulled = false; });
    return c;
  }
  shot(scene, cam, w = 960, h = 600, outline = true) {
    const size = this.r.getSize(new THREE.Vector2()), pr = this.r.getPixelRatio();
    this.r.setPixelRatio(1); this.r.setSize(w, h, false);
    cam.aspect = w / h; cam.updateProjectionMatrix();
    (outline ? this.effect : this.r).render(scene, cam);
    const url = this.r.domElement.toDataURL('image/jpeg', 0.86);
    this.r.setPixelRatio(pr); this.r.setSize(size.x, size.y, false);
    return url;
  }
  // a tiny stage with lights for the non-restaurant panels
  stage(bg) {
    const s = new THREE.Scene(); s.background = new THREE.Color(bg);
    return s;
  }

  render() {
    if (this.images) return this.images;
    this.hide(true);
    const img = {};
    const cam = new THREE.PerspectiveCamera(40, 1.6, 0.05, 300);
    // --- P1: Leonardo's tiny kitchen, bills everywhere ---
    {
      const s = this.stage('#1a120c');
      s.add(new THREE.HemisphereLight('#6a5a48', '#140c08', 0.6));
      const bulb = new THREE.PointLight('#ffcf8a', 14, 8, 1.6); bulb.position.set(0, 2.6, 0.5); s.add(bulb);
      const bm = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 8), new THREE.MeshStandardMaterial({ color: '#fff0c8', emissive: '#ffcf8a', emissiveIntensity: 4 })); bm.position.copy(bulb.position); s.add(bm);
      const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 1), new THREE.MeshStandardMaterial({ color: '#111' })); wire.position.set(0, 3.15, 0.5); s.add(wire);
      const wall = new THREE.Mesh(new THREE.BoxGeometry(8, 5, 0.1), new THREE.MeshStandardMaterial({ color: '#5a4a3a', roughness: 0.9 })); wall.position.set(0, 2, -1.2); s.add(wall);
      for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) { const tile = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.38, 0.02), new THREE.MeshStandardMaterial({ color: (i + j) % 2 ? '#d8d0bf' : '#c9bfa8' })); tile.position.set(-1.1 + i * 0.4, 1.2 + j * 0.4, -1.14); s.add(tile); }
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.MeshStandardMaterial({ color: '#2a2018' })); floor.rotation.x = -Math.PI / 2; s.add(floor);
      const table = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.06, 0.8), new THREE.MeshStandardMaterial({ color: '#6b4a2a' })); table.position.set(0, 0.92, 0.55); s.add(table);
      for (const [x, z] of [[-0.6, 0.25], [0.6, 0.25], [-0.6, 0.85], [0.6, 0.85]]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.9, 0.05), table.material); leg.position.set(x, 0.45, z); s.add(leg); }
      const bills = [['BANCA DI NAPOLI', 'Final notice', 'Balance: €48,000'], ['RENT', 'Three months overdue'], ['FORNITURE SRL', 'Unpaid invoice'], ['ELECTRICITY', 'Disconnection notice'], ['TAX OFFICE', 'Penalty']];
      bills.forEach((b, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.34), new THREE.MeshStandardMaterial({ map: paperTexture(b, ['OVERDUE', 'UNPAID', 'FINAL', 'OVERDUE', 'UNPAID'][i], i * 0.2) })); m.rotation.set(-Math.PI / 2, 0, (i - 2) * 0.35); m.position.set(-0.45 + i * 0.22, 0.952 + i * 0.002, 0.5 + (i % 2) * 0.12); s.add(m); });
      const c = this.chef(); pose(c, { Spine1: [0.3, 0, 0], Neck: [0.2, 0, 0], Head: [0.42, 0, 0], LeftArm: [-0.2, 0, -0.75], RightArm: [-0.2, 0, 0.75], LeftForeArm: [-1.1, 0, 0], RightForeArm: [-1.1, 0, 0] });
      c.position.set(0, 0, -0.1); s.add(c);
      cam.fov = 38; cam.position.set(1.7, 2.1, 2.9); cam.lookAt(0, 1.3, 0.2);
      img.p1 = this.shot(s, cam);
    }
    // --- P2: close-up of the letters (2D) ---
    {
      const c = document.createElement('canvas'); c.width = 640; c.height = 600; const g = c.getContext('2d');
      const grd = g.createLinearGradient(0, 0, 640, 600); grd.addColorStop(0, '#3a2414'); grd.addColorStop(1, '#1a0f08'); g.fillStyle = grd; g.fillRect(0, 0, 640, 600);
      for (let i = 0; i < 40; i++) { g.strokeStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.moveTo(0, i * 16 + Math.sin(i) * 6); g.bezierCurveTo(200, i * 16 + 8, 400, i * 16 - 8, 640, i * 16 + 4); g.stroke(); }
      const docs = [['BANCA DI NAPOLI', 'FINAL NOTICE', 'Amount due: €48,000', 'Pay within 7 days'], ['NOTICE OF EVICTION', 'Trattoria Leonardo', 'Rent unpaid since March'], ['FORNITURE ALIMENTARI', 'Invoice #2211', 'Account suspended']];
      docs.forEach((d, i) => {
        g.save(); g.translate(170 + i * 150, 220 + i * 70); g.rotate(-0.25 + i * 0.22);
        g.fillStyle = '#f3ecd8'; g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 18; g.fillRect(-120, -160, 240, 320); g.shadowBlur = 0;
        g.fillStyle = '#222'; g.font = 'bold 20px Georgia'; g.fillText(d[0], -105, -120);
        g.font = '16px Georgia'; d.slice(1).forEach((l, k) => g.fillText(l, -105, -85 + k * 24));
        g.fillStyle = '#aaa'; for (let k = 0; k < 6; k++) g.fillRect(-105, 0 + k * 18, 170 + (k * 37 % 40), 3);
        g.strokeStyle = '#c8282e'; g.lineWidth = 6; g.rotate(-0.2); g.strokeRect(-80, 95, 170, 50); g.fillStyle = '#c8282e'; g.font = 'bold 30px Arial'; g.fillText(['FINAL', 'EVICTION', 'UNPAID'][i], -66, 132);
        g.restore();
      });
      img.p2 = c.toDataURL('image/jpeg', 0.86);
    }
    // --- P3: the phone call ---
    {
      const s = this.stage('#0e1422');
      s.add(new THREE.HemisphereLight('#7a8ab8', '#120c08', 0.7));
      const key = new THREE.DirectionalLight('#ffd9a0', 1.6); key.position.set(2, 3, 3); s.add(key);
      const win = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.4), new THREE.MeshStandardMaterial({ color: '#1c2a4a', emissive: '#22325a', emissiveIntensity: 1 })); win.position.set(-0.8, 1.8, -1); s.add(win);
      for (let i = 0; i < 14; i++) { const w = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.08), new THREE.MeshStandardMaterial({ color: '#ffd27a', emissive: '#ffb84a', emissiveIntensity: 2 })); w.position.set(-1.4 + Math.random() * 1.2, 1.2 + Math.random() * 1.1, -0.99); s.add(w); }
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.06, 0.08), new THREE.MeshStandardMaterial({ color: '#2a1d14' })); frame.position.set(-0.8, 1.8, -0.97); s.add(frame);
      const wall = new THREE.Mesh(new THREE.PlaneGeometry(8, 5), new THREE.MeshStandardMaterial({ color: '#3a3040' })); wall.position.set(0, 2, -1.02); s.add(wall);
      const c = this.chef(); pose(c, { Head: [0.1, -0.3, 0.12], RightArm: [-0.55, 0, 0.55], RightForeArm: [-2.35, 0, 0.2], RightHand: [0, 0, 0.4], LeftArm: [0, 0, -0.6], LeftForeArm: [-0.4, 0, 0] });
      s.add(c); c.updateMatrixWorld(true);
      const hand = c.getObjectByName('RightHand'); const hp = new THREE.Vector3(); hand.getWorldPosition(hp);
      const phone = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.16, 0.08), new THREE.MeshStandardMaterial({ color: '#111', roughness: 0.3 })); phone.position.copy(hp).add(new THREE.Vector3(-0.03, 0.08, 0.02)); phone.rotation.z = 0.3; s.add(phone);
      cam.fov = 34; cam.position.set(0.4, 1.75, 1.9); cam.lookAt(-0.05, 1.55, 0);
      img.p3 = this.shot(s, cam);
    }
    // --- P4: Pati Aurelia at night ---
    const scene = this.world.scene;
    {
      this.world.setNight(); this.world.setEmissiveScale(1); scene.fog = new THREE.FogExp2('#05060a', 0.006); scene.background = new THREE.Color('#0b1022');
      for (const l of this.world.lamps) l.intensity = l.userData.base * 1.5;
      const fill = new THREE.HemisphereLight('#8aa0d8', '#1a120c', 0.6); scene.add(fill);
      cam.fov = 42; cam.position.set(-6, 4.5, 50); cam.lookAt(0, 8.5, 18);
      img.p4 = this.shot(scene, cam, 960, 600, false);
      scene.remove(fill);
    }
    // --- P5: the boss's office ---
    {
      const s = this.stage('#120606');
      s.add(new THREE.HemisphereLight('#402020', '#080404', 0.5));
      const back = new THREE.PointLight('#ff3a2a', 16, 8, 1.4); back.position.set(0, 2.6, -2.4); s.add(back);
      const lamp = new THREE.PointLight('#7dffb0', 2.5, 3, 1.6); lamp.position.set(0.55, 1.35, -0.6); s.add(lamp);
      const desk = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.85, 0.9), new THREE.MeshStandardMaterial({ color: '#3a1d10', roughness: 0.5 })); desk.position.set(0, 0.42, -0.7); s.add(desk);
      const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.16, 0.12, 16, 1, true), new THREE.MeshStandardMaterial({ color: '#1e6a3a', emissive: '#2aff7a', emissiveIntensity: 1.2, side: THREE.DoubleSide })); shade.position.set(0.55, 1.15, -0.6); s.add(shade);
      const dark = new THREE.MeshStandardMaterial({ color: '#0c0a0a', roughness: 0.6 });
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.9, 16), dark); body.position.set(0, 1.25, -1.35); s.add(body);
      const sh = new THREE.Mesh(new THREE.SphereGeometry(0.36, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), dark); sh.scale.set(1.15, 0.45, 0.8); sh.position.set(0, 1.66, -1.35); s.add(sh);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), new THREE.MeshStandardMaterial({ color: '#3a2a22' })); head.position.set(0, 1.9, -1.33); s.add(head);
      const hair = new THREE.Mesh(new THREE.SphereGeometry(0.165, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2.3), dark); hair.position.copy(head.position).add(new THREE.Vector3(0, 0.02, -0.01)); s.add(hair);
      for (const x of [-0.055, 0.055]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), new THREE.MeshStandardMaterial({ color: '#fff', emissive: '#ffd9a0', emissiveIntensity: 2 })); e.position.set(x, 1.93, -1.19); s.add(e); }
      const cigar = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.14, 8), new THREE.MeshStandardMaterial({ color: '#5a3a20' })); cigar.rotation.z = 1.3; cigar.position.set(0.08, 1.84, -1.17); s.add(cigar);
      const ember = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), new THREE.MeshStandardMaterial({ color: '#ff8a2a', emissive: '#ff5a1a', emissiveIntensity: 6 })); ember.position.set(0.148, 1.857, -1.17); s.add(ember);
      const c = this.chef(); pose(c, { Head: [-0.1, 0, 0], LeftArm: [0, 0, -0.75], RightArm: [0, 0, 0.75], LeftForeArm: [-0.5, 0, 0], RightForeArm: [-0.5, 0, 0] });
      c.rotation.y = Math.PI; c.position.set(0.75, 0, 0.6); s.add(c);
      cam.fov = 40; cam.position.set(1.25, 2.0, 2.4); cam.lookAt(-0.1, 1.55, -1.2);
      img.p5 = this.shot(s, cam);
    }
    // --- P6: by day, a full dining room ---
    {
      this.world.setDay();
      const c = this.chef(); const mixer = new THREE.AnimationMixer(c); const walk = this.assets.chef.animations.find(a => a.name === 'Walk'); if (walk) { mixer.clipAction(walk).play(); mixer.setTime(0.3); }
      pose(c, { Head: [-0.05, 0.25, 0] });
      c.position.set(-1.2, F, 12.2); c.rotation.y = Math.PI * 0.85; scene.add(c);
      cam.fov = 42; cam.position.set(1.6, F + 1.9, 16.3); cam.lookAt(-1.4, F + 1.5, 10.5);
      img.p6 = this.shot(scene, cam);
      scene.remove(c);
    }
    // --- P7: then the sun went down ---
    {
      this.world.setNight(); this.world.setEmissiveScale(0.25);
      for (const l of this.world.lamps) l.intensity = l.userData.base * 0.3;
      const ent = skClone(this.assets.entity.scene); ent.traverse(o => { o.visible = true; }); ent.position.set(-4.6, F + 0.05, -3.2); ent.rotation.y = 0.55; ent.scale.setScalar(1.08); scene.add(ent);
      const eyes = new THREE.PointLight('#9dffc4', 2, 4, 2); eyes.position.set(-4.4, F + 1.72, -2.8); scene.add(eyes);
      cam.fov = 38; cam.position.set(2.2, F + 1.7, 7.5); cam.lookAt(-3.6, F + 1.7, -2.6);
      img.p7 = this.shot(scene, cam, 1400, 520);
      scene.remove(ent, eyes);
    }
    this.world.setNight();
    this.hide(false);
    this.images = img;
    return img;
  }

  renderVictory() {
    this.hide(true);
    const img = {}, scene = this.world.scene, cam = new THREE.PerspectiveCamera(40, 1.6, 0.05, 300);
    this.world.setDawn(1);
    const c = this.chef(); pose(c, { Head: [-0.25, 0, 0], LeftArm: [0, 0, 1.9], RightArm: [0, 0, -1.9], LeftForeArm: [0, 0, 0.3], RightForeArm: [0, 0, -0.3] });
    c.position.set(0, F, 8.5); c.rotation.y = Math.PI; scene.add(c);
    cam.fov = 44; cam.position.set(0, F + 2.0, 1.5); cam.lookAt(0, F + 2.6, 20);
    img.v1 = this.shot(scene, cam, 1400, 560);
    c.rotation.y = 0.2; cam.fov = 34; cam.position.set(0.9, F + 1.9, 11.2); cam.lookAt(0, F + 1.7, 8.5);
    img.v2 = this.shot(scene, cam);
    scene.remove(c);
    this.hide(false);
    return img;
  }
}

// ---------- page building ----------
export const STORY = [
  [
    { img: 'p1', cls: 'w4 tall', caps: [['tl', 'Naples. Present day.'], ['br', 'Chef Leonardo had golden hands… and empty pockets.']] },
    { img: 'p2', cls: 'w2 tall', bubbles: [['thought', 'left:8%;top:6%', 'Mamma mia… forty-eight thousand?']], caps: [['bl', 'The bank stopped calling. The letters did not.']] },
    { img: 'p3', cls: 'w3', bubbles: [['', 'left:4%;top:6%', 'Marco, I’m finished. They’ll take the kitchen. Everything.'], ['phone right', 'right:4%;bottom:8%', 'Go see the boss of Pati Aurelia. The old hotel, famous in the ’80s. He’s hiring… and he pays well.']] },
    { img: 'p4', cls: 'w3', caps: [['tl', 'Pati Aurelia. Once the jewel of the city.'], ['br', 'Now the guests come for lunch… and leave before dark.']] },
  ],
  [
    { img: 'p5', cls: 'w3 tall', bubbles: [['', 'left:5%;top:5%', 'Chef. Waiter. Both. I pay twenty times the usual rate.'], ['right', 'right:5%;top:36%', 'Twenty?! Grazie, signore! When do I start?'], ['', 'left:5%;bottom:7%', 'You serve by day. The nights… are part of the job.']] },
    { img: 'p6', cls: 'w3 tall', caps: [['tl', 'By day, the dining room came alive.'], ['br', 'For the first time in years, he smiled.']], bubbles: [['right', 'right:6%;top:22%', 'Buongiorno! Today’s special: my nonna’s ragù!']] },
    { img: 'p7', cls: 'w6', caps: [['tl', 'Then the sun went down.'], ['br', '…and Pati Aurelia woke up.']], sfx: ['CLICK', 'left:52%;top:12%'] },
  ],
  [
    { splash: `<h2>Work the day. Survive the night.</h2><p>Cook and serve the guests until 11 PM. After midnight, something walks these halls. It vanishes when the sun rises, and then you get paid.</p><p style="opacity:.75">11:00 AM → 6:00 AM · ${CONFIG.dayMinutes + CONFIG.nightMinutes} minutes</p><button id="comic-start" class="big">Start the shift</button>`, cls: 'w6 tall' },
  ],
];

export function buildPage(el, panels, images) {
  el.innerHTML = '';
  const steps = [];
  for (const p of panels) {
    const d = document.createElement('div');
    d.className = `panel ${p.cls}${p.splash ? ' splash' : ''}`;
    if (p.img) d.style.backgroundImage = `url(${images[p.img]})`;
    if (p.splash) d.innerHTML = p.splash;
    for (const [pos, t] of p.caps || []) { const c = document.createElement('div'); c.className = `cap ${pos}`; c.textContent = t; d.appendChild(c); }
    const bubbles = (p.bubbles || []).map(([cls, style, t]) => { const b = document.createElement('div'); b.className = `bubble ${cls}`; b.style.cssText = style; b.textContent = t; d.appendChild(b); return b; });
    if (p.sfx) { const s = document.createElement('div'); s.className = 'sfx'; s.style.cssText = p.sfx[1]; s.textContent = p.sfx[0]; d.appendChild(s); }
    el.appendChild(d);
    steps.push(() => d.classList.add('in'));
    for (const b of bubbles) steps.push(() => b.classList.add('in'));
  }
  return steps;
}
