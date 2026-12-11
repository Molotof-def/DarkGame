import {paintStage} from './stage-textures.mjs';
import {cometGateX,cometGateY} from './comet-relay.mjs';
import {eddyX,bloomColors,bloomSpread,ventActive} from './touch-expansion.mjs';
export const bloomPos=i=>[22+i%7*46+(Math.floor(i/7)%2)*23,61+Math.floor(i/7)*43];

function poly(c,points,fill,stroke){
  c.beginPath();c.moveTo(...points[0]);points.slice(1).forEach(p=>c.lineTo(...p));c.closePath();
  c.fillStyle=fill;c.fill();
  if(stroke){c.strokeStyle=stroke;c.lineWidth=1.5;c.stroke();}
}
function circle(c,x,y,r,fill,stroke){
  c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=fill;c.fill();
  if(stroke){c.strokeStyle=stroke;c.lineWidth=2;c.stroke();}
}
export function bloomPick(s,x,y){
  if(y>=367)return Math.min(s.palette-1,Math.floor(x/360*s.palette));
  const index=s.colors.findIndex((_,i)=>Math.hypot(bloomPos(i)[0]-x,bloomPos(i)[1]-y)<21);
  return index<0?null:s.colors[index];
}
export function drawExpansion(c,id,s,input){
  const {reduced,skin,effect,bloomPreview}=input;
  c.fillStyle=id==='dive_veil'?'#10252d':'#24221e';c.fillRect(0,0,360,420);
  if(id==='hex_bloom'){
    paintStage(c,id,input);
    const owned=new Set(s.owned);
    const preview=new Set(bloomPreview==null?[]:bloomSpread(s.colors,s.owned,bloomPreview));
    for(const [i,tone] of s.colors.entries()){
      const [x,y]=bloomPos(i),active=owned.has(i),water=s.water.includes(i);
      const points=Array.from({length:6},(_,n)=>[x+22*Math.cos(Math.PI/6+n*Math.PI/3),y+22*Math.sin(Math.PI/6+n*Math.PI/3)]);
      poly(c,points,active?bloomColors[s.color]:bloomColors[tone]+'90',active?'#fff1c7':preview.has(i)?'#cff7ed':undefined);
      if(water)circle(c,x,y,8,active?'#184359':'#66dbef','#c1eff1');
      else if(s.seeds?.includes(i))circle(c,x,y,5,active?'#67441b':'#fce29b');
      else if(active)circle(c,x,y,3,'#49362c');
    }
    for(let i=0;i<s.palette;i++){
      const x=(i+.5)*360/s.palette;
      circle(c,x,389,19,bloomColors[i],i===s.color?'#ffeed2':undefined);
      if(i===s.color)circle(c,x,389,5,'#302b23');
    }
    return;
  }
  const sea=c.createLinearGradient(0,0,0,420);sea.addColorStop(0,'#274958');sea.addColorStop(1,'#0c1828');
  c.fillStyle=sea;c.fillRect(0,0,360,420);paintStage(c,id,input);
  if(s.stream&&!s.pearls.length){
    const {x,top,bottom}=s.stream;
    c.fillStyle='#73deff21';c.fillRect(x-19,top,38,bottom-top);
    c.strokeStyle='#87dbefb0';c.lineWidth=1.5;
    for(let i=0;i<6;i++){
      const y=top+((i*37+(reduced?0:s.tick*1.6))%(bottom-top-9));
      c.beginPath();c.moveTo(x-7,y);c.lineTo(x,y+6);c.lineTo(x+7,y);c.stroke();
    }
  }
  if(s.rare){
    const {x,y}=s.rare;
    circle(c,x,y,17,'#51396672','#daaafb');
    poly(c,[[x,y-10],[x+10,y],[x,y+10],[x-10,y]],'#a472c1','#f5dafa');
    if(s.rareScan){
      c.beginPath();c.arc(x,y,17,-Math.PI/2,-Math.PI/2+Math.PI*2*s.rareScan/s.rareTicks);
      c.lineWidth=3;c.strokeStyle='#f9d6ff';c.stroke();
    }
  }
  for(let i=0;i<30;i++){
    const y=(i*89+(reduced?0:s.tick*.6))%420;
    circle(c,(i*71)%360,y,1+i%3*.45,'#6bcfcb40');
  }
  for(const e of s.eddies){
    const x=eddyX(e,s.tick);
    circle(c,x,e.y,e.r,'#343c60','#8c9ecd');
    c.save();c.translate(x,e.y);c.rotate(reduced?e.phase:e.phase+s.tick*.05);
    for(let i=0;i<3;i++){c.rotate(Math.PI*2/3);c.beginPath();c.arc(0,0,e.r*.64,.2,1.3);c.strokeStyle='#c1bee6';c.stroke();}
    c.restore();
  }
  for(const v of s.vents||[]){
    const active=ventActive(v,s.tick),phase=(v.phase+s.tick)%150;
    circle(c,v.x,v.y,25,active?'#ce7b7264':'#70585445',active?'#faa08a':phase>=75?'#fadc99':'#976e63');
    if(active)for(let i=0;i<5;i++)circle(c,v.x+(i-2)*6,v.y-(reduced?12:(s.tick+i*7)%29),2+i%2,'#ffb69e');
    circle(c,v.x,v.y,6,'#6b4c4b','#e2a38e');
  }
  for(const p of s.air||[]){circle(c,p.x,p.y,11,'#194d64','#75dcf5');circle(c,p.x-2,p.y-2,4,'#a8f3fa');}
  if(s.relic){const {x,y}=s.relic;poly(c,[[x,y-12],[x+10,y],[x,y+12],[x-10,y]],'#905c41','#ffdc99');}
  for(const p of s.pearls){
    if(!s.surveying){circle(c,p.x,p.y,11,'#4e8d8a','#c7fff0');circle(c,p.x,p.y,4,'#e1fff4');continue;}
    circle(c,p.x,p.y,19,'#123b4e79','#6c95a6');
    poly(c,[[p.x-8,p.y-8],[p.x+8,p.y-8],[p.x+8,p.y+8],[p.x-8,p.y+8]],'#2f6471','#a8f4e3');
    if(p===s.scanTarget){
      c.beginPath();c.arc(p.x,p.y,19,-Math.PI/2,-Math.PI/2+Math.PI*2*s.scan/s.duration);
      c.lineWidth=4;c.strokeStyle='#c9ffea';c.stroke();
    }
  }
  circle(c,s.dock.x,s.dock.y,21,s.pearls.length?'#22434d':'#5f9e89','#8bdec4');
  circle(c,s.dock.x,s.dock.y,13,'#153e48');
  if(!reduced&&s.last&&s.tick-s.last<14)circle(c,s.x,s.y,15+(s.tick-s.last)*1.8,(effect||'#80e9c7')+'2a',effect||'#bdfce4');
  poly(c,[[s.x,s.y-17],[s.x+23,s.y+8],[s.x+9,s.y+6],[s.x,s.y+14],[s.x-9,s.y+6],[s.x-23,s.y+8]],skin||'#cef5e8','#5fbdbe');
  circle(c,s.x,s.y-2,5,'#306272');
  if(s.surveying&&s.oxygen<27){
    c.strokeStyle='#ffae98';c.lineWidth=2;c.strokeRect(7,7,346,406);
    c.font='700 12px system-ui';c.fillStyle='#ffcfbd';c.textAlign='center';c.fillText('МАЛО КИСЛОРОДА',180,32);
  }
}

