import {packMagnet,POLARITY_BIT,stormX} from '../public/js/rebirth/magnet-rift.mjs';
import {cometGateX} from '../public/js/rebirth/comet-relay.mjs';
import {SPOTLIGHT} from '../public/js/rebirth/catalog.mjs';
import { bloomSpread } from '../public/js/rebirth/touch-expansion.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {TOUCH_GAMES} from '../public/js/rebirth/touch-meta.mjs';
import {getEngine,options,replay} from '../public/js/rebirth/engine.mjs';
import {itemX,itemY} from '../public/js/rebirth/touch-arcades.mjs';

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
      if(id==='magnet_rift'){
        const part=game.cargo.find(p=>!p.done&&p.y<130);
        if(part){
          const path=[Math.min(game.x,part.x)-32,Math.max(game.x,part.x)+32];
          const threat=game.storms.find(o=>!o.done&&game.tick>=o.at&&Math.abs(o.y-66)<47
            &&stormX(o,game.tick)>path[0]&&stormX(o,game.tick)<path[1]);
          const safe=threat&&Math.abs(stormX(threat,game.tick)-game.x)<39
            ?stormX(threat,game.tick)+(stormX(threat,game.tick)>game.x?-52:52):threat?game.x:part.x;
          input=packMagnet(safe,65)+(part.polarity!==game.polarity&&!game.cooldown?POLARITY_BIT:0);
        }
      }
      if(id==='canyon_rush')input=1+Math.round(game.gates[game.index].x);
      if(id==='comet_relay'){const gate=game.gates.find(g=>!g.done);input=pack(cometGateX(gate,game.tick+3),346);}
      if(id==='dive_veil'){const p=game.pearls[0]||game.dock;input=pack(p.x,p.y);}
      if(id==='pulse_stage')input=game.notes.reduce((mask,n)=>mask|((!n.done&&game.tick+1>=n.at&&game.tick+1<=n.at+n.len)?1<<n.lane:0),0);
      if(id==='crystal_sort'){
        if(game.held)input=game.pointer[1]>=342?0:pack((game.held.color+.5)*360/game.colors,388);
        else if(!game.prev){
          const item=game.items.find(o=>!o.done&&itemY(game,o)>58&&itemY(game,o)<300);
          if(item)input=pack(itemX(game,item),itemY(game,item));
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

test('results persist over HTTP for all ten touch games',{skip:!process.env.TOUCH_TEST_URL,timeout:85000},async()=>{
  const games=await Promise.all(Object.keys(TOUCH_GAMES).map(async(id,index)=>{
    const call=async(method,path,body)=>{
      const response=await fetch(process.env.TOUCH_TEST_URL+'/api'+path,{method,headers:{'x-dev-user':String(20+index),'content-type':'application/json'},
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

test('all ten runs can finish a series and replay their banked result',async()=>{
  for(const id of SPOTLIGHT){
    if(id==='canyon_rush_run')continue;
    const base=id.slice(0,-4),engine=await getEngine(id),original=await getEngine(base);
    const config={...options(id,{difficulty:2}),seed:'endless-entry',revision:id==='pulse_stage_run'?4:5};
    const state=engine.create(config);
    const local={level:2,difficulty:2,seed:config.seed+'/wave/1',survivalWave:1,revision:config.revision};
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

test('revision 7 reworks and Comet Relay save real runs over HTTP',{skip:!process.env.RUN40_TEST_URL,timeout:85000},async()=>{
  const games=SPOTLIGHT.filter(id=> !['canyon_rush_run','pulse_stage_run'].includes(id));
  await Promise.all(games.map(async(id,index)=>{
    const call=async(method,path,body)=>{
      const response=await fetch(process.env.RUN40_TEST_URL+'/api'+path,{method,headers:{'x-dev-user':String(71+index),'content-type':'application/json'},
        body:body===undefined?undefined:JSON.stringify(body)});
      const data=await response.json();assert.equal(response.status,200,JSON.stringify(data));return data;
    };
    const game=await call('POST','/games/start',{game:id,difficulty:1,level:1});
    assert.equal(game.config.revision,7);
    const base=id.slice(0,-4),original=await getEngine(base);
    const current=await getEngine(id);
    const firstWave=current.create(game.config).inner;
    const log=playSolution(base,{...original,create:()=>firstWave},game.config);
    const duration=original.realtime?log.reduce((a,[,n])=>a+n,0)*1000/30:Math.max(1450,(log.length+1)*85);
    await new Promise(resolve=>setTimeout(resolve,duration+100));
    const result=await call('POST','/games/'+game.sessionId+'/action',{type:'submit',log:[...log,['bank']]});
    assert.ok(result.won&&result.score>0,id);
    assert.equal(result.stats.waves,1);
    assert.ok(Number((await call('GET','/games/'+id+'/progress')).best)>=result.score,id);
  }));
});

test('day challenge uses the same server configuration and a separate verified score', {skip:!process.env.RUN40_TEST_URL,timeout:85000},async()=>{
  const base=process.env.RUN40_TEST_URL+'/api/games';
  async function call(player,method,path,body,status=200){
    const res=await fetch(base+path,{method,headers:{'x-dev-user':String(player),'content-type':'application/json'},
      body:body===undefined?undefined:JSON.stringify(body)});
    const result=await res.json();
    assert.equal(res.status,status,JSON.stringify(result));return result;
  }
  const players=[41,42];
  const [day,otherDay]=await Promise.all(players.map(player=>call(player,'GET','/challenge')));
  assert.equal(day.game,otherDay.game);
  assert.equal(day.day,otherDay.day);
  const oldBest=(await call(players[0],'GET','/'+day.game+'/progress')).best;
  const [started,other]=await Promise.all(players.map(player=>
    call(player,'POST','/start',{game:day.game,challengeDay:day.day,difficulty:3})));
  assert.equal(started.config.difficulty,2);
  assert.deepEqual(started.config,other.config);
  await call(players[0],'POST','/start',{game:day.game,challengeDay:'2000-01-01'},409);
  const engine=await getEngine(day.game);
  const id=day.game.slice(0,-4),ordinary=await getEngine(id);
  const run=engine.create(started.config);
  let log;
  if(id==='canyon_rush'){
    log=[];
    while(!run.cleared&&!run.result){
      const mask=1+Math.round(run.inner.gates[0].x);
      if(log.at(-1)?.[0]===mask)log.at(-1)[1]++;
      else log.push([mask,1]);
      engine.tick(run,mask);
    }
    assert.ok(run.cleared);
  }else{
    log=playSolution(id,{...ordinary,create:()=>run.inner},started.config);
  }
  const duration=engine.realtime?log.reduce((a,[,n])=>a+n,0)*1000/30:Math.max(1450,(log.length+1)*85);
  await new Promise(resolve=>setTimeout(resolve,duration+100));
  const result=await call(players[0],'POST','/'+started.sessionId+'/action',{type:'submit',log:[...log,['bank']]});
  assert.equal(result.stats.challengeDay,day.day);
  assert.ok(result.score>0);
  assert.ok((await call(players[0],'GET','/challenge')).me.score>=result.score);
  assert.equal((await call(players[0],'GET','/'+day.game+'/progress')).best,oldBest);
  await call(players[1],'POST','/'+other.sessionId+'/action',{type:'forfeit'});
});
