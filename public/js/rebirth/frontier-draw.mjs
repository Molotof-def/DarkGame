export function drawFlight(ctx,id,{w,h,state:s}){
  const solar=id==='solar_sail';
  function rect(x,y,width,height,color){ctx.fillStyle=color;ctx.fillRect(x,y,width,height);}
  function disk(x,y,r,color){ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();}
  function line(points,color,weight=1){
    ctx.strokeStyle=color;ctx.lineWidth=weight;ctx.beginPath();ctx.moveTo(...points[0]);points.slice(1).forEach(p=>ctx.lineTo(...p));ctx.stroke();
  }
  function hull(points,color){
    ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(...points[0]);points.slice(1).forEach(p=>ctx.lineTo(...p));ctx.fill();
  }
  if(solar){
    rect(0,0,w,h,'#15141c');
    for(let i=0;i<82;i++)disk(i*119%w,i*97%h,i%9===0?1.5:.65,i%4===0?'#ab91ab':'#4c465a');
    for(const radius of [58,82,111,146]){
      ctx.strokeStyle='#5e4652';ctx.lineWidth=1;ctx.beginPath();ctx.arc(s.star.x,s.star.y,radius,0,Math.PI*2);ctx.stroke();
    }
    const hot=ctx.createRadialGradient(s.star.x-9,s.star.y-12,1,s.star.x,s.star.y,s.star.r);
    hot.addColorStop(0,'#fde8b1');hot.addColorStop(.7,'#eb8b65');hot.addColorStop(1,'#a13e37');
    disk(s.star.x,s.star.y,s.star.r,hot);
    for(const b of s.beacons){
      const size=6+Math.sin(s.tick/9+b.x)*1.5;
      line([[b.x-size,b.y],[b.x,b.y-size],[b.x+size,b.y],[b.x,b.y+size],[b.x-size,b.y]],'#ffd490',2);
    }
    const {x,y}=s.dock;
    ctx.strokeStyle=s.beacons.length?'#868b89':'#8de6bd';ctx.lineWidth=3;ctx.strokeRect(x-13,y-13,26,26);
    rect(x-21,y-2,9,4,'#a1aaa5');rect(x+13,y-2,9,4,'#a1aaa5');
    ctx.save();ctx.translate(s.x,s.y);ctx.rotate(Math.atan2(s.vy,s.vx));
    hull([[13,0],[-10,-13],[-5,0],[-10,13]],'#f7e5cd');
    line([[9,0],[-9,0]],'#a76155',3);
    if(Math.hypot(s.vx,s.vy)>.6)line([[-10,0],[-14-Math.hypot(s.vx,s.vy)*4,0]],'#fd995e',2);
    ctx.restore();return;
  }
  rect(0,0,w,h,'#19152b');
  const phase=['#d0a8ff','#ffd882'];
  const position=(lane,p)=>w/2+(lane-1)*(30+p*107);
  const height=p=>55+p*(h-55);
  for(const boundary of [-.5,.5,1.5,2.5])line([[position(boundary,0),55],[position(boundary,1),h]],'#605579',2);
  for(let i=0;i<21;i++){
    const p=(i*22-s.z%22)/440;if(p>0&&p<1)line([[position(-.5,p),height(p)],[position(2.5,p),height(p)]],'#342d46');
  }
  for(const gate of s.gates.slice(s.index,s.index+6).reverse()){
    const depth=gate.z-s.z;
    if(depth>410)continue;
    const p=(1-depth/440)*.78, y=height(p);
    const x=position(gate.blocked,p),wide=14+p*39,tall=10+p*38;
    rect(x-wide,y-tall,wide*2,tall,phase[gate.phase]+'36');
    line([[x-wide,y],[x-wide,y-tall],[x+wide,y-tall],[x+wide,y]],phase[gate.phase],2+p*2);
    const loot=position(gate.cargo,p);
    hull([[loot-6,y+3],[loot,y-5],[loot+6,y+3],[loot,y+10]],'#b2f3d9');
  }
  const x=position(s.x,.78),y=height(.78);
  hull([[x,y-15],[x+18,y+12],[x,y+8],[x-18,y+12]],phase[s.phase]);
  rect(x-5,y+10,10,9,'#f4faf4');
}
