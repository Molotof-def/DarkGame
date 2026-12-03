import {random,range,limit,outcome} from './tools.mjs';

export const dive_veil = {
  gesture:'sort',actions:{},realtime:true,maxTicks:1800,allowedMask:4096,
  create({seed,level,difficulty,survivalWave=0}){
    const rng=random(seed),count=3+Math.floor(level/2);
    return {level,difficulty,tick:0,x:180,y:365,signal:0,last:0,oxygen:Math.max(75,100-survivalWave*2),found:0,
      pearls:range(count).map((i)=>({x:(i%2?240:65)+rng(54),y:62+i*45})),
      eddies:range(2+Math.floor(level/2)).map((i)=>({x:95+rng(170),y:95+i*48,phase:rng(7),r:19+difficulty*4})),
      dock:{x:180,y:365},count};
  },
  tick(s,input){
    s.tick++;
    if(input){
      const x=(input-1)%64*360/63,y=Math.floor((input-1)/64)*420/63;
      const dx=x-s.x,dy=y-s.y,dist=Math.hypot(dx,dy);
      const step=Math.min(3.2,dist*.2)/Math.max(dist,.001);
      s.x+=dx*step;s.y+=dy*step;
    }
    const before=s.pearls.length;
    s.pearls=s.pearls.filter(p=>Math.hypot(p.x-s.x,p.y-s.y)>17);
    if(before!==s.pearls.length){s.found++;s.signal++;s.last=s.tick;}
    const inside=s.eddies.some(e=>Math.hypot(eddyX(e,s.tick)-s.x,e.y-s.y)<e.r);
    s.oxygen=Math.max(0,s.oxygen-(inside?.26+s.difficulty*.075:.034));
    const won=!s.pearls.length&&Math.hypot(s.dock.x-s.x,s.dock.y-s.y)<22;
    if(won||s.oxygen<=0||s.tick===this.maxTicks)outcome(s,won,s.found*150+(won?450+Math.round(s.oxygen*5):0),{level:s.level});
  },
  view(s){return {canvas:true,w:360,h:420,state:s,status:s.pearls.length?'Собери жемчужины и обходи воронки':'Возвращайся к бую',
    metrics:[['Кислород',Math.ceil(s.oxygen)+'%'],['Жемчужины',s.found+'/'+s.count]]};}
};
export const eddyX=(eddy,tick)=>eddy.x+Math.sin(eddy.phase+tick*.019)*39;

const SIZE=7;
export const bloomColors=['#ed9477','#8dcdb3','#edd179','#b5a2e8','#80b9ea'];
export function bloomNeighbors(i){
  const x=i%SIZE,y=Math.floor(i/SIZE),side=y%2?1:-1;
  return [[x-1,y],[x+1,y],[x,y-1],[x+side,y-1],[x,y+1],[x+side,y+1]]
    .filter(([a,b])=>a>=0&&b>=0&&a<SIZE&&b<SIZE).map(([a,b])=>b*SIZE+a);
}

export function bloomSpread(colors,owned,color){
  const result=new Set(owned);
  for(const i of result)for(const next of bloomNeighbors(i))if(colors[next]===color)result.add(next);
  return [...result];
}

export const hex_bloom={
  gesture:'bloom',actions:{grow:'Выбрать цвет'},
  create({seed,level,difficulty}){
    const r=random(seed),palette=level<3?4:5;
    const colors=range(49).map(()=>Math.floor(r(palette)));
    return {level,difficulty,colors,owned:bloomSpread(colors,[0],colors[0]),palette,color:colors[0],turn:0,limit:17-difficulty,
      water:level>=4?[24,31,16]:[24]};
  },
  act(s,a,color){
    if(a!=='grow'||!Number.isInteger(color)||color<0||color>=s.palette||color===s.color)return false;
    s.turn++;s.color=color;
    s.owned=bloomSpread(s.colors,s.owned,color);
    if(!s.water.every(i=>s.owned.includes(i))&&s.turn<s.limit&&s.owned.length<49)return true;
    const won=s.water.every(i=>s.owned.includes(i));
    outcome(s,won,s.owned.length*23+(won?650+(s.limit-s.turn)*54:0),{level:s.level});
    return true;
  },
  view(s){return {canvas:true,w:360,h:420,state:s,status:'Соедини сад со всеми источниками воды',
    metrics:[['Ходы',s.turn+'/'+s.limit],['Источники',s.water.filter(i=>s.owned.includes(i)).length+'/'+s.water.length],['Площадь',s.owned.length+'/49']]};}
};
