import { directions, inside, same, move, range, random, outcome } from './tools.mjs';

const movement = { up: 'Вверх', left: 'Влево', down: 'Вниз', right: 'Вправо' };
const can = (p, s, walls) => inside(p, s.w, s.h) && !walls.some((w) => same(w, p));
const transfer = (p, d, s, walls) => {
  const next = move(p, d);
  return can(next, s, walls) ? next : p;
};

const loopLayouts = [
  { plate: [2,1], target: [5,3], gate: [4,3], wall: [[4,0],[4,1],[4,2],[4,4],[4,5]] },
  { plate: [0,4], target: [5,1], gate: [3,1], wall: [[3,0],[3,2],[3,3],[3,4],[3,5],[1,3],[2,3]] },
  { plate: [2,5], target: [5,5], gate: [4,1], wall: [[4,0],[4,2],[4,3],[4,4],[4,5],[1,2],[2,2],[3,4]] },
  { plate: [0,5], target: [5,0], gate: [3,4], wall: [[3,0],[3,1],[3,2],[3,3],[3,5],[4,2],[5,4]] },
];
export const time_loop = {
  actions: { ...movement, wait: 'Ждать', rewind: 'Новая петля' },
  create({ level, difficulty }) {
    return { ...loopLayouts[(level-1) % loopLayouts.length], level, difficulty, w: 6, h: 6, pos: [0,0],
      loops: [], route: [[0,0]], tick: 0, turns: 0, limit: 30 + (3-difficulty)*12 };
  },
  act(s, a) {
    if (a === 'rewind') {
      if (s.loops.length >= s.difficulty + 2 || s.route.length < 2) return false;
      s.loops.push(s.route); s.route = [[0,0]]; s.pos = [0,0]; s.tick = 0;
    } else if (Object.hasOwn(directions, a) || a === 'wait') {
      const ghosts = s.loops.map((l) => l[Math.min(s.tick, l.length - 1)]);
      if (a !== 'wait') s.pos = transfer(s.pos, directions[a], s, ghosts.some((p) => same(p, s.plate)) ? s.wall : [...s.wall, s.gate]);
      s.route.push(s.pos);
      s.tick++;
    } else return false;
    s.turns++;
    if (same(s.pos, s.target)) outcome(s, true, 1250 - 9 * s.turns, { loops: s.loops.length, level: s.level });
    else if (s.turns >= s.limit) outcome(s, false, 80, { level: s.level });
    return true;
  },
  view(s) {
    const ghosts = s.loops.map((l) => l[Math.min(s.tick, l.length - 1)]);
    const open = ghosts.some((g) => same(g, s.plate));
    return { ...s, cells: [...s.wall.map((p) => [p,'wall']), [s.gate, open ? 'goal' : 'wall','Шлюз'],
      [s.plate,'switch','Переключатель'], [s.target,'goal','Выход'], ...ghosts.map((p) => [p,'ghost','Копия']), [s.pos,'orb','Игрок']],
      status: `Петля ${s.loops.length+1} · Ход ${s.turns}/${s.limit} · Шлюз ${open ? 'открыт' : 'закрыт'}` };
  },
};

const chapters = ['Слепая зона','Тень станции','По ту сторону','Фаза распада','Обратный сигнал','Два горизонта'];
const narrative = [
  'Сигнал станции пропал. Появился второй мир с той же картой и другими стенами.',
  'Проведи разведчика по техническим коридорам там, где обе станции ещё совпадают.',
  'Часть станции осталась только во втором мире. Найди путь к её антенне.',
  'Переходы уцелели на пустых клетках. Перед переключением проверь контур другой стороны.',
  'Антенна отправила встречный сигнал. Следуй к шлюзу, чтобы вернуть пилота.',
  'Две станции снова на одной частоте. Пройди последний переход.',
];
export const quantum_shift = {
  actions: { ...movement, shift: 'Смена мира' },
  create({ level, difficulty }) {
    const r = random(`quantum${level}`);
    const w = 7, h = 6, a = [], b = [];
    const path = [[0,0]];
    while (!same(path.at(-1), [w-1,h-1])) {
      const [x,y] = path.at(-1);
      path.push(x === w-1 || (y < h-1 && r() > .52) ? [x,y+1] : [x+1,y]);
    }
    for (const [i,p] of path.entries()) if (i % 3 === 2) (i % 2 ? a : b).push(p);
    for (let y=0;y<h;y++) for (let x=0;x<w;x++) {
      const p=[x,y];
      if (!path.some((q) => same(p,q)) && r() < .61) (r() < .5 ? a : b).push(p);
    }
    const target = path.at(-1);
    return { w,h, level, phase: 0, pos: [0,0], target, wall: [a,b], steps: 0, limit: 34+(3-difficulty)*6 };
  },
  act(s,a) {
    if (a === 'shift') {
      if (can(s.pos, s, s.wall[1-s.phase])) s.phase=1-s.phase;
    } else if (Object.hasOwn(directions,a)) s.pos=transfer(s.pos,directions[a],s,s.wall[s.phase]);
    else return false;
    s.steps++;
    if (same(s.pos,s.target)) outcome(s,true,1300-s.steps*12,{ level:s.level, moves:s.steps });
    else if(s.steps>=s.limit) outcome(s,false,65,{ level:s.level });
    return true;
  },
  view(s) { return { ...s, briefing:narrative[(s.level-1)%narrative.length],status:`${chapters[(s.level-1)%chapters.length]} · Мир ${s.phase ? 'Б' : 'А'} · ${s.steps}/${s.limit}`,
    cells:[...s.wall[1-s.phase].map((p)=>[p,'trace']),...s.wall[s.phase].map((p)=>[p,'wall']),[s.target,'goal','Выход'],[s.pos,'orb','Пилот']] }; },
};

