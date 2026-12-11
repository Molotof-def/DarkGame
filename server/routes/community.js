'use strict';
const express=require('express');
const {randomBytes}=require('node:crypto');
const {pool,tx}=require('../db');
const {ah,httpError}=require('../lib/util');
const {weekKey}=require('../lib/dates');
const {ROUTE}=require('../lib/clubs');
const {label}=require('../lib/season');
const router=express.Router();

router.get('/community',ah(async(req,res)=>{
  const id=req.user.id,week=weekKey();
  const {rows:[club]}=await pool.query(`SELECT c.id,c.name,c.code FROM game_clubs c JOIN game_club_members m ON c.id=m.club WHERE m.player=$1`,[id]);
  const [roster,legs,feed,duels]=await Promise.all([
    club?pool.query('SELECT COUNT(*)::int count FROM game_club_members WHERE club=$1',[club.id]):{rows:[]},
    club?pool.query('SELECT leg,player=$3 AS mine FROM game_club_legs WHERE club=$1 AND week=$2 ORDER BY leg',[club.id,week,id]):{rows:[]},
    pool.query(`SELECT m.game,m.score,p.first_name name,s.slug,m.played_at,
      sess.state ? 'publicReplay' AS replay, m.stats ? 'duel' AS duel
      FROM friends f JOIN players p ON p.telegram_id=f.friend_id
      JOIN matches m ON m.telegram_id=p.telegram_id JOIN result_shares s ON s.match_id=m.id
      JOIN game_sessions sess ON sess.id=m.session_id
      WHERE f.telegram_id=$1 AND NOT p.banned AND p.privacy<>'hidden' AND NOT EXISTS (
        SELECT 1 FROM player_blocks b WHERE (b.blocker=$1 AND b.blocked=p.telegram_id) OR (b.blocked=$1 AND b.blocker=p.telegram_id))
      ORDER BY m.played_at DESC LIMIT 25`,[id]),
    pool.query(`SELECT m.game,m.score,origin.score target,m.telegram_id=$1 AS mine,
        other.telegram_id AS opponent,other.first_name name,r.slug
      FROM matches m JOIN game_sessions gs ON gs.id=m.session_id
      JOIN result_shares r ON r.slug=gs.state->'rebirth'->'duel'->>'slug'
      JOIN matches origin ON r.match_id=origin.id
      JOIN players other ON other.telegram_id=CASE WHEN m.telegram_id=$1 THEN origin.telegram_id ELSE m.telegram_id END
      WHERE (m.telegram_id=$1 OR origin.telegram_id=$1) AND m.telegram_id<>origin.telegram_id
        AND NOT other.banned AND other.privacy<>'hidden' AND NOT EXISTS (
          SELECT 1 FROM player_blocks b WHERE (b.blocker=$1 AND b.blocked=other.telegram_id)
            OR (b.blocked=$1 AND b.blocker=other.telegram_id))
      ORDER BY m.played_at DESC LIMIT 40`,[id]),
  ]);
  if(club){club.count=roster.rows[0].count;club.legs=legs.rows;}
  res.json({club:club||null,route:ROUTE,week,feed:feed.rows,duels:duels.rows});
}));

router.post('/community/club',ah(async(req,res)=>{
  const {name,code}=req.body||{},player=req.user.id;
  await tx(async db=>{
    await db.query('SELECT pg_advisory_xact_lock($1::bigint)',[player]);
    if((await db.query('SELECT 1 FROM game_club_members WHERE player=$1',[player])).rowCount)throw httpError(409,'Ты уже в клубе');
    let club;
    if(code!==undefined){
      if(typeof code!=='string'||!/^[A-F0-9]{12}$/i.test(code.trim()))throw httpError(400,'Проверь код клуба');
      ({rows:[club]}=await db.query('SELECT id FROM game_clubs WHERE code=$1 FOR UPDATE',[code.trim().toUpperCase()]));
      if(!club)throw httpError(404,'Клуб с таким кодом не найден');
      const {rows:[count]}=await db.query('SELECT COUNT(*)::int count FROM game_club_members WHERE club=$1',[club.id]);
      if(count.count>=8)throw httpError(409,'В клубе уже восемь игроков');
    }else{
      const title=typeof name==='string'?name.trim():'';
      if(!/^[\p{L}\p{N} _-]{3,28}$/u.test(title))throw httpError(400,'Введи название из 3–28 букв и цифр');
      ({rows:[club]}=await db.query('INSERT INTO game_clubs(name,code) VALUES($1,$2) RETURNING id',[title,randomBytes(6).toString('hex').toUpperCase()]));
    }
    await db.query('INSERT INTO game_club_members(player,club) VALUES($1,$2)',[player,club.id]);
  });
  res.status(201).json({ok:true});
}));

router.delete('/community/club',ah(async(req,res)=>{
  await pool.query('DELETE FROM game_club_members WHERE player=$1',[req.user.id]);
  res.json({ok:true});
}));

router.get('/community/showcase',ah(async(req,res)=>{
  const player=req.user.id;
  const [choices,trophies,current]=await Promise.all([
    pool.query(`SELECT s.slug,m.game,m.score,gs.state ? 'publicReplay' AS replay
      FROM result_shares s JOIN matches m ON m.id=s.match_id JOIN game_sessions gs ON gs.id=m.session_id
      WHERE m.telegram_id=$1 ORDER BY m.played_at DESC LIMIT 30`,[player]),
    pool.query("SELECT item_id FROM inventory WHERE telegram_id=$1 AND item_type='collection' ORDER BY item_id",[player]),
    pool.query('SELECT replay,record,trophy FROM profile_showcase WHERE player=$1',[player]),
  ]);
  res.json({choices:choices.rows,trophies:trophies.rows.map(({item_id:id})=>({id,name:label({item:{type:'collection',id}})})),current:current.rows[0]||{}});
}));

router.post('/community/showcase',ah(async(req,res)=>{
  const player=req.user.id;
  const {replay,record,trophy}=req.body||{};
  if(![replay,record].every(v=>v===null||typeof v==='string'&&/^[A-Za-z0-9_-]{24}$/.test(v))||
    !(trophy===null||typeof trophy==='string'&&trophy.length<=65))throw httpError(400,'Проверь выбор витрины');
  const targets=[...new Set([replay,record].filter(Boolean))];
  const {rows}=await pool.query(`SELECT s.slug,gs.state ? 'publicReplay' AS replay FROM result_shares s JOIN matches m ON m.id=s.match_id
    JOIN game_sessions gs ON gs.id=m.session_id WHERE m.telegram_id=$1 AND s.slug=ANY($2)`,[player,targets]);
  if(rows.length!==targets.length||replay&&!rows.some(row=>row.slug===replay&&row.replay))throw httpError(403,'Выбери свой сохранённый результат');
  if(trophy&&!(await pool.query("SELECT 1 FROM inventory WHERE telegram_id=$1 AND item_id=$2 AND item_type='collection'",[player,trophy])).rowCount)throw httpError(403,'Предмета нет в твоей коллекции');
  await pool.query(`INSERT INTO profile_showcase(player,replay,record,trophy) VALUES($1,$2,$3,$4)
    ON CONFLICT(player) DO UPDATE SET replay=EXCLUDED.replay,record=EXCLUDED.record,trophy=EXCLUDED.trophy`,[player,replay,record,trophy]);
  res.json({ok:true});
}));
module.exports=router;
