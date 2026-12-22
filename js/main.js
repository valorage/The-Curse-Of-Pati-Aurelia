import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { CONFIG, settings } from './config.js';
import { GameAudio } from './audio.js';
import { loadAssets } from './assets.js';
import { World } from './world.js';
import { Player } from './player.js';
import { Entity } from './entity.js';
import { Comic, STORY, buildPage } from './comic.js';
import { DayService } from './day.js';
import { Minimap, ENTITY_STATUS, legendHTML } from './minimap.js';

const $ = id => document.getElementById(id);
const F = CONFIG.floorY;
const screens = ['loading', 'title', 'comic', 'howto', 'pause', 'gameover', 'victory'];
function show(id) { for (const s of screens) $(s).classList.toggle('show', s === id); }

// ---------- renderer ----------
const canvas = $('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.setSize(innerWidth, innerHeight, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.05, 220);
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.55, 0.4, 0.86);
composer.addPass(bloom); composer.addPass(new OutputPass());
function draw() { if (settings.glow) composer.render(); else renderer.render(scene, camera); }
addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight, false); composer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
});

const audio = new GameAudio();
let world, player, entity, comic, assets, day;
let phase = 'day', minimap = null, mapOpen = false, hudT = 0;
let state = 'loading';

// ---------- boot ----------
(async function boot() {
  try {
    if (!renderer.capabilities.isWebGL2) throw new Error('This game needs a browser with WebGL 2.');
    assets = await loadAssets(p => { $('load-bar').style.width = `${Math.round(p * 92)}%`; $('load-text').textContent = `Opening the doors… ${Math.round(p * 100)}%`; });
    $('load-text').textContent = 'Lighting the candles…';
    await new Promise(r => setTimeout(r, 30));
    world = new World(scene, assets.restaurant);
    minimap = new Minimap(world);
    player = new Player(scene, assets.chef, world, audio);
    entity = new Entity(scene, assets.entity, world, audio);
    entity.onEvent = e => { if (e === 'chase') flashMsg('It has seen you. RUN!', 2.5); if (e === 'banished') { stats.banished++; flashMsg('The light burns it. It retreats into the dark…', 3); } };
    comic = new Comic(renderer, assets, world, hide => { player.model.visible = !hide; entity.model.visible = false; });
    batteries.init();
    day = new DayService(scene, assets, world, player, audio, { msg: (t, s) => flashMsg(t, s) });
    $('load-bar').style.width = '100%';
    player.model.visible = false;
    state = 'title'; show('title');
    $('howto-min').textContent = CONFIG.nightMinutes; $('howto-day').textContent = CONFIG.dayMinutes;
    $('opt-sens').value = settings.sensitivity; $('opt-vol').value = settings.volume; $('opt-glow').checked = settings.glow;
  } catch (e) {
    console.error(e);
    $('load-text').textContent = `Something went wrong: ${e.message}`;
  }
})();

// ---------- menus ----------
$('btn-story').onclick = () => { audio.init(settings.volume); audio.resume(); startComic(); };
$('btn-skip').onclick = () => { audio.init(settings.volume); audio.resume(); startGame(); };
$('btn-howto').onclick = () => show('howto');
$('howto-back').onclick = () => show(state === 'paused' ? 'pause' : 'title');
$('btn-resume').onclick = () => resume();
$('btn-quit').onclick = () => toTitle();
$('btn-retry').onclick = () => startGame();
$('btn-again').onclick = () => startGame();
$('btn-title').onclick = () => toTitle();
$('btn-title2').onclick = () => toTitle();
$('opt-sens').oninput = e => { settings.sensitivity = +e.target.value; settings.save(); };
$('opt-vol').oninput = e => { settings.volume = +e.target.value; audio.setVolume(settings.volume); settings.save(); };
$('opt-glow').onchange = e => { settings.glow = e.target.checked; settings.save(); };

function toTitle() { state = 'title'; toggleMap(false); audio.stopAmbience(); audio.stopMusic(); day?.end(); $('fade').classList.remove('on'); $('hud').classList.add('hidden'); $('click-lock').classList.add('hidden'); document.exitPointerLock?.(); player.model.visible = false; entity.model.visible = false; world.setNight(); show('title'); }

