# The Curse of Pati Aurelia

A 40-minute browser horror game. Chef Leonardo, drowning in debt, takes a job at the Pati Aurelia for twenty times the usual pay. By day he runs the restaurant alone. By night something walks its halls. Survive until sunrise and collect your wages.

**Play:** https://valorage.github.io/The-Curse-Of-Pati-Aurelia/

## How a shift works

**Day: 20 minutes (11 AM to 11 PM)**
- Guests arrive and sit down. Walk up to a seated table and press **E** to take the order.
- Go to the kitchen. At the matching station (oven, stove, griddle, fryer, grill or prep counter) press **E** to start cooking.
- When the dish is ready, press **E** to plate it (you can carry 2). Don't leave it too long or it burns. Scrape burnt food into the bin.
- Carry the plate to the table and press **E** to serve. Guests pay and tip once they've eaten. Slow service makes them walk out, and that lowers your rating.
- Lunch rush around 12:30 PM, dinner rush from 7 PM, last orders at 10 PM.

**Night: 20 minutes (midnight to 6 AM)**
- The lights die. The entity wakes up.
- Shift: run · C: crouch (quieter) · F: flashlight (point it at the entity to drive it back; collect batteries) · E: hide (cold room, reception desk, curtains, staff room, kitchen island, under the private dining table). Hold your breath with Space while hidden.

**Payday at sunrise**
Wage €90 × 20 = €1,800, plus tips, plus a €300 bonus for a rating of 4★ or better. It all comes off Leonardo's €48,000 debt. If the entity catches you, nobody gets paid.

## Controls
WASD move · mouse look · E interact · Shift run · C crouch · F flashlight · Space hold breath · M full map · Esc pause

## Map and HUD
A minimap sits in the top-right corner. By day it colours tables by what guests need and shows each kitchen station's state. At night it marks hiding spots and batteries, and shows the entity only when you can see it. The night panel shows what the entity is doing, the nearest hiding spot and battery (with direction arrows), and your flashlight, stamina and fear levels.

## Shorter test runs
Add to the URL: `?day=2&night=2` (minutes for each phase). `?debug=1` shows debug info.

## Run locally
```
python3 -m http.server 8000
```
Then open http://localhost:8000. Opening index.html directly from disk won't work, because browsers block modules loaded from files.

## Publishing on GitHub Pages
Upload **everything**, including the `assets`, `css` and `js` folders, to the repository root. Then go to Settings → Pages → Deploy from branch → `main` / `(root)`.

## Tech
Three.js r170 (CDN importmap), three-mesh-bvh collision and pathfinding, procedural Web Audio. No build step.
