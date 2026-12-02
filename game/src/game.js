// The race itself: title → countdown → racing → finished. Owns the cars,
// the clock, the messages and the camera shake; render.js only draws it.
import { BOOST, CAR_DEFS, PLAYER_CAR_INDEX, RACE } from './config.js';
import { aiDefs, aiInput } from './ai.js';
import { createAudio, ensureAudio, playBeep, toggleMute, updateAudio } from './audio.js';
import { createCar, forwardSpeed, placeOnGrid, racePosition, stepCar } from './car.js';
import { attachInput, clearPressed, driveInput, wasPressed } from './input.js';
import { addSkid, createParticles, spawnBoostFlame, spawnFirework, spawnSmoke, spawnSparks, updateParticles } from './particles.js';
import { makeRng } from './random.js';
import { buildTrack, gridSlot } from './track.js';

export function createGame(seed) {
  const rng = makeRng(seed || 20261203);
  const track = buildTrack();
  const defs = [CAR_DEFS[PLAYER_CAR_INDEX], ...aiDefs(rng)];
  const cars = defs.map((def, i) => createCar(def, i));
  const game = {
    track,
    cars,
    player: cars[PLAYER_CAR_INDEX],
    fx: createParticles(420),
    audio: createAudio(),
    state: 'title',
    countdownT: 0,
    countdownStep: 0,
    raceTime: 0,
    message: '',
    messageT: 0,
    trauma: 0,
    seed,
    autopilot: false,
    finishedAt: 0,
    fireworkT: 0,
    // Frames to wait before the screenshot flag goes up (per-shot override).
    shotFrames: 25,
    lastSkid: new Map(),
  };
  for (let i = 0; i < cars.length; i++) placeOnGrid(cars[i], gridSlot(track, i));
  return game;
}

function resetRace(game) {
  for (let i = 0; i < game.cars.length; i++) {
    const car = game.cars[i];
    const fresh = createCar(car.def, i);
    Object.assign(car, fresh);
    placeOnGrid(car, gridSlot(game.track, i));
  }
  game.raceTime = 0;
  game.message = '';
  game.messageT = 0;
  game.trauma = 0;
  game.finishedAt = 0;
  game.fireworkT = 0;
  game.fx.skids.length = 0;
  for (const p of game.fx.pool) p.active = false;
}

function showMessage(game, text, seconds) {
  game.message = text;
  game.messageT = seconds;
}

function startCountdown(game) {
  resetRace(game);
  game.state = 'countdown';
  game.countdownT = 0;
  game.countdownStep = 0;
  playBeep(game.audio, 440, 0, 0.12);
}

function finishRace(game) {
  game.state = 'finished';
  game.finishedAt = game.raceTime;
  game.player.finished = true;
  game.player.finishTime = game.raceTime;
  // The rest of the field is placed by progress; their times are estimated
  // from the gap so the results board is complete.
  const ordered = [...game.cars].sort((a, b) => b.progress - a.progress);
  for (const car of ordered) {
    if (car.finished) continue;
    car.finished = true;
    const gapSeconds = Math.max(0, (game.player.progress - car.progress) / 420);
    car.finishTime = game.raceTime + gapSeconds;
  }
  playBeep(game.audio, 660, 0, 0.18);
  playBeep(game.audio, 880, 0.18, 0.3);
  game.fireworkT = 0;
}

