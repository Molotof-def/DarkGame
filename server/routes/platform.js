'use strict';
const express = require('express');
const rateLimit = require('express-rate-limit');
const { pool,tx } = require('../db');
const { ah,httpError } = require('../lib/util');
const Season = require('../lib/season');
const R = require('../lib/rebirth');
const C = require('../lib/catalog');

const router=express.Router();
const admin=express.Router();
const limited=rateLimit({ windowMs:60_000, max:8, keyGenerator:(req)=>String(req.user.id),
  handler:(_req,res)=>res.status(429).json({error:'Слишком много попыток'}) });
const text = (value,max) => typeof value==='string'?value.trim().slice(0,max):'';
const identity = (value) => typeof value==='string' && /^[1-9]\d{0,17}$/.test(value);
const iso = (value) => typeof value==='string' && value.length<40 && Number.isFinite(Date.parse(value)) ? new Date(value) : null;
const audit=(c,id,action,data)=>c.query('INSERT INTO admin_audit(admin_id,action,details) VALUES($1,$2,$3::jsonb)',[id,action,JSON.stringify(data)]);

router.get('/season',ah(async(req,res)=>{
  const active=await Season.alive(pool);
  const history=(await pool.query('SELECT id,name,description,starts_at,ends_at FROM seasons WHERE ends_at<=NOW() ORDER BY ends_at DESC LIMIT 20')).rows;
  if(!active)return res.json({active:null,history});
  const [progress,rewards]=await Promise.all([
    pool.query('SELECT xp FROM season_progress WHERE season_id=$1 AND telegram_id=$2',[active.id,req.user.id]),
    pool.query(`SELECT r.tier,r.reward,c.tier IS NOT NULL claimed FROM season_rewards r LEFT JOIN season_claims c
      ON c.season_id=r.season_id AND c.tier=r.tier AND c.telegram_id=$2 WHERE r.season_id=$1 ORDER BY r.tier`,[active.id,req.user.id]),
  ]);
  const xp=progress.rows[0]?.xp||0;
  res.json({active,history,progress:{xp,level:Math.floor(xp/100)},rewards:rewards.rows.map(({tier,reward,claimed})=>
    ({tier,name:Season.label(reward),claimed,item:reward.item||null,tokens:reward.tokens||0,xp:reward.xp||0,seasonXp:reward.seasonXp||0}))});
}));

async function claimSeason(id,seasonId,tier) {
  return tx(async(c)=>{
    await c.query('SELECT telegram_id FROM players WHERE telegram_id=$1 FOR UPDATE',[id]);
    const season=await Season.alive(c);
    if(!season)throw httpError(404,'Сезон завершён');
    if(seasonId!=null&&String(season.id)!==String(seasonId))throw httpError(409,'Открылся новый сезон. Обнови пропуск.');
    const xp=(await c.query('SELECT xp FROM season_progress WHERE season_id=$1 AND telegram_id=$2',[season.id,id])).rows[0]?.xp||0;
    const level=Math.floor(xp/100);
    if(tier&&tier>level)throw httpError(409,'Не хватает сезонного опыта');
    const {rows}=await c.query(`WITH claimed AS (
      INSERT INTO season_claims(season_id,telegram_id,tier)
      SELECT season_id,$2,tier FROM season_rewards
      WHERE season_id=$1 AND tier<=$3 AND ($4::int IS NULL OR tier=$4)
      ON CONFLICT DO NOTHING RETURNING tier
    )
    SELECT r.tier,r.reward FROM claimed c JOIN season_rewards r ON r.season_id=$1 AND r.tier=c.tier ORDER BY r.tier`,
    [season.id,id,level,tier]);
    if(tier&&!rows.length){
      if(!(await c.query('SELECT 1 FROM season_rewards WHERE season_id=$1 AND tier=$2',[season.id,tier])).rowCount)throw httpError(404,'Награда не найдена');
      throw httpError(409,'Награда уже получена');
    }
    for(const row of rows)await Season.give(c,id,row.reward);
    return rows;
  });
}

router.post('/season/claim',ah(async(req,res)=>{
  const {tier,seasonId}=req.body||{};
  if(!Season.valid(tier,1,50))throw httpError(400,'Некорректный уровень пропуска');
  const [row]=await claimSeason(req.user.id,seasonId,tier);
  res.json({ok:true,reward:row.reward});
}));

router.post('/season/claim-all',limited,ah(async(req,res)=>{
  const seasonId=req.body?.seasonId;
  if(!identity(seasonId))throw httpError(400,'Открой активный пропуск');
  const rewards=await claimSeason(req.user.id,seasonId,null);
  res.json({ok:true,tiers:rewards.map(({tier})=>tier)});
}));

