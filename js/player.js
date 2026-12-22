import * as THREE from 'three';
import { CONFIG } from './config.js';

const UP = new THREE.Vector3(0, 1, 0);
const tmpBox = new THREE.Box3(), tmpSeg = new THREE.Line3(), tV = new THREE.Vector3(), tV2 = new THREE.Vector3();

export class Player {
  constructor(scene, gltf, world, audio) {
    this.world = world; this.audio = audio;
    this.model = gltf.scene;
    this.model.traverse(o => { if (o.isMesh) { o.frustumCulled = false; } });
    scene.add(this.model);
    this.mixer = new THREE.AnimationMixer(this.model);
    this.actions = {};
    for (const c of gltf.animations) this.actions[c.name] = this.mixer.clipAction(c);
    for (const a of Object.values(this.actions)) { a.play(); a.setEffectiveWeight(0); }
    this.bones = {}; this.model.traverse(o => { if (o.isBone) this.bones[o.name] = o; });
    // flashlight
    this.light = new THREE.SpotLight('#fff1d6', 0, CONFIG.flashlight.range, CONFIG.flashlight.angle, 0.45, 1.4);
    this.light.target = new THREE.Object3D(); scene.add(this.light, this.light.target);
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3();
    this.reset();
  }

  reset(spawn = new THREE.Vector3(0, CONFIG.floorY, 15), yaw = 0) {
    this.pos.copy(spawn); this.vel.set(0, 0, 0);
    this.yaw = yaw; this.pitch = -0.12; this.facing = Math.PI + yaw;
    this.stamina = 1; this.battery = 1; this.flashOn = false;
    this.crouch = 0; this.speed = 0; this.noise = 0; this.stepDist = 0; this.exhausted = false;
    this.hidden = null; this.onGround = true; this.carrying = 0;
    this.model.visible = true;
    this.light.intensity = 0;
  }

  toggleFlash() {
    if (this.hidden) return;
    if (!this.flashOn && this.battery <= 0.001) return;
    this.flashOn = !this.flashOn; this.audio.click();
  }

  // capsule vs. hotel geometry (three-mesh-bvh shapecast)
  collide() {
    const r = CONFIG.player.radius, h = this.crouch > 0.5 ? 1.1 : CONFIG.player.height;
    tmpSeg.start.set(this.pos.x, this.pos.y + r, this.pos.z);
    tmpSeg.end.set(this.pos.x, this.pos.y + h - r, this.pos.z);
    tmpBox.makeEmpty(); tmpBox.expandByPoint(tmpSeg.start); tmpBox.expandByPoint(tmpSeg.end); tmpBox.min.addScalar(-r); tmpBox.max.addScalar(r);
    const before = tmpSeg.start.clone();
    this.world.collider.boundsTree.shapecast({
      intersectsBounds: b => b.intersectsBox(tmpBox),
      intersectsTriangle: tri => {
        const d = tri.closestPointToSegment(tmpSeg, tV, tV2);
        if (d < r) { const dir = tV2.sub(tV).normalize(); const depth = r - d; tmpSeg.start.addScaledVector(dir, depth); tmpSeg.end.addScaledVector(dir, depth); }
      },
    });
    const delta = tmpSeg.start.clone().sub(before);
    this.onGround = delta.y > Math.abs(this.vel.y * 0.016 * 0.25) || delta.y > 0.0005;
    const off = Math.max(0, delta.length() - 1e-5);
    if (off > 0) { this.pos.add(delta); if (this.onGround) this.vel.y = 0; }
  }

  update(dt, input, camera) {
    const P = CONFIG.player;
    if (this.hidden) { this.speed = 0; this.noise = 0; this.updateAnim(dt, 0); this.stamina = Math.min(1, this.stamina + dt / 8); return; }
    // movement relative to camera yaw
    const f = (input.f ? 1 : 0) - (input.b ? 1 : 0), s = (input.r ? 1 : 0) - (input.l ? 1 : 0);
    const want = new THREE.Vector3(s, 0, -f);
    const moving = want.lengthSq() > 0;
    const crouching = input.crouch;
    this.crouch = THREE.MathUtils.damp(this.crouch, crouching ? 1 : 0, 10, dt);
    let running = input.run && moving && !crouching && !this.exhausted;
    if (running) { this.stamina -= dt / P.staminaSeconds; if (this.stamina <= 0) { this.stamina = 0; this.exhausted = true; } }
    else { this.stamina = Math.min(1, this.stamina + dt / (P.staminaSeconds * 1.6)); if (this.stamina > 0.35) this.exhausted = false; }
    const target = !moving ? 0 : crouching ? P.crouch : running ? P.run : P.walk;
    this.speed = THREE.MathUtils.damp(this.speed, target, 8, dt);
    if (moving) {
      want.normalize().applyAxisAngle(UP, this.yaw);
      this.facing = dampAngle(this.facing, Math.atan2(want.x, want.z), 10, dt);
      this.pos.addScaledVector(want, this.speed * dt);
      this.lastDir = want;
    } else if (this.speed > 0.05 && this.lastDir) this.pos.addScaledVector(this.lastDir, this.speed * dt);
    // gravity + collision (two passes for stability)
    this.vel.y -= 25 * dt; this.pos.y += this.vel.y * dt;
    this.collide(); this.collide();
    if (this.pos.y < CONFIG.floorY - 0.5) { this.pos.y = CONFIG.floorY; this.vel.y = 0; }
    // footsteps & noise (radius in metres the entity can hear)
    const kind = running ? 'run' : crouching ? 'crouch' : 'walk';
    this.noise = !moving ? 0 : running ? 13 : crouching ? 0 : 4.5;
    this.stepDist += this.speed * dt;
    const stride = running ? 0.95 : crouching ? 0.55 : 0.7;
    if (this.stepDist > stride) { this.stepDist = 0; this.audio.footstep(kind); }
    // flashlight battery
    if (this.flashOn) { this.battery -= dt * CONFIG.flashlight.drainPerSecond / 100 * 1.0; if (this.battery <= 0) { this.battery = 0; this.flashOn = false; } }
    this.updateAnim(dt, this.speed, running);
    this.updateFlashlight(camera);
  }

