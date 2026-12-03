import { directions, inside, limit, move, outcome, random, range, same } from './tools.mjs';

const arrows={up:'Вверх',down:'Вниз',left:'Влево',right:'Вправо'};
const tile=(x,y,kind,label)=>[[x,y],kind,label];
function puzzleResult(s,won,score){
  outcome(s,won,score,{level:s.level,turns:s.turn});
}

function ray(s){
  const trace=[],seen=new Set();
  let x=0,y=s.entry,dx=1,dy=0;
  while(inside([x,y],s.w,s.h)){
    const state=[x,y,dx,dy].join(',');
    if(seen.has(state))break;
    seen.add(state);trace.push([x,y]);
    const mirror=s.mirrors[y*s.w+x];
    if(mirror!==undefined)[dx,dy]=mirror?[dy,dx]:[-dy,-dx];
    x+=dx;y+=dy;
  }
  return {trace,won:x===s.w&&y===s.exit&&s.nodes.every(n=>trace.some(p=>same(p,n)))};
}
export const prism_vault={
  actions:{rotate:'Повернуть'},
  create({seed,level,difficulty}){
    const rnd=random(seed),w=8,h=6,entry=1+Math.floor(rnd(2));
    const columns=level<4?[2,5]:level<9?[1,3,5]:[1,2,4,6],mirrors={},nodes=[];
    let y=entry;
    for(const x of columns){
      const rows=range(h).filter(row=>Math.abs(row-y)>=2);
      const next=rows[Math.floor(rnd(rows.length))];
      const down=next>y;
      mirrors[y*w+x]=down?1:0;mirrors[next*w+x]=down?1:0;
      nodes.push([x,Math.floor((y+next)/2)]);
      y=next;
    }
    const exit=y;
    const solution={...mirrors};
    const keys=Object.keys(mirrors);
    const scrambled=keys.filter(()=>rnd()<.7);
    for(const key of scrambled.length?scrambled:[keys[0]])mirrors[key]^=1;
    return {w,h,entry,exit,mirrors,nodes,solution,level,turn:0,limit:19-difficulty*2};
  },
  act(s,a,i){
    if(a!=='rotate'||!Number.isInteger(i)||!Object.hasOwn(s.mirrors,i))return false;
    s.mirrors[i]^=1;s.turn++;
    const won=ray(s).won;
    if(won||s.turn>=s.limit)puzzleResult(s,won,won?1050-s.turn*26:120);
    return true;
  },
  view(s){
    const {trace}=ray(s);
    return {w:s.w,h:s.h,targeted:['rotate'],targets:Object.keys(s.mirrors).map(Number),
      status:'Проведи луч через все ромбы к приёмнику',
      metrics:[['Повороты',s.turn+'/'+s.limit],['Точки',s.nodes.filter(n=>trace.some(p=>same(p,n))).length+'/'+s.nodes.length]],
      cells:[...trace.map(([x,y])=>tile(x,y,'beam')),tile(0,s.entry,'emitter','Излучатель'),tile(s.w-1,s.exit,'receiver','Приёмник'),
        ...s.nodes.map(([x,y])=>tile(x,y,trace.some(p=>same(p,[x,y]))?'node lit':'node','Контрольная точка')),
        ...Object.entries(s.mirrors).map(([i,v])=>tile(i%s.w,Math.floor(i/s.w),v?'mirror down':'mirror up','Зеркало'))]};
  }
};

export const foundry_shift={
  actions:{heat:'Нагреть',cool:'Охладить',cast:'Отлить',vent:'Вентилировать'},
  create({seed,level,difficulty}){
    const rnd=random(seed);
    return {level,turn:0,limit:24+level,heat:38,pressure:10,energy:12,done:0,scrap:0,
      orders:range(3+Math.floor(level/3)).map(()=>{const low=54+Math.floor(rnd(5))*6;return [low,low+19-difficulty*3];})};
  },
  act(s,a){
    if(!Object.hasOwn(this.actions,a)||a==='heat'&&!s.energy)return false;
    const [low,high]=s.orders[s.done];
    if(a==='heat'){s.heat+=18;s.pressure+=11;s.energy--;}
    if(a==='cool'){s.heat-=13;s.pressure-=5;s.energy=Math.min(12,s.energy+1);}
    if(a==='vent'){s.pressure-=27;s.heat-=5;s.energy=Math.min(12,s.energy+2);}
    if(a==='cast'){
      if(s.heat>=low&&s.heat<=high&&s.pressure<=67){s.done++;s.pressure+=14;s.heat-=8;}
      else {s.scrap++;s.pressure+=9;}
    }
    s.heat=limit(s.heat,0,110);s.pressure=limit(s.pressure,0,100);s.turn++;
    const won=s.done===s.orders.length;
    if(won||s.pressure===100||s.turn>=s.limit||s.scrap>=3)puzzleResult(s,won,s.done*220+(won?550-s.turn*7:0));
    return true;
  },
  view(s){
    const band=s.orders[s.done];
    return {status:band?'Следующая отливка: '+band.join('–')+' °C':'Заказ выполнен',
      enabled:Object.keys(this.actions).filter(a=>a!=='heat'||s.energy>0),
      metrics:[['Температура',s.heat+' °C'],['Давление',s.pressure+'%'],['Энергия',s.energy],['Брак',s.scrap+'/3'],['Ходы',s.turn+'/'+s.limit]],
      gauges:[['Температура',s.heat/110,band?.map(x=>x/110)],['Давление',s.pressure/100]], ledger:s.orders.map((o,i)=>[o.join('–')+' °C',i<s.done?'Готово':i===s.done?'Следующая':'В очереди'])};
  }
};

