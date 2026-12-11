import {drawMagnet} from './magnet-draw.mjs';
import { paintStage, frameStage } from './stage-textures.mjs';
import {drawComet,drawExpansion} from './touch-art.mjs';
import {trajectory} from './touch-puzzles.mjs';
import {itemX,itemY} from './touch-arcades.mjs';
export const tones=['#fdaf86','#83eee0','#e2adff','#e1e98e','#90bcfd'];
export const patchCell=(s,x,y)=>x>=12&&x<348&&y>=42&&y<378?Math.floor((y-42)/336*s.rows)*s.cols+Math.floor((x-12)/336*s.cols):-1;
const pos=(i,cols,rows,top=42)=>[12+(i%cols+.5)*336/cols,top+(Math.floor(i/cols)+.5)*336/rows];

export function drawTouch(ctx,id,view,color,input={}){
  drawScene(ctx,id,view,color,input);
  frameStage(ctx,id,input);
  const s=view.state;
  if(input.pointer){
    const [x,y]=input.pointer;
    ctx.beginPath();ctx.arc(x,y,13,0,Math.PI*2);ctx.strokeStyle='#e7fff3ab';ctx.lineWidth=1.5;ctx.stroke();
  }
  if(input.reduced||!input.detail||!input.spark)return;
  const x=s.x??input.pointer?.[0]??180,y=s.y??input.pointer?.[1]??328;
  const progress=1-input.spark;
  ctx.save();ctx.globalAlpha=input.spark*(input.bursts==='bold'?.95:.65);ctx.fillStyle=input.effect||color;
  const count=input.bursts==='bold'?16:8;
  for(let i=0;i<count;i++){
    const angle=i*Math.PI*2/count, radius=18+progress*(22+i%3*8);
    ctx.fillRect(x+Math.cos(angle)*radius,y+Math.sin(angle)*radius,2+i%2,2+i%2);
  }
  ctx.restore();
}