// Handle one batch of physics events: smoke, sparks, laps, boosts.
function handleEvents(game, events) {
  for (const ev of events) {
    if (ev.type === 'smoke') {
      spawnSmoke(game.fx, ev.x, ev.y, ev.car.vx, ev.car.vy);
      const prev = game.lastSkid.get(ev.car) || null;
      const backX = ev.car.x - Math.cos(ev.car.angle) * 14;
      const backY = ev.car.y - Math.sin(ev.car.angle) * 14;
      if (prev) addSkid(game.fx, prev.x, prev.y, backX, backY);
      game.lastSkid.set(ev.car, { x: backX, y: backY });
    } else if (ev.type === 'scrape') {
      const h = game.track.headings[ev.car.sample];
      spawnSparks(game.fx, ev.x, ev.y, -Math.sin(h), Math.cos(h));
      if (ev.car === game.player) game.trauma = Math.min(1, game.trauma + 0.45);
    } else if (ev.type === 'boost') {
      for (let i = 0; i < 6; i++) {
        spawnBoostFlame(game.fx, ev.car.x - Math.cos(ev.car.angle) * 20, ev.car.y - Math.sin(ev.car.angle) * 20, ev.car.angle);
      }
      if (ev.car === game.player) game.trauma = Math.min(1, game.trauma + 0.2);
    } else if (ev.type === 'lap') {
      if (ev.car === game.player) {
        if (ev.lap <= RACE.laps) {
          showMessage(game, ev.lap === RACE.laps ? 'FINAL LAP!' : `LAP ${ev.lap}`, 1.6);
          playBeep(game.audio, 880, 0, 0.15);
        }
        if (ev.lap > RACE.laps) finishRace(game);
      }
    }
  }
}

// One fixed step (dt = 1/60). Input is read once per frame by the caller.
export function stepGame(game, input, dt) {
  if (game.state === 'title') {
    // Idle camera drift over the track so the title screen is alive.
    updateParticles(game.fx, dt);
    return;
  }

  if (game.state === 'countdown') {
    game.countdownT += dt;
    const step = Math.min(3, Math.floor(game.countdownT / (RACE.countdownSeconds / 3)) + 1);
    if (step !== game.countdownStep) {
      game.countdownStep = step;
      playBeep(game.audio, step >= 3 ? 880 : 440, 0, 0.12);
    }
    if (game.countdownT >= RACE.countdownSeconds) {
      game.state = 'racing';
      game.countdownStep = 0;
      showMessage(game, 'GO!', 1.0);
      playBeep(game.audio, 990, 0, 0.25);
    }
    return;
  }

  if (game.state === 'racing') {
    game.raceTime += dt;
    const events = [];
    for (const car of game.cars) {
      car.raceTime = game.raceTime;
      const drive = car === game.player
        ? (game.autopilot ? aiInput(car, game.track, game.player, dt) : driveInput(input))
        : aiInput(car, game.track, game.player, dt);
      stepCar(car, drive, game.track, dt, events);
      // Boost flames every step while boosting.
      if (car.boostTimer > 0) {
        spawnBoostFlame(game.fx, car.x - Math.cos(car.angle) * 20, car.y - Math.sin(car.angle) * 20, car.angle);
      }
      if (!car.drifting) game.lastSkid.delete(car);
    }
    handleEvents(game, events);
    updateParticles(game.fx, dt);
    if (game.messageT > 0) game.messageT -= dt;
    game.trauma = Math.max(0, game.trauma - dt * 1.8);
    const speed = Math.abs(forwardSpeed(game.player));
    updateAudio(game.audio, speed, game.player.drifting, true);
    return;
  }

  if (game.state === 'finished') {
    updateParticles(game.fx, dt);
    // Fireworks over the results board.
    game.fireworkT += dt;
    if (game.fireworkT > 0.55) {
      game.fireworkT = 0;
      const colors = ['#ffd23f', '#ff6b9d', '#2dd4bf', '#fb923c'];
      spawnFirework(game.fx, game.player.x + (Math.random() - 0.5) * 500, game.player.y - 120 - Math.random() * 160, colors[Math.floor(Math.random() * colors.length)]);
    }
    updateAudio(game.audio, 0, false, false);
  }
}

// Wire the game to the page: keys and the debug hooks the playtest uses
// (window.__race, window.__autopilot). The frame loop lives in main.js.
export function attachGame(game, input) {
  attachInput(input, (key) => {
    ensureAudio(game.audio);
    if (key === 'Enter' && game.state === 'title') startCountdown(game);
    else if ((key === 'r' || key === 'R') && (game.state === 'finished' || game.state === 'racing')) startCountdown(game);
    else if (key === 'm' || key === 'M') toggleMute(game.audio);
  });

  window.__race = game;
  Object.defineProperty(window, '__autopilot', {
    get() { return game.autopilot; },
    set(v) { game.autopilot = !!v; },
  });
}

export { racePosition };
export { BOOST };
