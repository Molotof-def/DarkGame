import { limit, outcome, random } from './tools.mjs';

const W=520,H=340;
const axis=(mask,a,b)=>Boolean(mask&a)-Boolean(mask&b);
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const scene=(state,status,metrics)=>({canvas:true,w:W,h:H,state,status,metrics});

export const solar_sail = {
  realtime:true, maxTicks:1800, allowedMask:31,
  actions:{left:'Тяга влево',right:'Тяга вправо',up:'Тяга вверх',down:'Тяга вниз',fire:'Тормоз'},
  create({seed,level,difficulty}){
    const rnd=random(seed);
    const star={x:248+rnd(26),y:162+rnd(20),r:29+level*2};
    const beacons=Array.from({length:3+Math.floor(level/3)},(_,i)=>{
      const angle=.8+i*1.35+rnd(.4);
      return {x:star.x+Math.cos(angle)*122,y:star.y+Math.sin(angle)*112};
    });
    return {star,beacons,initial:beacons.length,dock:{x:462,y:100+level*17},x:50,y:H/2,vx:0,vy:0,tick:0,health:4,signal:0,difficulty,level};
  },
  tick(s,mask){
    s.tick++;
    const dx=s.star.x-s.x,dy=s.star.y-s.y,d=Math.max(26,Math.hypot(dx,dy));
    const force=(23+s.level*4)*s.difficulty/(d*d);
    const drag=(mask&16)?.78:.983;
    s.vx=limit((s.vx+axis(mask,2,1)*.19+dx*force/d)*drag,-4.8,4.8);
    s.vy=limit((s.vy+axis(mask,8,4)*.19+dy*force/d)*drag,-4.8,4.8);
    s.x=limit(s.x+s.vx,12,W-12);s.y=limit(s.y+s.vy,12,H-12);
    if(d<s.star.r+8){
      s.health--;s.signal++;s.x=s.star.x-dx/d*(s.star.r+15);s.y=s.star.y-dy/d*(s.star.r+15);
      s.vx=-dx/d*3;s.vy=-dy/d*3;
    }
    const next=s.beacons.filter(b=>distance(s,b)>17);
    if(next.length!==s.beacons.length){s.beacons=next;s.signal++;}
    const won=!s.beacons.length&&distance(s,s.dock)<19&&Math.hypot(s.vx,s.vy)<1.1;
    if(won||s.health<=0||s.tick===this.maxTicks)outcome(s,won,(s.initial-s.beacons.length)*140+(won?550+(1800-s.tick)/3:0),{level:s.level});
  },
  view(s){return scene(s,s.beacons.length?'Собери жёлтые маяки':'Сбавь скорость у станции',[
    ['Маяки',s.initial-s.beacons.length+'/'+s.initial],['Корпус',s.health],['Скорость',Math.hypot(s.vx,s.vy).toFixed(1)],['Время',Math.ceil((1800-s.tick)/30)+' с']]);}
};

export const phase_courier = {
  realtime:true,maxTicks:1600,allowedMask:23,
  actions:{left:'Влево',right:'Вправо',up:'Рывок',fire:'Сменить фазу'},
  create({seed,level,difficulty}){
    const rnd=random(seed),count=13+level;
    const gates=Array.from({length:count},(_,i)=>({z:140+i*(98-difficulty*9),blocked:Math.floor(rnd(3)),phase:Math.floor(rnd(2)),cargo:Math.floor(rnd(3))}));
    return {level,difficulty,gates,finish:gates.at(-1).z+75,lane:1,x:1,phase:0,z:0,tick:0,mask:0,index:0,cargo:0,health:5,signal:0,boost:100};
  },
  tick(s,mask){
    s.tick++;
    const edge=mask&~s.mask;s.mask=mask;
    s.lane=limit(s.lane+axis(edge,2,1),0,2);
    if(edge&16)s.phase=1-s.phase;
    s.x+=(s.lane-s.x)*.22;
    const boost=Boolean((mask&4)&&s.boost>1);
    s.boost=limit(s.boost+(boost?-1:.32),0,100);
    s.z+=boost?3.8:1.55+s.difficulty*.14;
    const gate=s.gates[s.index];
    if(gate&&gate.z<=s.z){
      s.index++;s.signal++;
      if(Math.round(s.x)===gate.blocked&&s.phase!==gate.phase)s.health--;
      else if(Math.round(s.x)===gate.cargo)s.cargo++;
    }
    const quota=3+s.difficulty;
    const won=s.z>=s.finish&&s.health>0&&s.cargo>=quota;
    if(s.z>=s.finish||s.health<=0||s.tick>=this.maxTicks)outcome(s,won,s.cargo*115+s.index*20+(won?500:0),{level:s.level,cargo:s.cargo});
  },
  view(s){return scene(s,'Проходи ворота того же цвета или уходи на соседнюю полосу',[
    ['Груз',s.cargo+'/'+(3+s.difficulty)],['Корпус',s.health],['Фаза',s.phase?'Золотая':'Фиолетовая'],['Рывок',Math.floor(s.boost)+'%']]);}
};
