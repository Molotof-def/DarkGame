'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const { pool,migrate }=require('../server/db');

// Use an empty disposable PostgreSQL database. The fixture never truncates or drops tables.
if(process.env.REBIRTH_TEST_UPGRADE!=='1'||!process.env.DATABASE_URL)throw Error('Use an empty test database and set REBIRTH_TEST_UPGRADE=1.');

async function verify(){
  const tables=await pool.query("SELECT COUNT(*)::int size FROM pg_tables WHERE schemaname='public'");
  assert.equal(tables.rows[0].size,0,'Fixture requires an empty database');
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'darkgames-v04-'));
  for(const name of ['001_baseline_v01.sql','002_v02_core.sql','003_v03.sql']){
    await fs.copyFile(path.join(__dirname,'..','migrations',name),path.join(dir,name));
  }
  assert.equal((await migrate(dir)).length,3);
  const old=424242;
  await pool.query("INSERT INTO players(telegram_id,first_name,level,xp,dark_tokens,rating,frame) VALUES($1,'Игрок v0.4',27,153,654,320,'cyan')",[old]);
  await pool.query("INSERT INTO matches(telegram_id,game,score) VALUES($1,'orbit_strike',905)",[old]);
  await pool.query("INSERT INTO player_games(telegram_id,game,plays,wins,best_score,total_score) VALUES($1,'orbit_strike',1,1,905,905)",[old]);
  await pool.query("INSERT INTO achievements(id,title,description) VALUES('compat','Старое достижение','Тест старой записи')");
  await pool.query("INSERT INTO player_achievements(telegram_id,achievement_id) VALUES($1,'compat')",[old]);
  await pool.query("INSERT INTO inventory(telegram_id,item_id,item_type) VALUES($1,'cyan','frame')",[old]);
  const applied=await migrate();
  assert.deepEqual(applied.map(file=>file.slice(0,3)),['004','005','006','007','008','009','010','011']);
  assert.equal((await pool.query('SELECT COUNT(*)::int AS count FROM referrals')).rows[0].count,0);
  const player=(await pool.query('SELECT level,xp,dark_tokens,rating,frame,privacy FROM players WHERE telegram_id=$1',[old])).rows[0];
  assert.deepEqual(player,{level:27,xp:153,dark_tokens:654,rating:320,frame:'cyan',privacy:'friends'});
  assert.equal((await pool.query("SELECT score FROM matches WHERE telegram_id=$1 AND game='orbit_strike'",[old])).rows[0].score,905);
  assert.equal((await pool.query("SELECT best_score FROM player_games WHERE telegram_id=$1 AND game='orbit_strike'",[old])).rows[0].best_score,905);
  assert.equal((await pool.query("SELECT COUNT(*)::int n FROM inventory WHERE telegram_id=$1 AND item_id='cyan'",[old])).rows[0].n,1);
  assert.equal((await pool.query("SELECT COUNT(*)::int n FROM player_achievements WHERE telegram_id=$1 AND achievement_id='compat'",[old])).rows[0].n,1);
  assert.deepEqual(await migrate(),[]);
  console.log('Обновление v0.4 → REBIRTH: существующая учётная запись, EXP, рейтинг, токены, матчи, рекорд, достижение, рамка и повторный запуск миграций проверены.');
}
verify().catch((error)=>{console.error(error);process.exitCode=1;}).finally(()=>pool.end());
