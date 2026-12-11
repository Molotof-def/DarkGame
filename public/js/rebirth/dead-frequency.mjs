import {directions,inside,random,outcome} from './tools.mjs';

export const SIZE=9;
const xy=index=>[index%SIZE,Math.floor(index/SIZE)];
const at=(x,y)=>y*SIZE+x;
const distance=(a,b)=>{const [x,y]=xy(a),[u,v]=xy(b);return Math.abs(x-u)+Math.abs(y-v);};
function neighbor(index,dir){
  const [x,y]=xy(index),[dx,dy]=directions[dir];
  return inside([x+dx,y+dy],SIZE,SIZE)?at(x+dx,y+dy):-1;
}
const entries=Object.keys(directions);
const names={left:'Влево',right:'Вправо',up:'Вверх',down:'Вниз',scan:'Импульс'};
const gates=new Set([at(4,3),at(4,5)]);

export const dead_frequency={
  actions:names,
  create({seed,level,difficulty,survivalWave=0}){
    const roll=random(seed);
    const walls=new Set();
    for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++){
      const outside=x===0||y===0||x===8||y===8;
      const lower=x>=2&&x<=6&&[3,5].includes(y)&&x!==4;
      if(outside||lower&&roll(1)>.38)walls.add(at(x,y));
    }
    const mirrored=roll(1)>.5;
    const entry=at(4,7),exit=at(mirrored?1:7,1);
    const capsules=new Set([at(mirrored?7:1,4),at(4,1)]);
    if(level>2)capsules.add(at(mirrored?2:6,6));
    const tracks=[[at(2,2),at(4,2),at(6,2)],[at(2,6),at(4,6),at(6,6)]];
    const sentries=tracks.slice(0,level>2||difficulty===3?2:1).map(track=>({at:track[0],track,phase:0,alert:0,target:null}));
    const quota=level>4?2:1;
    return {entry,exit,player:entry,walls,capsules,sentries,quota,difficulty,survivalWave,steps:0,cells:0,
      integrity:5-difficulty,scans:0,echo:-9,hit:-9,checkpoint:entry,pulseOrigin:entry,
      budget:Math.max(44,72-difficulty*5-Math.floor(survivalWave/2))};
  },
  act(state,action){
    if(state.result)return false;
    if(action==='scan'){
      if(state.steps-state.echo<4)return false;
      state.echo=state.steps+1;
      state.pulseOrigin=state.player;
      state.scans++;
      for(const sentry of state.sentries){
        if(distance(sentry.at,state.player)>6)continue;
        sentry.alert=4;sentry.target=state.player;
      }
    }else{
      if(!Object.hasOwn(directions,action))return false;
      const next=neighbor(state.player,action);
      if(next<0||state.walls.has(next)||(gates.has(next)&&((state.steps+Number(next>=at(4,5)))%5)<2))return false;
      state.player=next;
      if(state.capsules.delete(next)){state.cells++;state.checkpoint=next;}
    }
    state.steps++;
    for(const sentry of state.sentries){
      if(sentry.alert){
        const choices=entries.map(dir=>neighbor(sentry.at,dir)).filter(tile=>tile>=0&&!state.walls.has(tile));
        const best=choices.sort((a,b)=>distance(a,sentry.target)-distance(b,sentry.target))[0];
        if(distance(best,sentry.target)<distance(sentry.at,sentry.target))sentry.at=best;
        sentry.alert--;
      }else if(state.steps%(state.difficulty===3?2:3)===0){
        sentry.phase=(sentry.phase+1)%sentry.track.length;
        sentry.at=sentry.track[sentry.phase];
      }
      if(sentry.at===state.player&&state.steps-state.hit>3){
        state.integrity--;state.hit=state.steps;state.player=state.checkpoint;
      }
    }
    const escaped=state.player===state.exit&&state.cells>=state.quota&&state.integrity>0;
    if(escaped||state.integrity<=0||state.steps>=state.budget)
      outcome(state,escaped,state.cells*270+(escaped?Math.max(150,1450-state.steps*12-state.scans*60)+state.integrity*85:0),
        {rescued:state.cells,pulses:state.scans,silent:escaped&&state.hit<0?1:0});
    return true;
  },
  view(state){
    const echo=state.steps-state.echo<=2;
    const cells=Array.from({length:SIZE*SIZE},(_,index)=>{
      const visible=distance(index,state.player)<=1||echo&&distance(index,state.pulseOrigin)<=6;
      if(index===state.player)return 'drone';
      if(!visible)return 'unknown';
      if(state.sentries.some(sentry=>sentry.at===index))return 'sentry';
      if(state.walls.has(index))return 'wall';
      if(index===state.exit)return 'airlock';
      if(state.capsules.has(index))return 'capsule';
      if(gates.has(index))return (state.steps+Number(index>=at(4,5)))%5<2?'shutter':'open-shutter';
      return 'passage';
    });
    const status=state.hit===state.steps?'Контакт. Дрон вернулся к последней точке спасения.':echo?'Эхо проявляет станцию. Сторожи идут к сигналу.':
      state.cells>=state.quota?'Квота выполнена. Найди шлюз на севере.':'Найди капсулу и выведи её через северный шлюз.';
    return {signalField:true,w:SIZE,h:SIZE,cells,state,echo,status,metrics:[
      ['Корпус',state.integrity],['Капсулы',state.cells+'/'+state.quota],['Ходы',state.budget-state.steps],
      ['Импульс',Math.max(0,4-state.steps+state.echo)||'Готов'],
    ]};
  },
};