// ---------- comic ----------
let comicPage = 0, comicSteps = [], comicStep = 0;
function startComic() {
  state = 'comic'; show('loading'); $('load-text').textContent = 'Inking the story…';
  setTimeout(() => {
    comic.render();
    show('comic'); comicPage = 0; openPage();
  }, 40);
}
function openPage() {
  comicSteps = buildPage($('page'), STORY[comicPage], comic.images); comicStep = 0; advanceComic();
  $('comic').scrollTop = 0;
  const btn = $('comic-start'); if (btn) btn.onclick = e => { e.stopPropagation(); startGame(); };
}
function advanceComic() {
  if (comicStep < comicSteps.length) { comicSteps[comicStep++](); audio.tone?.(420 + comicStep * 30, 0.06, { type: 'triangle', gain: 0.04 }); return; }
  if (comicPage < STORY.length - 1) { comicPage++; openPage(); }
}
$('comic').addEventListener('click', e => { if (state === 'comic' && e.target.tagName !== 'BUTTON') advanceComic(); });
$('comic-skip').onclick = e => { e.stopPropagation(); startGame(); };

// ---------- input ----------
const input = { f: 0, b: 0, l: 0, r: 0, run: 0, crouch: 0, breath: 0 };
const KEYS = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r', ShiftLeft: 'run', ShiftRight: 'run', KeyC: 'crouch', ControlLeft: 'crouch', Space: 'breath' };
addEventListener('keydown', e => {
  if (state === 'comic' && (e.code === 'Space' || e.code === 'Enter')) { e.preventDefault(); advanceComic(); return; }
  if (state !== 'play') return;
  if (e.code === 'KeyM' && !e.repeat) { toggleMap(); return; }
  if (mapOpen && e.code === 'Escape') { toggleMap(false); return; }
  if (KEYS[e.code]) { input[KEYS[e.code]] = 1; e.preventDefault(); }
  if (e.code === 'KeyF' && !e.repeat) { if (phase === 'night') player.toggleFlash(); else flashMsg('No need for a flashlight in daylight.', 1.5); }
  if (e.code === 'KeyE' && !e.repeat) interact();
  if (e.code === 'Escape' || e.code === 'KeyP') pause();
});
addEventListener('keyup', e => { if (KEYS[e.code]) input[KEYS[e.code]] = 0; });
addEventListener('blur', () => { for (const k in input) input[k] = 0; });
let locked = false, dragging = false;
document.addEventListener('pointerlockchange', () => {
  locked = document.pointerLockElement === canvas;
  if (!locked && state === 'play') pause();
});
$('click-lock').onclick = () => { $('click-lock').classList.add('hidden'); canvas.requestPointerLock?.(); };
canvas.addEventListener('mousedown', () => { if (state === 'play' && !locked) dragging = true; });
addEventListener('mouseup', () => { dragging = false; });
addEventListener('mousemove', e => {
  if (state !== 'play' || (!locked && !dragging)) return;
  const s = 0.0022 * settings.sensitivity;
  if (player.hidden) { hideLook.yaw -= e.movementX * s; hideLook.pitch = THREE.MathUtils.clamp(hideLook.pitch - e.movementY * s, -0.6, 0.5); hideLook.yaw = THREE.MathUtils.clamp(hideLook.yaw, -1.1, 1.1); return; }
  player.yaw -= e.movementX * s;
  player.pitch = THREE.MathUtils.clamp(player.pitch + e.movementY * s, -0.9, 0.55);
});

function pause() { if (state !== 'play') return; toggleMap(false); state = 'paused'; show('pause'); document.exitPointerLock?.(); }
function resume() { show(null); state = 'play'; $('click-lock').classList.remove('hidden'); }

