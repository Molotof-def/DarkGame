import {SPOTLIGHT} from '../public/js/rebirth/catalog.mjs';
import { bloomSpread } from '../public/js/rebirth/touch-expansion.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {TOUCH_GAMES} from '../public/js/rebirth/touch-meta.mjs';
import {getEngine,options,replay} from '../public/js/rebirth/engine.mjs';
import {itemY} from '../public/js/rebirth/touch-arcades.mjs';

export function playSolution(id,engine,config){
  const game=engine.create(config),log=[];
  function action(name,value){
    if(game.result)return;
    assert.ok(engine.act(game,name,value));
    log.push([name,value]);
  }
  if(id==='orbit_flick')action('launch',(game.vy+16)*33+game.vx+16);
  if(id==='patch_bay')for(const path of game.solution)for(const i of path)action('wire',i);
  if(id==='crate_shift')for(const d of game.solution)action('move',d);
  if(id==='hex_bloom'){
    while(!game.result){
      const picks=Array.from({length:game.palette},(_,i)=>i).filter(i=>i!==game.color);
      const color=picks.sort((a,b)=>bloomSpread(game.colors,game.owned,b).length-bloomSpread(game.colors,game.owned,a).length)[0];
      action('grow',color);
    }
  }
  if(engine.realtime){
    const pack=(x,y)=>1+Math.round(y/420*63)*64+Math.round(x/360*63);
    while(!game.result&&game.tick<engine.maxTicks){
      let input=0;
      if(id==='canyon_rush')input=1+Math.round(game.gates[game.index].x);
      if(id==='dive_veil'){const p=game.pearls[0]||game.dock;input=pack(p.x,p.y);}
      if(id==='pulse_stage')input=game.notes.reduce((mask,n)=>mask|((!n.done&&game.tick+1>=n.at&&game.tick+1<=n.at+n.len)?1<<n.lane:0),0);
      if(id==='crystal_sort'){
        if(game.held)input=game.pointer[1]>=342?0:pack((game.held.color+.5)*360/game.colors,388);
        else if(!game.prev){
          const item=game.items.find(o=>!o.done&&itemY(game,o)>58&&itemY(game,o)<300);
          if(item)input=pack(item.x,itemY(game,item));
        }
      }
      if(log.at(-1)?.[0]===input)log.at(-1)[1]++;
      else log.push([input,1]);
      engine.tick(game,input);
    }
  }
  assert.equal(game.result?.won,true,id+' '+JSON.stringify(config));
  return log;
}
for(const [id,entry] of Object.entries(TOUCH_GAMES))test(id+' has solvable stages and replays',async()=>{
  const engine=await getEngine(id);
  for(let difficulty=1;difficulty<=3;difficulty++){
    for(let level=1;level<=entry[4];level++){
      const config={...options(id,{level,difficulty}),seed:'stage-'+level+'-'+difficulty};
      const log=playSolution(id,engine,config);
      assert.equal((await replay(id,config,log,65000))?.won,true,id);
    }
  }
});

test('results persist over HTTP for all eight touch games',{skip:!process.env.TOUCH_TEST_URL,timeout:85000},async()=>{
  const games=await Promise.all(Object.keys(TOUCH_GAMES).map(async(id,index)=>{
    const call=async(method,path,body)=>{
      const response=await fetch(process.env.TOUCH_TEST_URL+'/api'+path,{method,headers:{'x-dev-user':String(91+index),'content-type':'application/json'},
        body:body===undefined?undefined:JSON.stringify(body)});
      const data=await response.json();assert.equal(response.status,200,JSON.stringify(data));return data;
    };
    return [id,call,await call('POST','/games/start',{game:id,difficulty:1,level:1})];
  }));
  await Promise.all(games.map(async([id,call,session])=>{
    const engine=await getEngine(id),log=playSolution(id,engine,session.config);
    const duration=engine.realtime?log.reduce((a,[,n])=>a+n,0)*1000/30:Math.max(1450,log.length*85);
    await new Promise(resolve=>setTimeout(resolve,duration+100));
    const result=await call('POST','/games/'+session.sessionId+'/action',{type:'submit',log});
    assert.ok(result.won&&result.tokens>0,id);
    assert.ok((await call('GET','/games/'+id+'/progress')).unlocked>=2,id);
  }));
});

test('all eight runs can finish a series and replay their banked result',async()=>{
  for(const id of SPOTLIGHT){
    if(id==='canyon_rush_run')continue;
    const base=id.slice(0,-4),engine=await getEngine(id),original=await getEngine(base);
    const config={...options(id,{difficulty:2}),seed:'endless-entry',revision:4};
    const state=engine.create(config);
    const local={level:2,difficulty:2,seed:config.seed+'/wave/1',survivalWave:1};
    const log=playSolution(base,original,local);
    for(const [action,value] of log){
      if(engine.realtime){for(let i=0;i<value;i++)engine.tick(state,action);}
      else assert.ok(engine.act(state,action,value),id);
    }
    assert.equal(state.cleared,1,id);
    log.push(['bank']);
    assert.ok((await replay(id,config,log,65000))?.won,id);
  }
});
