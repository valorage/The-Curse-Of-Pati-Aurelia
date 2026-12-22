# The Curse of Pati Aurelia

A browser survival-horror game made with Three.js. No install, no build step: it runs as a static website.

## The story

Chef Leonardo has golden hands and empty pockets. Buried in loans and debt, he calls his friend Marco, who tells him to see the boss of **Pati Aurelia**, a hotel that was the jewel of the city in the 1980s. The boss hires him as chef *and* waiter, at twenty times the usual pay.

By day, Leonardo cooks and serves. By night, he learns what the pay is really for: something walks the halls after midnight. It vanishes only when the sun rises.

The story opens as a comic. The panels are rendered live from the game's own 3D models. The game itself is the night: **survive from 12:00 AM to 6:00 AM, which takes 30 real minutes.**

## How to play

| Key | Action |
| --- | --- |
| W A S D / arrow keys | Move |
| Mouse | Look (click the game to capture the mouse) |
| Shift | Run: fast, but loud and tiring |
| C / Ctrl | Crouch: slow and silent |
| F | Flashlight. Shine it in the entity's face to drive it back |
| E | Hide, leave a hiding spot, or pick up a battery |
| Space (while hidden) | Hold your breath |
| Esc | Pause and settings |

**Survival tips**

- The entity hunts by **sight and sound**. Running can be heard from about 13 m away, walking from about 4.5 m, and crouching is silent. A lit flashlight can be seen from across the hall.
- **Batteries** glow faintly green and are scattered around the hotel. Each one adds 40% charge.
- **Hiding spots**: the walk-in cold room, behind the reception desk, behind the private-dining curtains, the staff room corner, behind the kitchen island, and under the private dining table. If the entity saw you get in, it will come for you. Hold your breath when it's close.
- **Fear** rises in the dark and near the entity. At full fear, Leonardo panics and gives his position away.
- The entity gets faster as the night goes on, especially after the 3:00 AM witching hour.

## Running it

The game must be served over HTTP; opening `index.html` directly from disk won't load the 3D models.

```bash
# any static server works, for example:
python3 -m http.server 8000
# then open http://localhost:8000
```

**Playing online with GitHub Pages:** in the repository's **Settings → Pages**, choose *Deploy from a branch*, then select `main` and `/ (root)`. The game will be at `https://valorage.github.io/The-Curse-Of-Pati-Aurelia/`.

**Testing options** (add these to the URL):

- `?minutes=3` makes the night last 3 minutes instead of 30.
- `?debug=1` logs the entity's state changes in the browser console.

## Project layout

```
index.html        screens, HUD and import map (Three.js and three-mesh-bvh load from jsDelivr)
css/style.css     menus, comic pages, HUD
js/main.js        game flow: menus, comic, night clock, fear, hiding, batteries, jumpscare, sunrise
js/comic.js       comic intro and ending; panels rendered from the 3D models with ink outlines
js/world.js       the hotel: night lighting, collision (BVH), entity pathfinding grid (A*), hiding spots
js/player.js      third-person chef: movement, capsule collision, camera, flashlight, animations
js/entity.js      the entity's AI: roam, investigate, chase, search hiding spots, stun and vanish
js/audio.js       all sound is synthesised live with Web Audio (no audio files)
js/config.js      tunable numbers (night length, speeds, flashlight)
assets/           restaurant.glb, chef.glb (rigged), entity.glb, compressed with meshopt
```

## Requirements

A desktop browser with WebGL 2 (current Chrome, Edge, Firefox or Safari), plus a keyboard and mouse. Headphones are recommended. Touch controls aren't supported yet.

## Credits

All 3D models (the Pati Aurelia restaurant, the rigged Italian chef and the entity) were made for this project. Built with [Three.js](https://threejs.org) and [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh).
