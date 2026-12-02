import { directions, move, inside, same, range, random, outcome } from './tools.mjs';

export const actions = { up: 'Вверх', left: 'Влево', down: 'Вниз', right: 'Вправо' };

function shift(s, from, phase, action, trail) {
  const d = directions[action];
  const platform = s.platform?.[phase];
  let p = from, warped = false;
  for (let i = 0; i < s.w * s.h; i++) {
    const next = move(p, d);
    if (!inside(next, s.w, s.h) || s.walls.some((wall) => same(wall, next)) || (platform && same(next, platform))) break;
    p = next;
    trail?.push(p);
    if (same(p, s.target)) return p;
    if (!warped && s.portals?.some((portal) => same(portal, p))) {
      p = same(p, s.portals[0]) ? s.portals[1] : s.portals[0];
      warped = true;
    }
  }
  return p;
}

export function puzzlePath(s) {
  const queue = [[s.pos, s.phase, []]];
  const seen = new Set([`${s.pos}:${s.phase}`]);
  for (let index = 0; index < queue.length; index++) {
    const [p, phase, route] = queue[index];
    if (same(p, s.target)) return route;
    for (const action of Object.keys(actions)) {
      const next = shift(s, p, phase, action);
      const nextPhase = s.platform ? 1 - phase : 0;
      const id = `${next}:${nextPhase}`;
      if (!seen.has(id)) { seen.add(id); queue.push([next, nextPhase, [...route, action]]); }
    }
  }
  return null;
}

export function create({ level, difficulty }) {
  const r = random(`gravity-3/${level}/${difficulty}`);
  const size = 5 + Math.min(3, Math.floor(level / 13));
  for (let attempt = 0; attempt < 160; attempt++) {
    const tiles = range(size * size).map((i) => [i % size, Math.floor(i / size)]);
    const pick = () => tiles.splice(Math.floor(r(tiles.length)), 1)[0];
    const s = { w: size, h: size, level, title: `Камера ${level} из 50`, pos: pick(), target: pick(),
      moves: 0, phase: 0, walls: range(3 + Math.floor(level / 7) + difficulty).map(pick),
      portals: level >= 11 ? [pick(), pick()] : null, platform: level >= 26 ? [pick(), pick()] : null };
    const route = puzzlePath(s);
    if (route && route.length >= Math.min(3 + Math.floor(level / 12), 6)) {
      s.limit = route.length * (difficulty === 3 ? 3 : 5);
      return s;
    }
  }
  return { w: 5, h: 5, level, title: `Камера ${level} из 50`, pos: [0,0], target: [2,3], moves: 0, limit: 18, phase: 0, walls: [[3,4],[2,2],[4,2],[0,2],[2,0],[1,1]] };
}
export function act(s, action) {
  if (!Object.hasOwn(actions, action)) return false;
  s.trail = [s.pos];
  s.pos = shift(s, s.pos, s.phase, action, s.trail);
  if (s.platform) s.phase = 1 - s.phase;
  s.moves++;
  if (same(s.pos, s.target)) outcome(s, true, 630 + s.level * 6 + (s.limit - s.moves) * 9, { level: s.level, moves: s.moves });
  else if (s.moves >= s.limit) outcome(s, false, 80, { level: s.level, moves: s.moves });
  return true;
}
export function view(s) {
  return { cells: [
    ...(s.trail||[]).map(p=>[p,'trace']),
    ...s.walls.map((p) => [p, 'wall']), [s.target, 'goal', 'Выход'],
    ...(s.portals || []).map((p) => [p, 'switch', 'Портал']),
    ...(s.platform ? [[s.platform[s.phase], 'wall', 'Движущаяся платформа']] : []),
    [s.pos, 'orb', 'Сфера'],
  ], w: s.w, h: s.h, status: `${s.title} · Повороты ${s.moves}/${s.limit}` };
}
