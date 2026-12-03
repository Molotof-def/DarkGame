import {random,limit,outcome,range} from './tools.mjs';
const W=360,H=420;
const metrics=(state,status,items)=>({canvas:true,w:W,h:H,state,status,metrics:items});
function result(s,won,score){outcome(s,won,score,{level:s.level});}
export const canyon_rush={
  realtime:true,maxTicks:1600,allowedMask:361,actions:{},gesture:'steer',
  create({seed,level,difficulty}){
    const r=random(seed),count=12+level,speed=2.4+.22*difficulty+.08*level;
    let x=180;
    const gates=range(count).map(i=>({at:310+i*96,x:x=limit(x+r(150)-75,62,298),width:i<2?124:Math.max(58,118-level*4-difficulty*9)}));
    return {level,speed,gates,x:180,target:180,tick:0,index:0,hull:4,clean:0,combo:0,signal:0,last:0};
  },
  tick(s,input){
    s.tick++;
    if(input)s.target=input-1;
    s.x+=limit((s.target-s.x)*.22,-9,9);
    const gate=s.gates[s.index];
    if(s.tick*s.speed>=gate.at){
      s.index++;s.signal++;
      if(Math.abs(s.x-gate.x)>gate.width/2-9){s.hull--;s.combo=0;s.last=-s.tick;}
      else {s.clean++;s.combo++;s.last=s.tick;}
    }
    const won=s.index===s.gates.length && s.hull>0;
    if(won||!s.hull||s.tick===this.maxTicks)result(s,won,s.clean*95+s.hull*60+(won?420:0));
  },
  view(s){return metrics(s,s.index<2?'Перемести корабль под золотой проём':'Держись в проёмах',[
    ['Корпус',s.hull+'/4'],['Ворота',s.index+'/'+s.gates.length],['Серия',s.combo]]);}
};

export const pulse_stage={
  realtime:true,maxTicks:1690,allowedMask:15,actions:{},gesture:'lanes',
  create({seed,level,difficulty,survivalWave=0}){
    const r=random(seed),beat=Math.max(11,23-difficulty*2-Math.floor(survivalWave/2)),notes=[];
    for(let i=0;i<36+level*3;i++){
      const lane=i<4?i:Math.floor(r(4)),at=75+i*beat;
      notes.push({lane,at,len:i>6&&i%7===0?beat-4:0});
      if(level>2&&i>8&&i%8===0)notes.push({lane:(lane+2)%4,at:at+Math.ceil(beat/2),len:0});
    }
    return {level,survivalWave,window:7-difficulty,notes,beat,tick:0,previous:0,hits:0,misses:0,combo:0,best:0,signal:0,score:0};
  },
  tick(s,mask){
    s.tick++;
    const edge=mask&~s.previous;s.previous=mask;
    for(const n of s.notes){
      if(n.done)continue;
      const delta=s.tick-n.at,bit=1<<n.lane;
      if(n.holding && !(mask&bit)){n.done='miss';s.combo=0;s.misses++;continue;}
      if(n.holding && delta<n.len)continue;
      if(n.holding || !n.len&&Math.abs(delta)<=s.window&&(edge&bit)){
        n.done='hit';s.hits++;s.combo++;s.best=Math.max(s.best,s.combo);s.score+=45+Math.min(s.combo,20)*3;s.signal++;continue;
      }
      if(n.len && Math.abs(delta)<=s.window && (edge&bit)){n.holding=true;continue;}
      if(delta>s.window){n.done='miss';s.combo=0;s.misses++;}
    }
    const quota=Math.ceil(s.notes.length*(s.level>4?.76:.64));
    if(s.tick>=Math.min(this.maxTicks,s.notes.at(-1).at+30)||(s.survivalWave&&s.misses>s.notes.length-quota))
      result(s,s.hits>=quota,s.score);
  },
  view(s){return metrics(s,s.tick<65?'Касайся дорожек на линии удара':'Длинная нота — удерживай до конца',[
    ['Точно',s.hits],['Пропущено',s.misses],['Серия',s.combo]]);}
};

export const crystal_sort={
  realtime:true,maxTicks:1700,allowedMask:4096,actions:{},gesture:'sort',
  create({seed,level,difficulty,survivalWave=0,revision}){
    const r=random(seed),count=16+level;
    return {level,survivalWave,tick:0,speed:.9+level*.045+difficulty*.1,items:range(count).map(i=>({i,color:Math.floor(r(level<3?3:4)),at:35+i*(Math.max(28,59-difficulty*5-survivalWave*2)),x:46+Math.floor(r(4))*89})),
      drift:revision>=5,combo:0,best:0,bonus:0,held:null,prev:false,pointer:null,saved:0,missed:0,signal:0,quota:Math.ceil(count*(.69+difficulty*.045)),colors:level<3?3:4};
  },
  tick(s,input){
    s.tick++;
    const down=input>0, point=down?[(input-1)%64*W/63,Math.floor((input-1)/64)*H/63]:s.pointer;
    if(down&&!s.prev){
      s.held=s.items.find(o=>!o.done&&Math.hypot(itemX(s,o)-point[0],itemY(s,o)-point[1])<26&&itemY(s,o)>15&&itemY(s,o)<325);
    }
    if(!down&&s.prev&&s.held){
      const o=s.held,bin=Math.min(s.colors-1,Math.floor(point[0]/W*s.colors));
      if(point[1]>=342){o.done=true;s.signal++;if(bin===o.color){s.saved++;s.combo++;s.best=Math.max(s.best,s.combo);s.bonus+=Math.min(10,s.combo)*11;}else {s.missed++;s.combo=0;}}
      s.held=null;
    }
    s.pointer=point;s.prev=down;
    for(const o of s.items)if(!o.done&&o!==s.held&&itemY(s,o)>326){o.done=true;s.missed++;s.combo=0;}
    if(s.items.every(o=>o.done)||s.tick===this.maxTicks||(s.survivalWave&&s.missed>s.items.length-s.quota))result(s,s.saved>=s.quota,s.saved*110-s.missed*30+(s.drift?s.bonus:0));
  },
  view(s){return metrics(s,s.tick<130?'Перетащи кристалл в ячейку его цвета':'Сортируй, пока партия на ленте',[
    ['Готово',s.saved+'/'+s.quota],['Пропущено',s.missed],...(s.drift?[['Серия',s.combo]]:[])]);}
};
export const itemY=(s,o)=>(s.tick-o.at)*s.speed+25;

export const itemX=(s,o)=>o.x+(s.drift?Math.sin(s.tick*.045+o.i*1.7)*22:0);
