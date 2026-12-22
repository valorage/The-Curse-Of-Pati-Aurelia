// Game-wide settings. URL overrides make testing easier:
//   ?day=2&night=2  -> a 2-minute day and a 2-minute night instead of 20 + 20
//   ?debug=1     -> show the entity's state in the console
const q = new URLSearchParams(location.search);
const num = (k, d) => { const v = parseFloat(q.get(k)); return Number.isFinite(v) && v > 0 ? v : d; };

export const CONFIG = {
  dayMinutes: num('day', 20),            // day service: 11:00 AM -> 11:00 PM in 20 real minutes
  nightMinutes: num('night', num('minutes', 20)),   // the night: 12:00 AM -> 6:00 AM in 20 real minutes
  day: { orderPatience: 75, foodPatience: 170, eatSeconds: 16, burnSeconds: 15, groupsPerDay: 18, maxTables: 5 },
  pay: { usualDaily: 90, multiplier: 20, ratingBonus: 300, debt: 48000 },
  debug: q.get('debug') === '1',
  floorY: 0.9,                           // finished floor level inside the hotel
  player: { walk: 3.0, run: 5.8, crouch: 1.6, radius: 0.3, height: 1.7, staminaSeconds: 7 },
  flashlight: { drainPerSecond: 1 / 7, range: 16, angle: Math.PI / 7 },   // % per second, as a 0..1 fraction ×100 in UI
  entity: { roam: 1.8, investigate: 3.0, chase: 4.6, catchDistance: 1.05, sight: 15, stunSeconds: 1.2 },
};

const store = (() => { try { return window.localStorage; } catch { return null; } })();
export const settings = {
  sensitivity: parseFloat(store?.getItem('pa.sens') ?? '1') || 1,
  volume: parseFloat(store?.getItem('pa.vol') ?? '0.8'),
  glow: (store?.getItem('pa.glow') ?? '1') === '1',
  save() { try { store?.setItem('pa.sens', this.sensitivity); store?.setItem('pa.vol', this.volume); store?.setItem('pa.glow', this.glow ? '1' : '0'); } catch { /* storage unavailable */ } },
};
