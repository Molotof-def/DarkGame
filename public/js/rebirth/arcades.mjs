import { limit, range, random, outcome } from './tools.mjs';

export const TICK_MS = 1000 / 30;
const W = 520, H = 340;
const gridControls = { left:'Влево',right:'Вправо',up:'Вверх',down:'Вниз',fire:'Действие' };
export const masks = Object.freeze({ left:1,right:2,up:4,down:8,fire:16 });
const axis = (mask, a, b) => Number(Boolean(mask & masks[a])) - Number(Boolean(mask & masks[b]));
const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
const playerClamp = (s) => { s.x=limit(s.x,16,W-16);s.y=limit(s.y,16,H-16); };
const ships = { scout:[3.8, 4], guardian:[2.9, 7], tech:[3.3, 5] };
function scene(s, caption, metrics) {
  return { canvas: true, w:W,h:H,status:caption,metrics, state:s };
}
export const void_survivor = {
  actions:{...gridControls,fire:'Импульс'}, realtime:true, maxTicks:1980, allowedMask:31,
  create({seed,difficulty,variant,level,revision}) {
    const [speed,hp]=ships[variant]||ships.scout;
    const rng=random(seed);
    const rocks=range(3+level).map(()=>({x:35+rng(W-70),y:35+rng(H-70),r:10+rng(11)}))
      .filter((r)=>distance(r,{x:W/2,y:H/2})>62);
    return { rng,revision,pulseAt:-150,x:W/2,y:H/2,speed,hp,maxHp:hp,difficulty,tick:0,wave:1,foes:[],bullets:[],gems:[],rocks,
      kills:0,energies:0,upgrades:[0,0,0], protection:0,level,boss:false,lastChoice:-1,boostUsed:false,totalHits:0,
      offer:Math.floor(rng(3)),bossType:(level+Math.floor(rng(3)))%3 };
  },
  tick(s,mask) {
    const dx=axis(mask,'right','left'),dy=axis(mask,'down','up');
    const norm=dx&&dy?Math.SQRT1_2:1;
    const speed=(s.speed+s.upgrades[1]*.32)*norm;
    const nx=s.x+dx*speed,ny=s.y+dy*speed;
    if(!s.rocks.some((r)=>Math.hypot(nx-r.x,s.y-r.y)<r.r+9))s.x=nx;
    if(!s.rocks.some((r)=>Math.hypot(s.x-r.x,ny-r.y)<r.r+9))s.y=ny;
    playerClamp(s);
    s.tick++;
    s.wave=Math.min(5,1+Math.floor(s.tick/330));
    if(s.tick===1320){s.foes.push({x:W/2,y:18,hp:13+s.difficulty*5+s.bossType*3,type:3});s.boss=true;}
    if(s.tick%Math.max(14,35-s.wave*3-s.difficulty*2)===0) {
      const wall=Math.floor(s.rng(4));
      s.foes.push({x:wall===0?0:wall===1?W:s.rng(W),y:wall===2?0:wall===3?H:s.rng(H),hp:1+(s.wave>2?1:0),type:Math.floor(s.rng(3))});
    }
    if(s.tick%Math.max(5,14-s.upgrades[0]*2)===0&&s.foes.length) {
      const nearest=s.foes.reduce((a,b)=>distance(s,a)<distance(s,b)?a:b);
      const base=Math.atan2(nearest.y-s.y,nearest.x-s.x);
      for(const delta of s.upgrades[2] ? [-.18,0,.18] : [0])s.bullets.push({x:s.x,y:s.y,vx:Math.cos(base+delta)*9,vy:Math.sin(base+delta)*9});
    }
    if(s.protection)s.protection--;
    if(s.revision>=2 && (mask&16) && !s.boostUsed && s.tick-s.pulseAt>=150){
      s.pulseAt=s.tick;
      for(const foe of s.foes){
        const dist=Math.max(1,distance(s,foe));
        if(dist>100)continue;
        foe.x+=(foe.x-s.x)/dist*42;
        foe.y+=(foe.y-s.y)/dist*42;
        foe.hp--;
      }
    }
    if((mask&16)&&s.energies>=3&&s.lastChoice!==s.wave&&!s.boostUsed){
      s.upgrades[s.offer]++;s.energies-=3;s.lastChoice=s.wave;
      if(s.upgrades[0]>0&&s.upgrades[1]>0)s.hp=Math.min(s.maxHp,s.hp+1);
      s.offer=Math.floor(s.rng(3));
    }
    s.boostUsed=Boolean(mask&16);
    for(const f of s.foes){
      const d=Math.max(1,distance(s,f));
      const speed=(f.type===1?1.38:f.type===3?(s.bossType===0?.85:s.bossType===1?(s.tick%100<30?2.45:.66):1.17):.96)+s.difficulty*.11;
      f.x+=(s.x-f.x)/d*speed;f.y+=(s.y-f.y)/d*speed;
      if(d<(f.type===3?28:16)&&!s.protection){s.hp--;s.totalHits++;s.protection=38;f.x-=(s.x-f.x)/d*22;f.y-=(s.y-f.y)/d*22;}
    }
    s.bullets=s.bullets.filter((b)=>{
      b.x+=b.vx;b.y+=b.vy;
      const hit=s.foes.find((f)=>f.hp>0&&distance(f,b)<(f.type===3?20:11));
      if(hit){hit.hp--;return false;}
      return b.x>=0&&b.x<=W&&b.y>=0&&b.y<=H;
    });
    s.foes=s.foes.filter((f)=>{
      if(f.hp>0)return true;
      s.kills++;
      if(f.type===3)s.boss=false;
      if(s.gems.length<90)s.gems.push({x:f.x,y:f.y});
      return false;
    });
    s.gems=s.gems.filter((g)=>{
      const d=distance(s,g);
      if(d<15){s.energies++;return false;}
      if(d<44){g.x+=(s.x-g.x)*.12;g.y+=(s.y-g.y)*.12;}
      return true;
    });
    if(s.hp<=0||s.tick>=this.maxTicks||(s.tick>1320&&!s.boss)){
      const won=s.hp>0&&s.tick>1320&&!s.boss;
      outcome(s,won,s.kills*17+s.tick*.32+(won?490:0),{ level:s.level, kills:s.kills, seconds:Math.floor(s.tick/30), upgrades:s.upgrades, hits:s.totalHits });
    }
  },
  view(s){return scene(s,`Волна ${s.wave}/5 · ${s.boss?['Смотритель','Ловчий','Фантом'][s.bossType]:'Зачистка'}`,
    [['Здоровье',s.hp],['Энергия',s.energies],['Импульс',s.tick-s.pulseAt>=150?'Готов':Math.ceil((150-s.tick+s.pulseAt)/30)+' с'],['Доступно',['Темп огня','Импульс','Рассеивание'][s.offer]]]);},
};

