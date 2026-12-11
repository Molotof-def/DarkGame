import { settings } from '../settings.js';
import { bloomPick } from './touch-art.mjs';
import {patchCell} from './touch-draw.mjs';
import {packMagnet} from './magnet-rift.mjs';
import {limit} from './tools.mjs';

export function bindTouch(canvas,engine,state,act,ready,redraw,live){
  const fingers=new Map();
  const buffered=[];
  let aimPoint=null,laneTap=0,pull=null,swipe=null,lastCell=-1,bloomPreview=null;
  function cancelDrop(){
    buffered.length=0;
    if(state().held)buffered.push(encode([180,315]),0);
  }
  const point=e=>{
    const r=canvas.getBoundingClientRect();
    return [limit((e.clientX-r.left)*360/r.width,0,360),limit((e.clientY-r.top)*420/r.height,0,420)];
  };
  const slot=x=>Math.min(3,Math.floor(x/90));
  const encode=([x,y])=>1+Math.round(y/420*63)*64+Math.round(x/360*63);
  const cell=p=>patchCell(state(),...p);
  const aim=p=>[limit(Math.round((180-p[0])/5),-16,16),limit(Math.round((350-p[1])/5),-16,16)];
  canvas.onpointerdown=e=>{
    if(!live() || (fingers.size&&engine.gesture!=='lanes'))return;
    const p=point(e),kind=engine.gesture;
    if(kind==='launch'&&Math.hypot(p[0]-180,p[1]-350)>48)return;
    canvas.setPointerCapture(e.pointerId);fingers.set(e.pointerId,p);ready();
    if(kind==='bloom')bloomPreview=bloomPick(state(),...p);
    if(kind==='lanes')laneTap|=1<<slot(p[0]);
    if(kind==='wire'){lastCell=cell(p);act('wire',lastCell);}
    if(kind==='swipe')swipe=p;
    if(kind==='launch')pull=aim(p);
    if(kind==='sort')buffered.push(encode(p));
    if(kind==='magnet')aimPoint=p;
    if(!engine.realtime)redraw();
  };
  canvas.onpointermove=e=>{
    if(!live()||!fingers.has(e.pointerId))return;
    const previous=fingers.get(e.pointerId), p=point(e), kind=engine.gesture;
    if(kind!=='lanes')fingers.set(e.pointerId,p);
    if(kind==='magnet')aimPoint=p;
    if(kind==='launch')pull=aim(p);
    if(kind==='bloom')bloomPreview=bloomPick(state(),...p);
    if(kind==='wire'){
      const steps=Math.max(1,Math.ceil(Math.hypot(p[0]-previous[0],p[1]-previous[1])/12));
      for(let i=1;i<=steps;i++){
        const next=cell(previous.map((v,k)=>v+(p[k]-v)*i/steps));
        if(next>=0&&next!==lastCell&&act('wire',next))lastCell=next;
      }
    }
    if(!engine.realtime)redraw();
  };
  canvas.onpointerup=e=>{
    if(!fingers.has(e.pointerId))return;
    const p=point(e),kind=engine.gesture;fingers.delete(e.pointerId);
    if(!live())return;
    if(kind==='bloom'){const color=bloomPick(state(),...p);bloomPreview=null;if(color!==null)act('grow',color);}
    if(kind==='sort'){
      const box=canvas.getBoundingClientRect();
      if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)cancelDrop();
      else buffered.push(encode(p),0);
    }
    if(kind==='magnet')aimPoint=p;
    if(kind==='launch'){
      const [x,y]=aim(p);pull=null;act('launch',(y+16)*33+x+16);
    }
    if(kind==='swipe'&&swipe){
      const x=p[0]-swipe[0],y=p[1]-swipe[1];
      if(Math.max(Math.abs(x),Math.abs(y))>settings.swipe)act('move',Math.abs(x)>Math.abs(y)?Number(x>0):2+Number(y>0));
      swipe=null;
    }
    if(!engine.realtime)redraw();
  };
  const cancel=e=>{
    if(fingers.delete(e.pointerId)){aimPoint=null;pull=null;swipe=null;bloomPreview=null;if(engine.gesture==='sort')cancelDrop();if(!engine.realtime)redraw();}
  };
  canvas.onpointercancel=cancel;canvas.onlostpointercapture=cancel;
  return {
    read(){
      const p=fingers.values().next().value;
      if(engine.gesture==='steer')return p?1+Math.round(p[0]):0;
      if(engine.gesture==='sort')return buffered.length?buffered.shift():p?encode(p):0;
      if(engine.gesture==='magnet'){const target=p||aimPoint;aimPoint=null;return target?packMagnet(...target):0;}
      const mask=[...fingers.values()].reduce((value,[x])=>value|1<<slot(x),laneTap);
      laneTap=0;return mask;
    },
    view:()=>({bloomPreview:settings.hints?bloomPreview:null,pull:settings.hints?pull:null,pointer:settings.touchGuide?fingers.values().next().value:null,reduced:matchMedia('(prefers-reduced-motion: reduce)').matches||document.body.classList.contains('calm')}),
    reset(){
      const pointers=[...fingers.keys()];
      fingers.clear();aimPoint=null;pull=null;swipe=null;bloomPreview=null;laneTap=0;cancelDrop();
      for(const id of pointers)if(canvas.hasPointerCapture(id))canvas.releasePointerCapture(id);
    }
  };
}
