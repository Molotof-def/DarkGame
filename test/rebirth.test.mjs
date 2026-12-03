import test from 'node:test';
import assert from 'node:assert/strict';
import { GAMES } from '../public/js/rebirth/catalog.mjs';
import { getEngine, options, replay } from '../public/js/rebirth/engine.mjs';
import { puzzlePath } from '../public/js/rebirth/gravity.mjs';
import { cooperate, cooperativeMirror } from '../public/js/rebirth/worlds.mjs';
import { directions, inside, move, same } from '../public/js/rebirth/tools.mjs';

const cfg=(id,extra={})=>({...options(id,extra),seed:'REBIRTH/test'});
const verify = async (id, game, state, config, log, expectedWin = undefined) => {
  assert.ok(state.result,`${id} did not terminate`);
  if(expectedWin!==undefined)assert.equal(state.result.won,expectedWin,id);
  assert.deepEqual(await replay(id,config,log,130000),state.result);
  assert.equal(await replay(id,config,log,1),null);
  assert.ok(game.view(state).status);
};
function send(engine,state,log,action,index) {
  const valid=engine.act(state,action,index);
  if(valid)log.push(index===undefined?[action]:[action,index]);
  return valid;
}

test('GRAVITY LAB: each of the 50 stages is solvable at all three difficulties',async()=>{
  const game=await getEngine('gravity_lab');
  for(let difficulty=1;difficulty<=3;difficulty++)for(let level=1;level<=50;level++){
    const config=cfg('gravity_lab',{level,difficulty}),s=game.create(config);
    const path=puzzlePath(s);
    assert.ok(path?.length,`level ${level}, difficulty ${difficulty}`);
    const log=[];
    for(const action of path)send(game,s,log,action);
    await verify('gravity_lab',game,s,config,log,true);
  }
});

function shortest(start,goal,width,height,walls){
  const paths=[[start,[]]],visited=new Set([String(start)]);
  for(const [p,path] of paths){
    if(same(p,goal))return path;
    for(const [action,direction] of Object.entries(directions)){
      const n=move(p,direction);
      if(!inside(n,width,height)||visited.has(String(n))||walls.some((w)=>same(n,w)))continue;
      visited.add(String(n));paths.push([n,[...path,action]]);
    }
  }
  throw Error('Level has no route');
}

test('TIME LOOP: copied player opens the gate on each stage',async()=>{
  const game=await getEngine('time_loop');
  for(let level=1;level<=4;level++){
    const config=cfg('time_loop',{level,difficulty:1}),s=game.create(config),log=[];
    const route=shortest(s.pos,s.plate,s.w,s.h,[...s.wall,s.gate]);
    for(const action of route)send(game,s,log,action);
    send(game,s,log,'rewind');
    for(let i=0;i<route.length;i++)send(game,s,log,'wait');
    for(const action of shortest(s.pos,s.target,s.w,s.h,s.wall))send(game,s,log,action);
    await verify('time_loop',game,s,config,log,true);
  }
});

test('QUANTUM SHIFT and MIRROR WORLD: obstacles change reachable states',async()=>{
  for(const name of ['quantum_shift','mirror_world']){
    const game=await getEngine(name);
    for(let level=1;level<=(name==='quantum_shift'?6:4);level++){
      const config=cfg(name,{level}),s=game.create(config);
      const identity=(x)=>name==='quantum_shift'?`${x.pos}/${x.phase}`:`${x.a}/${x.b}`;
      const queue=[[s,[]]],seen=new Set([identity(s)]);
      let win;
      for(const [state,path] of queue){
        if(state.result?.won){win=[state,path];break;}
        if(state.result)continue;
        for(const action of Object.keys(game.actions)){
          const next=structuredClone(state);
          if(!game.act(next,action))continue;
          const key=identity(next);
          if(!seen.has(key)){seen.add(key);queue.push([next,[...path,[action]]]);}
        }
      }
      assert.ok(win,`${name} ${level}`);
      await verify(name,game,win[0],config,win[1],true);
    }
  }
});