const tracks=[
  {name:'Контур Сигмы', curves:[28,48,-34,24],sky:'#171323'},
  {name:'Виадук № 9', curves:[63,-15,-40,32],sky:'#141d37'},
  {name:'Кольцо зари', curves:[-38,29,53,-29],sky:'#2f1724'},
];
export function roadAt(s,z){
  return s.track.curves[0]*Math.sin(z/65)+s.track.curves[1]*Math.sin(z/129)+s.track.curves[2]*Math.sin(z/30)+s.track.curves[3]*Math.sin(z/280);
}
export const neon_drift = {
  actions:{ left:'Влево',right:'Вправо',up:'Газ',down:'Тормоз',fire:'Дрифт' },realtime:true,maxTicks:2100,allowedMask:31,
  create({level,difficulty,variant}){
    return { level,difficulty,track:tracks[(level-1)%tracks.length],variant,x:0,z:0,v:0,side:0,tick:0,drift:0,combo:0,off:0, goal:2150 };
  },
  tick(s,m) {
    const turn=axis(m,'right','left'),drive=axis(m,'up','down');
    const drifting=Boolean(m&16)&&s.v>1.5&&turn!==0;
    s.v=limit(s.v+.11*drive-(s.v*.012),0,s.variant==='tech'?4.5:4);
    s.side=s.side*(drifting?.91:.70)+turn*(s.variant==='guardian'?1.26:1.04)*(drifting?.82:1);
    s.x+=s.side;
    if(Math.abs(s.x-roadAt(s,s.z))>82-s.difficulty*5){s.v*=.92;s.off++;s.combo=0;}
    else if(drifting){s.drift++;s.combo++;}
    else s.combo=Math.max(0,s.combo-2);
    s.x=limit(s.x,-230,230);
    s.z+=s.v;
    s.tick++;
    if(s.z>=s.goal||s.tick>=this.maxTicks)outcome(s,s.z>=s.goal,s.z*.4+s.drift*.52+(s.z>=s.goal?Math.max(60,960-s.tick*.8):0),
      { level:s.level, ticks:s.tick, track:s.track.name, drift:s.drift, offroad:s.off });
  },
  view(s){return scene(s,`${s.track.name} · ${s.combo>12?'Серия дрифта':'Заезд'}`,[['Дистанция',`${Math.min(100,Math.floor(s.z/s.goal*100))}%`],['Скорость',`${Math.round(s.v*53)} км/ч`],['Дрифт',(s.drift/30).toFixed(1)],['Время',(s.tick/30).toFixed(1)]]);},
};

