// Lantern Drift GP — entry point. Sizes the canvas, builds the game,
// stages a screenshot when ?shot= is present, and runs the fixed-timestep
// loop: simulate at 60 Hz, render every animation frame.
import { attachGame, createGame, stepGame } from './game.js';
import { clearPressed, createInput } from './input.js';
import { createRenderer, renderFrame } from './render.js';
import { applyShot } from './shots.js';

const VIEW_W = 1280;
const VIEW_H = 720;

const canvas = document.getElementById('game');
const dpr = Math.min(window.devicePixelRatio || 1, 2);
canvas.width = VIEW_W * dpr;
canvas.height = VIEW_H * dpr;

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') || '20261203');
const game = createGame(seed);
const input = createInput();
const renderer = createRenderer(canvas, game.track);
renderer.dpr = dpr;
renderer.viewW = VIEW_W;
renderer.viewH = VIEW_H;

const shot = applyShot(game);
attachGame(game, input);

// Fixed-timestep loop: the simulation advances in 1/60 s steps no matter
// the display refresh rate, so physics and lap times are deterministic.
let last = performance.now();
let acc = 0;
const STEP = 1 / 60;
let frames = 0;
function frame(now) {
  const frameTime = Math.min((now - last) / 1000, 0.25);
  last = now;
  acc += frameTime;
  // Once the shot is ready the world freezes: the screenshot may be taken
  // a moment later, but the staged frame must not drift any further.
  const shotDone = shot && frames >= (game.shotFrames || 25);
  let guard = 0;
  while (!shotDone && acc >= STEP && guard < 5) {
    stepGame(game, input, STEP);
    acc -= STEP;
    guard += 1;
  }
  if (guard === 5) acc = 0;
  renderFrame(renderer, game);
  clearPressed(input);
  frames += 1;
  // Screenshots wait for the scene to settle: a few frames in shot mode
  // (the game sets shotFrames per shot), just a couple otherwise.
  if (shot && frames === (game.shotFrames || 25)) window.__shotReady = true;
  if (!shot && frames === 2) window.__shotReady = true;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
