'use strict';

const express=require('express');
const rateLimit=require('express-rate-limit');
const {pool}=require('../db');
const {findDuel}=require('../lib/duels');
const {baseUrl,tgCall}=require('../bot');
const {resultLink}=require('../lib/referrals');
const {findShare,makeShare,details,renderCard,escape}=require('../lib/result-shares');
const {ah,httpError}=require('../lib/util');

const api=express.Router();
const publicShare=express.Router();
const writeLimit=rateLimit({windowMs:60000,max:12,keyGenerator:req=>String(req.user.id),
  handler:(_req,res)=>res.status(429).json({error:'Слишком много карточек. Попробуй через минуту.'})});
const readLimit=rateLimit({windowMs:60000,max:100,standardHeaders:true,legacyHeaders:false});

function urls(row){
  const origin=baseUrl();
  let http;
  try { http=new URL(origin); } catch (_) { return null; }
  if(!['http:','https:'].includes(http.protocol)||http.username||http.password)return null;
  const page=`${origin}/result/${row.slug}`;
  return {page,photo:`${page}/card.jpg`,play:resultLink(row.slug),secure:http.protocol==='https:'};
}
function inlinePhoto(row,links){
  const card=details(row);
  return {type:'photo',id:row.slug,photo_url:links.photo,thumbnail_url:links.photo,
    photo_width:960,photo_height:504,title:card.title,
    caption:[`${card.title} · ${card.score} очков`,card.status,card.extra].filter(Boolean).join('\n'),
    reply_markup:{inline_keyboard:[[{text:row.duel?'Побить результат':'Играть в DARK GAME',url:links.play}]]}};
}

api.get('/result-shares/:slug/replay',ah(async(req,res)=>{
  const row=await findShare(pool,req.params.slug);
  if(!row)throw httpError(404,'Повтор недоступен');
  const {rows:[data]}=await pool.query(`SELECT m.game,s.state->'rebirth' config,s.state->'publicReplay' log FROM result_shares r
    JOIN matches m ON m.id=r.match_id JOIN game_sessions s ON s.id=m.session_id WHERE r.slug=$1`,[row.slug]);
  if(!Array.isArray(data?.log))throw httpError(404,'У этого результата нет повтора');
  res.json(data);
}));

api.get('/result-shares/:slug/duel',ah(async(req,res)=>{
  const duel=await findDuel(pool,req.params.slug,req.user.id);
  if(!duel)throw httpError(404,'Вызов недоступен');
  res.json({game:duel.game,score:duel.score,difficulty:duel.config.difficulty});
}));

api.post('/result-shares',writeLimit,ah(async(req,res)=>{
  const row=await makeShare(pool,req.body?.session,req.user.id);
  if(!row)throw httpError(404,'Сохранённый результат не найден');
  const links=urls(row);
  if(!links)throw httpError(503,'Публичный адрес игры пока не настроен');
  let preparedId=null;
  const token=process.env.TELEGRAM_BOT_TOKEN;
  if(req.body?.prepare===true&&!req.user.dev&&token&&process.env.DISABLE_BOT!=='1'&&links.secure&&links.play){
    try {
      const prepared=await tgCall(token,'savePreparedInlineMessage',{
        user_id:req.user.id,result:inlinePhoto(row,links),allow_user_chats:true,allow_group_chats:true,allow_channel_chats:true,
      },(url,options)=>fetch(url,{...options,signal:AbortSignal.timeout(6000)}));
      if(typeof prepared?.id==='string')preparedId=prepared.id;
    } catch (error) { console.warn('Telegram result card unavailable:',error.name); }
  }
  res.json({url:links.page,image:links.photo,play:links.play,preparedId,duel:row.duel?row.slug:null});
}));

publicShare.use('/result',readLimit);
const getShare=async(req,res)=>{
  const row=await findShare(pool,req.params.slug);
  if(!row)res.status(404).type('text').send('Карточка результата недоступна');
  return row;
};
const images=new Map();
publicShare.get('/result/:slug/card.jpg',ah(async(req,res)=>{
  const row=await getShare(req,res);
  if(!row)return;
  if(!images.has(row.slug)){
    if(images.size>=24)images.delete(images.keys().next().value);
    const image=renderCard(row);
    images.set(row.slug,image);
    image.catch(()=>images.delete(row.slug));
  }
  res.set('Cache-Control','public, max-age=3600').type('jpeg').send(await images.get(row.slug));
}));

publicShare.get('/result/:slug',ah(async(req,res)=>{
  const row=await getShare(req,res);
  if(!row)return;
  const card=details(row), links=urls(row);
  const title=escape(`${card.title} · ${card.score} очков`);
  const summary=escape([card.status,card.extra].filter(Boolean).join(' · '));
  const image=escape(links?.photo||`${req.path}/card.jpg`);
  const url=escape(links?.page||req.path);
  const play=escape(links?.play||(row.duel?`/?play=${encodeURIComponent(row.game)}&duel=${row.slug}`:'/'));
  const button=row.duel?'Побить результат':links?.play?'Играть в Telegram':'Играть';
  res.set('Cache-Control','public, max-age=300').type('html').send(`<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} — DARK GAME</title><meta name="description" content="${summary}">
<meta property="og:type" content="website"><meta property="og:site_name" content="DARK GAME">
<meta property="og:title" content="${title}"><meta property="og:description" content="${summary}">
<meta property="og:url" content="${url}"><meta property="og:image" content="${image}">
<meta property="og:image:type" content="image/jpeg"><meta property="og:image:width" content="960"><meta property="og:image:height" content="504">
<meta name="twitter:card" content="summary_large_image"><link rel="stylesheet" href="/css/shared-result.css">
</head><body><main>
<img src="${image}" alt="DARK GAME · ${title}" width="960" height="504">
<div><h1>${title}</h1><p>${summary}</p><a href="${play}" rel="noreferrer">${button}</a></div>
</main></body></html>`);
}));
module.exports={api,publicShare,inlinePhoto};
