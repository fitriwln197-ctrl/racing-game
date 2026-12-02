// Screenshot staging: ?shot=title|race|action|finish&seed=N puts the game in
// a fixed, readable moment so the four screenshots are real renders of the
// game itself. The game then runs normally for a few frames (autopilot on
// for the driving shots) before window.__shotReady is set.
import { RACE } from './config.js';
import { pointAhead } from './track.js';
import { addSkid, spawnFirework, spawnSmoke } from './particles.js';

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
  car.sinceCross = 1000;
}

function hairpinSample(track) {
  // The sharpest sustained turn: sum the heading change over a wide window
  // so a 180-degree hairpin beats a single sharp corner or a chicane.
  let best = 0;
  let bestC = 0;
  for (let i = 0; i < track.count; i++) {
    let turn = 0;
    for (let k = 0; k < 30; k++) {
      const h1 = track.headings[(i + k) % track.count];
      const h2 = track.headings[(i + k + 1) % track.count];
      let d = h2 - h1;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      turn += d;
    }
    if (Math.abs(turn) > bestC) {
      bestC = Math.abs(turn);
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
    // Mid-race on lap 2: the player chasing the leader down the main straight
    // (300 units before the start line, so the straight and the kink read
    // well and the line crossing stays out of the 25-frame staging run).
    const mid = pointAhead(track, 0, -300).index;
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
      car.raceTime = 22.4;
      car.lastLapStart = 15.2;
      car.started = true;
    }
    game.raceTime = 22.4;
    game.state = 'racing';
    game.autopilot = true;
    return shot;
  }

  if (shot === 'action') {
    // The player sliding through the sharpest corner, smoke already in the
    // air. Flagged early so the speed is still high when the frame is taken.
    const hairpin = hairpinSample(track);
    const entry = pointAhead(track, hairpin, -50).index;
    const cars = game.cars;
    cars[0].lap = 2;
    cars[1].lap = 2;
    cars[2].lap = 2;
    placeAt(game, cars[0], entry, 8, 460);
    cars[0].angle = track.headings[entry] + 0.55;
    cars[0].drifting = true;
    cars[0].boost = 82;
    placeAt(game, cars[1], (entry + 26) % track.count, -20, 300);
    cars[1].lap = 2;
    placeAt(game, cars[2], (entry - 30 + track.count) % track.count, 22, 315);
    cars[2].lap = 2;
    for (const car of cars) {
      car.raceTime = 30.1;
      car.lastLapStart = 15.6;
      car.started = true;
    }
    game.raceTime = 30.1;
    game.state = 'racing';
    game.autopilot = true;
    game.shotFrames = 12;
    // Fresh smoke and skid marks along the approach so the drift reads.
    for (let i = 0; i < 22; i++) {
      spawnSmoke(game.fx, cars[0].x - Math.cos(cars[0].angle) * (16 + i * 8), cars[0].y - Math.sin(cars[0].angle) * (16 + i * 8), -cars[0].vx, -cars[0].vy);
    }
    for (let i = 0; i < 10; i++) {
      const a = pointAhead(track, entry, -30 - i * 16);
      const b = pointAhead(track, entry, -14 - i * 16);
      addSkid(game.fx, a.point[0] + 14, a.point[1] + 8, b.point[0] + 14, b.point[1] + 8);
    }
    return shot;
  }

  if (shot === 'finish') {
    // The rest of the field is still on its final lap, just behind the line.
    const atLine = pointAhead(track, 0, 60).index;
    const cars = game.cars;
    cars[0].lap = RACE.laps + 1;
    cars[1].lap = RACE.laps;
    cars[2].lap = RACE.laps;
    cars[3].lap = RACE.laps;
    placeAt(game, cars[0], atLine, 0, 0);
    placeAt(game, cars[1], (atLine - 10 + track.count) % track.count, -24, 0);
    placeAt(game, cars[2], (atLine - 26 + track.count) % track.count, 24, 0);
    placeAt(game, cars[3], (atLine - 44 + track.count) % track.count, -20, 0);
    cars[0].finished = true;
    cars[0].finishTime = 46.234;
    cars[0].bestLap = 14.812;
    cars[0].lapTimes = [15.41, 15.02, 14.812];
    cars[1].finished = true;
    cars[1].finishTime = 47.902;
    cars[1].bestLap = 15.02;
    cars[2].finished = true;
    cars[2].finishTime = 49.731;
    cars[3].finished = true;
    cars[3].finishTime = 52.208;
    game.raceTime = 46.234;
    game.state = 'finished';
    game.finishedAt = 46.234;
    const colors = ['#ffd23f', '#ff6b9d', '#2dd4bf', '#fb923c'];
    for (let i = 0; i < 6; i++) {
      spawnFirework(game.fx, cars[0].x + (seed * 37 + i * 173 - 400), cars[0].y - 140 - (i % 3) * 70, colors[i % colors.length]);
    }
    return shot;
  }

  return null;
}
