// One racing car: arcade physics with a drift model.
// Velocity is split into forward and lateral parts every step; lateral grip
// is strong on tarmac and weak while drifting, which is what makes the tail
// step out and the drift meter fill.
import { BOOST, TRACK } from './config.js';
import { lateralOffset, nearestSample, wrapIndex } from './track.js';

export function createCar(def, slot) {
  return {
    def,
    slot,
    x: 0,
    y: 0,
    angle: 0,
    vx: 0,
    vy: 0,
    // Nearest centreline sample; drives laps, position and the AI.
    sample: -1,
    lap: 1,
    // Total distance travelled along the centreline, laps included.
    progress: 0,
    // Distance along the centreline within the current lap.
    lapDist: 0,
    finished: false,
    finishTime: 0,
    bestLap: 0,
    lastLapStart: 0,
    lapTimes: [],
    drifting: false,
    boost: 0,
    boostTimer: 0,
    offTrack: false,
    // Wall-hit flash for the renderer / shake.
    impact: 0,
    // Drift smoke spawn accumulator.
    smokeAcc: 0,
    // Lap-crossing guard: samples seen since the last line crossing.
    sinceCross: 0,
    // The first line crossing starts lap 1 (the grid sits behind the line),
    // it does not complete a lap.
    started: false,
  };
}

