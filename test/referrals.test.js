'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const {createHmac,randomInt} = require('node:crypto');
const {makeTicket,fromLaunch,REWARD} = require('../server/lib/referrals');
const {handleUpdate} = require('../server/bot');

test('bot provides a Telegram-account-bound referral ticket', async () => {
  const token='local-test-only';
  const update={message:{text:'/start r_run42',chat:{type:'private',id:123},from:{id:123}}};
  const bot=await handleUpdate(update,{
    token,base:'https://miniapp.example',
    pool:{query:async()=>({rows:[]})},send:async()=>{}
  });
  const launch=new URL(bot.reply_markup.inline_keyboard[0][0].web_app.url);
  const ticket=launch.searchParams.get('invite');
  assert.equal(fromLaunch({id:123},ticket,token),'RUN42');
  assert.equal(fromLaunch({id:456},ticket,token),null);
  assert.equal(fromLaunch({id:123},ticket,'another-key'),null);
  assert.equal(fromLaunch({id:123,restored:true},ticket,token),null);
  assert.equal(fromLaunch({id:123,dev:true,start_param:'r_RUN42'},ticket,token),null);
  assert.equal(fromLaunch({id:123,start_param:'r_RUN43'},null,token),'RUN43');
});

const url=process.env.REFERRAL_TEST_URL;
test('new accounts qualify through server-validated play and claim once', {skip:!url,timeout:18000}, async () => {
  const token=process.env.TEST_BOT_TOKEN;
  assert.ok(token);
  const key=createHmac('sha256','WebAppData').update(token).digest();
  const inviter=randomInt(1000000000,1999000000);
  const invitee=inviter+1,existing=inviter+2,forwarded=inviter+3;
  async function call(user,method,path,body,startParam) {
    const params=new URLSearchParams({auth_date:String(Math.floor(Date.now()/1000)),
      user:JSON.stringify({id:user,username:'refqa'+user,first_name:'Тест приглашения'})});
    if(startParam)params.set('start_param',startParam);
    params.sort();
    params.set('hash',createHmac('sha256',key).update([...params].map(([k,v])=>k+'='+v).join('\n')).digest('hex'));
    const res=await fetch(url+'/api'+path,{method,headers:{'x-telegram-init-data':params.toString(),'content-type':'application/json'},
      body:body===undefined?undefined:JSON.stringify(body)});
    const data=await res.json();
    assert.ok(res.ok,JSON.stringify(data));
    return data;
  }
  await call(inviter,'POST','/session',{});
  const me=await call(inviter,'GET','/me');
  const ticket=makeTicket(token,invitee,me.friendCode);
  assert.equal((await call(invitee,'POST','/session',{referralTicket:ticket})).startParam,'f_'+me.friendCode);
  await call(forwarded,'POST','/session',{referralTicket:ticket});
  await call(existing,'POST','/session',{});
  await call(existing,'POST','/session',{},'r_'+me.friendCode);
  await call(inviter,'POST','/session',{},'r_'+me.friendCode);
  let summary=await call(inviter,'GET','/referrals');
  assert.equal(summary.joined,1);
  assert.equal(summary.ready,0);
  assert.equal((await call(inviter,'POST','/referrals/claim')).tokens,0);
  assert.equal((await call(inviter,'GET','/friends/search?id=@refqa'+invitee)).id,String(invitee));

  const started=await call(invitee,'POST','/games/start',{game:'patch_bay_run',difficulty:2});
  const {getEngine}=await import('../public/js/rebirth/engine.mjs');
  const puzzle=(await getEngine(started.game)).create(started.config).inner;
  const log=[...puzzle.solution.flat().map(index=>['wire',index]),['bank']];
  await new Promise(resolve=>setTimeout(resolve,Math.max(1500,log.length*85+150)));
  const result=await call(invitee,'POST','/games/'+started.sessionId+'/action',{type:'submit',log});
  assert.equal(result.won,true);
  assert.equal(result.stats.ending,'bank');
  summary=await call(inviter,'GET','/referrals');
  assert.equal(summary.ready,1);
  const awards=await Promise.all(Array.from({length:4},()=>call(inviter,'POST','/referrals/claim')));
  assert.deepEqual(awards.map(a=>a.tokens).sort((a,b)=>a-b),[0,0,0,REWARD]);
  assert.equal((await call(inviter,'GET','/me')).tokens,me.tokens+REWARD);
  assert.equal((await call(inviter,'GET','/referrals')).claimed,1);
});