function mirrorPath(s) {
  const queue = [[s.a,s.b,0]], seen = new Set([`${s.a}:${s.b}`]);
  for (const [a,b,n] of queue) {
    if (same(a,s.at) && same(b,s.bt)) return n;
    for (const [dx,dy] of Object.values(directions)) {
      const one=transfer(a,[dx,dy],s,s.aw),two=transfer(b,[-dx,dy],s,s.bw);
      const id=`${one}:${two}`;
      if (!seen.has(id)) { seen.add(id); queue.push([one,two,n+1]); }
    }
  }
  return 0;
}

const biomes=['Стеклянный лес','Световая пещера','Зимняя станция','Тихий берег'];
export const mirror_world = {
  actions: movement,
  create({ level, difficulty }) {
    const r = random(`mirror/${level}/${difficulty}`), w=5, h=5;
    const a=[0,0],b=[4,0],at=[4,4],bt=[0,4];
    for(let i=0;i<80;i++) {
      const walls=()=>range(25).map((n)=>[n%5,Math.floor(n/5)]).filter((p)=>![a,b,at,bt].some((q)=>same(p,q)) && r()<.17+difficulty*.05);
      const s={w,h,a,b,at,bt,aw:walls(),bw:walls(),level,turn:0};
      const route=mirrorPath(s);
      if(route>=8&&route<34) return {...s,limit:route+(4-difficulty)*6};
    }
    return { w,h,a,b,at,bt,aw:[],bw:[],level,turn:0,limit:18 };
  },
  act(s,action) {
    if (!Object.hasOwn(directions,action)) return false;
    const [dx,dy]=directions[action];
    s.a=transfer(s.a,[dx,dy],s,s.aw);s.b=transfer(s.b,[-dx,dy],s,s.bw);
    if (++s.turn >= s.limit || (same(s.a,s.at)&&same(s.b,s.bt))) outcome(s,same(s.a,s.at)&&same(s.b,s.bt),1200-s.turn*24,{ level:s.level,turns:s.turn });
    return true;
  },
  view(s) {
    return { status:`${biomes[(s.level-1)%biomes.length]} · Ходы ${s.turn}/${s.limit}`, boards:[
      { w:s.w,h:s.h,cells:[...s.aw.map((p)=>[p,'wall']),[s.at,'goal','Выход'],[s.a,'orb','Левый герой']] },
      { w:s.w,h:s.h,cells:[...s.bw.map((p)=>[p,'wall']),[s.bt,'goal','Выход'],[s.b,'ghost','Правый герой']] },
    ] };
  },
};

export function cooperativeMirror(level) {
  const layouts = [
    {plateA:[2,1],plateB:[2,1], gateA:[3,3], gateB:[1,3]},
    {plateA:[1,2],plateB:[3,2], gateA:[3,1], gateB:[1,1]},
    {plateA:[2,3],plateB:[2,3], gateA:[3,0], gateB:[1,0]},
    {plateA:[0,4],plateB:[4,4], gateA:[3,2], gateB:[1,2]},
  ];
  const gates = layouts[level-1];
  return { w:5,h:5,a:[0,0],b:[4,0],at:[4,4],bt:[0,4],turn:0,limit:64,level,...gates,
    aw:range(5).map((y)=>[3,y]).filter((p)=>!same(p,gates.gateA)),bw:range(5).map((y)=>[1,y]).filter((p)=>!same(p,gates.gateB)) };
}
export function cooperate(s, side, action) {
  if (!Object.hasOwn(directions,action)||s.result) return false;
  const [dx,dy]=directions[action];
  const walls=side==='a'
    ? (s.switchB?s.aw:[...s.aw,s.gateA])
    : (s.switchA?s.bw:[...s.bw,s.gateB]);
  const next=transfer(s[side], [dx,dy], s,walls);
  if(same(next,s[side]))return false;
  s[side]=next;
  // Каждый игрок сохраняет поданный с его стороны сигнал после первого контакта с пластиной.
  if(same(next,side==='a'?s.plateA:s.plateB)){
    s[side==='a'?'switchA':'switchB']=true;
  }
  s.turn++;
  if(same(s.a,s.at)&&same(s.b,s.bt))outcome(s,true,950-s.turn*5,{turns:s.turn});
  else if(s.turn>=s.limit)outcome(s,false,0,{turns:s.turn});
  return true;
}
export function coopView(s) {
  const v=mirror_world.view(s);
  for(const [index,world] of v.boards.entries()){
    if(index===0)world.cells.unshift([s.gateA,s.switchB?'goal':'wall','Шлюз'],[s.plateA,'switch','Переключатель']);
    else world.cells.unshift([s.gateB,s.switchA?'goal':'wall','Шлюз'],[s.plateB,'switch','Переключатель']);
  }
  return v;
}
