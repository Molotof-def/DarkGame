'use strict';
const crypto = require('node:crypto');
const {dayKey,nextDayStart} = require('./dates');

const metadata = {
  magnet_rift:'MAGNET RIFT', comet_relay:'COMET RELAY',
  dive_veil:'DIVE VEIL', hex_bloom:'HEX BLOOM',
  canyon_rush:'CANYON RUSH', pulse_stage:'PULSE STAGE', orbit_flick:'ORBIT FLICK',
  patch_bay:'PATCH BAY', crate_shift:'CRATE SHIFT', crystal_sort:'CRYSTAL SORT',
  solar_sail:'SOLAR SAIL', phase_courier:'PHASE COURIER', prism_vault:'PRISM VAULT',
  foundry_shift:'FOUNDRY SHIFT', junction_9:'JUNCTION 9', tidal_atlas:'TIDAL ATLAS',
  void_survivor: 'VOID SURVIVOR', gravity_lab: 'GRAVITY LAB', time_loop: 'TIME LOOP',
  orbital_colony: 'ORBITAL COLONY', neon_drift: 'NEON DRIFT', quantum_shift: 'QUANTUM SHIFT',
  abyss_explorer: 'ABYSS EXPLORER', circuit_architect: 'CIRCUIT ARCHITECT', echo_arena: 'ECHO ARENA',
  terra_forge: 'TERRA FORGE', glitch_dungeon: 'GLITCH DUNGEON', mirror_world: 'MIRROR WORLD',
};
const spotlight = ['magnet_rift','comet_relay','canyon_rush','pulse_stage','orbit_flick','patch_bay','crate_shift','crystal_sort','dive_veil','hex_bloom'].map(id=>id+'_run');
for(const id of spotlight){const base=id.slice(0,-4);metadata[id]=metadata[base];metadata[base]+=' · Архив';}
const ids = Object.keys(metadata);
let engine;
function loadEngine() {
  engine ??= import('../../public/js/rebirth/engine.mjs');
  return engine;
}

function dailyChallenge(now=new Date()){
  const day=dayKey(now);
  const number=Math.floor(Date.parse(day)/86400000);
  const game=spotlight[number%spotlight.length];
  return {day,game,name:metadata[game],difficulty:2,next:nextDayStart(now).toISOString()};
}

async function start(db, player, id, body) {
  const impl = await loadEngine();
  const challenge=body?.challengeDay===undefined?null:dailyChallenge();
  if(challenge&&(body.challengeDay!==challenge.day||id!==challenge.game))return {error:'Забег дня обновился. Открой его с главной.'};
  const config = impl.options(id,challenge?{difficulty:challenge.difficulty}:body);
  if (!config || config.mode === 'free') return null;
  const [unlocked, enabled] = await Promise.all([
    db.query('SELECT unlocked FROM campaign_progress WHERE telegram_id=$1 AND game=$2', [player,id]),
    db.query("SELECT name FROM platform_settings WHERE name IN ($1,'maintenance') AND NOT enabled", [id]),
  ]);
  if (enabled.rowCount) return { error: 'Игра временно недоступна' };
  if (config.mode === 'campaign' && config.level > (unlocked.rows[0]?.unlocked || 1)) return { error: 'Сначала пройди предыдущий этап' };
  config.seed = config.mode === 'daily' ? `circuit/${new Date().toISOString().slice(0,10)}` : crypto.randomUUID();
  if(challenge){config.challengeDay=challenge.day;config.seed='daily-run/'+challenge.day+'/'+id;}
  config.revision = config.mode==='endless'?impl.ENDLESS_REVISION:3;
  const external = { ...config };
  if (id === 'neon_drift') {
    const ghost = await db.query('SELECT variant,inputs AS log FROM race_replays WHERE telegram_id=$1 AND track=$2 AND difficulty=$3', [player,config.level,config.difficulty]);
    if (ghost.rowCount) external.ghost = ghost.rows[0];
  }
  return { state: { rebirth:config }, config:external };
}

async function settle(db, session, log, elapsed) {
  const impl = await loadEngine();
  const config = session.state.rebirth;
  const result = await impl.replay(session.game, config, log, elapsed);
  if (!result) return null;
  const maxLevel = impl.levelCount(session.game);
  const mastery = config.mode === 'campaign' && result.won ? Math.min(maxLevel,config.level+1) : 1;
  if (mastery > 1) {
    await db.query(`INSERT INTO campaign_progress(telegram_id,game,unlocked) VALUES($1,$2,$3)
      ON CONFLICT(telegram_id,game) DO UPDATE SET unlocked=GREATEST(campaign_progress.unlocked,EXCLUDED.unlocked)`,
      [session.telegram_id,session.game,mastery]);
  }
  if (session.game === 'neon_drift' && result.won) {
    await db.query(`INSERT INTO race_replays(telegram_id,track,difficulty,variant,ticks,inputs) VALUES($1,$2,$3,$4,$5,$6::jsonb)
      ON CONFLICT(telegram_id,track,difficulty) DO UPDATE SET variant=EXCLUDED.variant,ticks=EXCLUDED.ticks,inputs=EXCLUDED.inputs
      WHERE EXCLUDED.ticks < race_replays.ticks`, [session.telegram_id,config.level,config.difficulty,config.variant,result.stats.ticks,JSON.stringify(log)]);
  }
  result.stats.mode=config.mode;
  result.stats.difficulty=config.difficulty;
  if(config.challengeDay)result.stats.challengeDay=config.challengeDay;
  return result;
}


module.exports={ metadata,ids,spotlight,dailyChallenge,start,settle };