router.post('/promo/redeem',limited,ah(async(req,res)=>{
  const code=text(req.body?.code,33).toUpperCase(),id=req.user.id;
  if(!Season.codePattern.test(code))throw httpError(400,'Укажи промокод');
  const reward=await tx(async(c)=>{
    const codeRow=(await c.query('SELECT * FROM promo_codes WHERE code=$1 AND expires_at>NOW() FOR UPDATE',[code])).rows[0];
    if(!codeRow||codeRow.used>=codeRow.max_uses||(codeRow.only_player&&String(codeRow.only_player)!==String(id)))throw httpError(404,'Промокод недоступен');
    const player=(await c.query('SELECT level FROM players WHERE telegram_id=$1 FOR UPDATE',[id])).rows[0];
    if(player.level<codeRow.min_level)throw httpError(409,'Пока не хватает уровня');
    if(codeRow.reward.seasonXp && !await Season.alive(c))throw httpError(409,'Сезонный опыт сейчас недоступен');
    const r=await c.query('INSERT INTO promo_claims(code,telegram_id) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING code',[code,id]);
    if(!r.rowCount)throw httpError(409,'Промокод уже активирован');
    await c.query('UPDATE promo_codes SET used=used+1 WHERE code=$1',[code]);
    await Season.give(c,id,codeRow.reward);
    return codeRow.reward;
  });
  res.json({ok:true,reward:Season.label(reward)});
}));

router.get('/news',ah(async(_req,res)=>{
  const r=await pool.query('SELECT id,title,body,kind,starts_at,ends_at FROM platform_news WHERE starts_at<=NOW() AND (ends_at IS NULL OR ends_at>NOW()) ORDER BY starts_at DESC LIMIT 20');
  res.json({items:r.rows});
}));

router.post('/feedback',limited,ah(async(req,res)=>{
  const message=text(req.body?.message,1500);
  if(message.length<5)throw httpError(400,'Напиши хотя бы 5 символов');
  await pool.query('INSERT INTO feedback(telegram_id,message) VALUES($1,$2)',[req.user.id,message]);
  res.status(201).json({ok:true});
}));

router.get('/account/preferences',ah(async(req,res)=>{
  const {privacy,theme,favorite_game}=req.player;
  res.json({privacy,theme,favoriteGame:favorite_game});
}));

router.post('/account/preferences',ah(async(req,res)=>{
  const {privacy=req.player.privacy,theme=req.player.theme,favoriteGame=req.player.favorite_game}=req.body||{};
  if(!['public','friends','hidden'].includes(privacy)||!C.find('theme',theme)||
    (favoriteGame!==null&&(typeof favoriteGame!=='string'||!Object.hasOwn(R.metadata,favoriteGame))))throw httpError(400,'Некорректные настройки');
  await tx(async c=>{
    await c.query('SELECT 1 FROM players WHERE telegram_id=$1 FOR UPDATE',[req.user.id]);
    if(C.find('theme',theme).price>0 && !(await c.query("SELECT 1 FROM inventory WHERE telegram_id=$1 AND item_type='theme' AND item_id=$2",[req.user.id,theme])).rowCount)throw httpError(403,'Тема не получена');
    await c.query('UPDATE players SET privacy=$2,theme=$3,favorite_game=$4 WHERE telegram_id=$1',[req.user.id,privacy,theme,favoriteGame]);
    await c.query("UPDATE inventory SET equipped=item_id=$2 WHERE telegram_id=$1 AND item_type='theme'",[req.user.id,theme]);
  });
  res.json({ok:true,privacy,theme,favoriteGame});
}));

router.get('/collection',ah(async(req,res)=>{
  const [items,planets,finds]=await Promise.all([
    pool.query('SELECT item_id,item_type,equipped FROM inventory WHERE telegram_id=$1 ORDER BY item_type,item_id',[req.user.id]),
    pool.query("SELECT id,played_at, stats->'planet' AS tiles FROM matches WHERE telegram_id=$1 AND game='terra_forge' AND stats ? 'planet' ORDER BY id DESC LIMIT 30",[req.user.id]),
    pool.query("SELECT DISTINCT jsonb_array_elements_text(stats->'finds') AS item FROM matches WHERE telegram_id=$1 AND game='abyss_explorer' AND jsonb_typeof(stats->'finds')='array'",[req.user.id]),
  ]);
  res.json({items:items.rows.map(item=>({...item,name:Season.label({item:{type:item.item_type,id:item.item_id}})})),planets:planets.rows,finds:finds.rows.map((row)=>row.item)});
}));