test('ORBITAL COLONY: economy funds construction and research',async()=>{
  const id='orbital_colony',game=await getEngine(id),config=cfg(id,{difficulty:1}),s=game.create(config),log=[];
  for(const action of ['solar','drill','turn','lab','turn','lab','solar'])send(game,s,log,action);
  while(!s.result){
    if(s.research<s.goal)send(game,s,log,'research');
    if(s.labs<5)send(game,s,log,'lab');
    if(s.solar<4)send(game,s,log,'solar');
    if (!s.result)send(game,s,log,'turn');
  }
  await verify(id,game,s,config,log,true);
});

test('CIRCUIT ARCHITECT: campaign, daily and free logic simulation',async()=>{
  const id='circuit_architect',game=await getEngine(id);
  for(const mode of ['campaign','daily','free']){
    const config=cfg(id,{mode}),s=game.create(config),log=[];
    for(const [i,node] of s.wiring.entries()){
      for(let j=0;j<node.type;j++)send(game,s,log,'change',i);
      if(node.linked)send(game,s,log,'link',i);
    }
    send(game,s,log,'test');
    if(mode==='free'){
      assert.match(s.message,/Совпали/);assert.equal(s.result,undefined);
      assert.equal(await replay(id,config,log,5000),null);
    }else await verify(id,game,s,config,log,true);
  }
});

test('TERRA FORGE: builds and exports a viable planet',async()=>{
  const id='terra_forge',game=await getEngine(id),config=cfg(id,{difficulty:1}),s=game.create(config),log=[];
  for(let x=1;x<=2;x++)for(let y=0;y<6;y++){
    const index=y*7+x;
    while(s.tiles[index].height>1&&s.energy>=2)send(game,s,log,'lower',index);
    if(x===2&&y%2===0)send(game,s,log,'river',index);
  }
  while(!s.result){
    if(s.turn>=2&&send(game,s,log,'save'))break;
    for(let y=0;y<6;y++){
      const index=y*7+1;
      if(s.tiles[index].height>1)send(game,s,log,'lower',index);
      if(s.tiles[index].height===1&&!s.tiles[index].forest)send(game,s,log,'plant',index);
      if(s.tiles[index+1].height<=2&&!s.tiles[index+1].river&&(y===0||y===5))send(game,s,log,'river',index+1);
    }
    send(game,s,log,'evolve');
  }
  await verify(id,game,s,config,log);
  assert.equal(s.result.stats.planet.length,42);
});

test('GLITCH DUNGEON: encounters change HP and records a completed run',async()=>{
  const id='glitch_dungeon',game=await getEngine(id),config=cfg(id,{difficulty:1,variant:'guardian'}),s=game.create(config),log=[];
  while(!s.result&&log.length<150){
    if(s.secret) send(game,s,log,'leave');
    const room=s.rooms[s.floor],boss=room.enemies.find((e)=>e.kind==='boss');
    const pickup=room.items.filter((item)=>['blade','armor','relic','skill','kit'].includes(item.kind))
      .map((item)=>({item,path:shortest(s.pos,item.p,s.w,s.h,room.walls)}))
      .sort((a,b)=>a.path.length-b.path.length)[0];
    const dest=pickup?.item.p||boss?.p||room.exit;
    if(s.hp<s.maxHp-3&&s.kits)send(game,s,log,'heal');
    for(const action of shortest(s.pos,dest,s.w,s.h,room.walls)){
      if(s.hp<s.maxHp-3&&s.kits)send(game,s,log,'heal');
      if(!s.result)send(game,s,log,action);
      if(s.secret)break;
    }
    if(!s.result&&boss&&same(s.pos,dest)===false&&dest===boss.p)continue;
  }
  await verify(id,game,s,config,log);
  assert.ok(s.result.stats.defeated>=1);
});

