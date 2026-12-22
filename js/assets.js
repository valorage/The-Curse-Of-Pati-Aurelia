import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

// Loads the three GLB files with a combined progress bar.
export async function loadAssets(onProgress) {
  const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
  const files = { restaurant: 'assets/restaurant.glb', chef: 'assets/chef.glb', entity: 'assets/entity.glb' };
  const sizes = { restaurant: 7.5e6, chef: 2e5, entity: 3.5e5 };   // fallback totals when the server sends no length
  const loaded = {};
  const report = () => {
    const tot = Object.values(sizes).reduce((a, b) => a + b, 0);
    const got = Object.keys(sizes).reduce((a, k) => a + Math.min(loaded[k] || 0, sizes[k]), 0);
    onProgress?.(got / tot);
  };
  const out = {};
  await Promise.all(Object.entries(files).map(([k, url]) => new Promise((res, rej) => {
    loader.load(url, g => { loaded[k] = sizes[k]; report(); out[k] = g; res(); },
      e => { if (e.total) sizes[k] = e.total; loaded[k] = e.loaded; report(); },
      err => rej(new Error(`Could not load ${url}: ${err?.message || err}`)));
  })));
  return out;
}
