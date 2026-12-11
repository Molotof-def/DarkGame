import { endurance, originalGame, RUN_TICKS, RUN_ACTIONS } from './endless.mjs';
import { TOUCH_GAMES } from './touch-meta.mjs';
import { FRONTIER } from './frontier-meta.mjs';
import { GAMES } from './catalog.mjs';

const flight = new Set(['solar_sail','phase_courier']);
const touchArcades=new Set(['canyon_rush','pulse_stage','crystal_sort']);
const expansion=new Set(['dive_veil','hex_bloom']);
export const ENDLESS_REVISION = 9;
const games = {
  dead_frequency:['./dead-frequency.mjs','dead_frequency',8],
  foldline:['./foldline.mjs','foldline',12],
  ...Object.fromEntries(Object.entries(TOUCH_GAMES).map(([id,entry])=>[id,[id==='magnet_rift'?'./magnet-rift.mjs':id==='comet_relay'?'./comet-relay.mjs':expansion.has(id)?'./touch-expansion.mjs':touchArcades.has(id)?'./touch-arcades.mjs':'./touch-puzzles.mjs',id,entry[4]]])),
  ...Object.fromEntries(Object.entries(FRONTIER).map(([id,entry])=>[id,[flight.has(id)?'./frontier-flight.mjs':'./frontier-puzzles.mjs',id,entry[4]]])),
  void_survivor: ['./arcades.mjs','void_survivor',5],
  gravity_lab: ['./gravity.mjs',null,50],
  time_loop: ['./worlds.mjs','time_loop',4],
  orbital_colony: ['./strategy.mjs','orbital_colony',3],
  neon_drift: ['./arcades.mjs','neon_drift',3],
  quantum_shift: ['./worlds.mjs','quantum_shift',6],
  abyss_explorer: ['./arcades.mjs','abyss_explorer',4],
  circuit_architect: ['./circuit.mjs',null,12],
  echo_arena: ['./arcades.mjs','echo_arena',5],
  terra_forge: ['./strategy.mjs','terra_forge',5],
  glitch_dungeon: ['./dungeon.mjs',null,5],
  mirror_world: ['./worlds.mjs','mirror_world',4],
};
const variants = new Set(['scout','guardian','tech']);
export function options(id, input = {}) {
  if(!Object.hasOwn(GAMES,id))return null;
  const base=originalGame(id);
  const { level=1, difficulty=2, variant='scout', mode='campaign' } = input;
  if(!Number.isInteger(level)||level<1||level>games[base][2]||!Number.isInteger(difficulty)||difficulty<1||difficulty>3||!variants.has(variant))return null;
  if(mode!=='campaign'&&(id!=='circuit_architect'||!['daily','free'].includes(mode)))return null;
  if(base!==id)return {level:1,difficulty,variant,mode:'endless'};
  return { level,difficulty,variant,mode };
}
export const levelCount = (id) => games[originalGame(id)][2];
export async function getEngine(id) {
  const base=originalGame(id);
  const [file,name,maxLevel]=games[base];
  const module=await import(file);
  const engine=name ? module[name] : module;
  return base===id?engine:endurance(base,engine,maxLevel);
}
export async function replay(id, config, log, elapsed) {
  const engine=await getEngine(id);
  const state=engine.create(config);
  if(!Array.isArray(log)||log.length<1||log.length>(config.mode==='endless'?RUN_TICKS+1:2100)||config.mode==='free')return null;
  if(engine.realtime){
    let ticks=0;
    for(const [index,entry] of log.entries()){
      if(config.mode==='endless'&&entry?.[0]==='bank'){
        if(state.result||index!==log.length-1||entry.length!==1||!engine.act(state,'bank'))return null;
        break;
      }
      if(!Array.isArray(entry)||entry.length!==2)return null;
      const [mask, frames]=entry;
      if(!Number.isInteger(mask)||mask<0||mask>engine.allowedMask||!Number.isInteger(frames)||frames<1||(ticks+=frames)>engine.maxTicks)return null;
      if(ticks>Math.floor((elapsed+1200)/ (1000/30)))return null;
      for(let i=0;i<frames;i++){if(state.result)return null;engine.tick(state,mask);}
    }
  } else {
    if(log.length>(config.mode==='endless'?RUN_ACTIONS+1:240)||elapsed<Math.max(1300,log.length*85))return null;
    for(const entry of log){
      if(state.result||!Array.isArray(entry)||entry.length>2||typeof entry[0]!=='string'||!engine.act(state,entry[0],entry[1]))return null;
    }
  }
  return state.result||null;
}