export const junction_9={
  actions:{switch:'Путь',dispatch:'Отправить',hold:'Подождать'},
  create({seed,level,difficulty}){
    const rnd=random(seed),count=5+level;
    return {level,turn:0,count,timetable:range(count).map(()=>Math.floor(rnd(3))),
      route:0,queue:0,trains:[],done:0,errors:0,limit:count*(5-difficulty)+5};
  },
  act(s,a){
    if(!Object.hasOwn(this.actions,a))return false;
    if(a==='switch'){s.route=(s.route+1)%3;return true;}
    if(a==='dispatch'&&(s.queue>=s.count||s.trains.some(t=>t.route===s.route&&t.eta>=3)))return false;
    const previous=s.trains;
    s.trains=previous.filter(t=>{if(t.eta>1)return true;if(t.route===t.wanted)s.done++;else s.errors++;return false;});
    for(const train of s.trains)train.eta--;
    if(a==='dispatch')s.trains.push({route:s.route,wanted:s.timetable[s.queue++],eta:2+s.route});
    s.turn++;
    const won=s.done>=s.count-1&&s.queue===s.count&&!s.trains.length;
    if(won||s.errors>=2||s.turn>=s.limit)puzzleResult(s,won,s.done*145+(won?520-s.turn*8:0));
    return true;
  },
  view(s){
    const colors=['Янтарная','Мятная','Ледяная'];
    const waiting=s.timetable[s.queue];
    return {status:waiting===undefined?'Дождись прибытия поездов':s.trains.some(t=>t.route===s.route&&t.eta>=3)?'Путь занят. Подожди такт или выбери другой.':'Следующий поезд · '+colors[waiting],
      enabled:Object.keys(this.actions).filter(a=>a!=='dispatch'||waiting!==undefined&&!s.trains.some(t=>t.route===s.route&&t.eta>=3)),
      metrics:[['Прибыли',s.done+'/'+s.count],['Ошибки',s.errors+'/2'],['Такт',s.turn+'/'+s.limit]],
      tracks:colors.map((color,i)=>({color,selected:s.route===i,trains:s.trains.filter(t=>t.route===i).map(t=>[t.eta,t.wanted])})),
      ledger:s.timetable.slice(s.queue,s.queue+4).map((next,i)=>[colors[next],i===0?'Следующий':'В очереди'])};
  }
};

export const tidal_atlas={
  actions:{...arrows,anchor:'Якорь'},
  create({seed,level,difficulty}){
    const rnd=random(seed);
    return {w:8,h:6,pos:[0,0],home:[0,0],probes:[[2,1],[5,4],[7,2],...(level>4?[[2,5]]:[])],
      rocks:[[3,1],[4,2],[6,3],[2,3],...(level>3?[[4,4],[1,2]]:[])],flip:rnd()<.5?1:-1,
      fuel:38-difficulty*2,anchors:6-difficulty,anchored:false,turn:0,level,found:0};
  },
  act(s,a){
    if(a==='anchor'){
      if(s.anchored||!s.anchors)return false;
      s.anchors--;s.anchored=true;return true;
    }
    if(!Object.hasOwn(directions,a))return false;
    const clear=p=>inside(p,s.w,s.h)&&!s.rocks.some(r=>same(p,r));
    let next=move(s.pos,directions[a]);
    if(!clear(next))return false;
    const drift=current(s,next[1]);
    if(drift&&!s.anchored){
      const adjusted=move(next,[drift,0]);if(clear(adjusted))next=adjusted;
    }
    s.anchored=false;s.pos=next;s.turn++;s.fuel--;
    const before=s.probes.length;s.probes=s.probes.filter(p=>!same(p,next));s.found+=before-s.probes.length;
    const won=!s.probes.length&&same(next,s.home);
    if(won||!s.fuel)puzzleResult(s,won,s.found*190+(won?490+s.fuel*19:0));
    return true;
  },
  view(s){
    return {w:s.w,h:s.h,status:s.probes.length?'Собери пробы. Стрелки показывают снос после хода.':'Возвращайся к бую',
      enabled:Object.keys(this.actions).filter(a=>a!=='anchor'||s.anchors&&!s.anchored),
      metrics:[['Топливо',s.fuel],['Пробы',s.found],['Якорь',s.anchored?'Готов к ходу':s.anchors],['Прилив',current(s,2)>0?'На восток':'На запад']],
      cells:[...range(s.h).flatMap(y=>current(s,y)?range(s.w).map(x=>tile(x,y,current(s,y)>0?'flow east':'flow west','Течение')):[]),
        ...s.rocks.map(([x,y])=>tile(x,y,'reef','Риф')),...s.probes.map(([x,y])=>tile(x,y,'sample','Проба')),
        tile(...s.home,'harbor','Буй'),tile(...s.pos,'vessel','Катер')]};
  }
};
function current(s,y){return y===2||y===4?s.flip*(s.turn%6<3?1:-1):0;}
