import { magnetTone,stormX } from './magnet-rift.mjs';
import { paintStage } from './stage-textures.mjs';

const TAU=Math.PI*2;
function polygon(c,points,fill,stroke,width=1){
  c.beginPath();c.moveTo(...points[0]);points.slice(1).forEach(p=>c.lineTo(...p));c.closePath();
  c.fillStyle=fill;c.fill();
  if(stroke){c.lineWidth=width;c.strokeStyle=stroke;c.stroke();}
}
function ring(c,x,y,r,stroke,width=1){
  c.beginPath();c.arc(x,y,r,0,TAU);c.strokeStyle=stroke;c.lineWidth=width;c.stroke();
}
function sign(c,x,y,polarity,tone){
  c.beginPath();c.moveTo(x-4,y);c.lineTo(x+4,y);
  if(polarity===1){c.moveTo(x,y-4);c.lineTo(x,y+4);}
  c.strokeStyle=tone;c.lineWidth=2;c.stroke();
}
export function drawMagnet(c,s,input){
  const tone=magnetTone(s.polarity);
  c.fillStyle='#111522';c.fillRect(0,0,360,420);
  paintStage(c,'magnet_rift',input);
  for(const x of [9,351]){
    c.fillStyle='#1b2837';c.fillRect(x-4,10,8,400);
    c.fillStyle='#7c8697';c.fillRect(x-1,10,2,400);
    for(let i=0;i<8;i++){
      const y=(i*57+(input.reduced?0:s.tick*.6))%440-10;
      c.fillStyle=i%2?'#b28162':'#6d8d9f';c.fillRect(x-3,y,6,12);
    }
  }
  for(const part of s.cargo){
    if(part.done||s.tick<part.at)continue;
    const {x,y,polarity,heavy}=part;
    const tint=magnetTone(polarity),r=heavy?12:9;
    if(polarity===s.polarity&&Math.hypot(x-s.x,y-s.y)<s.radius){
      c.beginPath();c.moveTo(s.x,s.y);c.quadraticCurveTo((s.x+x)/2+12,(s.y+y)/2,x,y);
      c.strokeStyle=tint+'af';c.lineWidth=1.2;c.stroke();
    }
    const shape=heavy?[[-r,-r/2],[0,-r],[r,-r/2],[r,r/2],[0,r],[-r,r/2]]
      :polarity===1?[[0,-r],[r,0],[0,r],[-r,0]]:[[-r,-r],[r,-r],[r,r],[-r,r]];
    polygon(c,shape.map(([dx,dy])=>[x+dx,y+dy]),'#19212f',tint,heavy?2.5:1.5);
    sign(c,x,y,polarity,tint);
  }
  for(const storm of s.storms){
    if(storm.done||s.tick<storm.at)continue;
    const x=stormX(storm,s.tick),y=storm.y;
    ring(c,x,y,20,'#ff838a86',1.5);
    polygon(c,[[x,y-16],[x+10,y-4],[x+3,y-4],[x+6,y+14],[x-11,y+1],[x-3,y+1]],'#ff838a','#ffe1d8');
  }
  c.save();
  c.setLineDash([5,6]);ring(c,s.x,s.y,s.radius,tone+'85');c.restore();
  if(s.ballast){
    polygon(c,[[s.x-13,s.y+8],[s.x+13,s.y+8],[s.x+17,s.y+20],[s.x-17,s.y+20]],'#805434','#ffd39c');
  }
  if(s.shield)ring(c,s.x,s.y,27,'#f7f1bc',2.2);
  if(s.last&&!input.reduced&&s.tick-s.last<17)ring(c,s.x,s.y,20+(s.tick-s.last)*1.7,(s.flash==='hit'?'#ff838a':input.effect||tone)+'9a');
  polygon(c,[[s.x-16,s.y+8],[s.x-10,s.y-13],[s.x+10,s.y-13],[s.x+16,s.y+8],[s.x+8,s.y+15],[s.x-8,s.y+15]],input.skin||'#a7afba','#0e1018',2);
  polygon(c,[[s.x-21,s.y-5],[s.x-12,s.y-9],[s.x-12,s.y+9],[s.x-21,s.y+6]],tone,'#091520');
  polygon(c,[[s.x+21,s.y-5],[s.x+12,s.y-9],[s.x+12,s.y+9],[s.x+21,s.y+6]],tone,'#091520');
  ring(c,s.x,s.y,9,'#171c27',4);
  sign(c,s.x,s.y,s.polarity,'#141a26');
}
