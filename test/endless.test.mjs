import test from 'node:test';
import assert from 'node:assert/strict';
import {getEngine,options,replay} from '../public/js/rebirth/engine.mjs';
import {SPOTLIGHT} from '../public/js/rebirth/catalog.mjs';

test('patch run creates successive puzzles and banks accumulated score',async()=>{
  const id='patch_bay_run';
  const engine=await getEngine(id);
  const config={...options(id,{difficulty:3}),seed:'test-endless'};
  const state=engine.create(config);
  const log=[];
  assert.equal(engine.act(state,'bank'),false);
  for(let n=0;n<3;n++){
    const current=state.inner;
    for(const cell of current.solution.flat()){
      assert.equal(engine.act(state,'wire',cell),true);
      log.push(['wire',cell]);
    }
    assert.equal(state.cleared,n+1);
    assert.notEqual(state.inner,current);
  }
  assert.equal(engine.act(state,'bank'),true);
  log.push(['bank']);
  assert.equal(state.result.stats.waves,3);
  assert.deepEqual(await replay(id,config,log,20000),state.result);
  assert.equal(await replay(id,config,[['bank']],20000),null);
});
test('canyon generates gates beyond the former finish line',async()=>{
  const id='canyon_rush_run';
  const engine=await getEngine(id);
  const config={...options(id,{difficulty:3}),seed:'canyon-long'};
  const state=engine.create(config);
  const log=[];
  for(let i=0;i<6200;i++){
    const input=1+Math.round(state.inner.gates[0].x);
    if(log.at(-1)?.[0]===input)log.at(-1)[1]++;
    else log.push([input,1]);
    engine.tick(state,input);
    assert.equal(state.result,undefined);
  }
  assert.ok(state.cleared>20);
  assert.equal(engine.act(state,'bank'),true);
  log.push(['bank']);
  assert.deepEqual(await replay(id,config,log,210000),state.result);
  assert.equal(await replay(id,config,[...log,[1,1]],210000),null);
});
test('twelve endless starts use independent score IDs and all difficulty settings',async()=>{
  assert.equal(SPOTLIGHT.length,12);
  for(const id of SPOTLIGHT)for(const difficulty of [1,2,3]){
    const config={...options(id,{difficulty}),seed:'endless-entry'};
    const engine=await getEngine(id);
    assert.equal(config.mode,'endless');
    assert.equal(config.difficulty,difficulty);
    assert.equal(engine.view(engine.create(config)).metrics[0][0],'Счёт');
  }
});

