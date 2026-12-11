import test from 'node:test';
import assert from 'node:assert/strict';
import {dead_frequency as engine} from '../public/js/rebirth/dead-frequency.mjs';
import {replay} from '../public/js/rebirth/engine.mjs';

test('sonar reveals the map, attracts its guards, and has a turn-based cooldown',()=>{
  const state=engine.create({level:6,difficulty:2,seed:'sonar'});
  const hidden=engine.view(state).cells.filter(cell=>cell==='unknown').length;
  assert.ok(engine.act(state,'scan'));
  assert.ok(engine.view(state).cells.filter(cell=>cell==='unknown').length<hidden);
  assert.ok(state.sentries.some(sentry=>sentry.target===state.entry&&sentry.alert>0));
  assert.equal(engine.act(state,'scan'),false);
  assert.equal(engine.act(state,'jump'),false);
});

test('each sector has a survivable route and server replay reproduces its finish',async()=>{
  for(let level=1;level<=8;level++)for(let difficulty=1;difficulty<=3;difficulty++){
    const config={level,difficulty,seed:'sector/'+level+'/'+difficulty,mode:'campaign'};
    const state=engine.create(config);
    const west=state.exit%9===7;
    const log=[...Array(3).fill(west?'left':'right'),...Array(6).fill('up'),...Array(6).fill(west?'right':'left')].map(move=>[move]);
    for(const [move] of log)assert.equal(engine.act(state,move),true);
    assert.ok(state.result.won);
    assert.deepEqual(await replay('dead_frequency',config,log,10000),state.result);
  }
});