export function forwardSpeed(car) {
  return car.vx * Math.cos(car.angle) + car.vy * Math.sin(car.angle);
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

// One fixed-timestep physics step. `input` is { throttle, brake, steer,
// drift, boost } with steer in [-1, 1]. Returns events the game loop reacts
// to (drift smoke, wall scrape).
export function stepCar(car, input, track, dt, events) {
  const def = car.def;
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  const rx = -fy;
  const ry = fx;

  let fSpeed = car.vx * fx + car.vy * fy;
  let lSpeed = car.vx * rx + car.vy * ry;

  const speedAbs = Math.abs(fSpeed);
  const wantDrift = input.drift && speedAbs > 170 && Math.abs(input.steer) > 0.25;
  car.drifting = wantDrift;

  // Steering: sharper and looser while drifting, weaker at a standstill.
  const authority = clamp(speedAbs / 130, 0, 1);
  const steerRate = wantDrift ? 2.3 : 1.95;
  const direction = fSpeed >= 0 ? 1 : -1;
  car.angle += input.steer * steerRate * authority * direction * dt;

  // Recompute axes after the turn.
  const nfx = Math.cos(car.angle);
  const nfy = Math.sin(car.angle);
  const nrx = -nfy;
  const nry = nfx;
  fSpeed = car.vx * nfx + car.vy * nfy;
  lSpeed = car.vx * nrx + car.vy * nry;

  // Engine, brake and reverse.
  if (input.throttle) fSpeed += def.accel * dt;
  if (input.brake) {
    if (fSpeed > 8) fSpeed -= 620 * dt;
    else fSpeed -= 260 * dt; // reversing
  }

  // Boost burst.
  if (input.boost && car.boost >= BOOST.cost && car.boostTimer <= 0) {
    car.boost -= BOOST.cost;
    car.boostTimer = BOOST.duration;
    events.push({ type: 'boost', car });
  }
  if (car.boostTimer > 0) {
    car.boostTimer -= dt;
    fSpeed += BOOST.extraAccel * dt;
  }

  // Drag and the top-speed ceiling (lower on grass).
  const top = car.offTrack ? def.topSpeed * 0.48 : def.topSpeed;
  const drag = car.offTrack ? 0.9 : 0.22;
  fSpeed -= fSpeed * drag * dt;
  if (fSpeed > top) fSpeed = top;
  if (fSpeed < -130) fSpeed = -130;

  // Lateral grip: the drift model. Drifting keeps the slide alive and
  // charges the boost meter; hard steering at speed without the drift key
  // scrubs speed instead.
  const grip = wantDrift ? def.driftGrip : def.grip;
  lSpeed *= Math.exp(-grip * dt);
  if (wantDrift) {
    car.boost = Math.min(100, car.boost + BOOST.chargePerSecond * dt);
    car.smokeAcc += dt;
    if (car.smokeAcc > 0.03) {
      car.smokeAcc = 0;
      events.push({ type: 'smoke', car, x: car.x - nfx * 14, y: car.y - nfy * 14 });
    }
  } else if (Math.abs(lSpeed) > 130 && speedAbs > 220) {
    // Scrubbing through a corner too fast: the car slides wide.
    car.smokeAcc += dt;
    if (car.smokeAcc > 0.06) {
      car.smokeAcc = 0;
      events.push({ type: 'smoke', car, x: car.x - nfx * 14, y: car.y - nfy * 14 });
    }
  }

  car.vx = nfx * fSpeed + nrx * lSpeed;
  car.vy = nfy * fSpeed + nry * lSpeed;

  // Drift slide cap: while drifting the nose may hang out at an angle, but
  // it cannot spin past ~31 degrees from the direction of travel — the car
  // holds its slide instead of spinning out when the key is held.
  if (wantDrift && speedAbs > 50) {
    const velAngle = Math.atan2(car.vy, car.vx);
    const slide = angleDifference(car.angle, velAngle);
    const excess = Math.abs(slide) - 0.55;
    if (excess > 0) car.angle -= Math.sign(slide) * Math.min(excess, 2.2 * dt);
  }

  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // Stay on the road: nearest sample, then grass drag, then the barrier.
  car.sample = nearestSample(track, car.x, car.y, car.sample);
  const off = lateralOffset(track, car.sample, car.x, car.y);
  const absOff = Math.abs(off);
  car.offTrack = absOff > TRACK.halfWidth;
  const limit = TRACK.halfWidth + TRACK.runOff;
  if (absOff > limit) {
    const p = track.points[car.sample];
    const h = track.headings[car.sample];
    const nx = -Math.sin(h);
    const ny = Math.cos(h);
    const sign = off > 0 ? 1 : -1;
    car.x = p[0] + nx * limit * sign;
    car.y = p[1] + ny * limit * sign;
    // Kill the outward velocity and bleed speed on the wall.
    const outward = car.vx * nx * sign + car.vy * ny * sign;
    if (outward > 0) {
      car.vx -= nx * sign * outward * 1.4;
      car.vy -= ny * sign * outward * 1.4;
      if (outward > 120) {
        car.impact = Math.min(1, outward / 500);
        events.push({ type: 'scrape', car, x: car.x, y: car.y });
      }
    }
  }

  // Progress and laps. Crossing the start line forward (sample wraps from
  // the end of the loop back to the start) starts the next lap; the very
  // first crossing only starts lap 1, since the grid sits behind the line.
  const prev = car.lapDist;
  car.lapDist = track.dist[car.sample];
  car.sinceCross += 1;
  if (prev > track.length * 0.8 && car.lapDist < track.length * 0.2 && car.sinceCross > 60) {
    car.sinceCross = 0;
    const now = car.raceTime || 0;
    if (!car.started) {
      car.started = true;
      car.lastLapStart = now;
    } else {
      const lapTime = now - car.lastLapStart;
      car.lastLapStart = now;
      if (lapTime > 5) {
        car.lapTimes.push(lapTime);
        if (!car.bestLap || lapTime < car.bestLap) car.bestLap = lapTime;
      }
      car.lap += 1;
      events.push({ type: 'lap', car, lap: car.lap });
    }
  }
  car.progress = (car.lap - 1) * track.length + car.lapDist;
  if (car.impact > 0) car.impact = Math.max(0, car.impact - dt * 2.5);
  return events;
}

// Place a car on its grid slot.
export function placeOnGrid(car, slotPose) {
  car.x = slotPose.x;
  car.y = slotPose.y;
  car.angle = slotPose.angle;
  car.vx = 0;
  car.vy = 0;
  car.sample = slotPose.index;
  car.lap = 1;
  car.lapDist = slotPose ? 0 : 0;
  car.progress = 0;
  car.raceTime = 0;
  car.lastLapStart = 0;
  // Far from any line crossing, so the first real crossing counts at once
  // (the `started` flag, not this guard, handles the grid-to-line run).
  car.sinceCross = 1000;
}

// Current race position (1-based) of `car` among `cars`, by progress.
export function racePosition(cars, car) {
  let pos = 1;
  for (const other of cars) {
    if (other !== car && other.progress > car.progress) pos += 1;
  }
  return pos;
}

export function angleDifference(target, current) {
  let d = target - current;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export { wrapIndex };