admin.post('/promos',ah(async(req,res)=>{
  const code=text(req.body?.code,33).toUpperCase(), expires=iso(req.body?.expiresAt);
  const {maxUses=1,minLevel=1,onlyPlayer=null}=req.body||{};
  if(!Season.codePattern.test(code)||!expires||expires<=new Date()||!Season.valid(maxUses,1,100000)||
    !Season.valid(minLevel,1,200)||(onlyPlayer!==null&&!identity(onlyPlayer)))throw httpError(400,'Проверь код, дату и ограничения');
  const reward=Season.parseReward(req.body.reward);
  await tx(async(c)=>{
    if(onlyPlayer&&!(await c.query('SELECT 1 FROM players WHERE telegram_id=$1',[onlyPlayer])).rowCount)throw httpError(404,'Игрок не найден');
    const r=await c.query('INSERT INTO promo_codes(code,reward,expires_at,max_uses,min_level,only_player) VALUES($1,$2::jsonb,$3,$4,$5,$6) ON CONFLICT DO NOTHING RETURNING code',
      [code,JSON.stringify(reward),expires,maxUses,minLevel,onlyPlayer]);
    if(!r.rowCount)throw httpError(409,'Такой код уже существует');
    await audit(c,req.user.id,'promo_create',{code,maxUses,minLevel});
  });
  res.status(201).json({ok:true});
}));

admin.get('/promos',ah(async(_req,res)=>{
  const r=await pool.query('SELECT code,expires_at,max_uses,used,min_level,only_player FROM promo_codes ORDER BY created_at DESC LIMIT 100');
  res.json(r.rows);
}));
admin.post('/seasons',ah(async(req,res)=>{
  const name=text(req.body?.name,80),description=text(req.body?.description,400),starts=iso(req.body?.startsAt);
  if(!name||!description||!starts||starts.getTime()<Date.now()-60_000)throw httpError(400,'Нужны название, описание и время начала');
  const id=await tx(async(c)=>{
    await c.query('SELECT pg_advisory_xact_lock(3091,1)');
    const duplicate=await c.query("SELECT 1 FROM seasons WHERE starts_at<$1::timestamptz+INTERVAL '720 hours' AND ends_at>$1",[starts]);
    if(duplicate.rowCount)throw httpError(409,'Сезон пересекается с существующим');
    const s=(await c.query("INSERT INTO seasons(name,description,starts_at,ends_at) VALUES($1,$2,$3::timestamptz,$3+INTERVAL '720 hours') RETURNING id",[name,description,starts])).rows[0];
    await c.query(`INSERT INTO season_rewards(season_id,tier,reward)
      SELECT $1,n,CASE WHEN n%5=0 THEN jsonb_build_object('item',jsonb_build_object('type','collection','id','season-'||$1::text||'-'||n))
      ELSE jsonb_build_object('tokens',10+n) END FROM generate_series(1,50) n`,[s.id]);
    await audit(c,req.user.id,'season_create',{id:s.id,name});
    return s.id;
  });
  res.status(201).json({ok:true,id});
}));

admin.get('/seasons',ah(async(_req,res)=>{
  const r=await pool.query('SELECT id,name,starts_at,ends_at FROM seasons ORDER BY starts_at DESC LIMIT 100');
  res.json(r.rows);
}));

admin.post('/seasons/:id/reward',ah(async(req,res)=>{
  const {id}=req.params,{tier}=req.body||{};
  if(!identity(id)||!Season.valid(tier,1,50))throw httpError(400,'Некорректный сезон или уровень');
  const reward=Season.parseReward(req.body.reward,false);
  await tx(async(c)=>{
    const r=await c.query(`UPDATE season_rewards SET reward=$3::jsonb FROM seasons
      WHERE season_rewards.season_id=seasons.id AND seasons.id=$1 AND tier=$2 AND seasons.starts_at>NOW() RETURNING tier`,[id,tier,JSON.stringify(reward)]);
    if(!r.rowCount)throw httpError(409,'Можно редактировать награды будущего сезона');
    await audit(c,req.user.id,'season_reward',{id,tier});
  });
  res.json({ok:true});
}));

