import {random,limit,outcome,range} from './tools.mjs';
const W=360,H=420;
const scene=(state,status,metrics)=>({canvas:true,w:W,h:H,state,status,metrics});
const result=(s,won,score)=>outcome(s,won,score,{level:s.level,turns:s.moves});

export function trajectory(origin,vx,vy,count=88){
  let [x,y]=origin;
  return range(count).map(()=>{
    x+=vx;y+=vy;
    if(x<18||x>342){vx*=-1;x=limit(x,18,342);}
    if(y<18||y>402){vy*=-1;y=limit(y,18,402);}
    return [x,y];
  });
}
export const orbit_flick={
  gesture:'launch',actions:{launch:'Бросок'},
  create({seed,level,difficulty,revision}){
    const r=random(seed),origin=[180,350];
    const vx=(r()<.5?-1:1)*(3+Math.floor(r(4))),vy=-10-Math.floor(r(5));
    const hints=trajectory(origin,vx,vy);
    const indices=level<3?[12,28,44]:[13,32,55,72];
    return {level,ordered:revision>=5,origin,vx,vy,rings:indices.map(i=>hints[i]),path:[],moves:0,limit:6-difficulty+Number(level<3),radius:21-difficulty*2};
  },
  act(s,a,input){
    if(a!=='launch'||!Number.isInteger(input)||input<0||input>=1089)return false;
    const dx=input%33-16,dy=Math.floor(input/33)-16;
    if(Math.hypot(dx,dy)<4)return false;
    s.moves++;s.path=trajectory(s.origin,dx,dy);
    const before=s.rings.length;
    if(s.ordered){
      for(const [x,y] of s.path){
        if(!s.rings.length)break;
        const [rx,ry]=s.rings[0];
        if(Math.hypot(rx-x,ry-y)<s.radius)s.rings.shift();
      }
    }else s.rings=s.rings.filter(([x,y])=>!s.path.some(([px,py])=>Math.hypot(px-x,py-y)<s.radius));
    const won=!s.rings.length;
    if(won||s.moves===s.limit)result(s,won,(won?950:160)+Math.max(0,s.limit-s.moves)*82+(s.ordered&&won&&s.moves===1?260:0));
    s.hit=before-s.rings.length;
    return true;
  },
  view(s){return scene(s,s.ordered?'Собирай кольца по порядку':s.moves?'Собери оставшиеся кольца':'Потяни шар назад и отпусти',[
    ['Броски',s.limit-s.moves],['Кольца',s.rings.length],['Последний бросок',s.hit??'—']]);}
};

export const patch_bay={
  gesture:'wire',actions:{wire:'Проложить кабель'},
  create({seed,level,difficulty,revision}){
    const r=random(seed),cols=level>4?7:6,rows=7,colorCount=level>3?5:4;
    const flipped=r()<.5;
    const col=i=>flipped?cols-1-i:i;
    const snake=range(rows).flatMap(y=>range(cols).map(x=>y*cols+col(y%2===0?x:cols-1-x)));
    const block=level<=2?cols+1:cols+2;
    let offset=0;
    const solution=range(colorCount).map(i=>{
      const length=Math.min(block+Math.floor(r(3))-1,snake.length-offset-(colorCount-i-1)*5);
      const path=snake.slice(offset,offset+length);
      offset+=length;
      return path;
    });
    const endpoints=solution.map(path=>[path[0],path.at(-1)]);
    const reserved=new Set(solution.flat());
    const walls=range(cols*rows).filter(i=>!reserved.has(i)&&r()<.16+difficulty*.1);
    return {level,cols,rows,solution,endpoints,walls,relays:revision>=5?solution.map(path=>path[Math.floor(path.length/2)]):null,paths:endpoints.map(()=>[]),active:null,moves:0,limit:140-difficulty*22};
  },
  act(s,a,i){
    if(a!=='wire'||!Number.isInteger(i)||i<0||i>=s.cols*s.rows||s.walls.includes(i))return false;
    const base=s.endpoints.findIndex(e=>e[0]===i);
    if(base>=0){
      if(s.active===base&&s.paths[base].length===1)return false;
      s.active=base;s.paths[base]=[i];
    } else {
      if(s.active===null)return false;
      const path=s.paths[s.active], prev=path.at(-1);
      const dist=Math.abs(prev%s.cols-i%s.cols)+Math.abs(Math.floor(prev/s.cols)-Math.floor(i/s.cols));
      if(dist!==1)return false;
      if(path.at(-2)===i)path.pop();
      else {
        if(s.paths.some(p=>p.includes(i))||s.endpoints.some((e,k)=>k!==s.active&&e.includes(i)))return false;
        if(s.relays&&i===s.endpoints[s.active][1]&&!path.includes(s.relays[s.active]))return false;
        path.push(i);
        if(i===s.endpoints[s.active][1])s.active=null;
      }
    }
    s.moves++;
    const count=s.paths.filter((p,k)=>p.at(-1)===s.endpoints[k][1]).length;
    if(count===s.endpoints.length||s.moves>=s.limit)result(s,count===s.endpoints.length,count*170+(count===s.endpoints.length?480:0));
    return true;
  },
  view(s){return scene(s,s.relays?'Проведи кабель через реле своего цвета':'Соедини пары одного цвета',[
    ['Готово',s.paths.filter((p,i)=>p.at(-1)===s.endpoints[i][1]).length+'/'+s.endpoints.length],['Касания',s.moves+'/'+s.limit]]);}
};

