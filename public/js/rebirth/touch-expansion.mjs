import {random,range,limit,outcome} from './tools.mjs';

export const dive_veil = {
  gesture:'sort',actions:{},realtime:true,maxTicks:1800,allowedMask:4096,
  create({seed,level,difficulty,survivalWave=0,revision}){
    const rng=random(seed),count=3+Math.floor(level/2);
    const surveying=revision>=7;
    const state={level,difficulty,tick:0,x:180,y:365,signal:0,last:0,oxygen:Math.max(75,100-survivalWave*2),found:0,
      pearls:range(count).map((i)=>({x:(i%2?240:65)+rng(54),y:62+i*45})),
      eddies:range(2+Math.floor(level/2)).map((i)=>({x:95+rng(170),y:95+i*48,phase:rng(7),r:19+difficulty*4})),
      air:revision>=5?[{x:180,y:160},{x:180,y:265}]:[],currents:revision>=5,dock:{x:180,y:365},count};
    if(surveying){
      state.surveying=true;state.scan=0;state.scanTarget=null;state.duration=12+difficulty*4;
      state.relic={x:180+(rng(1)>.5?90:-90),y:325};
      state.vents=range(Math.min(3,1+Math.floor(level/3))).map(i=>({x:i%2?285:75,y:106+i*76,phase:Math.floor(rng(150))}));
    }
    if(revision>=9){
      const left=rng(1)<.5;
      state.stream={x:left?40:320,top:120,bottom:342};
      state.rare={x:left?288:72,y:108};
      state.rareScan=0;state.rareTicks=26+difficulty*5;
    }
    return state;
  },
  tick(s,input){
    s.tick++;
    if(input){
      const x=(input-1)%64*360/63,y=Math.floor((input-1)/64)*420/63;
      const dx=x-s.x,dy=y-s.y,dist=Math.hypot(dx,dy);
      const speed=returnStream(s)&&dy>0?6.6:3.2;
      const step=Math.min(speed,dist*.2)/Math.max(dist,.001);
      s.x+=dx*step;s.y+=dy*step;
    }
    if(s.surveying){
      const target=s.pearls.find(p=>Math.hypot(p.x-s.x,p.y-s.y)<22);
      if(target!==s.scanTarget){s.scanTarget=target;s.scan=0;}
      if(target&&++s.scan>=s.duration){
        s.pearls.splice(s.pearls.indexOf(target),1);
        s.scanTarget=null;s.scan=0;s.found++;s.signal++;s.last=s.tick;
      }
      if(s.relic&&Math.hypot(s.relic.x-s.x,s.relic.y-s.y)<17){
        s.relic=null;s.recovered=true;s.signal++;s.last=s.tick;
      }
      const inVent=s.vents.some(v=>ventActive(v,s.tick)&&Math.hypot(v.x-s.x,v.y-s.y)<26);
      if(inVent)s.oxygen-=.23+s.difficulty*.07;
    }else{
      const before=s.pearls.length;
      s.pearls=s.pearls.filter(p=>Math.hypot(p.x-s.x,p.y-s.y)>17);
      if(before!==s.pearls.length){s.found++;s.signal++;s.last=s.tick;}
    }
    if(s.rare){
      const diving=Math.hypot(s.rare.x-s.x,s.rare.y-s.y)<18;
      s.rareScan=diving?s.rareScan+1:0;
      if(diving)s.oxygen-=.48;
      if(s.rareScan>=s.rareTicks){s.rare=null;s.rareRecovered=true;s.signal++;s.last=s.tick;}
    }
    const inside=s.eddies.find(e=>Math.hypot(eddyX(e,s.tick)-s.x,e.y-s.y)<e.r);
    if(inside&&s.currents){
      const vx=s.x-eddyX(inside,s.tick),vy=s.y-inside.y;
      s.x=limit(s.x-vy*.024,12,348);s.y=limit(s.y+vx*.024,12,408);
    }
    const beforeAir=s.air.length;
    s.air=s.air.filter(p=>Math.hypot(p.x-s.x,p.y-s.y)>16);
    if(s.air.length<beforeAir){s.oxygen=Math.min(100,s.oxygen+22);s.signal++;s.last=s.tick;}
    s.oxygen=Math.max(0,s.oxygen-(inside?.26+s.difficulty*.075:.034));
    const won=!s.pearls.length&&Math.hypot(s.dock.x-s.x,s.dock.y-s.y)<22;
    if(won||s.oxygen<=0||s.tick===this.maxTicks)outcome(s,won,s.found*150+(won?450+Math.round(s.oxygen*5)+(s.recovered?275:0)+(s.rareRecovered?650:0):0),
      s.surveying?{level:s.level,scanned:s.found,relic:s.recovered?1:0,...(s.stream?{rare:s.rareRecovered?1:0}:{})}:{level:s.level});
  },
  view(s){return {canvas:true,w:360,h:420,state:s,status:s.pearls.length?(s.surveying?'Задержись у маяка для сканирования. Обходи гейзеры.':'Собери жемчужины и обходи воронки'):s.stream?'Возвращайся к бую. Голубое течение ускоряет подъём.':'Возвращайся к бую',
    metrics:[['Кислород',Math.ceil(s.oxygen)+'%'],[s.surveying?'Маяки':'Жемчужины',s.found+'/'+s.count],...(s.surveying?[['Реликвия',s.recovered?'В отсеке':'На дне']]:[])]};}
};
export const returnStream=(s)=>s.stream&&!s.pearls.length&&Math.abs(s.x-s.stream.x)<26&&s.y>=s.stream.top-10&&s.y<=s.stream.bottom;
export const ventActive=(vent,tick)=>(vent.phase+tick)%150>=105;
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
  create({seed,level,difficulty,revision}){
    const r=random(seed),palette=level<3?4:5;
    const colors=range(49).map(()=>Math.floor(r(palette)));
    return {level,difficulty,colors,owned:bloomSpread(colors,[0],colors[0]),palette,color:colors[0],turn:0,limit:17-difficulty,
      seeds:revision>=5?[11,27,42]:[],water:revision>=5?[24,level>=4?40:32]:level>=4?[24,31,16]:[24]};
  },
  act(s,a,color){
    if(a!=='grow'||!Number.isInteger(color)||color<0||color>=s.palette||color===s.color)return false;
    s.turn++;s.color=color;
    s.owned=bloomSpread(s.colors,s.owned,color);
    if(!s.water.every(i=>s.owned.includes(i))&&s.turn<s.limit&&s.owned.length<49)return true;
    const won=s.water.every(i=>s.owned.includes(i));
    outcome(s,won,s.owned.length*23+s.seeds.filter(i=>s.owned.includes(i)).length*145+(won?650+(s.limit-s.turn)*54:0),{level:s.level});
    return true;
  },
  view(s){return {canvas:true,w:360,h:420,state:s,status:'Соедини сад со всеми источниками воды',
    metrics:[['Ходы',s.turn+'/'+s.limit],['Источники',s.water.filter(i=>s.owned.includes(i)).length+'/'+s.water.length],['Площадь',s.owned.length+'/49'],...(s.seeds.length?[['Семена',s.seeds.filter(i=>s.owned.includes(i)).length+'/3']]:[])]};}
};
