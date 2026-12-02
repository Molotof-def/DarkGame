import { roadAt } from './arcades.mjs';

export function canvasDraw(ctx, id, v, color) {
  const {w,h,state:s}=v;
  ctx.clearRect(0,0,w,h);
  const rect=(x,y,width,height,fill)=>{ctx.fillStyle=fill;ctx.fillRect(x,y,width,height);};
  const line=(x,y,a,b,stroke,width=1)=>{ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(a,b);ctx.stroke();};
  const dot=(x,y,r,fill)=>{ctx.fillStyle=fill;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();};
  const ship=(x,y,fill)=>{
    ctx.fillStyle=fill;ctx.beginPath();
    ctx.moveTo(x,y-12);ctx.lineTo(x+10,y+9);ctx.lineTo(x,y+5);ctx.lineTo(x-10,y+9);ctx.closePath();ctx.fill();
    dot(x,y,2,'#0e1221');
  };
  if(id==='void_survivor'){
    rect(0,0,w,h,'#101020');
    for(let i=0;i<78;i++)dot((i*71)%w,(i*101)%h,i%7?1:1.6,i%5?'#37334c':'#756c95');
    for(const rock of s.rocks){
      dot(rock.x,rock.y,rock.r,'#302b48');
      line(rock.x-rock.r*.6,rock.y-2,rock.x+rock.r*.36,rock.y-rock.r*.6,'#685a80',1.8);
    }
    for(const g of s.gems){ctx.save();ctx.translate(g.x,g.y);ctx.rotate(.78);rect(-3,-3,6,6,'#82fae1');ctx.restore();}
    for(const f of s.foes){
      const size=f.type===3?17:8;
      dot(f.x,f.y,size,['#ba5367','#f59c91','#8356c7','#ff69bb'][f.type]);
      dot(f.x-1,f.y+1,size*.64,'#201628');line(f.x-5,f.y,f.x+5,f.y,'#ffb3cf',2);
    }
    for(const b of s.bullets)line(b.x,b.y,b.x-b.vx/2,b.y-b.vy/2,'#eddbff',2);
    ship(s.x,s.y,s.protection%6>=3?'#7868a1':color);
  } else if(id==='neon_drift'){
    rect(0,0,w,h,s.track.sky);
    for(let i=0;i<16;i++){
      const tall=26+(i*29)%80,x=i*36;
      rect(x,100-tall,28,tall,'#090d18');
      for(let j=0;j<tall-8;j+=13)rect(x+5,95-tall+j,3,6,i%3?'#625387':'#dd8caa');
    }
    for(let y=98;y<h;y+=2){
      const p=(y-98)/(h-98), scale=.1+p*.96;
      const z=s.z+(1-p)*340;
      const c=w/2+((roadAt(s,z)-s.x)*scale), width=130*scale;
      rect(0,y,w,2,'#211622');
      rect(c-width,y,width*2,2,'#28273e');
      rect(c-width,y,3,2,'#f28fc3');rect(c+width,y,3,2,'#8dcdf5');
      if(Math.floor(z/16)%2===0)rect(c-1,y,2,2,'#c9bddc');
    }
    if(s.ghost){const x=w/2+(s.ghost.x-s.x)*.85;ctx.globalAlpha=.44;rect(x-9,270,18,24,'#7be0ff');ctx.globalAlpha=1;}
    rect(w/2-13,h-48,26,34,color);rect(w/2-8,h-43,16,10,'#19152c');
    rect(w/2-13,h-19,7,3,'#ff506f');rect(w/2+6,h-19,7,3,'#ff506f');
  } else if(id==='abyss_explorer'){
    const bg=ctx.createLinearGradient(0,0,0,h);bg.addColorStop(0,'#183b4f');bg.addColorStop(1,'#080e20');
    rect(0,0,w,h,bg);
    for(let i=0;i<44;i++)dot((i*61)%w,(i*71+s.tick*.32)%h,1.1,'#487487');
    rect(s.dock.x-22,s.dock.y-12,44,12,'#638991');
    for(const r of s.relics){const visible=s.scan||Math.hypot(s.x-r.x,s.y-r.y)<68;if(visible){dot(r.x,r.y,6,'#ecdd9e');dot(r.x,r.y,2,'#51442f');}}
    for(const f of s.fish){ctx.fillStyle='#a877b3';ctx.beginPath();ctx.ellipse(f.x,f.y,13,6,0,0,Math.PI*2);ctx.fill();dot(f.x+7,f.y,1.8,'#fedbde');}
    if(s.scan){ctx.beginPath();ctx.arc(s.x,s.y,15+(105-s.scan)*3,0,Math.PI*2);ctx.strokeStyle='#6acec277';ctx.stroke();}
    rect(s.x-13,s.y-6,26,12,color);dot(s.x+6,s.y,5,'#207083');rect(s.x-17,s.y-2,4,4,'#e1dd9b');
  } else {
    rect(0,0,w,h,'#151326');
    const lane=w/4,hit=h-59;
    const c=['#80dfff','#bd9cff','#fa9aca','#ffd48c'];
    for(let i=0;i<4;i++){rect(i*lane+2,0,lane-4,h,i%2?'#222039':'#1c1c35');rect(i*lane+4,hit-9,lane-8,20,c[i]+'3d');}
    line(0,hit,w,hit,'#ebdfff',2);
    for(let i=s.index;i<s.notes.length;i++){
      const n=s.notes[i],y=hit-(n.t-s.tick)*4.3;
      if(y<-15)break;
      if(!n.hit)rect(n.lane*lane+12,y-5,lane-24,10,c[n.lane]);
    }
    if(s.tick-s.lastHit<7)line(0,hit+4,w,hit+4,'#fff4c9',3);
  }
}