// ---------- HUD ----------
let msgTimer = 0;
function toggleMap(open = !mapOpen) {
  mapOpen = open; $('bigmap').classList.toggle('hidden', !open);
  if (open) { $('bigmap-legend').innerHTML = legendHTML(phase); $('bigmap-sub').textContent = phase === 'night' ? 'at night' : 'restaurant floor'; }
}
const KEYS_DAY = '<b>WASD</b> move · <b>Shift</b> run · <b>E</b> take order / cook / serve · <b>M</b> map · <b>Esc</b> pause';
const KEYS_NIGHT = '<b>WASD</b> move · <b>Shift</b> run · <b>C</b> crouch · <b>F</b> flashlight · <b>E</b> hide / pick up · <b>Space</b> hold breath · <b>M</b> map';
function camHeading() { const v = new THREE.Vector3(); camera.getWorldDirection(v); const l = Math.hypot(v.x, v.z) || 1; return [v.x / l, v.z / l]; }
function relArrow(h, from, to) {   // arrow pointing at a target, relative to where the camera looks
  const tx = to.x - from.x, tz = to.z - from.z, l = Math.hypot(tx, tz) || 1;
  const a = Math.atan2(h[0] * tz / l - h[1] * tx / l, h[0] * tx / l + h[1] * tz / l);
  return `<span class="arr" style="transform:rotate(${a.toFixed(2)}rad)">▲</span>`;
}
// minimap, meters and the night intel panel (runs every rendered frame while playing)
function updateHUD(dt) {
  if (!minimap) return;
  const heading = camHeading(), night = phase === 'night';
  let closestHide = null, hd = 1e9, closestBat = null, bd = 1e9, seen = false;
  if (night) {
    for (const s of world.hideSpots) { const d = s.at.distanceTo(player.pos); if (d < hd) { hd = d; closestHide = s; } }
    for (const b of batteries.items) { const d = b.pos.distanceTo(player.pos); if (d < bd) { bd = d; closestBat = b; } }
    if (entity.active && entity.model.visible) {
      const d = entity.pos.distanceTo(player.pos);
      seen = entity.state === 'chase' || (d < 18 && world.lineOfSight(entity.pos.clone().setY(entity.pos.y + 1.4), player.pos.clone().setY(player.pos.y + 1.4)));
    }
  }
  const info = { phase, player, heading, day, entity, batteries: batteries.items, nearestHide: closestHide, entitySeen: seen };
  minimap.draw($('minimap'), info, dt);
  if (mapOpen) minimap.draw($('bigmap-c'), { ...info, big: true }, 0);
  hudT -= dt; if (hudT > 0) return; hudT = 0.12;
  $('keys').innerHTML = night ? KEYS_NIGHT : KEYS_DAY;
  $('v-stamina').textContent = player.exhausted ? 'Out of breath' : `${Math.round(player.stamina * 100)}%`;
  if (!night) return;
  const bat = Math.round(player.battery * 100);
  $('v-battery').textContent = `${bat}% · ${player.flashOn ? 'ON' : 'OFF'}`;
  $('m-battery').parentElement.parentElement.classList.toggle('low', player.battery < 0.15);
  $('v-fear').textContent = fear < 0.25 ? 'Calm' : fear < 0.5 ? 'Uneasy' : fear < 0.8 ? 'Scared' : 'TERRIFIED';
  const [txt, col] = ENTITY_STATUS[entity.state] || ENTITY_STATUS.roam;
  const hideName = s => s.name.replace(/^(the|in the|behind the|under the) /, '');
  $('intel').innerHTML = `
    <div class="row"><span class="k">THE ENTITY</span><span class="v ${entity.state === 'chase' ? 'danger' : ''}" style="color:${col}">${txt}</span></div>
    ${seen ? `<div class="row"><span class="k">DISTANCE</span><span class="v" style="color:#ff7a6a">${entity.pos.distanceTo(player.pos).toFixed(0)} m away</span></div>` : ''}
    <div class="row"><span class="k">HIDE</span><span class="v">${player.hidden ? `Hiding ${player.hidden.name}` : closestHide ? `${relArrow(heading, player.pos, closestHide.at)} ${hideName(closestHide)} · ${hd.toFixed(0)} m` : '–'}</span></div>
    <div class="row"><span class="k">BATTERY</span><span class="v">${closestBat ? `${relArrow(heading, player.pos, closestBat.pos)} nearest · ${bd.toFixed(0)} m` : 'none left nearby'}</span></div>
    <div class="row"><span class="k">FOUND</span><span class="v">${stats.batteries} batteries · drove it back ${stats.banished}×</span></div>`;
}

