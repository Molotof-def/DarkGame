'use strict';
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const {setTimeout:sleep}=require('node:timers/promises');
const base=process.env.TEST_URL||'http://127.0.0.1:3001';
const token=process.env.TEST_BOT_TOKEN;
const adminId=Number(process.env.TEST_ADMIN_ID||42);
if(!token) throw new Error('Укажи TEST_BOT_TOKEN тестового сервера.');
function signed(id){
  const values={auth_date:String(Math.floor(Date.now()/1000)),user:JSON.stringify({id,first_name:`Игрок ${id}`})};
  const query=new URLSearchParams(values);
  const key=crypto.createHmac('sha256','WebAppData').update(token).digest();
  query.set('hash',crypto.createHmac('sha256',key).update(Object.entries(values).map(([k,v])=>`${k}=${v}`).join('\n')).digest('hex'));
  return {'x-telegram-init-data':query.toString()};
}
const call=(headers)=>async(method,path,body,status=200)=>{
  const response=await fetch(base+'/api'+path,{method,headers:{'content-type':'application/json',...headers},
    body:body===undefined?undefined:JSON.stringify(body)});
  const data=await response.json();
  assert.equal(response.status,status,`${method} ${path}: ${JSON.stringify(data)}`);
  return data;
};

async function main(){
  const guestId=crypto.randomInt(10000000,400000000),friendId=guestId+1;
  const admin=call(signed(adminId)),a=call(signed(guestId)),b=call(signed(friendId)),anonymous=call({});
  await anonymous('GET','/health');
  await anonymous('GET','/me',undefined,401);
  const session=await a('POST','/session',{});
  assert.equal((await call({authorization:'Bearer '+session.token})('GET','/me')).id,String(guestId));
  await b('POST','/session',{});
  await a('GET','/admin/overview',undefined,403);
  const active=await a('GET','/season');
  assert.equal(active.rewards.length,50);
  await admin('GET','/admin/overview');
  assert.deepEqual((await a('GET','/games')).map(row=>row.id),(await import('../public/js/rebirth/catalog.mjs')).SPOTLIGHT);

  const started=await a('POST','/games/start',{game:'gravity_lab',level:1,difficulty:1});
  await b('POST',`/games/${started.sessionId}/action`,{type:'forfeit'},404);
  const engine=await import('../public/js/rebirth/gravity.mjs');
  const log=engine.puzzlePath(engine.create(started.config)).map((direction)=>[direction]);
  const before=await a('GET','/me');
  await sleep(1450);
  const submit=()=>a('POST',`/games/${started.sessionId}/action`,{type:'submit',log});
  const [first,retry]=await Promise.all([submit(),submit()]);
  assert.deepEqual(first,retry);assert.equal(first.won,true);assert.ok(first.tokens>0);
  assert.equal((await a('GET','/matches')).length,1);
  assert.equal((await a('GET','/games/gravity_lab/progress')).unlocked,2);
  assert.ok((await a('GET','/me')).tokens>before.tokens);
  assert.ok((await a('GET','/season')).progress.xp>=100);
  await a('POST','/season/claim',{tier:1});
  await a('POST','/season/claim',{tier:1},409);
  const pass=await a('GET','/season');
  const ready=pass.rewards.filter(r=>!r.claimed&&r.tier<=pass.progress.level).map(r=>r.tier);
  const claimAll=()=>a('POST','/season/claim-all',{seasonId:String(pass.active.id)});
  const batches=await Promise.all([claimAll(),claimAll()]);
  assert.deepEqual(batches.flatMap(r=>r.tiers).sort((a,b)=>a-b),ready);
  await a('POST','/season/claim-all',{seasonId:'999999999'},409);
  assert.equal((await a('GET','/leaderboard?game=gravity_lab')).game,'gravity_lab');

  const code='TEST-'+crypto.randomBytes(7).toString('hex').toUpperCase();
  await admin('POST','/admin/promos',{code,maxUses:1,expiresAt:new Date(Date.now()+300000).toISOString(),reward:{tokens:900,xp:50}},201);
  const getReward=async(headers)=>{
    const response=await fetch(base+'/api/promo/redeem',{method:'POST',headers:{...headers,'content-type':'application/json'},body:JSON.stringify({code})});
    return response.status;
  };
  const promoResults=await Promise.all([getReward(signed(guestId)),getReward(signed(guestId))]);
  assert.deepEqual(promoResults.sort(),[200,404]);
  await a('POST','/cosmetics/buy',{id:'cyan',type:'frame'});
  await a('POST','/profile/equip',{id:'cyan',type:'frame'});
  assert.equal((await a('GET','/me')).frame,'cyan');
  const previousBalance=(await a('GET','/me')).tokens;
  await a('POST','/cosmetics/buy',{id:'studio-theme-copperwave',type:'theme'});
  await a('POST','/cosmetics/buy',{id:'relic-magnet-core',type:'collection'});
  await a('POST','/cosmetics/buy',{id:'relic-magnet-core',type:'collection'},409);
  await a('POST','/profile/equip',{id:'studio-theme-copperwave',type:'theme'});
  const themed=await a('GET','/me');
  assert.equal(themed.theme,'studio-theme-copperwave');
  assert.equal(themed.tokens,previousBalance-140-120);
  const items=(await a('GET','/collection')).items;
  assert.ok(items.some(i=>i.item_id==='relic-magnet-core'&&i.name==='Сердечник магнита'));
  assert.ok(items.some(i=>i.item_id===themed.theme&&i.equipped));
  await a('POST','/account/preferences',{theme:'ice'});
  assert.equal((await a('GET','/collection')).items.find(i=>i.item_id===themed.theme).equipped,false);


  const {friendCode}=await b('GET','/me');
  assert.equal((await a('GET','/friends/search?id='+friendCode)).id,String(friendId));
  await a('POST','/friends/add',{code:friendCode},201);
  assert.equal((await b('GET','/friends/requests'))[0].id,String(guestId));
  await b('POST','/friends/requests/'+guestId,{accept:true});
  assert.equal((await a('GET','/friends'))[0].id,String(friendId));
  const room=await a('POST','/coop',{friend:String(friendId)},201);
  await anonymous('GET','/coop/'+room.id,undefined,401);
  const accepted=await b('POST','/coop/'+room.id,{action:'accept'});
  assert.equal(accepted.status,'active');
  const move=await a('POST','/coop/'+room.id,{action:'move',direction:'right',version:accepted.version});
  assert.equal(move.status,'active');
  assert.equal((await b('GET','/coop/'+room.id)).version,move.version);

  await b('POST','/account/preferences',{privacy:'hidden',theme:'ice'});
  assert.equal((await a('GET','/friends'))[0].online,false);
  await a('GET','/players/'+friendId,undefined,404);
  await a('POST','/blocks/'+friendId,{});
  assert.deepEqual(await a('GET','/friends'),[]);
  await b('GET','/coop/'+room.id,undefined,404);

  await admin('POST','/admin/switches/terra_forge',{enabled:false});
  try { await a('POST','/games/start',{game:'terra_forge'},409); }
  finally { await admin('POST','/admin/switches/terra_forge',{enabled:true}); }
  console.log('PostgreSQL: авторизация, восстановление, права администратора, матчи, идемпотентность, сезон, промокод, покупка, друзья, приватность и кооператив.');
}
main().catch((error)=>{console.error(error);process.exitCode=1;});
