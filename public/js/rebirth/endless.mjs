import {outcome,random,limit} from './tools.mjs';

export const RUN_TICKS=36000;
export const RUN_ACTIONS=4000;
export const originalGame=id=>id.endsWith('_run')?id.slice(0,-4):id;

export function endurance(id,engine,maxLevel){
  function spawn(config,wave){
    const difficulty=config.difficulty;
    const level=Math.min(maxLevel,2+Math.floor(wave*.8));
    const game=engine.create({...config,level,difficulty,seed:config.seed+'/wave/'+wave,survivalWave:wave});
    if(id==='canyon_rush'){
      game.rng=random(config.seed+'/gates');
      game.hull=5-difficulty;
    }
    if(config.revision>=4){
      if(id==='pulse_stage')game.window=Math.max(2,game.window-Math.floor(wave/4));
      if(id==='crate_shift')game.limit=Math.min(game.limit,game.solution.length+Math.max(8,31-difficulty*4-wave));
      if(id==='crystal_sort')game.speed+=Math.min(.4,wave*.025);
      if(id==='dive_veil')game.oxygen=Math.max(72,game.oxygen-Math.floor(wave/3));
    }
    if(id==='orbit_flick')game.limit=Math.max(2,5-difficulty-Math.floor(wave/4));
    if(id==='hex_bloom')game.limit=Math.max(10,17-difficulty-Math.floor(wave/3));
    if(id==='patch_bay')game.limit=Math.max(game.solution.flat().length+4,game.limit-wave*3);
    if(config.revision>=6){
      if(id==='pulse_stage')game.window=Math.max(2,game.window-1);
      if(id==='dive_veil'&&wave>=2)game.oxygen=Math.max(65,game.oxygen-6-difficulty*2);
      if(id==='crystal_sort')game.quota=Math.min(game.items.length,game.quota+Math.min(3,1+Math.floor(wave/4)));
      if(id==='orbit_flick'&&wave>=2)game.radius=Math.max(10,game.radius-2);
      if(id==='patch_bay')game.limit=Math.max(game.solution.flat().length+3,game.limit-(3+difficulty*2));
      if(id==='crate_shift')game.limit=Math.max(game.solution.length+8,game.limit-5-difficulty);
      if(id==='hex_bloom'&&wave>=3)game.limit=Math.max(10,game.limit-1);
    }
    return game;
  }
  function finish(state,ending){
    outcome(state,state.cleared>0,state.points,{
      mode:'endless',ending,waves:state.cleared,difficulty:state.config.difficulty,
      ...(state.runStats||{}),
      ...(id==='canyon_rush'&&state.splits?{splits:state.splits}: {})
    });
  }
  function advance(state){
    const local=state.inner.result;
    if(!local)return;
    const factor=[0,1,1.22,1.5][state.config.difficulty];
    state.points+=Math.round((local.score+(local.won?state.wave*30:0))*factor);
    if(id==='dead_frequency')state.runStats={rescued:(state.runStats?.rescued||0)+local.stats.rescued,
      pulses:(state.runStats?.pulses||0)+local.stats.pulses,silent:(state.runStats?.silent||0)+local.stats.silent};
    if(id==='comet_relay'&&state.config.revision>=8)state.runStats={precise:(state.runStats?.precise||0)+local.stats.precise};
    if(id==='magnet_rift')state.runStats={cargo:(state.runStats?.cargo||0)+local.stats.caught,
      combo:Math.max(state.runStats?.combo||0,local.stats.combo),
      ...(state.config.revision>=9?{heavy:(state.runStats?.heavy||0)+local.stats.heavy}:{})};
    if(id==='dive_veil'&&state.config.revision>=7)state.runStats={scans:(state.runStats?.scans||0)+local.stats.scanned,
      relics:(state.runStats?.relics||0)+(local.won?local.stats.relic:0),
      ...(state.config.revision>=9?{rare:(state.runStats?.rare||0)+(local.won?local.stats.rare:0)}:{})};
    if(!local.won){finish(state,'loss');return;}
    state.cleared++;state.signal++;
    state.inner=spawn(state.config,++state.wave);
  }
  return {
    ...engine,maxTicks:RUN_TICKS,
    create(config){return {config,inner:spawn(config,1),wave:1,cleared:0,points:0,tick:0,signal:0,actionsTaken:0,precise:0,crossed:0,...(id==='canyon_rush'&&config.revision>=9?{splits:[]}: {})};},
    act(state,action,index){
      if(action==='bank'){
        if(!state.cleared&&!(id==='canyon_rush'&&state.points>0))return false;
        finish(state,'bank');return true;
      }
      if(engine.realtime)return false;
      if(!engine.act(state.inner,action,index))return false;
      state.actionsTaken++;advance(state);
      if(!state.result&&state.actionsTaken>=RUN_ACTIONS)finish(state,'limit');
      return true;
    },
    tick(state,input){
      state.tick++;
      const game=state.inner;
      const previous=game.signal;
      if(id==='canyon_rush'){
        const last=game.gates.at(-1),rng=game.rng;
        const tier=Math.floor((state.config.revision>=9?state.crossed:game.clean)/5);
        const previousIndex=game.index;
        game.gates.push({at:last.at+Math.max(state.config.revision>=6?47:56,94-tier*(state.config.revision>=6?4:3)),x:limit(last.x+rng(180)-90,55,305),
          width:Math.max(46,102-state.config.difficulty*9-tier*3)});
        engine.tick(game,input);
        if(game.index===previousIndex)game.gates.pop();
        else {
          const crossed=game.gates.shift();game.index=0;state.crossed++;
          if(game.last>0){
            const center=state.config.revision>=4&&Math.abs(game.x-crossed.x)<=crossed.width*.18;
            state.points+=90+Math.min(15,game.combo)*10+25*state.config.difficulty+(center?45:0);
            if(center)state.precise++;
            state.cleared=Math.floor(game.clean/5);
          }
          if(state.splits&&state.crossed%5===0)state.splits.push(state.points);
          state.wave=1+Math.floor(game.clean/5);
          if(!game.result&&game.clean&&game.clean%9===0&&game.last>0)game.hull=Math.min(5-state.config.difficulty,game.hull+1);
        }
        // The base campaign uses a short time limit. Its survival variant continues through it.
        if(game.result&&game.hull>0)delete game.result;
        if(game.hull<=0)finish(state,'loss');
      } else {
        engine.tick(game,input);advance(state);
      }
      if(game.signal!==previous)state.signal++;
      if(!state.result&&state.tick>=RUN_TICKS)finish(state,'limit');
    },
    view(state){
      const view=engine.view(state.inner);
      if(id==='canyon_rush'){
        view.metrics[1]=['Ворота',state.inner.clean];
        if(state.config.revision>=4)view.metrics.push(['По центру',state.precise]);
        if(state.splits)view.metrics.push(['Участок',state.splits.length+1]);
      }
      return {...view,metrics:[['Счёт',state.points],['Темп',state.wave],...view.metrics],
        status:view.status};
    }
  };
}
