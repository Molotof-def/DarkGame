import {h,icon} from '../ui.js';

const marks={drone:'drift',sentry:'target',capsule:'gift',airlock:'arrow',shutter:'cipher','open-shutter':'check'};
const labels={drone:'Спасательный дрон',sentry:'Сторож',capsule:'Капсула',airlock:'Шлюз',shutter:'Заслонка закрыта',
  'open-shutter':'Заслонка открыта',wall:'Стена',unknown:'Не разведано',passage:'Проход'};

export function signalBoard(view,act,{readOnly=false}={}){
  const grid=h('div',{class:'signal-map','aria-label':'Карта станции',dataset:{
    echo:String(view.echo),pulse:String(view.state.steps===view.state.echo),
  }},view.cells.map((kind,index)=>h('span',{class:'signal-cell',dataset:{kind,index},title:labels[kind]},marks[kind]?icon(marks[kind]):null)));
  const origin=view.state.pulseOrigin;
  grid.style.setProperty('--pulse-x',`${(origin%view.w+.5)/view.w*100}%`);
  grid.style.setProperty('--pulse-y',`${(Math.floor(origin/view.w)+.5)/view.h*100}%`);
  if(readOnly)return grid;

  let start=null;
  grid.onpointerdown=event=>{
    if(!event.isPrimary||event.button!==0)return;
    start={x:event.clientX,y:event.clientY,index:Number(event.target.dataset.index)};
    grid.setPointerCapture(event.pointerId);
  };
  grid.onpointerup=event=>{
    if(!start||!event.isPrimary)return;
    const dx=event.clientX-start.x,dy=event.clientY-start.y;
    const {index}=start;
    const player=view.state.player;
    start=null;
    if(Math.max(Math.abs(dx),Math.abs(dy))>=18){
      act(Math.abs(dx)>Math.abs(dy)?dx>0?'right':'left':dy>0?'down':'up');
    }else if(index===player)act('scan');
    else if(index===player-view.w)act('up');
    else if(index===player+view.w)act('down');
    else if(index===player-1&&player%view.w!==0)act('left');
    else if(index===player+1&&player%view.w!==view.w-1)act('right');
  };
  grid.onpointercancel=()=>{start=null;};
  return grid;
}