function flashMsg(t, secs = 3) { $('msg').textContent = t; $('msg').classList.add('show'); msgTimer = secs; }
function clockText(p) {
  const mins = Math.floor(p * 360), h = Math.floor(mins / 60), m = mins % 60;
  return `${h === 0 ? 12 : h}:${String(m).padStart(2, '0')} AM`;
}

// ---------- batteries ----------
const batteries = {
  items: [],
  init() {
    const body = new THREE.CylinderGeometry(0.035, 0.035, 0.14, 12), cap = new THREE.CylinderGeometry(0.014, 0.014, 0.02, 10);
    this.mats = { body: new THREE.MeshStandardMaterial({ color: '#141414', roughness: 0.4 }), cap: new THREE.MeshStandardMaterial({ color: '#d8b060', metalness: 1, roughness: 0.3 }), band: new THREE.MeshStandardMaterial({ color: '#b8ffcc', emissive: '#59ff8a', emissiveIntensity: 2.2 }) };
    this.geo = { body, cap, band: new THREE.CylinderGeometry(0.0365, 0.0365, 0.03, 12) };
  },
  make(p) {
    const g = new THREE.Group();
    const b = new THREE.Mesh(this.geo.body, this.mats.body), c = new THREE.Mesh(this.geo.cap, this.mats.cap), band = new THREE.Mesh(this.geo.band, this.mats.band);
    c.position.y = 0.08; band.position.y = 0.035; g.add(b, c, band);
    g.rotation.z = Math.PI / 2; g.position.copy(p).add(new THREE.Vector3(0, 0.04, 0));
    scene.add(g); return g;
  },
  clear() { for (const i of this.items) scene.remove(i.mesh); this.items = []; },
  reset() { this.clear(); this.respawn = 0; for (let k = 0; k < 6; k++) this.spawn(); },
  spawn() {
    const free = world.batterySpots.filter(s => !this.items.some(i => i.pos.distanceTo(s) < 0.5) && s.distanceTo(player.pos) > 6);
    if (!free.length) return;
    const p = free[(Math.random() * free.length) | 0];
    this.items.push({ pos: p, mesh: this.make(p) });
  },
  update(dt, t) {
    for (const i of this.items) { i.mesh.rotation.y = t * 1.5; i.mesh.position.y = i.pos.y + 0.05 + Math.sin(t * 3 + i.pos.x) * 0.015; }
    this.respawn -= dt;
    if (this.respawn <= 0) { this.respawn = 150; if (this.items.length < 4) this.spawn(); }
  },
  near(p) { return this.items.find(i => i.pos.distanceTo(p) < 1.4 + (i.pos.y - F > 0.5 ? 0.3 : 0)); },
  take(i) { scene.remove(i.mesh); this.items.splice(this.items.indexOf(i), 1); },
};

// ---------- game state ----------
let elapsed = 0, dayElapsed = 0, closingT = 0, dayEvents = 0, lastHour = 0, fear = 0, panicT = 0, noiseT = 0, breath = 1, breathOut = false, jumpT = 0, dawnT = 0;
const stats = { batteries: 0, banished: 0 };
const hideLook = { yaw: 0, pitch: 0 };
let noises = [];

function startGame() {
  show(null); state = 'play'; phase = 'day';
  $('hud').classList.remove('hidden', 'night'); $('hud').classList.add('day'); $('click-lock').classList.remove('hidden');
  $('fade').classList.remove('on');
  world.setDay();
  player.reset(new THREE.Vector3(0, F, 16.5), 0);
  player.model.visible = true;
  entity.reset(); entity.model.visible = false;
  batteries.clear();
  day.start();
  elapsed = 0; dayElapsed = 0; closingT = 0; dayEvents = 0; lastHour = 0; fear = 0; panicT = 0; noiseT = 0; breath = 1; breathOut = false; jumpT = 0; dawnT = 0;
  stats.batteries = 0; stats.banished = 0;
  audio.init(settings.volume); audio.resume(); audio.stopAmbience(); audio.startMusic();
  flashMsg('11:00 AM. Pati Aurelia opens its doors. Take orders, cook, and serve!', 5);
  setTimeout(() => { if (state === 'play' && phase === 'day') flashMsg('Walk up to seated guests and press E. The kitchen is through the door on the left.', 6); }, 5500);
}

