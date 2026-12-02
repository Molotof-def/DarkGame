'use strict';
const express = require('express');
const {randomUUID}=require('node:crypto');
const {pool,tx}=require('../db');
const {ah,httpError}=require('../lib/util');
const {notify}=require('../lib/finalize');
const worlds=import('../../public/js/rebirth/worlds.mjs');
const router=express.Router();
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

const read=(db,req,lock=false)=>db.query(`SELECT c.* FROM coop_rooms c
 WHERE c.id=$1 AND (c.host=$2 OR c.guest=$2) AND c.updated_at>NOW()-INTERVAL '1 hour' AND NOT EXISTS
  (SELECT 1 FROM player_blocks b WHERE (b.blocker=c.host AND b.blocked=c.guest) OR (b.blocker=c.guest AND b.blocked=c.host))
  AND EXISTS (SELECT 1 FROM players other WHERE other.telegram_id=CASE WHEN c.host=$2 THEN c.guest ELSE c.host END AND NOT banned)
 ${lock?'FOR UPDATE':''}`,[req.params.id,req.user.id]).then((r)=>r.rows[0]);
const role=(room,id)=>String(room.host)===String(id)?'a':'b';

router.get('/coop',ah(async(req,res)=>{
  const r=await pool.query(`SELECT c.id,c.status,c.host::text=$1::text AS owner,p.first_name AS other_name
    FROM coop_rooms c JOIN players p ON p.telegram_id=CASE WHEN c.host=$1::bigint THEN c.guest ELSE c.host END
    WHERE (c.host=$1 OR c.guest=$1) AND c.status IN ('active','invited') AND NOT p.banned AND c.updated_at>NOW()-INTERVAL '1 hour'
      AND NOT EXISTS (SELECT 1 FROM player_blocks b WHERE (b.blocker=$1 AND b.blocked=p.telegram_id) OR (b.blocker=p.telegram_id AND b.blocked=$1))
    ORDER BY c.updated_at DESC LIMIT 20`,[req.user.id]);
  res.json(r.rows);
}));
router.post('/coop',ah(async(req,res)=>{
  const {friend,level=1}=req.body||{};
  if(typeof friend!=='string'||!/^[1-9]\d{0,17}$/.test(friend)||!Number.isInteger(level)||level<1||level>4)throw httpError(400,'Выбери друга и уровень');
  const id=await tx(async(c)=>{
    await c.query('SELECT pg_advisory_xact_lock($1::bigint)',[req.user.id]);
    if ((await c.query("SELECT 1 FROM platform_settings WHERE name IN ('maintenance','mirror_world') AND NOT enabled")).rowCount) throw httpError(409,'Игра временно недоступна');
    const r=await c.query(`SELECT 1 FROM friends f JOIN players p ON p.telegram_id=f.friend_id
      WHERE f.telegram_id=$1 AND f.friend_id=$2 AND NOT p.banned AND NOT EXISTS
      (SELECT 1 FROM player_blocks b WHERE (b.blocker=$1 AND b.blocked=$2) OR (b.blocker=$2 AND b.blocked=$1))`,[req.user.id,friend]);
    if(!r.rowCount)throw httpError(404,'Друг недоступен');
    const active=(await c.query("SELECT COUNT(*)::int n FROM coop_rooms WHERE host=$1 AND status IN ('active','invited') AND updated_at>NOW()-INTERVAL '1 hour'",[req.user.id])).rows[0].n;
    if(active>=5)throw httpError(409,'Закрой одну из открытых комнат');
    const id=randomUUID(),state=(await worlds).cooperativeMirror(level);
    await c.query('INSERT INTO coop_rooms(id,host,guest,state) VALUES($1,$2,$3,$4::jsonb)',[id,req.user.id,friend,JSON.stringify(state)]);
    await notify(c,friend,'game','Приглашение в MIRROR WORLD',`${req.player.first_name||'Друг'} приглашает пройти парное испытание. Открой «Совместная игра» в меню.`);
    return id;
  });
  res.status(201).json({id});
}));
router.get('/coop/:id',ah(async(req,res)=>{
  if(!uuid.test(req.params.id))throw httpError(404,'Комната не найдена');
  const room=await read(pool,req);
  if(!room)throw httpError(404,'Комната недоступна');
  res.json({id:room.id,version:room.version,status:room.status,side:role(room,req.user.id),board:(await worlds).coopView(room.state)});
}));
router.post('/coop/:id',ah(async(req,res)=>{
  if(!uuid.test(req.params.id))throw httpError(404,'Комната не найдена');
  const {action,version}=req.body||{};
  const update=await tx(async(c)=>{
    const room=await read(c,req,true);
    if(!room)throw httpError(404,'Комната недоступна');
    const side=role(room,req.user.id);
    let status=room.status;
    if(action==='accept'&&side==='b'&&status==='invited')status='active';
    else if(action==='close'&&['invited','active'].includes(status))status='closed';
    else if(action==='move'&&status==='active'){
      if(room.version!==version)throw httpError(409,'Друг уже сделал ход. Повтори ход на обновлённом поле');
      if(!(await worlds).cooperate(room.state,side,req.body.direction))throw httpError(400,'Этот ход недоступен');
      if(room.state.result)status=room.state.result.won?'won':'lost';
    } else throw httpError(409,'Действие недоступно');
    await c.query('UPDATE coop_rooms SET status=$2,state=$3::jsonb,version=version+1,updated_at=NOW() WHERE id=$1',[room.id,status,JSON.stringify(room.state)]);
    return {status,version:room.version+1,side,board:(await worlds).coopView(room.state)};
  });
  res.json({id:req.params.id,...update});
}));
module.exports=router;
