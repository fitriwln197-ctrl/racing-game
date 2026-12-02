// Screenshot staging: ?shot=title|race|action|finish&seed=N puts the game in
// a fixed, readable moment so the four screenshots are real renders of the
// game itself. The game then runs normally for a few frames (autopilot on
// for the driving shots) before window.__shotReady is set.
import { RACE } from './config.js';
import { pointAhead } from './track.js';
import { spawnFirework, spawnSmoke } from './particles.js';

function placeAt(game, car, sample, lateral, speed) {
  const track = game.track;
  const p = track.points[sample];
  const h = track.headings[sample];
  car.x = p[0] + -Math.sin(h) * lateral;
  car.y = p[1] + Math.cos(h) * lateral;
  car.angle = h;
  car.vx = Math.cos(h) * speed;
  car.vy = Math.sin(h) * speed;
  car.sample = sample;
  car.lapDist = track.dist[sample];
  car.progress = (car.lap - 1) * track.length + car.lapDist;
}

function hairpinSample(track) {
  let best = 0;
  let bestC = 0;
  for (let i = 0; i < track.count; i++) {
    const c = Math.abs(track.curvature[i]);
    if (c > bestC) {
      bestC = c;
      best = i;
    }
  }
  return best;
}

export function applyShot(game) {
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  if (!shot) return null;
  const seed = Number(params.get('seed') || '1');
  const track = game.track;

  if (shot === 'title') {
    game.state = 'title';
    return shot;
  }

  if (shot === 'race') {
    // Mid-race on lap 2: the player chasing the leader down the main straight.
    const mid = pointAhead(track, 0, track.length * 0.18).index;
    const cars = game.cars;
    cars[0].lap = 2;
    cars[1].lap = 2;
    cars[2].lap = 2;
    cars[3].lap = 2;
    placeAt(game, cars[1], (mid + 14) % track.count, -18, 395);
    placeAt(game, cars[0], mid, 20, 385);
    placeAt(game, cars[2], (mid - 16 + track.count) % track.count, -22, 378);
    placeAt(game, cars[3], (mid - 34 + track.count) % track.count, 18, 372);
    for (const car of cars) {
      car.raceTime = 78.4;
      car.lastLapStart = 40.2;
    }
    game.raceTime = 78.4;
    game.state = 'racing';
    game.autopilot = true;
    return shot;
  }

  if (shot === 'action') {
    // The player sliding through the hairpin, smoke already in the air.
    const hairpin = hairpinSample(track);
    const entry = pointAhead(track, hairpin, -170).index;
    const cars = game.cars;
    cars[0].lap = 2;
    cars[1].lap = 2;
    cars[2].lap = 2;
    placeAt(game, cars[0], entry, 8, 330);
    cars[0].angle = track.headings[entry] + 0.42;
    cars[0].drifting = true;
    cars[0].boost = 82;
    placeAt(game, cars[1], (entry + 26) % track.count, -20, 300);
    cars[1].lap = 2;
    placeAt(game, cars[2], (entry - 30 + track.count) % track.count, 22, 315);
    cars[2].lap = 2;
    for (const car of cars) {
      car.raceTime = 96.1;
      car.lastLapStart = 48.6;
    }
    game.raceTime = 96.1;
    game.state = 'racing';
    game.autopilot = true;
    for (let i = 0; i < 14; i++) {
      spawnSmoke(game.fx, cars[0].x - Math.cos(cars[0].angle) * (16 + i * 9), cars[0].y - Math.sin(cars[0].angle) * (16 + i * 9), -cars[0].vx, -cars[0].vy);
    }
    return shot;
  }

  if (shot === 'finish') {
    // The results board: the player won, fireworks over the track.
    const atLine = pointAhead(track, 0, 60).index;
    const cars = game.cars;
    cars[0].lap = RACE.laps + 1;
    cars[1].lap = RACE.laps + 1;
    cars[2].lap = RACE.laps;
    cars[3].lap = RACE.laps;
    placeAt(game, cars[0], atLine, 0, 0);
    placeAt(game, cars[1], (atLine - 10 + track.count) % track.count, -24, 0);
    placeAt(game, cars[2], (atLine - 26 + track.count) % track.count, 24, 0);
    placeAt(game, cars[3], (atLine - 44 + track.count) % track.count, -20, 0);
    cars[0].finished = true;
    cars[0].finishTime = 158.234;
    cars[0].bestLap = 49.812;
    cars[0].lapTimes = [52.41, 50.02, 49.812];
    cars[1].finished = true;
    cars[1].finishTime = 159.902;
    cars[1].bestLap = 50.44;
    cars[2].finished = true;
    cars[2].finishTime = 164.731;
    cars[3].finished = true;
    cars[3].finishTime = 171.208;
    game.raceTime = 158.234;
    game.state = 'finished';
    game.finishedAt = 158.234;
    const colors = ['#ffd23f', '#ff6b9d', '#2dd4bf', '#fb923c'];
    for (let i = 0; i < 3; i++) {
      spawnFirework(game.fx, cars[0].x + (seed * 37 + i * 173 - 200), cars[0].y - 140 - i * 60, colors[i % colors.length]);
    }
    return shot;
  }

  return null;
}