admin.post('/news',ah(async(req,res)=>{
  const title=text(req.body?.title,80),body=text(req.body?.body,1000),kind=req.body?.kind||'news';
  const starts=req.body?.startsAt?iso(req.body.startsAt):new Date();
  const ends=req.body?.endsAt?iso(req.body.endsAt):null;
  if(!title||!body||!starts||(req.body?.endsAt&&!ends)||(ends&&ends<=starts)||!['news','event'].includes(kind))throw httpError(400,'Некорректное объявление');
  await tx(async(c)=>{
    await c.query('INSERT INTO platform_news(title,body,kind,starts_at,ends_at) VALUES($1,$2,$3,$4,$5)',[title,body,kind,starts,ends]);
    await audit(c,req.user.id,'news_publish',{title,kind});
  });
  res.status(201).json({ok:true});
}));

admin.get('/switches',ah(async(_req,res)=>{
  const disabled=new Set((await pool.query('SELECT name FROM platform_settings WHERE NOT enabled')).rows.map((r)=>r.name));
  res.json(['maintenance',...R.ids].map((id)=>({id,name:R.metadata[id]||'Доступ к играм',enabled:!disabled.has(id)})));
}));

admin.post('/switches/:id',ah(async(req,res)=>{
  const {id}=req.params,enabled=req.body?.enabled;
  if((id!=='maintenance'&&!Object.hasOwn(R.metadata,id))||typeof enabled!=='boolean')throw httpError(400,'Некорректная настройка');
  await tx(async(c)=>{
    await c.query('INSERT INTO platform_settings(name,enabled) VALUES($1,$2) ON CONFLICT(name) DO UPDATE SET enabled=EXCLUDED.enabled',[id,enabled]);
    await audit(c,req.user.id,'switch',{id,enabled});
  });
  res.json({ok:true});
}));

admin.get('/errors',ah(async(_req,res)=>res.json((await pool.query('SELECT * FROM platform_errors ORDER BY id DESC LIMIT 100')).rows)));
admin.get('/feedback',ah(async(_req,res)=>res.json((await pool.query('SELECT * FROM feedback ORDER BY id DESC LIMIT 100')).rows)));
admin.post('/players/:id/item',ah(async(req,res)=>{
  const {id}=req.params,reason=text(req.body?.reason,200);
  const reward=Season.parseReward({item:req.body?.item},false);
  if(!identity(id)||!reason)throw httpError(400,'Укажи игрока и причину');
  await tx(async(c)=>{
    if(!(await c.query('SELECT 1 FROM players WHERE telegram_id=$1 FOR UPDATE',[id])).rowCount)throw httpError(404,'Игрок не найден');
    await Season.give(c,id,reward);
    await audit(c,req.user.id,'item_grant',{id,reason,item:reward.item});
  });
  res.json({ok:true});
}));

admin.get('/missions',ah(async(_req,res)=>{
  res.json((await pool.query('SELECT * FROM scheduled_missions ORDER BY starts_at DESC LIMIT 50')).rows);
}));
admin.post('/missions',ah(async(req,res)=>{
  const raw=req.body||{};
  const title=text(raw.title,80),description=text(raw.description,250),starts=iso(raw.startsAt),ends=iso(raw.endsAt);
  const metrics=['games','wins','score_sum','daily_claims',...R.ids.flatMap((id)=>['plays_'+id,'wins_'+id])];
  if(!title||!description||!starts||!ends||ends<=starts||!['daily','weekly'].includes(raw.type)||!metrics.includes(raw.metric)||
    !Season.valid(raw.target,1,100000)||!Season.valid(raw.tokens,0,1000)||!Season.valid(raw.xp,0,1000))throw httpError(400,'Проверь поля задания');
  await tx(async(c)=>{
    const row=(await c.query(`INSERT INTO scheduled_missions(title,description,type,metric,target,tokens,xp,starts_at,ends_at)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,[title,description,raw.type,raw.metric,raw.target,raw.tokens,raw.xp,starts,ends])).rows[0];
    await audit(c,req.user.id,'mission_create',{id:row.id,title});
  });
  res.status(201).json({ok:true});
}));
admin.post('/missions/:id/enabled',ah(async(req,res)=>{
  const {id}=req.params,enabled=req.body?.enabled;
  if(!identity(id)||typeof enabled!=='boolean')throw httpError(400,'Некорректное задание');
  await tx(async(c)=>{
    const update=await c.query('UPDATE scheduled_missions SET enabled=$2 WHERE id=$1 RETURNING id',[id,enabled]);
    if(!update.rowCount)throw httpError(404,'Задание не найдено');
    await audit(c,req.user.id,'mission_toggle',{id,enabled});
  });
  res.json({ok:true});
}));

module.exports={router,admin};
