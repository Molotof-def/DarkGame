import {random,outcome} from './tools.mjs';

const N=8;
const dirs={left:[-1,0],right:[1,0],up:[0,-1],down:[0,1]};
export const folds=['west','east','north','south'];
export function foldIndex(index,side){
  let x=index%N,y=Math.floor(index/N);
  if(x===0||y===0||x===7||y===7)return index;
  if(side==='west'&&x<=3)x=4-x;
  if(side==='east'&&x>=4)x=10-x;
  if(side==='north'&&y<=3)y=4-y;
  if(side==='south'&&y>=4)y=10-y;
  return y*N+x;
}
export function folded(tiles,side){return tiles.map((_,i)=>tiles[foldIndex(i,side)]);}

export const foldline={
  actions:{...Object.fromEntries(Object.keys(dirs).map(key=>[key,{left:'Влево',right:'Вправо',up:'Вверх',down:'Вниз'}[key]]))},
  create({seed,level,difficulty,survivalWave=0}){
    const roll=random(seed);
    const tiles=Array(64).fill('bulkhead');
    const path=[[0,1],[1,1],[2,1],[2,2],[3,2],[4,2],[4,3],[4,4],[5,4],[6,4],[6,5],[6,6],[7,6]];
    const mirror=roll(1)>.5;
    const rotated=level>=5&&roll(1)>.47;
    const index=([x,y])=>{
      const row=mirror?7-y:y;
      return rotated?x*N+row:row*N+x;
    };
    for(const point of path)tiles[index(point)]='walkway';
    tiles[index([7,6])]='exit';
    tiles[index([3,2])]=level>1?'switch':'walkway';
    tiles[index([6,5])]=level>1?'gate':'walkway';
    tiles[index([5,3])]='cargo';tiles[index([6,3])]=level>=4?'rail':'walkway';
    const extra=[[1,4],[2,5],[3,5],[5,1],[3,4],[5,6]];
    for(const cell of extra)if(roll(1)>.51)tiles[index(cell)]='walkway';
    const moves=Math.min(7,1+Math.floor(level/2)+Math.floor(survivalWave/4));
    let mapped=tiles,plan=[];
    for(let i=0;i<moves;i++){
      const candidates=folds.filter(side=>side!==plan.at(-1));
      const side=candidates[Math.floor(roll(candidates.length))];
      mapped=folded(mapped,side);plan.push(side);
    }
    return {tiles:mapped,player:index([0,1]),moves:0,turns:0,ticks:0,limit:moves+4-difficulty,cargo:false,power:level===1,
      plan:plan.reverse(),level,route:path.map(index)};
  },
  act(s,action){
    if(action==='abort'){outcome(s,false,s.moves*5,{folds:s.turns,cargo:0});return true;}
    if(folds.includes(action)){
      if(s.turns>=s.limit)return false;
      s.tiles=folded(s.tiles,action);s.player=foldIndex(s.player,action);s.turns++;
    }else{
      const dir=dirs[action];
      if(!Object.hasOwn(dirs,action)||!dir)return false;
      const x=s.player%N+dir[0],y=Math.floor(s.player/N)+dir[1];
      if(x<0||y<0||x>=N||y>=N)return false;
      const next=y*N+x,tile=s.tiles[next];
      if(tile==='bulkhead'||tile==='gate'&&!s.power)return false;
      s.player=next;s.moves++;
      if(tile==='switch')s.power=true;
      if(tile==='cargo'){s.cargo=true;s.tiles[next]='walkway';}
    }
    if(++s.ticks%3===0&&!s.cargo){
      const moving=s.tiles.indexOf('cargo'),rail=s.tiles.indexOf('rail');
      if(rail>=0&&moving>=0&&s.player!==rail)[s.tiles[moving],s.tiles[rail]]=[s.tiles[rail],s.tiles[moving]];
    }
    const won=s.tiles[s.player]==='exit'&&s.power;
    if(won||s.moves>=90)outcome(s,won,won?Math.max(100,1900-s.turns*109-s.moves*15+(s.cargo?420:0)):s.moves*5,
      {folds:s.turns,cargo:s.cargo?1:0});
    return true;
  },
  view(s){return {w:N,h:N,foldline:true,state:s,cells:s.tiles.map((tile,i)=>[[i%N,Math.floor(i/N)],i===s.player?'courier':tile,
      i===s.player?'Курьер':({bulkhead:'Пустота',walkway:'Платформа',gate:'Заслонка',switch:'Питание',cargo:'Погрузчик с грузом',rail:'Рельс погрузчика',exit:'Шлюз'})[tile]]),
    status:s.power?'Дойди до шлюза. Груз даёт бонус.':'Соедини маршрут до питания, затем до шлюза.',
    metrics:[['Сгибы',s.turns+'/'+s.limit],['Шаги',s.moves],['Питание',s.power?'Есть':'Нет']]};}
};