// 11 PM: the last guest leaves and the night begins
function beginClosing() {
  toggleMap(false);
  state = 'closing'; closingT = 0;
  day.end(); audio.stopMusic();
  $('fade-text').innerHTML = '11:00 PM. The last guest leaves.<br>The boss locks the front door from the outside.<br><br><i>“Don’t leave before sunrise, Leonardo. Whatever you hear.”</i>';
  $('fade').classList.add('on');
}
function closing(dt) {
  closingT += dt;
  if (closingT > 6 && phase === 'day') {
    phase = 'night'; state = 'play';
    $('hud').classList.remove('day'); $('hud').classList.add('night');
    world.setNight();
    player.reset(new THREE.Vector3(0, F, 15.5), 0);
    entity.reset();
    batteries.reset();
    elapsed = 0; lastHour = 0; fear = 0;
    audio.startAmbience();
    $('fade').classList.remove('on');
    flashMsg('12:00 AM. The lights die down. Survive until sunrise.', 5);
    setTimeout(() => { if (state === 'play' && phase === 'night') flashMsg('F: flashlight · Shift: run · C: crouch · E: hide', 5); }, 5500);
  }
}

function interact() {
  if (phase === 'day') { day.interact(player.pos); return; }
  if (player.hidden) { leaveHide(); return; }
  const b = batteries.near(player.pos);
  if (b) { batteries.take(b); player.battery = Math.min(1, player.battery + 0.4); stats.batteries++; audio.pickup(); flashMsg('Battery +40%', 1.5); return; }
  const spot = nearestHide();
  if (spot) enterHide(spot);
}
function nearestHide() { let best = null, bd = 1.5; for (const s of world.hideSpots) { const d = s.at.distanceTo(player.pos); if (d < bd) { bd = d; best = s; } } return best; }
function enterHide(spot) {
  player.hidden = spot; player.flashOn = false; player.light.intensity = 0; player.model.visible = false;
  hideLook.yaw = 0; hideLook.pitch = 0; breath = 1;
  audio.noise(0.25, { freq: 500, gain: 0.12 });
}
function leaveHide() {
  const s = player.hidden; player.hidden = null; player.pos.copy(s.at); player.model.visible = true;
  const d = s.look.clone().sub(s.at); player.yaw = Math.atan2(-d.x, -d.z);
}

const clock = new THREE.Clock();
let titleT = 0;
function loop() {
  requestAnimationFrame(loop);
  const dt = Math.min(clock.getDelta(), 0.05);
  if (!world) return;
  if (state === 'play') { tick(dt); if (state === 'play') updateHUD(dt); }
  else if (state === 'jumpscare') jumpscare(dt);
  else if (state === 'dawn') dawn(dt);
  else if (state === 'closing') closing(dt);
  else if (state === 'title' || state === 'gameover') { titleT += dt * 0.05; camera.position.set(Math.sin(titleT) * 9, F + 2.6, 9 + Math.cos(titleT) * 6); camera.lookAt(0, F + 3.5, -2); }
  if (state !== 'comic' && state !== 'victory' && state !== 'loading') draw();
}
requestAnimationFrame(loop);

function tick(dt) { if (phase === 'day') dayTick(dt); else nightTick(dt); }

