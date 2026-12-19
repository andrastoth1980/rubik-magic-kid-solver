# Rubik Magic Kid Solver

Show your Rubik's Cube to the camera and get a child-friendly, step-by-step guide to solve it.
Works in the browser, offline-capable, no installation. Seven languages: magyar, English, Deutsch, Français, Español, Italiano, Polski.

**Online:** https://andrastoth1980.github.io/rubik-magic-kid-solver/

## How it works
1. **Scan** – show the six sides to the camera (a guided 3×3 grid tells you which side to show and how to hold it). Colors are recognised relative to the middle squares of the cube, so different lighting still works.
2. **Check** – the cube is shown as a flat net. Tap a square to fix a wrongly recognised color. Impossible cubes (twisted corner, flipped edge, swapped pieces) are detected and explained.
3. **Solve** – a layer-by-layer beginner method in 7 stages, each step explained in plain words, with an animated 3D cube you can rotate by dragging.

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
```

## Project layout
- `js/cube.js` – cube model, moves, validity check
- `js/solver.js` – beginner layer-by-layer solver, split into explainable steps
- `js/vision.js` – color recognition
- `js/render3d.js` – animated 3D cube and flat net
- `js/i18n.js` – translations
- `js/app.js` – user interface
