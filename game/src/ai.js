// The AI drivers: chase a point ahead on the centreline, brake early for
// corners that bite, and rubber-band gently so the field stays close for a
// whole race — never far ahead, never left behind.
import { CAR_DEFS } from './config.js';
import { angleDifference, forwardSpeed } from './car.js';
import { pointAhead } from './track.js';

// Speed an AI aims for given the sharpest turn in the next stretch.
// A hairpin (large |curvature|) means braking early; a sweeper means flat.
function cornerSpeed(track, sample, def) {
  let worst = 0;
  for (let k = 0; k < 26; k += 2) {
    const c = Math.abs(track.curvature[(sample + k) % track.count]);
    if (c > worst) worst = c;
  }
  // worst ~0.05 on straights, ~0.9 in the hairpin.
  const factor = 1 - Math.min(0.62, worst * 0.85);
  return def.topSpeed * factor;
}

export function aiInput(car, track, player, dt) {
  const speed = Math.abs(forwardSpeed(car));
  const look = 110 + speed * 0.42;
  const target = pointAhead(track, car.sample, look);
  const desired = Math.atan2(target.point[1] - car.y, target.point[0] - car.x);
  const steer = Math.max(-1, Math.min(1, angleDifference(desired, car.angle) * 2.4));

  let aim = cornerSpeed(track, car.sample, car.def);

  // Rubber-band: an AI far behind the player hurries a little, one far
  // ahead eases off, so the pack stays within a few seconds all race.
  if (player && car !== player) {
    const gap = player.progress - car.progress;
    if (gap > 500) aim *= 1.07;
    else if (gap < -500) aim *= 0.93;
  }

  const throttle = speed < aim;
  const brake = speed > aim + 55;
  // Drift through the hairpin like the player can: loose tail, more angle.
  const hairpin = Math.abs(track.curvature[car.sample]) > 0.55 && speed > 200;
  return {
    throttle,
    brake,
    steer,
    drift: hairpin && Math.abs(steer) > 0.4,
    boost: false,
  };
}

// The three AI cars get the non-player definitions, shuffled by seed so the
// grid order is not always the same.
export function aiDefs(rng) {
  const defs = CAR_DEFS.slice(1);
  for (let i = defs.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [defs[i], defs[j]] = [defs[j], defs[i]];
  }
  return defs;
}
