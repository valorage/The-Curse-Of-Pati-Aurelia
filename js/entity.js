import * as THREE from 'three';
import { CONFIG } from './config.js';

const F = CONFIG.floorY;

export class Entity {
  constructor(scene, gltf, world, audio) {
    this.world = world; this.audio = audio;
    this.model = gltf.scene;
    this.model.scale.setScalar(1.08);
    this.model.traverse(o => {
      if (o.isMesh) {
        o.frustumCulled = false;
        const m = o.material;
        if (m?.name === 'GlowingEyes') this.eyes = m;
      }
    });
    this.eyeLight = new THREE.PointLight('#9dffc4', 0, 5, 2);
    this.eyeLight.position.set(0, 1.62, 0.45);
    this.model.add(this.eyeLight);
    scene.add(this.model);
    this.pos = new THREE.Vector3();
    this.reset();
  }

  reset() {
    this.state = 'dormant'; this.timer = 50;       // the first ~50 s are quiet
    this.pos.set(0, F, -16); this.heading = 0;
    this.path = null; this.pathT = 0; this.target = null;
    this.stun = 0; this.lastSeen = null; this.lostFor = 0; this.sawHide = null;
    this.visible = false; this.model.visible = false; this.flick = 0; this.t = 0;
    this.banishes = 0;
  }

  get active() { return this.visible && this.state !== 'gone' && this.state !== 'dormant'; }

  appear(pos) {
    this.pos.copy(pos); this.visible = true; this.flick = 0.6; this.stun = 0;
    this.setState('roam');
    this.audio.whisper();
  }
  vanish(seconds) {
    this.setState('gone'); this.timer = seconds; this.flick = 0.6; this.path = null; this.sawHide = null;
  }
  setState(s) {
    if (CONFIG.debug && s !== this.state) console.log('[entity]', this.state, '->', s);
    if (s === 'chase' && this.state !== 'chase') { this.audio.stinger(); this.onEvent?.('chase'); }
    this.state = s; this.repath = 0;
  }
  goTo(p) { this.target = p.clone(); this.path = this.world.findPath(this.pos, p); this.pathI = 1; }

