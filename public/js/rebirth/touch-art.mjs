import {eddyX,bloomColors} from './touch-expansion.mjs';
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
export function drawExpansion(c,id,s,{reduced,skin,effect}){
  c.fillStyle=id==='dive_veil'?'#10252d':'#24221e';c.fillRect(0,0,360,420);
  if(id==='hex_bloom'){
    const owned=new Set(s.owned);
    for(const [i,tone] of s.colors.entries()){
      const [x,y]=bloomPos(i),active=owned.has(i),water=s.water.includes(i);
      const points=Array.from({length:6},(_,n)=>[x+22*Math.cos(Math.PI/6+n*Math.PI/3),y+22*Math.sin(Math.PI/6+n*Math.PI/3)]);
      poly(c,points,active?bloomColors[s.color]:bloomColors[tone]+'90',active?'#fff1c7':undefined);
      if(water)circle(c,x,y,8,active?'#184359':'#66dbef','#c1eff1');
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
  c.fillStyle=sea;c.fillRect(0,0,360,420);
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
  for(const p of s.pearls){
    circle(c,p.x,p.y,11,'#4e8d8a','#c7fff0');circle(c,p.x,p.y,4,'#e1fff4');
  }
  circle(c,s.dock.x,s.dock.y,21,s.pearls.length?'#22434d':'#5f9e89','#8bdec4');
  circle(c,s.dock.x,s.dock.y,13,'#153e48');
  if(!reduced&&s.last&&s.tick-s.last<14)circle(c,s.x,s.y,15+(s.tick-s.last)*1.8,(effect||'#80e9c7')+'2a',effect||'#bdfce4');
  poly(c,[[s.x,s.y-17],[s.x+23,s.y+8],[s.x+9,s.y+6],[s.x,s.y+14],[s.x-9,s.y+6],[s.x-23,s.y+8]],skin||'#cef5e8','#5fbdbe');
  circle(c,s.x,s.y-2,5,'#306272');
}
