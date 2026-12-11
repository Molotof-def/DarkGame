import { limit, outcome, random, range } from './tools.mjs';

export const POLARITY_BIT = 4096;
export const MAGNET_MAX_INPUT = 8192;
const WIDTH = 360;
const HEIGHT = 420;

export function packMagnet(x,y) {
  // 63 rows by 65 columns fit below the separate polarity bit.
  return 1+Math.round(limit(y,0,HEIGHT)/HEIGHT*62)*65+Math.round(limit(x,0,WIDTH)/WIDTH*64);
}

export const stormX=(storm,tick)=>storm.x+Math.sin(tick*.039+storm.phase)*23;
export const magnetTone = (polarity) => polarity===1?'#77e4f2':'#ffb186';

export const magnet_rift = {
  gesture:'magnet',actions:{},realtime:true,maxTicks:1600,allowedMask:MAGNET_MAX_INPUT-1,
  create({seed,level,difficulty,survivalWave=0,revision}){
    const roll=random(seed);
    const count=11+Math.min(5,Math.floor(level/2));
    const interval=Math.max(40,76-difficulty*6-Math.floor(survivalWave/2));
    const cargo=range(count).map((i)=>({
      at:18+i*interval,x:limit(75+(i%2)*210+roll(100)-50,36,324),y:-18,
      polarity:i%4<2?1:-1,phase:roll(6.28),heavy:i%4===3,speed:1.75+roll(.48)+difficulty*.15,done:false
    }));
    const storms=range(3+Math.min(3,Math.floor(level/2))).map((i)=>({
      at:125+i*interval*2,x:54+roll(252),y:-24,phase:roll(6.28),speed:2+difficulty*.32,done:false
    }));
    return {level,difficulty,...(revision>=9?{ballast:0,heavyCaught:0}:{}),tick:0,x:180,y:345,tx:180,ty:345,polarity:1,cooldown:0,combo:0,bestCombo:0,
      score:0,health:6-difficulty,shield:false,cargo,storms,signal:0,last:0,flash:null,caught:0,
      quota:Math.ceil(count*[0,.46,.59,.65][difficulty]),radius:79-difficulty*5,
      deadline:cargo.at(-1).at+300};
  },
  tick(s,input){
    s.tick++;
    if(s.cooldown)s.cooldown--;
    if((input&POLARITY_BIT)&&!s.cooldown){
      s.polarity=-s.polarity;s.cooldown=10;
    }
    const position=input&(POLARITY_BIT-1);
    if(position){
      s.tx=(position-1)%65*WIDTH/64;
      s.ty=Math.floor((position-1)/65)*HEIGHT/62;
    }
    const speed=s.ballast>0?5.25:7.3;
    if(s.ballast>0)s.ballast--;
    s.x=limit(s.x+limit((s.tx-s.x)*.22,-speed,speed),18,342);
    s.y=limit(s.y+limit((s.ty-s.y)*.22,-speed,speed),61,394);
    for(const part of s.cargo){
      if(part.done||s.tick<part.at)continue;
      part.x+=Math.cos(s.tick*.055+part.phase)*.66;
      part.y+=part.speed;
      const dx=s.x-part.x,dy=s.y-part.y,dist=Math.hypot(dx,dy);
      const matches=part.polarity===s.polarity;
      if(dist<s.radius&&dist>0){
        const pull=(1-dist/s.radius)*(matches?(part.heavy?4:5):-3);
        part.x+=dx/dist*pull;part.y+=dy/dist*pull;
      }
      if(matches&&dist<19){
        part.done=true;s.caught++;s.combo++;s.bestCombo=Math.max(s.bestCombo,s.combo);
        const weighted=part.heavy&&s.ballast!==undefined;
        s.score+=(part.heavy?(weighted?300:215):120)+Math.min(s.combo-1,12)*18;
        if(weighted){s.ballast=54;s.heavyCaught++;}
        if(s.combo%5===0)s.shield=true;
        s.signal++;s.last=s.tick;s.flash=s.shield&&s.combo%5===0?'shield':weighted?'heavy':'catch';
      }
      if(part.y>446||part.x<-28||part.x>388)part.done=true;
    }
    for(const storm of s.storms){
      if(storm.done||s.tick<storm.at)continue;
      storm.y+=storm.speed;
      if(Math.hypot(stormX(storm,s.tick)-s.x,storm.y-s.y)<25){
        storm.done=true;
        if(s.shield)s.shield=false;else s.health--;
        s.combo=0;s.signal++;s.last=s.tick;s.flash='hit';
      }
      if(storm.y>450)storm.done=true;
    }
    const won=s.health>0&&s.caught>=s.quota;
    if(s.health<=0||s.tick>=s.deadline||s.cargo.every(part=>part.done)){
      outcome(s,won,s.score+(won?320+s.health*65:0),{level:s.level,caught:s.caught,combo:s.bestCombo,...(s.heavyCaught===undefined?{}:{heavy:s.heavyCaught})});
    }
  },
  view(s){
    const status=s.tick-s.last<52&&s.flash?{shield:'Щит заряжен',hit:'Столкновение с разрядом',catch:'Груз захвачен',heavy:'Тяжёлый груз · временно ниже скорость'}[s.flash]
      :s.caught>=s.quota?'Квота собрана. Добирай груз до конца смены.':'Притягивай груз той же полярности. Обходи разряды.';
    return {canvas:true,w:WIDTH,h:HEIGHT,state:s,status,metrics:[
      ['Корпус',s.health+(s.shield?' + щит':'')],['Груз',s.caught+'/'+s.quota],['Комбо','×'+s.combo],...(s.ballast===undefined?[]:[['Ход',s.ballast?'Тяжёлый':'Свободный']])
    ]};
  }
};