  // ctx: { player, progress, noises: [{pos, radius}] }
  update(dt, ctx) {
    const pl = ctx.player, prog = ctx.progress, E = CONFIG.entity;
    this.t += dt;
    const boost = 1 + 0.35 * prog + (prog > 0.5 ? 0.12 : 0);   // stronger after the witching hour
    // ---------- appearance timers ----------
    if (this.state === 'dormant' || this.state === 'gone') {
      this.timer -= dt;
      if (this.timer <= 0) {
        // reappear somewhere out of sight, not too close
        let p = null;
        for (let k = 0; k < 30; k++) { const c = this.world.randomWalkPos(pl.pos, 14); if (!this.world.lineOfSight(pl.head, c.clone().setY(F + 1.5))) { p = c; break; } p = c; }
        this.appear(p);
      }
      this.animate(dt, 0, ctx);
      return null;
    }
    const toPlayer = pl.pos.clone().sub(this.pos); toPlayer.y = 0;
    const dist = toPlayer.length();
    // ---------- senses ----------
    const eye = this.pos.clone().setY(F + 1.6);
    const fwd = new THREE.Vector3(Math.sin(this.heading), 0, Math.cos(this.heading));
    const inFov = dist < 0.1 || fwd.dot(toPlayer.clone().normalize()) > Math.cos(THREE.MathUtils.degToRad(75));
    const range = (pl.flashOn ? 23 : pl.crouch > 0.5 ? 6.5 : E.sight) + prog * 4;
    let sees = false;
    if (!pl.hidden && dist < range && inFov) sees = this.world.lineOfSight(eye, pl.head);
    if (!pl.hidden && dist < 2.4) sees = true;   // senses you up close
    for (const n of ctx.noises) if (n.pos.distanceTo(this.pos) < n.radius && this.state !== 'chase') { this.lastSeen = n.pos.clone(); this.setState('investigate'); this.goTo(n.pos); }
    // ---------- flashlight in its face ----------
    if (pl.flashOn && pl.battery > 0 && !pl.hidden) {
      const toE = eye.clone().sub(pl.light.position), d = toE.length();
      if (d < CONFIG.flashlight.range && pl.flashDir && toE.normalize().dot(pl.flashDir) > Math.cos(CONFIG.flashlight.angle * 0.8) && this.world.lineOfSight(pl.light.position, eye)) {
        this.stun += dt; pl.battery = Math.max(0, pl.battery - dt * 0.004);
        if (this.stun > E.stunSeconds) { this.banishes++; this.audio.banish(); this.onEvent?.('banished'); this.vanish(THREE.MathUtils.lerp(38, 20, prog) + Math.random() * 10); this.animate(dt, 0, ctx); return null; }
      } else this.stun = Math.max(0, this.stun - dt * 0.5);
    } else this.stun = Math.max(0, this.stun - dt * 0.5);
    // ---------- states ----------
    let speed = E.roam;
    if (sees && this.state !== 'chase' && this.state !== 'searchHide') { this.setState('chase'); }
    if (this.state === 'chase') {
      speed = E.chase;
      if (sees) { this.lastSeen = pl.pos.clone(); this.lostFor = 0; }
      else this.lostFor += dt;
      if (pl.hidden) {
        // did it watch you climb in?
        if (this.sawHide === null) this.sawHide = this.lostFor < 0.6 && dist < 12;
        if (this.sawHide) { this.setState('searchHide'); this.goTo(pl.hidden.at); }
        else { this.setState('investigate'); this.goTo(this.lastSeen || pl.pos); }
      } else if (this.lostFor > 4) { this.setState('investigate'); this.goTo(this.lastSeen || pl.pos); }
      else {
        this.repath -= dt;
        if (this.repath <= 0) { this.repath = 0.35; if (this.world.gridLine(this.pos, pl.pos)) { this.path = [this.pos.clone(), pl.pos.clone()]; this.pathI = 1; } else this.goTo(pl.pos); }
      }
    } else if (this.state === 'investigate') {
      speed = E.investigate;
      if (!this.path || this.pathI >= this.path.length) { this.timer = (this.timer ?? 0) - dt; if (this.timer < -3) { this.timer = 0; this.setState('roam'); } }
    } else if (this.state === 'searchHide') {
      speed = E.chase * 0.85;
      if (!pl.hidden) this.setState('chase');
      else if (this.pos.distanceTo(pl.hidden.at) < 1.3) return 'caught';
    } else { // roam
      if (!this.path || this.pathI >= this.path.length) {
        // wander, drifting towards the player as the night goes on
        const t = Math.random() < 0.25 + prog * 0.45 ? pl.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 12, 0, (Math.random() - 0.5) * 12)) : this.world.randomWalkPos();
        this.goTo(t);
      }
      if (pl.hidden && this.state === 'roam') this.sawHide = null;
    }
    if (!pl.hidden) this.sawHide = this.state === 'chase' ? null : this.sawHide;
    // ---------- move along the path ----------
    speed *= boost * (this.stun > 0 ? 0.35 : 1);
    let moved = 0;
    if (this.path && this.pathI < this.path.length) {
      const wp = this.path[this.pathI], d = wp.clone().sub(this.pos); d.y = 0;
      const l = d.length();
      if (l < 0.25) this.pathI++;
      else { const step = Math.min(l, speed * dt); this.pos.addScaledVector(d.normalize(), step); moved = step / dt; this.heading = dampAngle(this.heading, Math.atan2(d.x, d.z), 6, dt); }
    }
    if (this.state === 'chase' && dist < 4) this.heading = dampAngle(this.heading, Math.atan2(toPlayer.x, toPlayer.z), 10, dt);
    // ---------- caught? ----------
    if (!pl.hidden && dist < E.catchDistance) return 'caught';
    this.animate(dt, moved, ctx);
    return null;
  }

  animate(dt, speed, ctx) {
    // flicker in / out instead of fading (the model stays fully opaque)
    if (this.flick > 0) { this.flick -= dt; this.model.visible = Math.random() < 0.5; if (this.flick <= 0) this.model.visible = this.visible && this.state !== 'gone'; }
    else this.model.visible = this.visible && this.state !== 'gone' && this.state !== 'dormant';
    if (this.state === 'gone') this.visible = false;
    const chase = this.state === 'chase' || this.state === 'searchHide';
    const bob = Math.sin(this.t * 2.2) * 0.05 + 0.06;
    this.model.position.set(this.pos.x, F + bob, this.pos.z);
    const jitter = chase ? (Math.random() - 0.5) * 0.06 : 0;
    this.model.rotation.set(chase ? 0.18 : 0.05, this.heading + jitter, Math.sin(this.t * 1.3) * 0.04 + jitter);
    if (this.stun > 0) { this.model.position.x += (Math.random() - 0.5) * 0.08 * this.stun; this.model.position.z += (Math.random() - 0.5) * 0.08 * this.stun; }
    const pulse = 0.7 + 0.3 * Math.sin(this.t * (chase ? 9 : 3));
    if (this.eyes) this.eyes.emissiveIntensity = 7 * pulse;
    this.eyeLight.intensity = this.model.visible ? 1.2 * pulse : 0;
    this.audio.setEntity(this.pos, this.model.visible ? (chase ? 0.5 : 0.22) : 0);
  }
}

function dampAngle(a, b, k, dt) { let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI; if (d < -Math.PI) d += Math.PI * 2; return a + d * (1 - Math.exp(-k * dt)); }
