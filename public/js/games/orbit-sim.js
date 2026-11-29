// Identical physics to server/lib/orbit.js (a unit test replays random shots through both and compares them).
// Only + - * / and sqrt are used, which IEEE-754 makes exact, so browser and server never disagree.
export const DT = 1 / 60, MAX_STEPS = 900, MAX_SPEED = 800, STAR_R = 24;

export function accel(wells, x, y) {
  let ax = 0, ay = 0;
  for (let i = 0; i < wells.length; i++) {
    const w = wells[i];
    const dx = w.x - x, dy = w.y - y;
    const d2 = dx * dx + dy * dy + 900;
    const inv = w.k / (d2 * Math.sqrt(d2));
    ax += dx * inv; ay += dy * inv;
  }
  return [ax, ay];
}

export function simulate(level, vx, vy, withPath) {
  let x = level.start[0], y = level.start[1], px = vx, py = vy;
  const got = [];
  const path = withPath ? [[x, y]] : null;
  const t = level.target;
  for (let s = 1; s <= MAX_STEPS; s++) {
    const a = accel(level.wells, x, y);
    px += a[0] * DT; py += a[1] * DT;
    x += px * DT; y += py * DT;
    if (withPath) path.push([x, y]);
    for (let i = 0; i < level.wells.length; i++) {
      const w = level.wells[i], dx = w.x - x, dy = w.y - y;
      if (dx * dx + dy * dy <= w.r * w.r) return { end: 'dead', step: s, stars: got, path };
    }
    for (let i = 0; i < level.stars.length; i++) {
      if (got.indexOf(i) >= 0) continue;
      const dx = level.stars[i].x - x, dy = level.stars[i].y - y;
      if (dx * dx + dy * dy <= STAR_R * STAR_R) got.push(i);
    }
    const dx = t.x - x, dy = t.y - y;
    if (dx * dx + dy * dy <= t.r * t.r) return { end: 'hit', step: s, stars: got, path };
    if (x < -150 || x > 1150 || y < -150 || y > 1150) return { end: 'oob', step: s, stars: got, path };
  }
  return { end: 'timeout', step: MAX_STEPS, stars: got, path };
}

export function aim(angleDeg, power) {
  const a = (angleDeg * Math.PI) / 180;
  return [Math.round(power * Math.cos(a)), -Math.round(power * Math.sin(a))];
}
