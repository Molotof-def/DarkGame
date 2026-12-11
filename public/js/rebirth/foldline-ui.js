import {h,icon} from '../ui.js';
import {foldIndex,folds} from './foldline.mjs';
import {settings} from '../settings.js';

const names={west:'Левая',east:'Правая',north:'Верхняя',south:'Нижняя'};
const marks={courier:'comet_relay',switch:'pulse',gate:'lock',exit:'arrow',cargo:'crate_shift'};

export function foldBoard(view,act,{readOnly=false}={}){
  const grid=h('div',{class:'fold-map','aria-label':'Карта станции'});
  function paint(side){
    const tiles=view.cells.map((_,i)=>view.cells[side?foldIndex(i,side):i]);
    grid.dataset.fold=side||'';
    grid.replaceChildren(...tiles.map(([,kind,label],i)=>h('span',{class:'fold-cell '+kind,title:label,dataset:{hinge:i%8===3?'x':Math.floor(i/8)===3?'y':''}},marks[kind]?icon(marks[kind]):null)));
  }
  paint(null);
  if(readOnly)return grid;
  let start,side;
  grid.onpointerdown=e=>{
    if(!e.isPrimary||e.button!==0)return;
    const rect=grid.getBoundingClientRect();
    start={x:e.clientX,y:e.clientY,localX:(e.clientX-rect.left)/rect.width,localY:(e.clientY-rect.top)/rect.height};
    grid.setPointerCapture(e.pointerId);
  };
  grid.onpointermove=e=>{
    if(!start||!e.isPrimary)return;
    const dx=e.clientX-start.x,dy=e.clientY-start.y;
    const next=Math.max(Math.abs(dx),Math.abs(dy))<17?null:
      Math.abs(dx)>Math.abs(dy)?(start.localX<.5?'west':'east'):(start.localY<.5?'north':'south');
    if(next!==side){side=next;paint(side);}
  };
  grid.onpointerup=e=>{
    if(!start||!e.isPrimary)return;
    const target=Math.min(7,Math.max(0,Math.floor(start.localX*8)))+8*Math.min(7,Math.max(0,Math.floor(start.localY*8)));
    const from=view.state.player,next=side;
    start=side=null;
    paint(null);
    if(next){act(next);return;}
    const direction=target===from-8?'up':target===from+8?'down':target===from-1&&from%8?'left':target===from+1&&from%8!==7?'right':null;
    if(direction)act(direction);
  };
  grid.onpointercancel=()=>{start=side=null;paint(null);};
  return grid;
}

export function foldToolbar(act){
  return h('div',{class:'fold-actions'},...folds.map(side=>h('button',{class:'btn ghost',type:'button',
    'aria-label':'Согнуть секцию · '+names[side],onclick:()=>act(side)},names[side])),
    h('button',{class:'btn ghost',type:'button',onclick:()=>act('abort')},'Закончить'));
}

export function animateFold(board,action){
  if(!folds.includes(action)||!settings.effects||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  board.querySelector('.fold-map')?.animate([{opacity:.55,transform:action==='west'||action==='east'?'rotateY(15deg)':'rotateX(15deg)'},
    {opacity:1,transform:'none'}],{duration:225,easing:'cubic-bezier(.16,1,.3,1)'});
}
