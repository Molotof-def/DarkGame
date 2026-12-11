import {limit,outcome,random,range} from './tools.mjs';

export const cometGateX=(gate,tick)=>gate.x+Math.sin(gate.phase+tick*.037)*gate.swing;
export const cometGateY=(gate,tick,speed)=>gate.y+tick*speed;
const LINE=491;

export const comet_relay={
  gesture:'sort',actions:{},realtime:true,maxTicks:1900,allowedMask:4096,
  create({seed,level,difficulty,survivalWave=0,revision}){
    const roll=random(seed),count=8+Math.floor(level/2);
    let anchor=180;
    const gates=range(count).map(i=>{
      anchor=limit(anchor+roll(168)-84,70,290);
      return {x:anchor,y:66-i*(118-level*2),phase:roll(6.28),swing:i<2?0:Math.min(revision>=6?41:33,8+level*2+(revision>=6?4:0)),
        radius:Math.max(28,57-difficulty*5-Math.floor(survivalWave/2)),done:false};
    });
    return {level,difficulty,revision,tick:0,speed:2.55+difficulty*.25+Math.min(survivalWave*.095,.85),gates,x:180,y:346,vx:0,vy:0,
      ...(revision>=8?{charge:0,shield:false,precise:0}:{}),
      health:6-difficulty,passed:0,misses:0,count,chain:0,points:0,signal:0,last:0,flash:null};
  },
  tick(s,input){
    s.tick++;
    if(input){
      const x=(input-1)%64*360/63,y=Math.max(108,Math.floor((input-1)/64)*420/63);
      s.vx=limit(s.vx*.65+(x-s.x)*.18,-10,10);
      s.vy=limit(s.vy*.65+(y-s.y)*.18,-8,8);
    }else {s.vx*=.55;s.vy*=.55;}
    s.x=limit(s.x+s.vx,16,344);s.y=limit(s.y+s.vy,108,390);
    for(const gate of s.gates){
      if(gate.done)continue;
      const x=cometGateX(gate,s.tick),y=cometGateY(gate,s.tick,s.speed);
      if(Math.abs(y-s.y)<14&&Math.abs(x-s.x)<gate.radius){
        const perfect=Math.abs(x-s.x)<gate.radius*.38;
        s.passed++;s.chain++;s.points+=100+Math.min(10,s.chain)*18+(perfect?85:0);
        gate.done=true;s.signal++;s.last=s.tick;s.flash=perfect?'center':'pass';
        if(s.revision>=8&&perfect){
          s.precise++;
          if(!s.shield&&++s.charge===3){s.shield=true;s.charge=0;s.flash='charged';}
        }
      }else if(y>(s.revision>=6?438:LINE)){
        gate.done=true;s.chain=0;s.misses++;s.signal++;s.last=s.tick;
        if(s.shield){s.shield=false;s.flash='blocked';}
        else {s.health--;s.flash='miss';}
      }
    }
    const won=s.passed+s.misses===s.count&&s.health>0;
    if(won||s.health<=0||s.tick>=this.maxTicks)outcome(s,won,s.points+(won?350:0),{level:s.level,passed:s.passed,...(s.revision>=8?{precise:s.precise}:{})});
  },
  view(s){
    const status=s.tick-s.last<24&&s.flash?{center:'Идеальный проход',pass:'Ворота пройдены',miss:'Ворота пропущены',charged:'Щит заряжен',blocked:'Щит поглотил удар'}[s.flash]:'Веди корабль через движущиеся кольца';
    return {canvas:true,w:360,h:420,state:s,status,metrics:[['Корпус',s.health],['Кольца',s.passed+'/'+s.count],['Серия',s.chain],
      ...(s.revision>=8?[['Щит',s.shield?'Готов':s.charge+'/3']]:[['Очки волны',s.points]])]};
  }
};
