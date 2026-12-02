import { limit, range, random, outcome } from './tools.mjs';

const modules = {
  solar: { label:'Солнечная ферма', cost:[2,0], out:'power' },
  drill: { label:'Добывающий модуль', cost:[3,2], out:'ore' },
  lab: { label:'Лаборатория', cost:[4,3], out:'science' },
  shield: { label:'Экранирование', cost:[4,2], out:'armor' },
  reactor: { label:'Тех. I · Реактор', cost:[9,4], required:1 },
  array: { label:'Тех. II · Сканер', cost:[10,5], required:2 },
};
const scenario = [
  ['Тёмная орбита',12,4,0], ['Богатый пояс',24,2,1], ['Магнитный шторм',14,7,0],
];
export const orbital_colony = {
  actions: { ...Object.fromEntries(Object.entries(modules).map(([id,m])=>[id,m.label])), research:'Исследовать планету', turn:'Конец хода' },
  create({seed,difficulty,level}) {
    const [name,ore,power,armor]=scenario[(level-1)%scenario.length];
    const r=random(seed);
    return { name,ore,power,armor,science:0, labs:0, drills:0, solar:0,reactors:0,arrays:0,research:0, turn:0, level, status:'Построй инфраструктуру', max:18, difficulty,
      events:range(18).map(()=>Math.floor(r(6))), goal:3+difficulty };
  },
  act(s,a) {
    if (Object.hasOwn(modules,a)) {
      const m=modules[a], [ore,power]=m.cost;
      if(s.ore<ore || s.power<power || (a==='lab'&&!s.drills)||(m.required&&s.research<m.required)) return false;
      s.ore-=ore;s.power-=power;
      if(a==='lab') s.labs++;
      if(a==='drill') s.drills++;
      if(a==='solar') s.solar++;
      if(a==='shield') s.armor++;
      if(a==='reactor')s.reactors++;
      if(a==='array')s.arrays++;
      s.status=`Построено · ${m.label}`;
    } else if(a==='research') {
      if (s.science<5+s.research*2 || s.power<3) return false;
      s.science-=5+s.research*2; s.power-=3;s.research++;
      s.status='Сканирование завершено';
    } else if(a==='turn') {
      s.power+=1+s.solar*2+s.reactors*5;
      s.ore+=1+s.drills*2;
      if(s.power>=s.labs){s.power-=s.labs;s.science+=2*s.labs+3*s.arrays;}
      const e=s.events[s.turn++];
      s.status='Станция на орбите';
      if(e===0){s.ore+=3;s.status='Получена грузовая капсула: +3 руды';}
      if(e===1&&!s.armor){s.power=Math.max(0,s.power-3);s.status='Вспышка повредила конденсатор';}
      if(e===2&&s.armor){s.science+=2;s.status='Щит собрал данные об аномалии';}
    } else return false;
    if(s.research>=s.goal||s.turn>=s.max) outcome(s,s.research>=s.goal,s.research*210+(s.max-s.turn)*25,{ level:s.level, researched:s.research, turns:s.turn });
    return true;
  },
  view(s) { return { status:`${s.name} · Ход ${s.turn}/${s.max} · ${s.status}`,
    station:[
      ['Солнечная ферма','orbit',s.solar],['Добыча','chain',s.drills],['Лаборатория','weaver',s.labs],
      ['Щит','shield',s.armor],['Реакторы','reactor',s.reactors],['Сканеры','target',s.arrays],
    ],
    metrics:[['Руда',s.ore],['Энергия',s.power],['Наука',s.science],['Планеты',`${s.research}/${s.goal}`],['Фермы',s.solar],['Шахты',s.drills],['Лаборатории',s.labs],['Щиты',s.armor],['Реакторы',s.reactors],['Сканеры',s.arrays]],
    enabled:Object.keys(this.actions).filter((a)=>a==='turn'||(a==='research'?s.science>=5+s.research*2&&s.power>=3:s.ore>=modules[a].cost[0]&&s.power>=modules[a].cost[1]&&(a!=='lab'||s.drills>0)&&(!modules[a].required||s.research>=modules[a].required))) }; },
};

export const terra_forge = {
  actions: { raise:'Поднять', lower:'Понизить', river:'Проложить русло', plant:'Посадить лес', evolve:'Следующая эпоха', save:'Завершить мир' },
  create({seed,difficulty,level}) {
    const r=random(seed);
    return { w:7,h:6,level,tiles:range(42).map((i)=>({height:i%7===0?0:1+Math.floor(r(3)),forest:false,river:false})), energy:30,turn:0,
      goal:6+difficulty*2,max:7, healthy:0 };
  },
  act(s,a,index) {
    if (a==='save') {
      if(s.turn<1) return false;
      const restored=s.healthy>=s.goal;
      outcome(s,restored,restored?550+s.healthy*55+s.energy*8:20+s.healthy*10,{ level:s.level, planet:s.tiles, epochs:s.turn });
      return true;
    }
    if(a==='evolve') {
      s.turn++; s.energy+=8;
      const water=s.tiles.map((t)=>t.height===0||t.river);
      for(const [i,t] of s.tiles.entries()) {
        const near=[i-7,i+7,i%7?i-1:-1,i%7===6?-1:i+1].some((j)=>water[j]);
        if(t.river && (i%7===0 || [i-7,i+7,i%7?i-1:-1,i%7===6?-1:i+1].filter((j)=>water[j]).length>=2))t.height=0;
        if(t.forest && !near)t.forest=false;
        if(t.height===1 && near && s.turn%2===0)t.forest=true;
      }
      s.healthy=s.tiles.filter((t)=>t.forest).length;
      if (s.turn>=s.max) outcome(s,s.healthy>=s.goal,s.healthy*62,{ level:s.level, planet:s.tiles, epochs:s.turn });
      return true;
    }
    if (!Number.isInteger(index)||!s.tiles[index]||s.energy<2) return false;
    const tile=s.tiles[index];
    if(a==='raise') tile.height=limit(tile.height+1,0,4);
    else if(a==='lower') { tile.height=limit(tile.height-1,0,4); if(!tile.height)tile.forest=false; }
    else if(a==='river'&&tile.height<=2) tile.river=true;
    else if(a==='plant'&&tile.height>0&&tile.height<4&&!tile.river) tile.forest=true;
    else return false;
    s.energy-=2; return true;
  },
  view(s) {
    return { w:s.w,h:s.h,targeted:['raise','lower','river','plant'], status:`Эпоха ${s.turn}/${s.max} · Энергия ${s.energy} · Леса ${s.healthy}/${s.goal}`,
      cells:s.tiles.map((t,i)=>[[i%7,Math.floor(i/7)],t.river||t.height===0?'water':t.forest?'forest':`land${t.height}`,t.river?'Река':t.forest?'Лес':`Высота ${t.height}`]),
      enabled:['evolve',...(s.energy>=2?['raise','lower','river','plant']:[]),...(s.turn>=1?['save']:[])] };
  },
};
