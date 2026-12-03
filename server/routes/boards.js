'use strict';
const express = require('express');
const rateLimit = require('express-rate-limit');
const { pool,tx } = require('../db');
const P = require('../lib/progression');
const G = require('../lib/games');
const R = require('../lib/rebirth');
const {REWARD,botLink}=require('../lib/referrals');
const { weekKey } = require('../lib/dates');
const { ah,httpError,grant } = require('../lib/util');
const { notify,achievementContext,unlockAchievements } = require('../lib/finalize');

const router=express.Router();
const COLS='p.telegram_id,p.username,p.first_name,p.photo_url,p.level,p.rating,p.frame,p.title';
const blocks = `NOT EXISTS (SELECT 1 FROM player_blocks b WHERE (b.blocker=$1 AND b.blocked=p.telegram_id)
  OR (b.blocked=$1 AND b.blocker=p.telegram_id))`;
const friends = 'EXISTS (SELECT 1 FROM friends f WHERE f.telegram_id=$1 AND f.friend_id=p.telegram_id)';
const identifiable=(id)=>typeof id==='string'&&/^[1-9]\d{0,17}$/.test(id);
const shape=(r,i)=>({place:Number(r.place||i+1),id:String(r.telegram_id),name:r.first_name||'Игрок',
  username:r.username,photoUrl:r.photo_url,level:r.level,rating:r.rating,rank:P.rankFor(r.rating).id,frame:r.frame,title:r.title,value:Number(r.value),
  ...(r.online===undefined?{}:{online:r.online}),...(!r.friend_code?{}:{gameId:r.friend_code}) });

router.get('/leaderboard',ah(async(req,res)=>{
  const scope=['global','weekly','friends'].includes(req.query.scope)?req.query.scope:'global';
  const chosen=req.query.game;
  const game=typeof chosen==='string'&&(Object.hasOwn(G.GAMES,chosen)||Object.hasOwn(R.metadata,chosen))?chosen:null;
  const weekly=scope==='weekly', byGame=!weekly&&game;
  const source=weekly?'JOIN weekly_scores s ON s.telegram_id=p.telegram_id AND s.week_start=$2':
    byGame?'JOIN player_games s ON s.telegram_id=p.telegram_id AND s.game=$2 AND s.best_score>0':'';
  const value=weekly?'s.points':byGame?'s.best_score':'p.rating';
  const scoped=scope==='friends'?`AND (p.telegram_id=$1 OR ${friends})`:'';
  const rows=(await pool.query(`WITH visible AS (
    SELECT ${COLS}, ${value} AS value, RANK() OVER (ORDER BY ${value} DESC) place
    FROM players p ${source}
    WHERE NOT p.banned AND ${blocks} AND (p.telegram_id=$1 OR p.privacy<>'hidden') ${scoped}
  )
  SELECT * FROM visible WHERE place<=50 OR telegram_id=$1 ORDER BY place,telegram_id LIMIT 501`,source?[req.user.id,weekly?weekKey():game]:[req.user.id])).rows;
  const personal=rows.find((r)=>String(r.telegram_id)===String(req.user.id));
  res.json({scope,game,label:weekly?'очки недели':byGame?'лучший результат':'рейтинг',
    rows:rows.filter((r)=>r.place<=50).slice(0,50).map(shape),me:personal?{place:Number(personal.place),value:Number(personal.value)}:null,week:weekly?weekKey():undefined});
}));

const limiter=rateLimit({windowMs:60_000,max:15,keyGenerator:(req)=>String(req.user.id),
  handler:(_req,res)=>res.status(429).json({error:'Слишком много попыток'})});
async function lockPair(c,a,b) {
  return c.query('SELECT telegram_id,first_name FROM players WHERE telegram_id IN($1,$2) AND NOT banned ORDER BY telegram_id FOR UPDATE',[a,b]);
}
async function blocked(c,a,b) {
  return (await c.query('SELECT 1 FROM player_blocks WHERE (blocker=$1 AND blocked=$2) OR (blocked=$1 AND blocker=$2)',[a,b])).rowCount>0;
}

