import test from 'node:test';
import assert from 'node:assert/strict';
import { FRONTIER_IDS } from '../public/js/rebirth/frontier-meta.mjs';
import { getEngine, options, replay } from '../public/js/rebirth/engine.mjs';

export function solve(id,engine,config){
  const game=engine.create(config);
  const log=[];
  const act=(action,index)=>{
    if(!engine.act(game,action,index))return false;
    log.push(index===undefined?[action]:[action,index]);return true;
  };
  if(id==='prism_vault'){
    for(const [index,value] of Object.entries(game.solution))if(!game.result&&game.mirrors[index]!==value)act('rotate',Number(index));
  } else if(id==='junction_9'){
    while(!game.result){
      const target=game.timetable[game.queue];
      if(target===undefined)act('hold');
      else {
        while(game.route!==target)act('switch');
        if(!act('dispatch'))act('hold');
      }
    }
  } else if(id==='solar_sail'||id==='phase_courier'){
    while(!game.result&&game.tick<engine.maxTicks){
      let mask;
      if(id==='solar_sail'){
        const target=game.beacons[0]||game.dock;
        const dx=target.x-game.x,dy=target.y-game.y,dist=Math.hypot(dx,dy);
        const speed=Math.min(2.7,dist/12);
        const x=dx/Math.max(1,dist)*speed-game.vx,y=dy/Math.max(1,dist)*speed-game.vy;
        mask=(x>.06?2:x<-.06?1:0)|(y>.06?8:y<-.06?4:0)|(!game.beacons.length&&dist<24?16:0);
      } else {
        const gate=game.gates[game.index];
        const diff=gate?gate.cargo-game.lane:0;
        mask=((diff<0?1:diff>0?2:0)|((gate&&gate.phase!==game.phase)?16:0))&~game.mask;
      }
      if(log.at(-1)?.[0]===mask)log.at(-1)[1]++;
      else log.push([mask,1]);
      engine.tick(game,mask);
    }
  } else {
    const queue=[[game,[]]], seen=new Set();
    for(let i=0;i<queue.length;i++){
      const [state,path]=queue[i];
      if(state.result?.won)return path;
      if(state.result)continue;
      for(const action of Object.keys(engine.actions)){
        const next=structuredClone(state);
        if(!engine.act(next,action))continue;
        const key=id==='tidal_atlas'?JSON.stringify([next.pos,next.probes,next.anchors,next.anchored,next.turn%6]):
          JSON.stringify([next.heat,next.pressure,next.energy,next.done,next.scrap]);
        if(seen.has(key))continue;
        seen.add(key);queue.push([next,[...path,[action]]]);
      }
    }
    throw new Error('No solution for '+id);
  }
  assert.equal(game.result?.won,true,id+' '+JSON.stringify(config));
  return log;
}

for(const id of FRONTIER_IDS)test(id+' completes and replays across difficulties',async()=>{
  const engine=await getEngine(id);
  for(const difficulty of [1,2,3]){
    for(const level of [1,options(id,{level:6})?6:1]){
      const config={...options(id,{level,difficulty}),seed:'test-'+level};
      const log=solve(id,engine,config);
      const result=await replay(id,config,log,65000);
      assert.equal(result?.won,true);
      assert.ok(result.score>0);
    }
  }
});

test('all six games settle over HTTP and unlock the next stage', {skip:!process.env.FRONTIER_TEST_URL,timeout:85000}, async()=>{
  const base=process.env.FRONTIER_TEST_URL;
  const {randomInt}=await import('node:crypto');
  const firstUser=randomInt(30,80);
  const started=await Promise.all(FRONTIER_IDS.map(async(id,index)=>{
    const call=async(method,path,body)=>{
      const response=await fetch(base+'/api'+path,{method,headers:{'x-dev-user':String(firstUser+index),'content-type':'application/json'},
        body:body===undefined?undefined:JSON.stringify(body)});
      const data=await response.json();
      assert.equal(response.status,200,JSON.stringify(data));return data;
    };
    const game=await call('POST','/games/start',{game:id,difficulty:1,level:1});
    const engine=await getEngine(id);
    return {id,call,game,engine};
  }));
  await Promise.all(started.map(async({id,call,game,engine})=>{
    const log=solve(id,engine,game.config);
    const duration=engine.realtime?log.reduce((n,[,frames])=>n+frames,0)*1000/30:Math.max(1450,log.length*85);
    await new Promise(resolve=>setTimeout(resolve,duration+100));
    const result=await call('POST','/games/'+game.sessionId+'/action',{type:'submit',log});
    assert.equal(result.won,true,id);
    assert.ok(result.tokens>0,id);
    assert.ok((await call('GET','/games/'+id+'/progress')).unlocked>=2,id);
  }));
});