function dayClock(p) {
  const mins = Math.floor((11 + p * 12) * 60), h24 = Math.floor(mins / 60) % 24, m = mins % 60;
  const h = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h}:${String(m).padStart(2, '0')} ${h24 < 12 ? 'AM' : 'PM'}`;
}
function dayTick(dt) {
  dayElapsed += dt;
  const p = Math.min(1, dayElapsed / (CONFIG.dayMinutes * 60)), hour = 11 + p * 12;
  const events = [[12.5, 'Lunch rush! The tables are filling up.'], [15, 'The afternoon lull. Catch your breath.'], [19, 'Dinner service! Busiest hours of the day.'], [22, '10:00 PM. Last orders.']];
  if (dayEvents < events.length && hour >= events[dayEvents][0]) { flashMsg(events[dayEvents][1], 4); audio.tone(988, 0.3, { type: 'triangle', gain: 0.08 }); dayEvents++; }
  if (p >= 1) { beginClosing(); return; }
  player.update(dt, input, camera);
  player.placeCamera(camera, dt);
  day.update(dt, p, camera);
  audio.setListener(camera);
  $('clock-time').textContent = dayClock(p);
  $('night-bar').style.width = `${p * 100}%`;
  $('m-stamina').style.width = `${player.stamina * 100}%`;
  $('m-stamina').style.background = player.exhausted ? '#7a5a2e' : '';
  $('orders').innerHTML = day.ordersHTML();
  const r = day.rating;
  $('wallet').innerHTML = `Tips: €${day.tips}<small>${day.served} served · ${day.angry} walked out${r ? ` · ${'★'.repeat(Math.round(r))}${'☆'.repeat(5 - Math.round(r))}` : ''}</small>`;
  $('prompt').textContent = day.prompt(player.pos);
  $('hidden-tag').style.display = 'none'; $('crosshair').style.display = 'block';
  msgTimer -= dt; if (msgTimer <= 0) $('msg').classList.remove('show');
}

function nightTick(dt) {
  elapsed += dt;
  const progress = Math.min(1, elapsed / (CONFIG.nightMinutes * 60));
  // hours
  const hour = Math.floor(progress * 6);
  if (hour > lastHour && hour < 6) {
    lastHour = hour; audio.chime();
    flashMsg([, '1:00 AM. Something is moving between the tables.', '2:00 AM. Keep your batteries close.', '3:00 AM. The witching hour. It is faster now.', '4:00 AM. Don\'t let it corner you.', '5:00 AM. Hold on… the sky is getting lighter.'][hour], 5);
  }
  if (progress >= 1) { state = 'dawn'; dawnT = 0; audio.dawn(); flashMsg('6:00 AM. The sun rises.', 6); return; }
  // player
  const hidden = !!player.hidden;
  input.breath && hidden ? (breath = Math.max(0, breath - dt / 8)) : (breath = Math.min(1, breath + dt / 4));
  if (breath <= 0 && !breathOut) { breathOut = true; audio.noise(0.6, { freq: 700, gain: 0.25 }); noises.push({ pos: player.pos.clone(), radius: 7 }); }
  if (breath > 0.3) breathOut = false;
  player.update(dt, input, camera);
  if (hidden) {
    const s = player.hidden, base = s.look.clone().sub(s.view);
    const yaw = Math.atan2(base.x, base.z) + hideLook.yaw, len = Math.hypot(base.x, base.z);
    camera.position.copy(s.view);
    camera.lookAt(s.view.clone().add(new THREE.Vector3(Math.sin(yaw) * len, base.y + hideLook.pitch * len, Math.cos(yaw) * len)));
  } else player.placeCamera(camera, dt);
  // noises (throttled so the AI isn't flooded)
  noiseT -= dt;
  if (noiseT <= 0) { noiseT = 0.5; if (player.noise > 0) noises.push({ pos: player.pos.clone(), radius: player.noise }); }
  // entity
  if (hidden && !input.breath && entity.active && entity.pos.distanceTo(player.pos) < 2.2 && Math.random() < dt * 0.9) entity.sawHide = true, entity.setState('searchHide'), entity.goTo(player.hidden.at);
  const res = entity.update(dt, { player, progress, noises });
  noises = [];
  if (res === 'caught') { startJumpscare(progress); return; }
  // fear
  const d = entity.active ? entity.pos.distanceTo(player.pos) : 99;
  let df = -0.04;
  if (d < 11) df += (11 - d) / 11 * 0.16;
  if (!player.flashOn && !hidden) df += 0.012;
  if (hidden) df += 0.01 + (input.breath ? 0.02 : 0);
  if (player.flashOn) df -= 0.02;
  if (entity.state === 'chase') df += 0.05;
  fear = THREE.MathUtils.clamp(fear + df * dt, 0, 1);
  if (fear >= 0.999) { panicT -= dt; if (panicT <= 0) { panicT = 1.6; noises.push({ pos: player.pos.clone(), radius: 16 }); flashMsg('Leonardo panics!', 1.4); } }
  audio.heartbeat(dt, fear);
  audio.setListener(camera);
  world.updateFlicker(dt, entity.pos, player.pos, entity.active);
  batteries.update(dt, elapsed);
  // camera shake when it is close
  if (d < 6) { const k = (6 - d) / 6 * 0.025; camera.position.x += (Math.random() - 0.5) * k; camera.position.y += (Math.random() - 0.5) * k; }
  // HUD
  $('clock-time').textContent = clockText(progress);
  $('night-bar').style.width = `${progress * 100}%`;
  $('m-battery').style.width = `${player.battery * 100}%`;
  $('m-stamina').style.width = `${player.stamina * 100}%`;
  $('m-stamina').style.background = player.exhausted ? '#7a5a2e' : '';
  $('m-fear').style.width = `${fear * 100}%`;
  $('vignette').style.opacity = (0.55 + fear * 0.45).toFixed(2);
  $('vignette').style.background = `radial-gradient(ellipse at center, transparent ${45 - fear * 20}%, rgba(${Math.round(fear * 120)},0,0,${(fear * 0.35).toFixed(2)}) 62%, rgba(0,0,0,.92))`;
  $('hidden-tag').style.display = hidden ? 'block' : 'none';
  $('hidden-tag').innerHTML = hidden ? `HIDDEN ${player.hidden.name.toUpperCase()} · hold <b>Space</b> to hold your breath (${Math.round(breath * 100)}%) · <b>E</b> to leave` : '';
  $('crosshair').style.display = hidden ? 'none' : 'block';
  let prompt = '';
  if (!hidden) { const b = batteries.near(player.pos); if (b) prompt = 'E · take the battery'; else { const s = nearestHide(); if (s) prompt = `E · hide ${s.name}`; } }
  $('prompt').textContent = prompt;
  msgTimer -= dt; if (msgTimer <= 0) $('msg').classList.remove('show');
  if (CONFIG.debug) window.__dbg = { state: entity.state, d: d.toFixed(1), fear: fear.toFixed(2), p: progress.toFixed(3) };
}

// ---------- caught ----------
let caughtAt = '';
function startJumpscare(progress) {
  toggleMap(false);
  state = 'jumpscare'; jumpT = 0; caughtAt = clockText(progress);
  player.hidden = null; player.flashOn = false;
  audio.scream(); audio.stopAmbience();
  $('hud').classList.add('hidden'); document.exitPointerLock?.();
  const face = player.head;
  entity.model.visible = true; entity.flick = 0;
  const dir = entity.pos.clone().sub(player.pos).setY(0); if (dir.lengthSq() < 0.01) dir.set(0, 0, -1); dir.normalize();
  entity.pos.copy(player.pos).addScaledVector(dir, 0.75);
  entity.heading = Math.atan2(-dir.x, -dir.z);
  camera.position.copy(face);
}
function jumpscare(dt) {
  jumpT += dt;
  entity.animate(dt, 0, {});
  entity.model.visible = true;
  const head = entity.pos.clone().setY(F + 1.75);
  camera.lookAt(head);
  camera.position.x += (Math.random() - 0.5) * 0.06; camera.position.y += (Math.random() - 0.5) * 0.06;
  camera.fov = THREE.MathUtils.lerp(62, 40, Math.min(1, jumpT * 3)); camera.updateProjectionMatrix();
  if (jumpT > 1.7) {
    camera.fov = 62; camera.updateProjectionMatrix();
    state = 'gameover'; entity.model.visible = false; player.model.visible = false;
    $('go-text').textContent = `The entity claimed Chef Leonardo at ${caughtAt}. The day's tips (€${day.tips}) and twenty times the wage stay in the boss's drawer. No one collects pay from the dark.`;
    show('gameover');
  }
}

// ---------- sunrise ----------
function dawn(dt) {
  dawnT += dt;
  const t = Math.min(1, dawnT / 6);
  world.setDawn(t);
  if (entity.visible && entity.state !== 'gone') { entity.vanish(9999); }
  entity.animate(dt, 0, {});
  player.update(dt, { f: 0, b: 0, l: 0, r: 0 }, camera);
  if (!player.hidden) player.placeCamera(camera, dt);
  if (dawnT > 7) {
    state = 'victory'; toggleMap(false); audio.stopAmbience(); $('hud').classList.add('hidden'); document.exitPointerLock?.();
    const v = { ...comic.renderVictory(), p5: comic.images?.p5 || comic.render().p5 };
    const P = CONFIG.pay, wage = P.usualDaily * P.multiplier, bonus = day.rating >= 4 ? P.ratingBonus : 0, tips = day.tips, total = wage + bonus + tips;
    const debtLeft = Math.max(0, P.debt - total);
    const fmt = n => '€' + n.toLocaleString('en-US');
    const pages = [
      { img: 'v1', cls: 'w6', caps: [['tl', '6:00 AM. The first light touched the marble.'], ['br', 'The thing in the dark was gone. For now.']] },
      { img: 'p5', cls: 'w3 tall', bubbles: [['', 'left:5%;top:5%', 'As promised, Leonardo. Twenty times the usual rate.'], ['right', 'right:5%;top:38%', 'Grazie, signore… I’m still alive. Barely.'], ['', 'left:5%;bottom:7%', 'Most of them don’t make it to payday. See you at eleven.']] },
      { splash: `<div class="slip"><h3>Pati Aurelia · Pay slip</h3>
        <div class="row"><span>Daily wage (${fmt(P.usualDaily)} × ${P.multiplier})</span><span>${fmt(wage)}</span></div>
        <div class="row"><span>Tips (${day.served} guests served)</span><span>${fmt(tips)}</span></div>
        <div class="row"><span>Service bonus ${day.rating >= 4 ? '(4★ or better)' : '(needs 4★)'}</span><span>${fmt(bonus)}</span></div>
        <div class="row tot"><span>Paid to Leonardo</span><span>${fmt(total)}</span></div>
        <div class="row"><span>Debt remaining</span><span>${fmt(debtLeft)} of ${fmt(P.debt)}</span></div></div>
        <p style="margin-top:10px">Rating ${day.rating ? day.rating.toFixed(1) + '★' : '–'} · ${day.angry} walked out · driven back the entity ${stats.banished}×</p>
        <p style="font-family:Bangers;font-size:26px;letter-spacing:.06em">Day one is over. To be continued…</p>`, cls: 'w3 tall' },
    ];
    const steps = buildPage($('victory-page'), pages, v);
    show('victory');
    steps.forEach((s, i) => setTimeout(s, 300 + i * 500));
    try { localStorage.setItem('pa.survived', String((+localStorage.getItem('pa.survived') || 0) + 1)); } catch { /* ignore */ }
  }
}

// test hooks (used by automated browser tests; harmless in play)
window.__game = {
  get state() { return state; }, startGame, startComic,
  get phase() { return phase; }, get day() { return day; },
  setProgress(p) { if (phase === 'day') dayElapsed = p * CONFIG.dayMinutes * 60; else elapsed = p * CONFIG.nightMinutes * 60; },
  get player() { return player; }, get entity() { return entity; }, get world() { return world; }, camera, draw,
  advanceComic, enterHide: i => enterHide(world.hideSpots[i]), interact,
  // run the simulation without rendering (for headless tests)
  simulate(seconds, keys = {}) { Object.assign(input, keys); const n = Math.round(seconds / 0.05); for (let i = 0; i < n; i++) { if (state === 'play') tick(0.05); else if (state === 'jumpscare') jumpscare(0.05); else if (state === 'dawn') dawn(0.05); else if (state === 'closing') closing(0.05); else break; } for (const k in keys) input[k] = 0; return state; },
  get fear() { return fear; }, stats, updateHUD, toggleMap,
};
