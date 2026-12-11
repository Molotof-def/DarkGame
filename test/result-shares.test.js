'use strict';

const assert=require('node:assert/strict');
const test=require('node:test');
const {randomInt,createHmac}=require('node:crypto');
const {handleUpdate}=require('../server/bot');
const {fromLaunch}=require('../server/lib/referrals');
const {inlinePhoto}=require('../server/routes/result-shares');

const row={slug:'A'.repeat(24),game:'patch_bay_run',score:1732,won:true,stats:{mode:'endless',waves:1},friend_code:'HELLO1'};
test('Telegram photo contains the score and a button, and bot opens the game with an account-bound invite',async()=>{
  const links={photo:'https://example.test/card.jpg',play:'https://t.me/ExampleTestBot?start=s_'+row.slug};
  const photo=inlinePhoto(row,links);
  assert.equal(photo.type,'photo');
  assert.match(photo.caption,/PATCH BAY/);
  assert.equal(photo.reply_markup.inline_keyboard[0][0].url,links.play);
  const token='local-fake';
  const reply=await handleUpdate({message:{text:'/start s_'+row.slug,chat:{type:'private',id:53},from:{id:53}}},{
    token,base:'https://miniapp.test',send:async()=>{},
    pool:{query:async(sql)=>({rows:sql.includes('result_shares')?[row]:[]})},
  });
  const button=new URL(reply.reply_markup.inline_keyboard[0][0].web_app.url);
  assert.equal(button.searchParams.get('play'),row.game);
  const ticket=button.searchParams.get('invite');
  assert.equal(fromLaunch({id:53},ticket,token),row.friend_code);
  assert.equal(fromLaunch({id:54},ticket,token),null);
});

const url=process.env.REFERRAL_TEST_URL;
test('public card is a verified JPEG from a saved match and referral attaches on signed launch',{skip:!url,timeout:18000},async()=>{
  const author=randomInt(2200000000,2800000000),newPlayer=author+1,repeat=author+2;
  const token=process.env.TEST_BOT_TOKEN;
  const key=createHmac('sha256','WebAppData').update(token).digest();
  async function call(id,method,path,body,status=200,startParam){
    const params=new URLSearchParams({auth_date:String(Math.floor(Date.now()/1000)),user:JSON.stringify({id,first_name:'Тестовый игрок'})});
    if(startParam)params.set('start_param',startParam);
    params.sort();
    params.set('hash',createHmac('sha256',key).update([...params].map(([k,v])=>k+'='+v).join('\n')).digest('hex'));
    const res=await fetch(url+'/api'+path,{method,headers:{'x-telegram-init-data':params.toString(),'content-type':'application/json'},
      body:body===undefined?undefined:JSON.stringify(body)});
    const data=await res.json();
    assert.equal(res.status,status,JSON.stringify(data));return data;
  }
  await call(author,'POST','/session',{});
  const started=await call(author,'POST','/games/start',{game:row.game,difficulty:2});
  const make={session:started.sessionId,score:999999};
  await call(author,'POST','/result-shares',make,404);
  const {getEngine}=await import('../public/js/rebirth/engine.mjs');
  const puzzle=(await getEngine(row.game)).create(started.config).inner;
  const log=[...puzzle.solution.flat().map(n=>['wire',n]),['bank']];
  await new Promise(resolve=>setTimeout(resolve,Math.max(1450,log.length*85+120)));
  const verified=await call(author,'POST','/games/'+started.sessionId+'/action',{type:'submit',log});
  const result=await call(author,'POST','/result-shares',make);
  assert.equal((await call(author,'POST','/result-shares',make)).url,result.url);
  await call(repeat,'POST','/result-shares',make,404);
  const page=await fetch(result.url);
  const html=await page.text();
  assert.equal(page.status,200);
  assert.ok(html.includes('property="og:image"'));
  assert.ok(html.includes('Побить результат'));
  assert.ok(html.includes(new Intl.NumberFormat('ru-RU').format(verified.score)));
  assert.doesNotMatch(html,/Тестовый игрок|999999|Telegram ID/);
  const image=await fetch(result.image);
  assert.ok(image.ok);
  const jpeg=await require('sharp')(Buffer.from(await image.arrayBuffer())).metadata();
  assert.deepEqual([jpeg.format,jpeg.width,jpeg.height],['jpeg',960,504]);
  const start='s_'+new URL(result.url).pathname.split('/').at(-1);
  assert.ok(result.play.endsWith(start));
  const opened=await call(newPlayer,'POST','/session',{},200,start);
  assert.equal(opened.play,row.game);
  assert.equal(opened.duel,result.duel);
  const challenge=await call(newPlayer,'GET','/result-shares/'+opened.duel+'/duel');
  assert.equal(challenge.score,verified.score);
  const attempt=await call(newPlayer,'POST','/games/start',{game:row.game,duel:opened.duel,difficulty:3});
  assert.equal(attempt.config.seed,started.config.seed);
  assert.equal(attempt.config.difficulty,started.config.difficulty);
  assert.equal(attempt.config.revision,started.config.revision);
  await new Promise(resolve=>setTimeout(resolve,Math.max(1450,log.length*85+120)));
  const comparison=await call(newPlayer,'POST','/games/'+attempt.sessionId+'/action',{type:'submit',log});
  assert.equal(comparison.score,verified.score);
  assert.deepEqual(comparison.stats.duel,{target:verified.score});
  const ordinary=await call(newPlayer,'GET','/games/'+row.game+'/progress');
  assert.equal(ordinary.best,0);
  assert.equal((await call(author,'GET','/referrals')).ready,1);
  await call(repeat,'POST','/session',{},200,start);
  await call(author,'POST','/session',{},200,start);
  assert.equal((await call(author,'GET','/referrals')).joined,1);
});