  updateAnim(dt, speed, running) {
    const walkW = THREE.MathUtils.clamp(speed / 1.2, 0, 1);
    this.actions.Idle?.setEffectiveWeight(1 - walkW);
    if (this.actions.Walk) { this.actions.Walk.setEffectiveWeight(walkW); this.actions.Walk.timeScale = Math.max(0.6, speed / 1.9) * (running ? 0.85 : 1); }
    this.actions.Wave?.setEffectiveWeight(0);
    this.mixer.update(dt);
    // crouch / run lean layered on top of the clips
    const c = this.crouch, b = this.bones;
    const add = (n, x, y = 0, z = 0) => { if (b[n]) b[n].quaternion.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z))); };
    if (c > 0.01) {
      if (b.Hips) b.Hips.position.y -= 0.32 * c;
      add('Spine', 0.35 * c); add('Spine1', 0.2 * c); add('Head', -0.3 * c);
      add('LeftUpLeg', -1.0 * c); add('RightUpLeg', -1.0 * c); add('LeftLeg', 1.5 * c); add('RightLeg', 1.5 * c); add('LeftFoot', -0.5 * c); add('RightFoot', -0.5 * c);
    }
    if (running) { add('Spine', 0.18); add('Spine1', 0.08); }
    if (this.carrying) {   // hold the plates out in front
      b.LeftArm?.quaternion.copy(new THREE.Quaternion().setFromEuler(new THREE.Euler(-1.05, 0, -0.62)));
      b.RightArm?.quaternion.copy(new THREE.Quaternion().setFromEuler(new THREE.Euler(-1.05, 0, 0.62)));
      b.LeftForeArm?.quaternion.copy(new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.9, 0, 0.2)));
      b.RightForeArm?.quaternion.copy(new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.9, 0, -0.2)));
    }
    this.model.position.copy(this.pos);
    this.model.rotation.set(0, this.facing, 0);
  }

  updateFlashlight(camera) {
    const on = this.flashOn && this.battery > 0;
    const low = this.battery < 0.15;
    const flick = on && low && Math.random() < 0.08 ? 0.15 : 1;
    this.light.intensity = on ? 60 * flick * (low ? 0.6 : 1) : 0;
    const dir = camera.getWorldDirection(tV).clone();
    const origin = this.pos.clone().add(new THREE.Vector3(0, 1.35 - this.crouch * 0.4, 0)).addScaledVector(new THREE.Vector3(Math.sin(this.facing), 0, Math.cos(this.facing)), 0.3);
    this.light.position.copy(origin);
    this.light.target.position.copy(origin).addScaledVector(dir, 10);
    this.flashDir = dir;
  }

  // third-person camera with wall avoidance
  placeCamera(camera, dt) {
    if (this.hidden) return;
    const head = this.pos.clone().add(new THREE.Vector3(0, 1.6 - this.crouch * 0.55, 0));
    const dir = new THREE.Vector3(Math.sin(this.yaw) * Math.cos(this.pitch), -Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const pivot = head.clone().addScaledVector(right, 0.38);
    let dist = 2.7;
    const hit = this.world.raycastSolid(pivot, dir, dist + 0.3);
    if (hit) dist = Math.max(0.35, hit.distance - 0.3);
    this.camDist = this.camDist === undefined ? dist : (dist < this.camDist ? dist : THREE.MathUtils.damp(this.camDist, dist, 4, dt));
    camera.position.copy(pivot).addScaledVector(dir, this.camDist);
    camera.lookAt(pivot.clone().addScaledVector(dir, -4));
    this.model.visible = this.camDist > 0.6;
  }

  get head() { return this.pos.clone().add(new THREE.Vector3(0, 1.55 - this.crouch * 0.55, 0)); }
}

function dampAngle(a, b, k, dt) { let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI; if (d < -Math.PI) d += Math.PI * 2; return a + d * (1 - Math.exp(-k * dt)); }
