import test from 'node:test';
import assert from 'node:assert/strict';
import {foldline,folded,folds} from '../public/js/rebirth/foldline.mjs';
import {replay} from '../public/js/rebirth/engine.mjs';

test('FOLDLINE folds are reversible and every campaign stage has a valid route',async()=>{
  for(const side of folds){
    const tiles=Array.from({length:64},(_,i)=>i);
    assert.deepEqual(folded(folded(tiles,side),side),tiles);
  }
  for(let level=1;level<=12;level++){
    for(let difficulty=1;difficulty<=3;difficulty++){
      const config={level,difficulty,seed:'foldline/'+level+'/'+difficulty,mode:'campaign'};
      const state=foldline.create(config);
      const log=[];
      for(const side of state.plan){assert.ok(foldline.act(state,side));log.push([side]);}
      const directions={1:'right','-1':'left',8:'down','-8':'up'};
      for(const cell of state.route.slice(1)){
        const action=directions[cell-state.player];
        assert.ok(foldline.act(state,action));log.push([action]);
      }
      assert.equal(state.result.won,true);
      assert.deepEqual(await replay('foldline',config,log,10000),state.result);
    }
  }
});
