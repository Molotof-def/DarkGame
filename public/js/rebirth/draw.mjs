import { roadAt } from './arcades.mjs';

export function canvasDraw(ctx, id, v, color) {
  const {w,h,state:s}=v;
  ctx.clearRect(0,0,w,h);
  const rect=(x,y,width,height,fill)=>{ctx.fillStyle=fill;ctx.fillRect(x,y,width,height);};
  const line=(x,y,a,b,stroke,width=1)=>{ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(a,b);ctx.stroke();};
  const dot=(x,y,r,fill)=>{ctx.fillStyle=fill;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();};
  const hull=(pts,fill)=>{
    ctx.fillStyle=fill;ctx.beginPath();ctx.moveTo(...pts[0]);
    for(const point of pts.slice(1))ctx.lineTo(...point);
    ctx.closePath();ctx.fill();
  };
  const ship=(x,y,fill)=>{
    ctx.save();ctx.translate(x,y);
    hull([[-5,7],[0,17+(s.tick%4)],[5,7]],'#69f2ff');
    hull([[-2,-15],[-13,10],[-5,8],[0,4],[5,8],[13,10],[2,-15]],fill);
    hull([[0,-12],[4,3],[0,6],[-4,3]],'#355169');
    line(0,-9,0,1,'#e1fcff',1.8);
    ctx.restore();
  };
  if(id==='void_survivor'){
    rect(0,0,w,h,'#101020');
    for(let i=0;i<78;i++)dot((i*71)%w,(i*101)%h,i%7?1:1.6,i%5?'#37334c':'#756c95');
    const planet=ctx.createRadialGradient(65,36,3,82,57,51);
    planet.addColorStop(0,'#57456d');planet.addColorStop(.79,'#27243d');planet.addColorStop(1,'#151324');
    dot(82,57,51,planet);
    ctx.strokeStyle='#776183';ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(82,57,72,8,-.34,0,Math.PI*2);ctx.stroke();
    if(s.tick-s.pulseAt<12 && s.revision>=2){
      ctx.beginPath();ctx.arc(s.x,s.y,8+(s.tick-s.pulseAt)*8,0,Math.PI*2);ctx.strokeStyle='#aef6fe';ctx.stroke();
    }
    for(const rock of s.rocks){
      const {x,y,r}=rock;
      hull([[x-r,y],[x-r*.6,y-r*.8],[x+r*.5,y-r],[x+r,y-r*.2],[x+r*.7,y+r*.6],[x,y+r],[x-r*.9,y+r*.4]],'#433c56');
      line(rock.x-rock.r*.6,rock.y-2,rock.x+rock.r*.36,rock.y-rock.r*.6,'#685a80',1.8);
    }
    for(const g of s.gems){ctx.save();ctx.translate(g.x,g.y);ctx.rotate(.78);rect(-3,-3,6,6,'#82fae1');ctx.restore();}
    for(const f of s.foes){
      const size=f.type===3?17:8;
      hull([[f.x-size*1.5,f.y-size],[f.x,f.y-size*.5],[f.x+size*1.5,f.y-size],[f.x+size*.7,f.y+size],[f.x,f.y+size*.4],[f.x-size*.7,f.y+size]],'#96516d');
      dot(f.x,f.y,size,['#ba5367','#f59c91','#8356c7','#ff69bb'][f.type]);
      dot(f.x-1,f.y+1,size*.64,'#201628');line(f.x-5,f.y,f.x+5,f.y,'#ffb3cf',2);
    }
    for(const b of s.bullets)line(b.x,b.y,b.x-b.vx/2,b.y-b.vy/2,'#eddbff',2);
    ship(s.x,s.y,s.protection%6>=3?'#7868a1':color);
  } else if(id==='neon_drift'){
    rect(0,0,w,h,s.track.sky);
    dot(374,48,29,'#c389a7');
    for(let j=0;j<4;j++)rect(340,51+j*5,68,1+j*.35,s.track.sky);
    for(let i=0;i<16;i++){
      const tall=26+(i*29)%80,x=i*36;
      rect(x,100-tall,28,tall,'#090d18');
      for(let j=0;j<tall-8;j+=13)rect(x+5,95-tall+j,3,6,i%3?'#625387':'#dd8caa');
    }
    for(let y=98;y<h;y+=2){
      const p=(y-98)/(h-98), scale=.1+p*.96;
      const z=s.z+(1-p)*340;
      const c=w/2+((roadAt(s,z)-s.x)*scale), width=(82-s.difficulty*5)*scale;
      rect(0,y,w,2,'#211622');
      rect(c-width,y,width*2,2,'#28273e');
      rect(c-width,y,3,2,'#f28fc3');rect(c+width,y,3,2,'#8dcdf5');
      if(Math.floor(z/16)%2===0)rect(c-1,y,2,2,'#c9bddc');
    }
    for(let mark=0;mark<9;mark++){
      const dz=(mark*40+360-s.z%40)%360;
      const p=1-dz/340;if(p<=0)continue;
      const scale=.1+p*.96,y=98+p*(h-98);
      for(const side of [-1,1]){
        const x=w/2+(roadAt(s,s.z+dz)-s.x+side*(92-s.difficulty*5))*scale;
        line(x,y,x,y-22*scale,'#71758f',2*scale);dot(x,y-22*scale,2*scale,side<0?'#ffa0bc':'#9ae4ff');
      }
    }
    if(s.ghost){
      const dz=s.ghost.z-s.z;
      if(dz>=-12&&dz<340){
        const scale=1-Math.max(0,dz)/340, x=w/2+(s.ghost.x-s.x)*scale, y=98+(h-127)*scale;
        ctx.globalAlpha=.5;rect(x-12*scale,y,24*scale,12*scale,'#7be0ff');ctx.globalAlpha=1;
      }
    }
    ctx.save();ctx.translate(w/2,h-32);ctx.rotate(s.side*.025);
    if(s.combo>1){line(-12,10,-16-s.side*2,36,'#a9a0be',3);line(12,10,8-s.side*2,36,'#a9a0be',3);}
    hull([[-26,9],[-21,-4],[-14,-17],[12,-17],[21,-4],[26,9],[22,15],[-22,15]],color);
    hull([[-15,-5],[-10,-14],[9,-14],[15,-5]],'#223449');
    rect(-24,5,48,6,'#442d46');rect(-22,6,14,2,'#ffb1b6');rect(8,6,14,2,'#ffb1b6');
    rect(-19,13,38,3,'#151324');ctx.restore();
    rect(10,12,100,3,'#37354a');rect(10,12,Math.min(100,s.z/s.goal*100),3,color);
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
    rect(0,0,w,h,'#11101b');
    const lane=w/4,hit=h-59;
    const c=['#80dfff','#bd9cff','#fa9aca','#ffd48c'];
    for(let i=0;i<4;i++){
      const x=i*lane;
      rect(x+1,0,lane-2,h,i%2?'#201c2b':'#191724');
      rect(x+6,hit-9,lane-12,20,s.tick-(s.hitLanes?.[i]??-300)<8?c[i]:c[i]+'3d');
      ctx.font='bold 14px sans-serif';ctx.fillStyle=c[i];
      ctx.fillText(['D','F','J','K'][i],x+lane/2-5,hit+35);
    }
    const gridBeat=s.beat||20;
    for(let beat=Math.max(0,Math.floor((s.tick-72)/gridBeat));beat<Math.ceil((s.tick+70-72)/gridBeat);beat++){
      const y=hit-(72+beat*gridBeat-s.tick)*4.3;
      if(y>=0&&y<h)line(0,y,w,y,beat%4?'#312e43':'#514c66');
    }
    line(0,hit,w,hit,'#ebdfff',2);
    for(let i=s.index;i<s.notes.length;i++){
      const n=s.notes[i],y=hit-(n.t-s.tick)*4.3;
      if(y<-15)break;
      const x=n.lane*lane;
      if(!n.hit){
        hull([[x+14,y],[x+24,y-6],[x+lane-24,y-6],[x+lane-14,y],[x+lane-24,y+6],[x+24,y+6]],c[n.lane]);
        rect(x+30,y-1,lane-60,2,'#262135');
      }
    }
  }
}