const SIZE=7;
const DX=[-1,1,0,0],DY=[0,0,-1,1];
const adjacent=(i,d)=>{const x=i%SIZE+DX[d],y=Math.floor(i/SIZE)+DY[d];return x<0||x>=SIZE||y<0||y>=SIZE?-1:y*SIZE+x;};
function reachable(player,walls,boxes){
  const found=new Map([[player,[]]]);
  for(const [p,path] of found)for(let d=0;d<4;d++){
    const next=adjacent(p,d);
    if(next>=0&&!walls.includes(next)&&!boxes.includes(next)&&!found.has(next))found.set(next,[...path,d]);
  }
  return found;
}
export const crate_shift={
  gesture:'swipe',actions:{move:'Шаг',undo:'Отменить ход'},
  create({seed,level,difficulty,revision}){
    const r=random(seed),goals=[17,31,...(level>3?[19]:[]),...(level>7?[33]:[])];
    const walls=range(49).filter(i=>i<7||i>=42||i%7===0||i%7===6||[24,...(level>6?[15]:[])].includes(i));
    let player=36, boxes=[...goals], solution=[];
    for(let n=0;n<3+level+difficulty;n++){
      const route=reachable(player,walls,boxes),candidates=[];
      for(const [i,box] of boxes.entries())for(let d=0;d<4;d++){
        const side=adjacent(box,d),after=side<0?-1:adjacent(side,d);
        if(!route.has(side)||after<0||walls.includes(after)||boxes.includes(after))continue;
        if(goals.includes(side))continue;
        candidates.push({i,d,side,after,path:route.get(side)});
      }
      if(!candidates.length)break;
      const pick=candidates[Math.floor(r(candidates.length))];
      boxes[pick.i]=pick.side;player=pick.after;
      solution=[pick.d^1,...pick.path.reverse().map(d=>d^1),...solution];
    }
    return {level,player,boxes,goals,walls,solution,paired:revision>=5,undo:[],moves:0,limit:Math.min(190,solution.length+50-difficulty*9)};
  },
  act(s,a,d){
    if(a==='undo'){
      if(!s.undo.length)return false;
      [s.player,s.boxes]=s.undo.pop();
    } else {
      if(a!=='move'||!Number.isInteger(d)||d<0||d>3)return false;
      const next=adjacent(s.player,d);
      if(next<0||s.walls.includes(next))return false;
      const box=s.boxes.indexOf(next),after=adjacent(next,d);
      if(box>=0&&(after<0||s.walls.includes(after)||s.boxes.includes(after)))return false;
      s.undo.push([s.player,[...s.boxes]]);
      if(box>=0)s.boxes[box]=after;
      s.player=next;
    }
    s.moves++;
    const count=loadedCrates(s);
    if(count===s.goals.length||s.moves>=s.limit)result(s,count===s.goals.length,count*185+(count===s.goals.length?540+(s.paired?Math.max(0,s.limit-s.moves)*12:0):0));
    return true;
  },
  view(s){return scene(s,s.paired?'Совмести метки контейнеров и платформ':'Сдвинь все ящики на светлые площадки',[
    ['Цель',loadedCrates(s)+'/'+s.goals.length],['Ходы',s.moves+'/'+s.limit]]);}
};

function loadedCrates(s){return s.boxes.filter((cell,index)=>s.paired?cell===s.goals[index]:s.goals.includes(cell)).length;}