export function drawComet(c,s,input){
  const {skin,effect,reduced}=input;
  const sky=c.createLinearGradient(0,0,320,420);
  sky.addColorStop(0,'#2a2a3d');sky.addColorStop(1,'#0c1825');
  c.fillStyle=sky;c.fillRect(0,0,360,420);paintStage(c,'comet_relay',input);
  for(let i=0;i<36;i++){
    const y=(i*89+(reduced?0:s.tick*s.speed*(.4+i%3*.25)))%420;
    circle(c,i*67%360,y,i%3+0.8,'#a1d1e852');
  }
  for(const gate of s.gates){
    const y=cometGateY(gate,s.tick,s.speed);
    if(gate.done||y<-35||y>448)continue;
    const x=cometGateX(gate,s.tick);
    c.beginPath();c.ellipse(x,y,gate.radius,16,0,0,Math.PI*2);c.strokeStyle='#7ed6dd';c.lineWidth=7;c.stroke();
    c.beginPath();c.ellipse(x,y,gate.radius-3,13,0,0,Math.PI*2);c.strokeStyle='#dcfbf7';c.lineWidth=1.5;c.stroke();
    circle(c,x,y,4,'#ffe7a7');
  }
  if(!reduced){
    poly(c,[[s.x-6,s.y+8],[s.x+6,s.y+8],[s.x-4,s.y+34]],effect||'#77c5e1');
    if(s.last&&s.tick-s.last<12){
      const tint=s.flash==='miss'?'#ff8b79':s.flash==='charged'||s.flash==='blocked'?'#ffe9a8':'#dcffe9';
      circle(c,s.x,s.y,15+(s.tick-s.last)*2,tint+'25',tint);
    }
  }
  if(s.shield)circle(c,s.x,s.y,23,'#94dae927','#f9e3a9');
  poly(c,[[s.x+s.vx*.6,s.y-17],[s.x+15,s.y+12],[s.x,s.y+7],[s.x-15,s.y+12]],skin||'#e4eee9','#99cfe6');
  poly(c,[[s.x,s.y-10],[s.x+4,s.y+4],[s.x-4,s.y+4]],'#3b627b');
}
