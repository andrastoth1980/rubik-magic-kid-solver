# Rubik Magic Kid Solver

Show your Rubik's Cube to the camera and get a child-friendly, step-by-step guide to solve it.
Works in the browser, offline-capable, no installation. Seven languages: magyar, English, Deutsch, Français, Español, Italiano, Polski.

**Online:** https://andrastoth1980.github.io/rubik-magic-kid-solver/

## How it works
1. **Scan** – show the six sides to the camera in any order (guided and two-photo corner modes are available in the settings). Colors are recognised relative to the middle squares of the cube, so different lighting still works.
2. **Check** – the cube is shown as a flat net. Tap a square to fix a wrongly recognised color. Impossible cubes are detected; a cube with one twisted corner can still be solved, and the app shows which piece to twist back.
3. **Solve** – quickly (about 20 turns) or with the layer-by-layer beginner method. The 3D cube repeats one turn until the child has done it, and the texts can be read aloud.

The app can be added to the home screen, works offline after the first visit, and remembers an unfinished solve.

No camera? Enter the colors by hand, or try a scrambled demo cube.

## Privacy
Everything runs in your browser. The camera picture never leaves your device and nothing is uploaded.

## Run locally
It is a static site; serve the folder with any web server (the camera needs `https://` or `localhost`):

```
python -m http.server 8731
```

then open http://localhost:8731

## Tests
Node.js is needed only for the tests:

```
node tests/test_cube.js
node tests/test_solver.js 300
node tests/test_vision.js
node tests/test_i18n.js
node tests/test_fast.js
node tests/test_sample.js
node tests/test_fix.js
node tests/test_free.js
node tests/test_corner.js
node tests/test_persp.js
```

## Project layout
- `js/cube.js` – cube model, moves, validity check
- `js/solver.js` – beginner layer-by-layer solver, split into explainable steps
- `js/fast.js` – short two-phase solver, runs in a background worker
- `js/fix.js`, `js/free.js`, `js/corner.js` – repair suggestions, any-order scan, corner view
- `js/vision.js` – color recognition
- `js/render3d.js` – animated 3D cube and flat net
- `js/i18n.js` – translations
- `js/app.js` – user interface
- `sw.js`, `manifest.webmanifest` – offline use and home screen icon
