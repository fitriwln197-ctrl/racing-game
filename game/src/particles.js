// Particles and skid marks: a fixed pool, never allocated in the hot loop,
// so the frame budget stays flat over a whole race.
export function createParticles(capacity) {
  const pool = [];
  for (let i = 0; i < capacity; i++) {
    pool.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, size: 2, color: '#fff', kind: 'smoke' });
  }
  return { pool, cursor: 0, skids: [] };
}

function spawn(fx, p) {
  const slot = fx.pool[fx.cursor];
  fx.cursor = (fx.cursor + 1) % fx.pool.length;
  slot.active = true;
  slot.x = p.x;
  slot.y = p.y;
  slot.vx = p.vx || 0;
  slot.vy = p.vy || 0;
  slot.life = p.life || 0.6;
  slot.max = slot.life;
  slot.size = p.size || 3;
  slot.color = p.color || '#ffffff';
  slot.kind = p.kind || 'smoke';
  slot.grow = p.grow || 0;
}

export function spawnSmoke(fx, x, y, vx, vy) {
  spawn(fx, { x, y, vx: vx * 0.3 + (Math.random() - 0.5) * 30, vy: vy * 0.3 + (Math.random() - 0.5) * 30, life: 0.7 + Math.random() * 0.4, size: 5 + Math.random() * 5, color: '#d8d8d8', kind: 'smoke', grow: 26 });
}

export function spawnSparks(fx, x, y, nx, ny) {
  for (let i = 0; i < 10; i++) {
    spawn(fx, {
      x, y,
      vx: nx * (60 + Math.random() * 160) + (Math.random() - 0.5) * 120,
      vy: ny * (60 + Math.random() * 160) + (Math.random() - 0.5) * 120,
      life: 0.25 + Math.random() * 0.25,
      size: 2 + Math.random() * 2,
      color: i % 2 ? '#ffd23f' : '#ff7a18',
      kind: 'spark',
    });
  }
}

export function spawnBoostFlame(fx, x, y, angle) {
  spawn(fx, {
    x, y,
    vx: -Math.cos(angle) * 220 + (Math.random() - 0.5) * 40,
    vy: -Math.sin(angle) * 220 + (Math.random() - 0.5) * 40,
    life: 0.22 + Math.random() * 0.12,
    size: 5 + Math.random() * 4,
    color: Math.random() < 0.5 ? '#ff9d00' : '#ffe14d',
    kind: 'flame',
  });
}

export function spawnFirework(fx, x, y, color) {
  for (let i = 0; i < 42; i++) {
    const a = (i / 42) * Math.PI * 2 + Math.random() * 0.2;
    const sp = 120 + Math.random() * 260;
    spawn(fx, {
      x, y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      life: 0.9 + Math.random() * 0.7,
      size: 2.5 + Math.random() * 2.5,
      color,
      kind: 'spark',
    });
  }
}

export function addSkid(fx, x1, y1, x2, y2) {
  fx.skids.push({ x1, y1, x2, y2, life: 5 });
  if (fx.skids.length > 420) fx.skids.splice(0, fx.skids.length - 420);
}

export function updateParticles(fx, dt) {
  for (const p of fx.pool) {
    if (!p.active) continue;
    p.life -= dt;
    if (p.life <= 0) {
      p.active = false;
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 1 - 1.6 * dt;
    p.vy *= 1 - 1.6 * dt;
    if (p.grow) p.size += p.grow * dt;
  }
  for (let i = fx.skids.length - 1; i >= 0; i--) {
    fx.skids[i].life -= dt;
    if (fx.skids[i].life <= 0) fx.skids.splice(i, 1);
  }
}

// Speed lines: short streaks at the screen edges, drawn from the player's
// velocity so speed reads in the frame without any sound.
export function drawSpeedLines(ctx, width, height, speed, angle, rng) {
  if (speed < 300) return;
  const strength = Math.min(1, (speed - 300) / 260);
  const count = Math.floor(10 * strength);
  ctx.save();
  ctx.strokeStyle = `rgba(255,255,255,${0.35 * strength})`;
  ctx.lineWidth = 2;
  for (let i = 0; i < count; i++) {
    const edge = rng();
    let x;
    let y;
    if (edge < 0.5) {
      x = rng() * width;
      y = rng() < 0.5 ? 8 + rng() * 60 : height - 68 + rng() * 60;
    } else {
      x = rng() < 0.5 ? 8 + rng() * 60 : width - 68 + rng() * 60;
      y = rng() * height;
    }
    const len = 26 + rng() * 40 * strength;
    const dx = Math.cos(angle) * len;
    const dy = Math.sin(angle) * len;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + dx, y + dy);
    ctx.stroke();
  }
  ctx.restore();
}