const pack=(log,x)=>{
  if(log.at(-1)?.[0]===x)log.at(-1)[1]++;
  else log.push([x,1]);
};
test('real-time games: seed replay, input packing, timers and results',async()=>{
  for(const id of ['void_survivor','neon_drift','abyss_explorer','echo_arena']){
    const game=await getEngine(id),config=cfg(id,{difficulty:1}),s=game.create(config),log=[];
    const {roadAt}=await import('../public/js/rebirth/arcades.mjs');
    while(!s.result && s.tick<game.maxTicks){
      let mask=0;
      if(id==='neon_drift'){
        const delta=roadAt(s,s.z+42)-s.x;
        mask=4|(Math.abs(delta)>6?(delta>0?2:1):0);
      }else if(id==='echo_arena'){
        const note=s.notes.find((n)=>n.t===s.tick+1);
        mask=note?game.lanes[note.lane]:0;
      }else if(id==='abyss_explorer'){
        const target=s.collected.length>=2?s.dock:s.relics[0];
        const dx=target.x-s.x,dy=target.y-s.y;
        mask=(Math.abs(dx)>3?dx>0?2:1:0)|(Math.abs(dy)>3?dy>0?8:4:0);
      }else mask=[2,8,1,4,0][Math.floor(s.tick/30)%5];
      game.tick(s,mask);pack(log,mask);
    }
    await verify(id,game,s,config,log,id==='void_survivor'?undefined:true);
  }
});

test('co-op MIRROR WORLD requires a real player on each side',()=>{
  const s=cooperativeMirror(1);
  assert.equal(cooperate(s,'a','right'),true);
  assert.equal(cooperate(s,'a','right'),true);
  assert.equal(cooperate(s,'a','down'),true);
  assert.equal(s.switchA,true);
  assert.equal(s.switchB,undefined);
  for(const action of ['left','left','down'])assert.equal(cooperate(s,'b',action),true);
  assert.equal(s.switchB,true);
  for(const action of ['down','down','right','right','down'])assert.equal(cooperate(s,'a',action),true);
  for(const action of ['down','down','left','left','down'])assert.equal(cooperate(s,'b',action),true);
  assert.equal(s.result.won,true);
});

test('all current and archival modules have bounded options',()=>{
  assert.equal(Object.keys(GAMES).length,18);
  assert.equal(options('gravity_lab',{level:51}),null);
  assert.equal(options('mirror_world',{difficulty:4}),null);
  assert.equal(options('gravity_lab',{mode:'daily'}),null);
});

test('the new Echo Arena charts settle through shared server replay',async()=>{
  const id='echo_arena';
  const engine=await getEngine(id);
  for(const difficulty of [1,2,3]){
    for(const level of [1,2,3,4,5]){
      const config={...options(id,{level,difficulty}),revision:3,seed:'chart'};
      const game=engine.create(config);
      const log=[];
      while(!game.result && game.tick<engine.maxTicks){
        const mask=game.notes.filter(note=>note.t===game.tick+1).reduce((bits,note)=>bits|engine.lanes[note.lane],0);
        if(log.at(-1)?.[0]===mask)log.at(-1)[1]++;
        else log.push([mask,1]);
        engine.tick(game,mask);
      }
      assert.equal(game.hits,game.notes.length);
      assert.equal(game.result.won,true);
      assert.deepEqual(await replay(id,config,log,game.tick*1000/30),game.result);
    }
  }
});

test('Glitch Dungeon spends ability charges and preserves older game rules',async()=>{
  const engine=await getEngine('glitch_dungeon');
  const current=engine.create({level:1,difficulty:2,seed:'test',variant:'guardian',revision:3});
  const old=engine.create({level:1,difficulty:2,seed:'test',variant:'guardian',revision:2});
  assert.equal(engine.act(old,'skill'),false);
  assert.equal(engine.act(current,'skill'),true);
  assert.equal(current.guard,3);
  assert.equal(current.charge,0);
  assert.equal(engine.act(current,'skill'),false);
});