const biomes=['Сумеречный риф','Лес медуз','Вулканическая расселина','Затонувшая станция'];
const finds=['Пластина обшивки','Кристалл термоклина','Окаменевший наутилус','Архив буйка','Стеклянный коралл','Капсула исследования'];
export const abyss_explorer = {
  actions:{...gridControls,fire:'Сонар'},realtime:true,maxTicks:1900,allowedMask:31,
  create({seed,difficulty,level,variant}){
    const r=random(seed);
    return { level,difficulty,variant,tick:0,x:W/2,y:30,oxygen:variant==='guardian'?1850:1700,scan:0,scanLeft:level>=2?4:3,last:0, dock:{x:W/2,y:29},
      fish:range(4+difficulty).map(()=>({x:r(W),y:115+r(190),vx:(r()-.5)*2})),
      relics:range(6).map((id)=>({x:35+r(W-70),y:100+r(H-137),id})), collected:[], hits:0 };
  },
  tick(s,m) {
    s.tick++;s.oxygen--;
    const speed=(s.variant==='tech'?3:s.variant==='guardian'?2.35:2.55)+(s.level>=3?.25:0);
    s.x+=axis(m,'right','left')*speed;s.y+=axis(m,'down','up')*speed;playerClamp(s);
    s.scan=Math.max(0,s.scan-1);
    if((m&16)&&!(s.last&16)&&s.scanLeft){s.scan=105;s.scanLeft--;}
    if(s.tick===460&&s.level>=3){s.oxygen+=120;s.anomaly=true;}
    s.last=m;
    for(const f of s.fish) {
      f.x+=f.vx;
      if(f.x<8||f.x>W-8)f.vx*=-1;
      if(distance(s,f)<17&&s.tick%8===0){s.oxygen-=s.variant==='guardian'?9:18;s.hits++;}
    }
    s.relics=s.relics.filter((a)=>{
      if(distance(s,a)<15){s.collected.push(finds[a.id]);return false;}
      return true;
    });
    const won=s.collected.length>=s.difficulty+1&&distance(s,s.dock)<16;
    if(won||s.oxygen<=0||s.tick===this.maxTicks)outcome(s,won,s.collected.length*180+(won?440+s.oxygen*.15:0),{ level:s.level, finds:s.collected, hits:s.hits });
  },
  view(s){return scene(s,`${biomes[(s.level-1)%biomes.length]} · ${s.collected.length>=s.difficulty+1?'Возвращайся к станции':s.anomaly?'Всплеск восстановил кислород':'Ищи артефакты на дне'}`,
    [['Кислород',`${Math.ceil(Math.max(0,s.oxygen)/30)} с`],['Находки',s.collected.length],['Сонар',s.scanLeft],['Помехи',s.hits]]);},
};

function echoChart(rng, level, difficulty) {
  const layouts = [[0,1,2,3],[0,2,1,3],[1,0,3,2],[0,1,3,2],[1,3,0,2]];
  const motif = layouts[level-1];
  const beat = 18-difficulty;
  const notes = [];
  for(let bar=0;bar<12;bar++){
    const offset=Math.floor(rng(4));
    for(let count=0;count<4;count++){
      const t=72+(bar*4+count)*beat;
      const lane=motif[(count+offset)%4];
      notes.push({t,lane,hit:false});
      if(bar>=2 && count===2 && ((bar+level)%3===0 || difficulty===3)){
        notes.push({t:t+Math.floor(beat/2),lane:(lane+2)%4,hit:false});
      }
      if(bar>=4 && difficulty>=2 && count===3 && bar%3===2){
        notes.push({t,lane:(lane+2)%4,hit:false});
      }
    }
  }
  return { level,difficulty,notes,beat,tick:0,score:0,streak:0,best:0,hits:0,misses:0,last:0,index:0,lastHit:-300,hitLanes:[-300,-300,-300,-300] };
}

export const echo_arena = {
  actions:{left:'D',down:'F',up:'J',right:'K'}, lanes:[1,8,4,2], realtime:true,maxTicks:1570,allowedMask:15,
  create({seed,difficulty,level,revision}){
    const r=random(seed);
    if(revision>=3) return echoChart(r,level,difficulty);
    const notes=range(42+difficulty*7).map((_,i)=>({t:68+i*(25-difficulty*3)+(i%4===3?5:0),lane:Math.floor(r(4)),hit:false}));
    return { level,difficulty,notes,tick:0,score:0,streak:0,best:0,hits:0,misses:0,last:0,index:0,lastHit:-300,hold:false };
  },
  tick(s,m) {
    s.tick++;
    const edge=m&~s.last;
    s.last=m;
    const window=6-s.difficulty;
    while(s.notes[s.index]&&s.notes[s.index].t+window<s.tick){
      if(!s.notes[s.index].hit){s.streak=0;s.misses++;}
      s.index++;
    }
    for(const [lane,bit] of this.lanes.entries())if(edge&bit){
      const n=s.notes.slice(s.index,s.index+4).find((note)=>!note.hit&&note.lane===lane&&Math.abs(note.t-s.tick)<=window);
      if(n){
        n.hit=true;s.hits++;s.streak++;s.best=Math.max(s.best,s.streak);s.lastHit=s.tick;
        if(s.hitLanes)s.hitLanes[lane]=s.tick;
        s.score+=Math.max(12,36-Math.abs(n.t-s.tick)*5)+Math.min(s.streak,20)*2;
      } else {s.streak=0;s.score=Math.max(0,s.score-10);}
    }
    if(s.tick>=s.notes.at(-1).t+25)outcome(s,s.hits>=s.notes.length*.65,s.score,{ level:s.level,hits:s.hits,misses:s.misses,combo:s.best });
  },
  view(s){return scene(s,`Серия ${s.streak} · ${s.best} лучшая`,[['Попадания',s.hits],['Пропуски',s.misses],['Очки',s.score]]);},
};