router.get('/referrals',ah(async(req,res)=>{
  const {rows:[counts]}=await pool.query(`SELECT COUNT(*)::int AS joined,
    COUNT(*) FILTER (WHERE qualified_at IS NOT NULL AND claimed_at IS NULL)::int AS ready,
    COUNT(*) FILTER (WHERE claimed_at IS NOT NULL)::int AS claimed
    FROM referrals WHERE inviter_id=$1`,[req.user.id]);
  res.json({...counts,reward:REWARD,link:botLink('r_',req.player.friend_code)});
}));
router.post('/referrals/claim',limiter,ah(async(req,res)=>{
  const amount=await tx(async c=>{
    await c.query('SELECT 1 FROM players WHERE telegram_id=$1 FOR UPDATE',[req.user.id]);
    const {rowCount}=await c.query(`UPDATE referrals SET claimed_at=NOW()
      WHERE inviter_id=$1 AND qualified_at IS NOT NULL AND claimed_at IS NULL`,[req.user.id]);
    const tokens=rowCount*REWARD;
    if(tokens)await c.query('UPDATE players SET dark_tokens=dark_tokens+$2 WHERE telegram_id=$1',[req.user.id,tokens]);
    return tokens;
  });
  res.json({tokens:amount});
}));

router.get('/friends',ah(async(req,res)=>{
  const r=await pool.query(`SELECT ${COLS},p.friend_code,(p.privacy<>'hidden' AND p.last_seen>NOW()-INTERVAL '3 minutes') online
    FROM friends f JOIN players p ON p.telegram_id=f.friend_id
    WHERE f.telegram_id=$1 AND NOT p.banned AND ${blocks} ORDER BY p.rating DESC`,[req.user.id]);
  res.json(r.rows.map((x,i)=>shape({...x,value:x.rating},i)));
}));
router.get('/friends/requests',ah(async(req,res)=>{
  const r=await pool.query(`SELECT ${COLS},q.created_at,p.friend_code FROM friend_requests q JOIN players p ON p.telegram_id=q.sender
    WHERE q.recipient=$1 AND q.status='pending' AND NOT p.banned AND ${blocks} ORDER BY q.created_at DESC LIMIT 100`,[req.user.id]);
  res.json(r.rows.map((p,i)=>shape({...p,value:p.rating},i)));
}));
router.get('/friends/search',limiter,ah(async(req,res)=>{
  const id=typeof req.query.id==='string'?req.query.id.trim().replace(/^@/,''):'';
  if(!/^[a-z0-9_]{3,40}$/i.test(id))throw httpError(400,'Введи игровой ID или @username');
  const r=await pool.query(`SELECT ${COLS},p.friend_code FROM players p WHERE (p.friend_code=upper($2) OR lower(p.username)=lower($2))
    AND NOT p.banned AND p.privacy<>'hidden' AND ${blocks} ORDER BY (p.friend_code=upper($2)) DESC LIMIT 1`,[req.user.id,id]);
  if(!r.rowCount)throw httpError(404,'Игрок не найден');
  res.json(shape({...r.rows[0],value:r.rows[0].rating},0));
}));
router.post('/friends/add',limiter,ah(async(req,res)=>{
  const raw=typeof req.body?.code==='string'?req.body.code.trim().replace(/^@/,'').replace(/^f_/i,''):'';
  if(!/^[a-z0-9_]{3,40}$/i.test(raw))throw httpError(400,'Введи игровой ID или @username');
  const me=req.user.id;
  const target=await tx(async(c)=>{
    const target=(await c.query('SELECT telegram_id,first_name FROM players WHERE (friend_code=upper($1) OR lower(username)=lower($1)) AND NOT banned ORDER BY (friend_code=upper($1)) DESC LIMIT 1',[raw])).rows[0];
    if(!target||await blocked(c,me,target.telegram_id))throw httpError(404,'Игрок не найден');
    const other=target.telegram_id;
    if(String(other)===String(me))throw httpError(400,'Нельзя добавить себя');
    if((await lockPair(c,me,other)).rowCount!==2||await blocked(c,me,other))throw httpError(404,'Игрок не найден');
    if((await c.query('SELECT 1 FROM friends WHERE telegram_id=$1 AND friend_id=$2',[me,other])).rowCount)throw httpError(409,'Этот игрок уже в друзьях');
    const open=(await c.query("SELECT 1 FROM friend_requests WHERE sender=$2 AND recipient=$1 AND status='pending'",[me,other])).rowCount;
    if(open)throw httpError(409,'У тебя уже есть входящая заявка от этого игрока');
    const result=await c.query(`INSERT INTO friend_requests(sender,recipient) VALUES($1,$2)
      ON CONFLICT(sender,recipient) DO UPDATE SET status='pending',created_at=NOW()
      WHERE friend_requests.status='accepted' OR (friend_requests.status='declined' AND friend_requests.created_at<NOW()-INTERVAL '1 day')
      RETURNING sender`,[me,other]);
    if(!result.rowCount)throw httpError(409,'Заявка уже отправлена или недавно отклонена');
    await notify(c,other,'friend','Заявка в друзья',`${req.player.first_name||'Игрок'} хочет добавить тебя в друзья.`);
    return target;
  });
  res.status(201).json({ok:true,name:target.first_name,pending:true});
}));
router.post('/friends/requests/:id',ah(async(req,res)=>{
  const me=req.user.id,other=req.params.id,accept=req.body?.accept;
  if(!identifiable(other)||String(me)===other||typeof accept!=='boolean')throw httpError(400,'Некорректная заявка');
  await tx(async(c)=>{
    const pair=await lockPair(c,me,other);
    if(pair.rowCount!==2||await blocked(c,me,other))throw httpError(404,'Заявка недоступна');
    const r=await c.query("UPDATE friend_requests SET status=$3,created_at=NOW() WHERE sender=$2 AND recipient=$1 AND status='pending' RETURNING sender",[me,other,accept?'accepted':'declined']);
    if(!r.rowCount)throw httpError(404,'Заявка не найдена');
    if(!accept)return;
    const count=await c.query('SELECT telegram_id,COUNT(*)::int n FROM friends WHERE telegram_id IN($1,$2) GROUP BY telegram_id',[me,other]);
    if(count.rows.some((row)=>row.n>=200))throw httpError(409,'Достигнут лимит друзей');
    await c.query('INSERT INTO friends(telegram_id,friend_id) VALUES($1,$2),($2,$1) ON CONFLICT DO NOTHING',[me,other]);
    await notify(c,other,'friend','Заявка принята',`${req.player.first_name||'Игрок'} теперь в списке друзей.`);
    for(const user of pair.rows){
      const p=(await c.query('SELECT level,rating FROM players WHERE telegram_id=$1',[user.telegram_id])).rows[0];
      const ctx=await achievementContext(c,user.telegram_id,p,null);
      for(const earned of await unlockAchievements(c,user.telegram_id,ctx)){
        await grant(c,user.telegram_id,earned);
        await notify(c,user.telegram_id,'achievement','Достижение разблокировано',earned.title);
      }
    }
  });
  res.json({ok:true});
}));
router.delete('/friends/:id',ah(async(req,res)=>{
  if(!identifiable(req.params.id))throw httpError(400,'Некорректный игрок');
  await tx(async(c)=>{
    await lockPair(c,req.user.id,req.params.id);
    await c.query('DELETE FROM friends WHERE (telegram_id=$1 AND friend_id=$2) OR (telegram_id=$2 AND friend_id=$1)',[req.user.id,req.params.id]);
  });
  res.json({ok:true});
}));
router.get('/blocks',ah(async(req,res)=>{
  res.json((await pool.query('SELECT p.telegram_id::text id,p.first_name name FROM player_blocks b JOIN players p ON p.telegram_id=b.blocked WHERE b.blocker=$1 ORDER BY b.blocked_at DESC',[req.user.id])).rows);
}));
router.post('/blocks/:id',ah(async(req,res)=>{
  const me=req.user.id,other=req.params.id;
  if(!identifiable(other)||String(me)===other)throw httpError(400,'Некорректный игрок');
  await tx(async(c)=>{
    if((await lockPair(c,me,other)).rowCount!==2)throw httpError(404,'Игрок не найден');
    await c.query('INSERT INTO player_blocks(blocker,blocked) VALUES($1,$2) ON CONFLICT DO NOTHING',[me,other]);
    await c.query("UPDATE friend_requests SET status='declined',created_at=NOW() WHERE ((sender=$1 AND recipient=$2) OR (sender=$2 AND recipient=$1)) AND status='pending'",[me,other]);
  });
  res.json({ok:true});
}));
router.delete('/blocks/:id',ah(async(req,res)=>{
  if(!identifiable(req.params.id))throw httpError(400,'Некорректный игрок');
  await pool.query('DELETE FROM player_blocks WHERE blocker=$1 AND blocked=$2',[req.user.id,req.params.id]);
  res.json({ok:true});
}));

module.exports=router;