function drawScene(ctx,id,{state:s,w,h},color,input){
  const box=(x,y,w,h,fill)=>{ctx.fillStyle=fill;ctx.fillRect(x,y,w,h);};
  const ring=(x,y,r,fill,stroke)=>{ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);if(fill){ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=2;ctx.stroke();}};
  const line=(points,stroke,width=1)=>{if(!points.length)return;ctx.beginPath();ctx.moveTo(...points[0]);points.slice(1).forEach(p=>ctx.lineTo(...p));ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.lineCap='round';ctx.lineJoin='round';ctx.stroke();};
  const label=(title,x,y,fill='#dce7e4')=>{ctx.fillStyle=fill;ctx.font='700 12px system-ui';ctx.textAlign='center';ctx.fillText(title,x,y);};
  const shape=(points,fill)=>{ctx.beginPath();ctx.moveTo(...points[0]);points.slice(1).forEach(p=>ctx.lineTo(...p));ctx.fillStyle=fill;ctx.fill();};
  if(id==='magnet_rift'){drawMagnet(ctx,s,input);return;}
  if(id==='comet_relay'){drawComet(ctx,s,input);return;}
  if(id==='dive_veil'||id==='hex_bloom'){drawExpansion(ctx,id,s,input);return;}
  const floor=ctx.createLinearGradient(0,0,w,h);
  floor.addColorStop(0,'#1c3038');floor.addColorStop(1,'#0e161c');
  box(0,0,w,h,floor);paintStage(ctx,id,input);
  if(id==='canyon_rush'){
    const canyon=ctx.createLinearGradient(0,0,0,h);
    canyon.addColorStop(0,'#251824');canyon.addColorStop(1,'#50342a');
    box(0,0,w,h,canyon);paintStage(ctx,id,input);
    const y0=328,scale=1.2;
    for(let i=0;i<18;i++){
      const y=(i*35+s.tick*s.speed*.8)%490-45;
      const size=20+30*Math.abs(Math.sin(i*9));
      shape([[0,y-18],[size,y],[size*.7,y+24],[0,y+44]],i%2?'#8a5040':'#6d4236');
      shape([[w,y-18],[w-size,y],[w-size*.7,y+24],[w,y+44]],i%2?'#603b34':'#774b3d');
    }
    for(const gate of s.gates.slice(s.index,s.index+5)){
      const y=y0-(gate.at-s.tick*s.speed)*scale;
      if(y<-20)continue;
      box(0,y-6,gate.x-gate.width/2,13,'#b06a52');
      box(gate.x+gate.width/2,y-6,w-gate.x-gate.width/2,13,'#b06a52');
      line([[gate.x-gate.width/2,y],[gate.x+gate.width/2,y]],'#ffd078',2);
      ring(gate.x,y,6,'#ffd688');
      line([[gate.x-13,y-8],[gate.x,y-3],[gate.x+13,y-8]],'#ffe5a0',2);
    }
    if(input.raceGhost){
      const gx=input.raceGhost.x;
      ctx.save();ctx.globalAlpha=.55;
      if(Math.abs(gx-s.x)<12){ctx.strokeStyle='#a5e8ff';ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(gx,y0,21,0,Math.PI*2);ctx.stroke();}
      else shape([[gx,y0-16],[gx+15,y0+10],[gx,y0+6],[gx-15,y0+10]],'#a5e8ff');
      ctx.restore();
    }
    const hit=s.tick-Math.abs(s.last)<12&&s.last;
    if(hit&&!input.reduced)ring(s.x,y0,14+(s.tick-Math.abs(s.last))*2,null,s.last<0?'#ec977f':'#ffd98a');
    if(!input.reduced)for(let i=0;i<5;i++)line([[s.x-7+i*3,y0+10],[s.x-7+i*3,y0+17+(s.tick+i*7)%15]],(input.effect||'#f7a16b')+'90',2);
    shape([[s.x,y0-16],[s.x+15,y0+10],[s.x,y0+6],[s.x-15,y0+10]],input.skin||'#fff0d9');
    return;
  }
  if(id==='pulse_stage'){
    const hit=342;
    for(let i=0;i<4;i++){box(i*90+2,0,86,h,i%2?'#2a2039b8':'#211b33b8');box(i*90+6,hit-8,78,16,tones[i]+'44');box(i*90+6,hit+10,78,3,tones[i]+'8e');}
    for(let i=0;i<4;i++)label(['I','II','III','IV'][i],i*90+45,397,tones[i]);
    const barOffset=(s.tick%Math.max(1,s.beat))*4.3;
    for(let y=-20+barOffset;y<h;y+=s.beat*4.3)line([[0,y],[w,y]],'#d6caf02a');
    for(const n of s.notes){
      if(n.done)continue;
      const y=hit-(n.at-s.tick)*4.3,x=n.lane*90+16;
      if(n.len)box(x+18,y-n.len*4.3,22,n.len*4.3,tones[n.lane]+'72');
      if(!n.holding){box(x,y-6,58,12,tones[n.lane]);box(x+4,y-4,50,2,'#fff6ee95');}
    }
    line([[0,hit],[w,hit]],'#f7eafc',2);
    for(let i=0;i<4;i++)if(s.previous&(1<<i))ring(i*90+45,hit,12,null,tones[i]);
    return;
  }
  if(id==='orbit_flick'){
    for(let x=28;x<w;x+=24)for(let y=24;y<h;y+=24)ring(x,y,1,'#29414f');
    ctx.strokeStyle='#526e87';ctx.strokeRect(17,17,326,386);
    for(const [i,[x,y]] of s.rings.entries()){ring(x,y,s.radius,'#1b3852','#91c9ff');ring(x,y,6,'#d7eaff');for(let i=0;i<6;i++)ring(x+Math.cos(i*Math.PI/3)*(s.radius+4),y+Math.sin(i*Math.PI/3)*(s.radius+4),1.5,'#769cc1');if(s.ordered)label(String(i+1),x,y+4,'#17324b');}
    if(input.pull){
      const [dx,dy]=input.pull;
      const path=trajectory(s.origin,dx,dy,s.level>4?23:40);
      for(const [i,p] of path.entries())if(i%3===0)ring(...p,2,'#bcdcff');
      line([s.origin,[s.origin[0]-dx*5,s.origin[1]-dy*5]],'#7aa8ce',2);
    }else if(s.path.length)line(s.path,'#47667b');
    const ball=input.ball||s.origin;
    ring(ball[0]+4,ball[1]+5,12,'#071522');ring(...ball,11,input.skin||'#c8dff5','#7ac0ef');ring(ball[0]-3,ball[1]-3,4,'#f3fdff');
    return;
  }
  if(id==='patch_bay'){
    const cw=336/s.cols,ch=336/s.rows;
    for(let i=0;i<s.cols*s.rows;i++){
      const [x,y]=pos(i,s.cols,s.rows);
      box(x-cw/2+2,y-ch/2+2,cw-4,ch-4,s.walls.includes(i)?'#354248':'#172a32c7');
      if(s.walls.includes(i))line([[x-8,y+8],[x+8,y-8]],'#647279',2);
    }
    for(const [i,path] of s.paths.entries()){
      const points=path.map(cell=>pos(cell,s.cols,s.rows));
      line(points,'#091117',14);line(points,tones[i],9);line(points,'#ffffff70',2);
    }
    for(const [i,cell] of (s.relays||[]).entries()){const [x,y]=pos(cell,s.cols,s.rows);box(x-8,y-8,16,16,tones[i]);box(x-4,y-4,8,8,'#132e37');}
    for(const [i,endpoints] of s.endpoints.entries())for(const [j,cell] of endpoints.entries()){
      const [x,y]=pos(cell,s.cols,s.rows);
      ring(x,y,14,j?'#17232d':tones[i],tones[i]);if(j)ring(x,y,5,tones[i]);
    }
    return;
  }
  if(id==='crate_shift'){
    box(0,0,w,h,'#252620');paintStage(ctx,id,input);
    for(let i=0;i<49;i++){
      const [x,y]=pos(i,7,7);
      box(x-23,y-23,46,46,s.walls.includes(i)?'#44483b':(i%2?'#30362ab7':'#34392eb7'));
      if(s.goals.includes(i)){box(x-15,y-15,30,30,'#866934');ctx.strokeStyle='#f8cb83';ctx.strokeRect(x-14,y-14,28,28);}
      if(s.paired&&s.goals.includes(i))label(String(s.goals.indexOf(i)+1),x,y+4,'#fff0c8');
      if(s.boxes.includes(i)){box(x-18,y-14,38,35,'#161c16');box(x-18,y-18,36,36,(s.paired?s.goals[s.boxes.indexOf(i)]===i:s.goals.includes(i))?'#a6cb91':'#bc8555');line([[x-14,y-14],[x+14,y+14]],'#534430',2);line([[x+14,y-14],[x-14,y+14]],'#534430',2);if(s.paired){ring(x,y,10,'#483225');label(String(s.boxes.indexOf(i)+1),x,y+4,'#fff3dc');}}
    }
    const [x,y]=pos(s.player,7,7);
    box(x-15,y-13,5,28,'#171a18');box(x+10,y-13,5,28,'#171a18');box(x-13,y-12,26,24,input.skin||'#ffdb85');box(x-8,y-7,16,8,'#2b362e');return;
  }
  for(let i=0;i<4;i++){
    box(i*90+2,0,86,329,i%2?'#21312aa6':'#25372ea6');
    line([[i*90+7,0],[i*90+7,328]],'#62836d',1);
    for(let y=-12+(input.reduced?0:s.tick%19);y<322;y+=19)line([[i*90+11,y],[i*90+79,y]],'#809a8529');
  }
  for(let i=0;i<s.colors;i++){const x=i*w/s.colors,b=w/s.colors;box(x+4,344,b-8,66,tones[i]+'40');ring(x+b/2,375,12,tones[i]);if(s.drift)label(String(i+1),x+b/2,379,'#233a30');}
  for(const item of s.items){
    if(item.done)continue;
    const [x,y]=item===s.held&&s.pointer?s.pointer:[itemX(s,item),itemY(s,item)];
    if(y<8||y>410)continue;
    shape([[x-14,y],[x,y-17],[x+14,y],[x,y+17]],tones[item.color]);
    shape([[x-14,y],[x,y-17],[x,y+17]],'#fff9e854');line([[x,y-13],[x,y+11]],'#25362e',2);if(s.drift)label(String(item.color+1),x,y+4,'#263733');
  }
  if(s.tick<110)label('Ячейки сортировки',180,336);
}
