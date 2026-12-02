// All drawing: the track pre-rendered once to an offscreen canvas, cars
// drawn as distinct vector silhouettes, the HUD, the minimap, and the
// title / countdown / results screens. The HUD never covers the road:
// it lives in the corners and the top edge.
import { CAMERA, RACE, TRACK, WORLD } from './config.js';
import { makeRng } from './random.js';
import { drawSpeedLines } from './particles.js';
import { forwardSpeed, racePosition } from './car.js';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas, track) {
  const ctx = canvas.getContext('2d');
  // The layer is larger than the world on every side, so the camera never
  // shows the void beyond the grass at the track's edges.
  const layer = document.createElement('canvas');
  layer.width = WORLD.width + 2 * LAYER_MARGIN;
  layer.height = WORLD.height + 2 * LAYER_MARGIN;
  const lctx = layer.getContext('2d');
  lctx.translate(LAYER_MARGIN, LAYER_MARGIN);
  prerenderTrack(lctx, track);
  const bounds = trackBounds(track);
  return { canvas, ctx, layer, track, bounds, rng: makeRng(99) };
}

const LAYER_MARGIN = 700;

function trackBounds(track) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of track.points) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  return { minX, minY, maxX, maxY };
}

// The static world: dusk grass, asphalt ribbon, kerbs on the corners,
// a chequered start line and warm lanterns along the fences.
function prerenderTrack(ctx, track) {
  const rng = makeRng(7);
  // Dusk grass, extended past the world so the camera never sees void.
  ctx.fillStyle = '#173a24';
  ctx.fillRect(-LAYER_MARGIN, -LAYER_MARGIN, WORLD.width + 2 * LAYER_MARGIN, WORLD.height + 2 * LAYER_MARGIN);
  for (let i = 0; i < 5200; i++) {
    const x = rng() * WORLD.width;
    const y = rng() * WORLD.height;
    ctx.fillStyle = rng() < 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(x, y, 3 + rng() * 5, 3 + rng() * 5);
  }
  // Mown stripes across the infield, barely visible.
  ctx.fillStyle = 'rgba(255,255,255,0.02)';
  for (let y = 0; y < WORLD.height; y += 120) ctx.fillRect(0, y, WORLD.width, 60);

  const path = new Path2D();
  track.points.forEach(([x, y], i) => {
    if (i === 0) path.moveTo(x, y);
    else path.lineTo(x, y);
  });
  path.closePath();

  // Run-off gravel ring, then asphalt.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#5d4a33';
  ctx.lineWidth = TRACK.halfWidth * 2 + TRACK.runOff * 2;
  ctx.stroke(path);
  ctx.strokeStyle = '#2f3238';
  ctx.lineWidth = TRACK.halfWidth * 2;
  ctx.stroke(path);
  // Asphalt speckle.
  ctx.save();
  ctx.clip(path);
  ctx.strokeStyle = '#2f3238';
  for (let i = 0; i < 2600; i++) {
    const p = track.points[Math.floor(rng() * track.count)];
    ctx.fillStyle = rng() < 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.10)';
    ctx.fillRect(p[0] + (rng() - 0.5) * 130, p[1] + (rng() - 0.5) * 130, 2 + rng() * 3, 2 + rng() * 3);
  }
  ctx.restore();

  // Edge lines and a dashed centre line.
  ctx.strokeStyle = '#e8e6df';
  ctx.lineWidth = 4;
  strokeOffset(ctx, track, TRACK.halfWidth - 3);
  strokeOffset(ctx, track, -TRACK.halfWidth + 3);
  ctx.strokeStyle = 'rgba(232,230,223,0.55)';
  ctx.lineWidth = 3;
  ctx.setLineDash([26, 34]);
  ctx.stroke(path);
  ctx.setLineDash([]);

  // Red/white kerbs where the road bends hard.
  for (let i = 0; i < track.count; i += 2) {
    if (Math.abs(track.curvature[i]) < 0.22) continue;
    const [x, y] = track.points[i];
    const h = track.headings[i];
    const nx = -Math.sin(h);
    const ny = Math.cos(h);
    for (const side of [1, -1]) {
      const cx = x + nx * (TRACK.halfWidth + 7) * side;
      const cy = y + ny * (TRACK.halfWidth + 7) * side;
      ctx.fillStyle = (Math.floor(i / 2) % 2 === 0) ? '#d23b2e' : '#f2ede2';
      ctx.beginPath();
      ctx.arc(cx, cy, 7, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Chequered start/finish line across the ribbon at sample 0.
  const p0 = track.points[0];
  const h0 = track.headings[0];
  const nx0 = -Math.sin(h0);
  const ny0 = Math.cos(h0);
  const cell = (TRACK.halfWidth * 2) / 8;
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 8; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#f5f2e8';
      const cx = p0[0] + nx0 * (-TRACK.halfWidth + c * cell + cell / 2) + Math.cos(h0) * (r * 12 - 6);
      const cy = p0[1] + ny0 * (-TRACK.halfWidth + c * cell + cell / 2) + Math.sin(h0) * (r * 12 - 6);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(h0);
      ctx.fillRect(-6, -cell / 2, 12, cell);
      ctx.restore();
    }
  }

  // Lanterns glowing along the fences, and a few market stalls outside.
  for (let i = 0; i < track.count; i += 9) {
    const [x, y] = track.points[i];
    const h = track.headings[i];
    const nx = -Math.sin(h);
    const ny = Math.cos(h);
    const side = i % 18 === 0 ? 1 : -1;
    const lx = x + nx * (TRACK.halfWidth + 30) * side;
    const ly = y + ny * (TRACK.halfWidth + 30) * side;
    const glow = ctx.createRadialGradient(lx, ly, 2, lx, ly, 26);
    glow.addColorStop(0, 'rgba(255,190,80,0.85)');
    glow.addColorStop(1, 'rgba(255,190,80,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(lx, ly, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffbe50';
    ctx.beginPath();
    ctx.arc(lx, ly, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  const stallColors = ['#c94f6d', '#3f8f6b', '#4a6fa5', '#c98a2e'];
  for (let i = 0; i < 10; i++) {
    const p = track.points[Math.floor(rng() * track.count)];
    const h = track.headings[Math.floor(rng() * track.count)];
    const nx = -Math.sin(h);
    const ny = Math.cos(h);
    const sx = p[0] + nx * (TRACK.halfWidth + 95) * (rng() < 0.5 ? 1 : -1);
    const sy = p[1] + ny * (TRACK.halfWidth + 95) * (rng() < 0.5 ? 1 : -1);
    ctx.fillStyle = stallColors[i % stallColors.length];
    ctx.fillRect(sx - 26, sy - 18, 52, 36);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(sx - 26, sy - 18, 52, 8);
  }
}

function strokeOffset(ctx, track, offset) {
  ctx.beginPath();
  track.points.forEach(([x, y], i) => {
    const h = track.headings[i];
    const px = x + -Math.sin(h) * offset;
    const py = y + Math.cos(h) * offset;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.stroke();
}

// One car, drawn from above. Silhouettes differ per body type so the field
// reads at a glance: wing, dart, box, round.
function drawCar(ctx, car, isPlayer) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  // Soft shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(3, 4, 22, 12, 0, 0, Math.PI * 2);
  ctx.fill();

  // Headlight cones on the dusk track.
  const beam = ctx.createLinearGradient(18, 0, 90, 0);
  beam.addColorStop(0, 'rgba(255,240,170,0.20)');
  beam.addColorStop(1, 'rgba(255,240,170,0)');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(16, -7);
  ctx.lineTo(92, -26);
  ctx.lineTo(92, 26);
  ctx.lineTo(16, 7);
  ctx.closePath();
  ctx.fill();

  const def = car.def;
  const body = def.body;
  ctx.fillStyle = def.color;
  ctx.strokeStyle = def.dark;
  ctx.lineWidth = 1.5;
  if (body === 'wing') {
    roundRect(ctx, -19, -9, 38, 18, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = def.dark;
    ctx.fillRect(-22, -12, 5, 24); // rear wing
    ctx.fillStyle = def.accent;
    ctx.fillRect(-2, -8, 12, 16); // cabin
    ctx.fillStyle = def.accent;
    ctx.fillRect(8, -2, 10, 4); // nose stripe
  } else if (body === 'dart') {
    ctx.beginPath();
    ctx.moveTo(22, 0);
    ctx.lineTo(6, -8);
    ctx.lineTo(-18, -8);
    ctx.lineTo(-18, 8);
    ctx.lineTo(6, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = def.accent;
    ctx.fillRect(-6, -6, 10, 12);
    ctx.fillStyle = def.dark;
    ctx.fillRect(-21, -10, 4, 20);
  } else if (body === 'box') {
    roundRect(ctx, -19, -11, 38, 22, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = def.accent;
    roundRect(ctx, -8, -9, 16, 18, 2);
    ctx.fill();
    ctx.fillStyle = def.dark;
    ctx.fillRect(-22, -13, 5, 26);
  } else {
    roundRect(ctx, -18, -10, 36, 20, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = def.accent;
    ctx.beginPath();
    ctx.ellipse(-2, 0, 9, 7, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Wheels.
  ctx.fillStyle = '#141414';
  for (const [wx, wy] of [[12, -10], [12, 10], [-12, -10], [-12, 10]]) {
    ctx.fillRect(wx - 4, wy - 3, 8, 6);
  }
  // Tail lights.
  ctx.fillStyle = '#ff2e2e';
  ctx.fillRect(-20, -8, 2, 4);
  ctx.fillRect(-20, 4, 2, 4);

  if (isPlayer) {
    // White ring so the player's car is unmistakable in the pack.
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, 27, 18, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function formatTime(seconds) {
  if (!seconds || seconds <= 0) return '--:--.---';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(8,10,18,0.62)';
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function drawHud(renderer, game) {
  const { ctx, canvas } = renderer;
  const W = renderer.viewW || canvas.width;
  const player = game.player;
  const pos = racePosition(game.cars, player);
  const speedKmh = Math.round(Math.abs(forwardSpeed(player)) * RACE.kmhPerUnit);

  ctx.textBaseline = 'alphabetic';

  // Top-left: lap + position + time.
  panel(ctx, 14, 12, 208, 92);
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 30px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`LAP ${Math.min(player.lap, RACE.laps)}/${RACE.laps}`, 28, 46);
  ctx.font = '700 20px system-ui, sans-serif';
  ctx.fillStyle = pos === 1 ? '#ffd23f' : '#ffffff';
  ctx.fillText(`POS ${pos}/${game.cars.length}`, 28, 74);
  ctx.font = '500 15px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillText(formatTime(game.raceTime), 132, 74);

  // Top-right: speedometer + boost.
  panel(ctx, W - 222, 12, 208, 92);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 44px system-ui, sans-serif';
  ctx.fillText(String(speedKmh), W - 66, 56);
  ctx.font = '500 15px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillText('km/h', W - 28, 56);
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  roundRect(ctx, W - 194, 70, 152, 10, 5);
  ctx.fill();
  ctx.fillStyle = player.boost >= 50 ? '#ff9d00' : '#ffd23f';
  if (player.boost > 1) {
    roundRect(ctx, W - 194, 70, (152 * player.boost) / 100, 10, 5);
    ctx.fill();
  }
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.textAlign = 'left';
  ctx.fillText('BOOST — SHIFT to spend', W - 194, 96);

  // Countdown lights, top centre.
  if (game.state === 'countdown') {
    const step = game.countdownStep;
    panel(ctx, W / 2 - 110, 12, 220, 64);
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(W / 2 - 60 + i * 60, 44, 17, 0, Math.PI * 2);
      ctx.fillStyle = i < step ? '#ff3b30' : 'rgba(255,255,255,0.18)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.4)';
      ctx.stroke();
    }
  }

  // Centre flash messages ("LAP 2", "FINAL LAP", "GO!").
  if (game.message && game.messageT > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, game.messageT * 2);
    ctx.font = '800 52px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillText(game.message, W / 2 + 3, 183);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(game.message, W / 2, 180);
    ctx.restore();
  }

  drawMinimap(renderer, game);

  // Controls hint, bottom-left, fades once racing.
  if (game.state !== 'finished' && game.raceTime < 6) {
    ctx.save();
    ctx.globalAlpha = game.raceTime < 4 ? 0.9 : Math.max(0, (6 - game.raceTime) / 2) * 0.9;
    ctx.font = '500 14px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillText('↑ accelerate · ↓ brake/reverse · ← → steer · SPACE drift · SHIFT boost · M mute', 16, (renderer.viewH || canvas.height) - 16);
    ctx.restore();
  }
}

function drawMinimap(renderer, game) {
  const { ctx, canvas, bounds } = renderer;
  const w = 196;
  const h = 132;
  const x0 = (renderer.viewW || canvas.width) - w - 14;
  const y0 = (renderer.viewH || canvas.height) - h - 14;
  panel(ctx, x0, y0, w, h);
  const sx = (w - 24) / (bounds.maxX - bounds.minX);
  const sy = (h - 24) / (bounds.maxY - bounds.minY);
  const s = Math.min(sx, sy);
  const ox = x0 + 12 + ((w - 24) - (bounds.maxX - bounds.minX) * s) / 2;
  const oy = y0 + 12 + ((h - 24) - (bounds.maxY - bounds.minY) * s) / 2;
  const px = (x) => ox + (x - bounds.minX) * s;
  const py = (y) => oy + (y - bounds.minY) * s;
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  game.track.points.forEach(([x, y], i) => {
    if (i === 0) ctx.moveTo(px(x), py(y));
    else ctx.lineTo(px(x), py(y));
  });
  ctx.closePath();
  ctx.stroke();
  for (const car of game.cars) {
    ctx.beginPath();
    ctx.arc(px(car.x), py(car.y), car === game.player ? 6 : 4.5, 0, Math.PI * 2);
    ctx.fillStyle = car.def.color;
    ctx.fill();
    if (car === game.player) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
}

function drawTitle(renderer, game) {
  const { ctx, canvas } = renderer;
  const W = renderer.viewW || canvas.width;
  const H = renderer.viewH || canvas.height;
  ctx.fillStyle = 'rgba(6,8,16,0.72)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23f';
  ctx.font = '800 74px system-ui, sans-serif';
  ctx.fillText('LANTERN DRIFT GP', W / 2, 168);
  ctx.fillStyle = '#ffffff';
  ctx.font = '500 24px system-ui, sans-serif';
  ctx.fillText('Sirkuit Lampion Pasar Kunang  ·  3 laps  ·  4 cars  ·  drift to boost', W / 2, 212);
  ctx.font = '500 18px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.fillText('Brake early for the hairpin. Drift the chicane. Spend your boost on the straight.', W / 2, 248);

  // The four cars lined up.
  for (let i = 0; i < game.cars.length; i++) {
    const car = game.cars[i];
    const cx = W / 2 - 210 + i * 140;
    ctx.save();
    ctx.translate(cx, 330);
    ctx.rotate(-Math.PI / 2);
    drawCar(ctx, { ...car, x: 0, y: 0, angle: 0 }, i === 0);
    ctx.restore();
    ctx.fillStyle = '#ffffff';
    ctx.font = '600 16px system-ui, sans-serif';
    ctx.fillText(car.def.name + (i === 0 ? '  (YOU)' : ''), cx, 392);
  }

  ctx.font = '700 26px system-ui, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('Press ENTER to race', W / 2, 470);
  ctx.font = '500 17px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillText('↑ accelerate    ↓ brake    ← → steer    SPACE drift    SHIFT boost', W / 2, 510);
  ctx.fillText('Beat the field over 3 laps — the pack stays close, so every corner counts.', W / 2, 540);
}

function drawResults(renderer, game) {
  const { ctx, canvas } = renderer;
  const W = renderer.viewW || canvas.width;
  const H = renderer.viewH || canvas.height;
  ctx.fillStyle = 'rgba(6,8,16,0.66)';
  ctx.fillRect(0, 0, W, H);
  const ordered = [...game.cars].sort((a, b) => b.progress - a.progress);
  const pos = ordered.indexOf(game.player) + 1;
  const pw = 520;
  const ph = 380;
  const x0 = (W - pw) / 2;
  const y0 = (H - ph) / 2;
  panel(ctx, x0, y0, pw, ph);
  ctx.textAlign = 'center';
  ctx.fillStyle = pos === 1 ? '#ffd23f' : '#ffffff';
  ctx.font = '800 46px system-ui, sans-serif';
  ctx.fillText(pos === 1 ? 'YOU WIN!' : `FINISH — P${pos}`, W / 2, y0 + 64);
  ctx.fillStyle = '#ffffff';
  ctx.font = '500 20px system-ui, sans-serif';
  ctx.fillText(`Total time  ${formatTime(game.player.finishTime)}`, W / 2, y0 + 104);
  ctx.fillText(`Best lap  ${formatTime(game.player.bestLap)}`, W / 2, y0 + 134);
  ctx.font = '600 18px system-ui, sans-serif';
  ordered.forEach((car, i) => {
    const y = y0 + 176 + i * 32;
    ctx.fillStyle = car === game.player ? '#ffd23f' : 'rgba(255,255,255,0.85)';
    ctx.textAlign = 'left';
    ctx.fillText(`P${i + 1}`, x0 + 36, y);
    ctx.fillText(car.def.name + (car === game.player ? '  (YOU)' : ''), x0 + 96, y);
    ctx.textAlign = 'right';
    ctx.fillText(car.finished ? formatTime(car.finishTime) : formatTime(game.player.finishTime), x0 + pw - 36, y);
  });
  ctx.textAlign = 'center';
  ctx.font = '600 18px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.fillText('Press R to race again', W / 2, y0 + ph - 22);
}

// Main frame: camera follows the player, world first, HUD last.
export function renderFrame(renderer, game) {
  const { ctx, canvas, layer } = renderer;
  const W = renderer.viewW || canvas.width;
  const H = renderer.viewH || canvas.height;
  const dpr = renderer.dpr || 1;
  const player = game.player;

  const speed = Math.abs(forwardSpeed(player));
  const zoom = CAMERA.zoomFar + (CAMERA.zoomNear - CAMERA.zoomFar) * (1 - Math.min(1, speed / 560));
  const lookX = player.x + player.vx * CAMERA.lookAhead;
  const lookY = player.y + player.vy * CAMERA.lookAhead;
  const camX = lookX;
  const camY = lookY;

  // All drawing below is in logical 1280x720 coordinates; dpr scales it.
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.save();
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#0c1420';
  ctx.fillRect(0, 0, W, H);
  ctx.translate(W / 2, H / 2);
  ctx.scale(zoom, zoom);
  if (game.trauma > 0) {
    const t = game.trauma * game.trauma;
    ctx.translate((Math.random() * 2 - 1) * 11 * t, (Math.random() * 2 - 1) * 11 * t);
  }
  ctx.translate(-camX, -camY);
  ctx.drawImage(layer, -LAYER_MARGIN, -LAYER_MARGIN);

  // Skid marks.
  for (const s of game.fx.skids) {
    ctx.strokeStyle = `rgba(12,12,14,${Math.min(0.55, s.life * 0.14)})`;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(s.x1, s.y1);
    ctx.lineTo(s.x2, s.y2);
    ctx.stroke();
  }
  // Particles.
  for (const p of game.fx.pool) {
    if (!p.active) continue;
    const alpha = Math.max(0, p.life / p.max);
    ctx.globalAlpha = p.kind === 'smoke' ? alpha * 0.4 : alpha;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Cars, slowest first so the leader draws on top.
  const ordered = [...game.cars].sort((a, b) => a.progress - b.progress);
  for (const car of ordered) drawCar(ctx, car, car === player);
  ctx.restore();

  // Speed lines in screen space.
  drawSpeedLines(ctx, W, H, speed, player.angle, renderer.rng);

  if (game.state === 'title') drawTitle(renderer, game);
  else drawHud(renderer, game);
  if (game.state === 'finished') drawResults(renderer, game);
}
