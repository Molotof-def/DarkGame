'use strict';
const { httpError, grant } = require('./util');
const catalog = require('./catalog');

const alive = (db) => db.query('SELECT * FROM seasons WHERE starts_at<=NOW() AND ends_at>NOW() ORDER BY starts_at DESC LIMIT 1').then((r)=>r.rows[0]);
const prizeTypes = new Set(['avatar','frame','background','title','theme','collection','effect','skin']);
const codePattern = /^[A-Z0-9][A-Z0-9_-]{2,31}$/;
const valid = (value,min,max) => Number.isInteger(value) && value>=min && value<=max;
function parseReward(raw, allowSeasonXp = true) {
  if (!raw || typeof raw!=='object' || Array.isArray(raw)) throw httpError(400,'Некорректная награда');
  const tokens=raw.tokens??0, xp=raw.xp??0, seasonXp=raw.seasonXp??0;
  if (!valid(tokens,0,100000)||!valid(xp,0,100000)||!valid(seasonXp,0,allowSeasonXp?5000:0)) throw httpError(400,'Некорректное количество');
  const item=raw.item;
  if(item && (!prizeTypes.has(item.type)||typeof item.id!=='string'||!(/^[a-z0-9][a-z0-9_-]{1,63}$/.test(item.id) || item.type==='title'&&catalog.find('title',item.id)))) throw httpError(400,'Некорректный предмет');
  if(item && item.type!=='collection' && !catalog.ITEMS.some((entry)=>entry.id===item.id && entry.type===item.type)) throw httpError(400,'Предмет не найден в каталоге');
  if(!tokens&&!xp&&!seasonXp&&!item)throw httpError(400,'Укажи награду');
  return { tokens,xp,seasonXp,...(item?{item:{id:item.id,type:item.type}}:{}) };
}
async function seasonXp(c,id,amount) {
  if(!amount)return;
  const season = await alive(c);
  if(!season) return;
  await c.query(`INSERT INTO season_progress(season_id,telegram_id,xp) VALUES($1,$2,$3)
    ON CONFLICT(season_id,telegram_id) DO UPDATE SET xp=LEAST(5000,season_progress.xp+EXCLUDED.xp)`, [season.id,id,amount]);
}
async function give(c,id,reward) {
  if(reward.tokens || reward.xp) await grant(c,id,reward);
  if(reward.seasonXp) await seasonXp(c,id,reward.seasonXp);
  if(reward.item)await c.query('INSERT INTO inventory(telegram_id,item_id,item_type) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[id,reward.item.id,reward.item.type]);
}
function label(reward) {
  if(reward.item){
    const {type,id}=reward.item;
    const signal=/^signal-(\d+)$/.exec(id);
    return catalog.find(type,id)?.name||(type==='collection'&&signal?`Сигнальный модуль ${signal[1]}`:id);
  }
  return [reward.tokens&&`${reward.tokens} DarkToken`,reward.xp&&`${reward.xp} EXP`,reward.seasonXp&&`${reward.seasonXp} EXP сезона`].filter(Boolean).join(' · ');
}

module.exports={ alive, parseReward, seasonXp, give, label, valid, codePattern };
