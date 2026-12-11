'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const {createHmac}=require('node:crypto');
const path=require('node:path');
const { chromium }=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const base=process.env.TEST_URL||'http://127.0.0.1:3001';
const shots=process.env.SHOTS_DIR||'screenshots';
const names=['DEAD FREQUENCY','FOLDLINE','MAGNET RIFT','CANYON RUSH','PULSE STAGE','ORBIT FLICK','PATCH BAY','CRATE SHIFT','CRYSTAL SORT','DIVE VEIL','HEX BLOOM','COMET RELAY'];
const widths=[320,375,390,430,768,1280,1920];

async function main(){
  await fs.mkdir(shots,{recursive:true});
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
  const context=await browser.newContext({reducedMotion:'reduce'});
  const page=await context.newPage();
  const errors=[];
  page.on('pageerror',(error)=>errors.push(error.message));
  // Локальные тесты используют настоящий сервер и PostgreSQL. Внешний SDK здесь отключён.
  await page.route('https://telegram.org/**',(route)=>route.abort());
  try {
    for(const width of widths){
      await page.setViewportSize({width,height:width>900?960:844});
      await page.goto(base+'/?dev=17',{waitUntil:'domcontentloaded'});
      await page.getByRole('heading',{name:'Игровой центр'}).waitFor();
      await page.locator('.feature .cover').evaluate((img)=>img.decode());
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,`Главная ${width}px`);
      await page.screenshot({path:path.join(shots,`hub-${width}.png`),animations:'disabled'});
      await page.getByRole('button',{name:'Игры',exact:true}).click();
      await page.getByRole('heading',{name:'Игры',exact:true}).waitFor();
      await page.locator('.game-tile').nth(names.length-1).waitFor();
      assert.equal(await page.locator('.game-tile').count(),names.length);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,`Каталог ${width}px`);
      await page.screenshot({path:path.join(shots,`catalog-${width}.png`),animations:'disabled'});
    }
    await page.setViewportSize({width:390,height:844});
    await page.getByRole('button',{name:'Главная',exact:true}).click();
    await page.getByRole('heading',{name:'Забег дня',exact:true}).waitFor();
    await page.getByText('Таблица дня',{exact:true}).click();
    await page.getByRole('button',{name:'На старт',exact:true}).click();
    assert.equal(await page.getByLabel('Сложность',{exact:true}).isDisabled(),true);
    await page.getByRole('button',{name:'Закрыть игру',exact:true}).click();
    await page.getByRole('button',{name:'Косметика',exact:true}).click();
    await page.getByRole('button',{name:'Новинки',exact:true}).click();
    await page.getByLabel('Категория косметики').selectOption('collection');
    assert.equal(await page.locator('.shopi').count(),6);
    await page.getByLabel('Поиск косметики').fill('Сердечник');
    assert.equal(await page.locator('.shopi').count(),1);
    await page.screenshot({path:path.join(shots,'market-390.png'),animations:'disabled'});
    await page.getByRole('button',{name:'Игры',exact:true}).click();
    for(const name of names){
      await page.getByRole('heading',{name,exact:true}).click();
      await page.getByRole('dialog',{name}).getByRole('button',{name:'Начать',exact:true}).click();
      await page.locator('.rb-game-status').waitFor();
      if(name==='DEAD FREQUENCY'){
        const signal=page.getByRole('button',{name:'Импульс',exact:true});
        await signal.click();
        await page.locator('.signal-map[data-echo=true]').waitFor();
        assert.equal(await signal.isDisabled(),true);
      }
      if(name==='MAGNET RIFT'){
        const switcher=page.getByRole('button',{name:'Сменить полярность'});
        await switcher.click();
        await page.locator('.magnet-switch[data-polarity="-1"]').waitFor();
        await page.waitForTimeout(380);
        await page.keyboard.press('Space');
        await page.locator('.magnet-switch[data-polarity="1"]').waitFor();
      }
      assert.equal(await page.locator('.rb-game').evaluate((el)=>el.scrollWidth>el.clientWidth),false,name);
      await page.screenshot({path:path.join(shots,`game-${name.toLowerCase().replaceAll(' ','-')}.png`),animations:'disabled'});
      await page.getByRole('button',{name:'Пауза',exact:true}).click();
      await page.getByRole('button',{name:'Продолжить',exact:true}).click();
      await page.getByRole('button',{name:'Закрыть игру',exact:true}).click();
      await page.getByRole('dialog',{name}).waitFor({state:'detached'});
    }
    await page.getByRole('heading',{name:'PATCH BAY',exact:true}).click();
    const startResponse=page.waitForResponse(response=>response.url().endsWith('/api/games/start'));
    await page.getByRole('dialog',{name:'PATCH BAY'}).getByRole('button',{name:'Начать',exact:true}).click();
    const started=await (await startResponse).json();
    const {getEngine}=await import('../../public/js/rebirth/engine.mjs');
    const engine=await getEngine(started.game);
    assert.equal(started.config.mode,'endless');
    const puzzle=engine.create(started.config).inner;
    const field=await page.locator('.touch-field canvas').boundingBox();
    const position=i=>[field.x+(12+(i%puzzle.cols+.5)*336/puzzle.cols)*field.width/360,field.y+(42+(Math.floor(i/puzzle.cols)+.5)*336/puzzle.rows)*field.height/420];
    await page.waitForTimeout(1450);
    for(const wire of puzzle.solution){
      await page.mouse.move(...position(wire[0]));
      await page.mouse.down();
      for(const i of wire.slice(1))await page.mouse.move(...position(i),{steps:6});
      await page.mouse.up();
    }
    await page.getByRole('button',{name:'Завершить и сохранить'}).click();
    await page.locator('.finish-card[data-result=win]').waitFor();
    await page.evaluate(()=>{ navigator.share=async data=>{window.lastShare=data;}; });
    await page.getByRole('button',{name:'Поделиться карточкой',exact:true}).click();
    const card=page.locator('.finish-share img');
    await card.waitFor();
    await card.evaluate(img=>img.decode());
    await page.getByRole('button',{name:'Отправить ссылку',exact:true}).click();
    const shared=await page.evaluate(()=>window.lastShare);
    assert.match(shared.text,/PATCH BAY[\s\S]+очков/);
    assert.match(shared.url,/\/result\/[A-Za-z0-9_-]{24}$/);
    const publicPage=await context.newPage();
    await publicPage.goto(shared.url);
    await publicPage.getByRole('link',{name:'Побить результат'}).waitFor();
    await publicPage.screenshot({path:path.join(shots,'shared-result.png')});
    await publicPage.close();
    const rival=await context.newPage();
    await rival.setViewportSize({width:390,height:844});
    await rival.route('https://telegram.org/**',route=>route.abort());
    const slug=new URL(shared.url).pathname.split('/').at(-1);
    await rival.goto(base+'/?'+new URLSearchParams({dev:'49',play:started.game,duel:slug}));
    await rival.getByRole('button',{name:'Принять вызов'}).waitFor();
    assert.equal(await rival.getByLabel('Сложность',{exact:true}).isDisabled(),true);
    const rivalStart=rival.waitForResponse(response=>response.url().endsWith('/api/games/start'));
    await rival.getByRole('button',{name:'Принять вызов'}).click();
    const rivalConfig=(await (await rivalStart).json()).config;
    assert.equal(rivalConfig.seed,started.config.seed);
    const rivalField=await rival.locator('.touch-field canvas').boundingBox();
    const at=i=>[rivalField.x+(12+(i%puzzle.cols+.5)*336/puzzle.cols)*rivalField.width/360,
      rivalField.y+(42+(Math.floor(i/puzzle.cols)+.5)*336/puzzle.rows)*rivalField.height/420];
    await rival.waitForTimeout(1450);
    for(const wire of puzzle.solution){
      await rival.mouse.move(...at(wire[0]));
      await rival.mouse.down();
      for(const i of wire.slice(1))await rival.mouse.move(...at(i),{steps:6});
      await rival.mouse.up();
    }
    await rival.getByRole('button',{name:'Завершить и сохранить'}).click();
    await rival.getByRole('heading',{name:'Ничья'}).waitFor();
    await rival.getByRole('button',{name:'Реванш',exact:true}).waitFor();
    await rival.screenshot({path:path.join(shots,'duel-mobile.png')});
    await rival.close();
    await page.screenshot({path:path.join(shots,'patch-result.png'),animations:'disabled'});
    await page.getByRole('button',{name:'К играм',exact:true}).click();
    await page.getByRole('heading',{name:'CANYON RUSH',exact:true}).click();
    await page.getByRole('dialog',{name:'CANYON RUSH'}).getByRole('button',{name:'Начать',exact:true}).click();
    const canyon=page.locator('.touch-field canvas');
    await canyon.waitFor();
    await canyon.click({position:{x:8,y:60}});
    await page.locator('.finish-card[data-result=loss]').waitFor({timeout:45000});
    await page.getByRole('heading',{name:'Поражение'}).waitFor();
    await page.screenshot({path:path.join(shots,'canyon-loss.png'),animations:'disabled'});
    await page.getByRole('button',{name:'К играм',exact:true}).click();
    await page.getByRole('button',{name:'Главная',exact:true}).click();
    await page.getByRole('button',{name:'Друзья',exact:true}).click();
    await page.getByRole('heading',{name:'Приглашения',exact:true}).waitFor();
    for(const width of [320,390,1280]){
      await page.setViewportSize({width,height:844});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,`Друзья ${width}px`);
      await page.screenshot({path:path.join(shots,`friends-${width}.png`),animations:'disabled'});
    }
    if(await page.getByRole('button',{name:'Пригласить друга',exact:true}).count()){
      await page.getByRole('button',{name:'Пригласить друга',exact:true}).click();
      assert.match((await page.evaluate(()=>window.lastShare)).url,/t\.me\/.+[?]start=r_/);
    }
    await page.getByRole('button',{name:'Играть вместе'}).click();
    await page.getByRole('heading',{name:'Совместная игра'}).waitFor();
    await page.getByRole('button',{name:'Сезон',exact:true}).click();
    await page.getByRole('heading',{name:'Сезонный пропуск'}).waitFor();
    await page.locator('.pass-hero img').evaluate(img=>img.decode());
    await page.locator('.season-tile').last().waitFor();
    assert.equal(await page.locator('.season-tile').count(),50);
    for(const width of widths){
      await page.setViewportSize({width,height:844});
      await page.evaluate(()=>scrollTo(0,0));
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,`Сезон ${width}px`);
      await page.screenshot({path:path.join(shots,`season-${width}.png`),animations:'disabled'});
    }
    await page.getByRole('button',{name:'41–50',exact:true}).click();
    await page.waitForFunction(()=>document.querySelector('#pass-chapter-5').getBoundingClientRect().top<innerHeight);
    await page.evaluate(()=>scrollTo(0,0));
    if(await page.getByRole('button',{name:'Забрать всё',exact:true}).isEnabled()){
      await page.getByRole('button',{name:'Забрать всё',exact:true}).click();
      await page.getByText('Получено наград',{exact:false}).waitFor();
    }
    await page.getByRole('button',{name:'Рейтинг',exact:true}).click();
    await page.getByRole('heading',{name:'Таблицы лидеров'}).waitFor();
    await page.getByRole('button',{name:'Профиль',exact:true}).click();
    await page.getByRole('button',{name:'Косметика',exact:true}).waitFor();
    await page.getByRole('button',{name:'Настройки',exact:true}).click();
    await page.getByRole('button',{name:'Настройки аккаунта',exact:true}).click();
    await page.locator('select[name=theme]').selectOption('ice');
    await page.getByRole('button',{name:'Сохранить',exact:true}).click();
    await page.locator('html[data-theme=ice]').waitFor({state:'attached'});
    await context.setOffline(true);
    await page.getByRole('button',{name:'Главная',exact:true}).click();
    await page.getByText('Новости недоступны',{exact:true}).waitFor();
    await context.setOffline(false);
    const phone=await browser.newContext({hasTouch:true,isMobile:true,viewport:{width:390,height:844},reducedMotion:'reduce'});
    try {
      const touch=await phone.newPage();
      await touch.route('https://telegram.org/**',(route)=>route.abort());
      await touch.goto(base+'/?dev=18',{waitUntil:'domcontentloaded'});
      await touch.getByRole('button',{name:'Игры',exact:true}).tap();
      const cdp=await phone.newCDPSession(touch);
      for(const name of names){
        await touch.getByRole('heading',{name,exact:true}).tap();
        await touch.getByRole('button',{name:'Начать',exact:true}).tap();
        if(name==='DEAD FREQUENCY'){
          await touch.locator('.signal-map').waitFor();
          const drone=touch.locator('.signal-cell[data-kind=drone]');
          const index=Number(await drone.getAttribute('data-index'));
          const box=await drone.boundingBox();
          const moves=[{x:0,y:-1,step:-9},{x:0,y:1,step:9},{x:-1,y:0,step:-1},{x:1,y:0,step:1}];
          const field=await touch.locator('.signal-cell').evaluateAll(cells=>cells.map(cell=>cell.dataset.kind));
          const move=moves.find(({step})=>field[index+step]==='passage');
          assert.ok(move,'Из стартовой клетки виден проход');
          const start={x:box.x+box.width/2,y:box.y+box.height/2};
          const end={x:start.x+24*move.x,y:start.y+24*move.y};
          await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[start]});
          await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[end]});
          await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
          await touch.locator(`.signal-cell[data-index="${index+move.step}"][data-kind=drone]`).waitFor();
          await drone.tap();
          await touch.locator('.signal-map[data-echo=true]').waitFor();
          await touch.screenshot({path:path.join(shots,'touch-dead-frequency.png'),animations:'disabled'});
          await touch.getByRole('button',{name:'Закрыть игру',exact:true}).tap();
          continue;
        }
        if(name==='FOLDLINE'){
          const field=touch.locator('.fold-map');
          await field.waitFor();
          await touch.getByRole('button',{name:'Согнуть секцию · Левая'}).tap();
          await touch.getByRole('button',{name:'Закрыть игру',exact:true}).tap();
          continue;
        }
        const canvas=touch.locator('.touch-field canvas');
        await canvas.waitFor();
        const field=await canvas.boundingBox();
        assert.equal(await touch.locator('.rb-controls').count(),0);
        const point=(x,y)=>({x:field.x+x*field.width/360,y:field.y+y*field.height/420});
        const isOrbit=name==='ORBIT FLICK';
        const start=isOrbit?point(180,350):point(100,185);
        const end=isOrbit?point(135,400):point(225,185);
        await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[start]});
        await touch.locator('.touch-coach').waitFor({state:'detached'});
        await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[end]});
        await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
        if(isOrbit)await touch.waitForFunction(()=>[...document.querySelectorAll('.rb-metrics dd')].at(-1)?.textContent!=='—');
        await touch.screenshot({path:path.join(shots,'touch-'+name.toLowerCase().replaceAll(' ','-')+'.png'),animations:'disabled'});
        await touch.getByRole('button',{name:'Закрыть игру',exact:true}).tap();
        await touch.getByRole('dialog',{name}).waitFor({state:'detached',timeout:3000});
      }
    } finally { await phone.close(); }
    const token=process.env.TEST_BOT_TOKEN;
    if(token){
      const params=new URLSearchParams({auth_date:String(Math.floor(Date.now()/1000)),user:JSON.stringify({id:Number(process.env.TEST_ADMIN_ID||42),first_name:'Администратор'})});
      const key=createHmac('sha256','WebAppData').update(token).digest();
      params.set('hash',createHmac('sha256',key).update([...params].map(([k,v])=>`${k}=${v}`).join('\n')).digest('hex'));
      await page.route(base+'/api/**',(route)=>route.continue({headers:{...route.request().headers(),'x-telegram-init-data':params.toString()}}));
      for(const width of [390,1280]){
        await page.setViewportSize({width,height:960});
        await page.goto(base+'/admin',{waitUntil:'domcontentloaded'});
        await page.getByRole('heading',{name:'Управление DARK GAME'}).waitFor();
        await page.getByRole('heading',{name:'Промокоды',exact:true}).waitFor();
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,`Admin ${width}px`);
        await page.screenshot({path:path.join(shots,`admin-${width}.png`),animations:'disabled'});
      }
    }
    const guest=await browser.newPage();
    try {
      const writes=[];
      await guest.route('https://telegram.org/**', route=>route.abort());
      await guest.route(base+'/api/**', route=>{
        if(!route.request().url().endsWith('/session'))writes.push(route.request().url());
        return route.fulfill({status:503,contentType:'text/html',body:'Starting'});
      });
      await guest.goto(base);
      await guest.getByText('Сервис запускается или временно недоступен. Повтори запрос.').waitFor();
      for(const name of names){
        await guest.getByRole('heading',{name,exact:true}).click();
        await guest.getByRole('button',{name:'Начать тренировку'}).click();
        await guest.locator('.rb-game-status').waitFor();
        await guest.getByRole('button',{name:'Закрыть игру'}).click();
      }
      assert.deepEqual(writes,[]);
    } finally {await guest.close();}
    if(token){
      const late=await browser.newPage();
      try {
        const telegramBase='http://darkgames.test';
        await late.route(telegramBase+'/**',async(route)=>{
          const request=route.request();
          const response=await fetch(base+request.url().slice(telegramBase.length),{
            method:request.method(),headers:request.headers(),body:request.postDataBuffer()||undefined
          });
          const headers=Object.fromEntries(response.headers);
          delete headers['content-encoding'];
          delete headers['content-length'];
          await route.fulfill({status:response.status,headers,body:Buffer.from(await response.arrayBuffer())});
        });
        const params=new URLSearchParams({auth_date:String(Math.floor(Date.now()/1000)),user:JSON.stringify({id:42,first_name:'Тест Telegram'}),signature:'test-signature'});
        const key=createHmac('sha256','WebAppData').update(token).digest();
        params.set('hash',createHmac('sha256',key).update([...params].sort().map(([k,v])=>`${k}=${v}`).join('\n')).digest('hex'));
        await late.route('https://telegram.org/**',async(route)=>{
          await new Promise(resolve=>setTimeout(resolve,4000));
          await route.fulfill({contentType:'application/javascript',body:`window.Telegram={WebApp:{initData:${JSON.stringify(params.toString())},ready(){},expand(){}}};`});
        });
        await late.goto(telegramBase,{waitUntil:'domcontentloaded'});
        await late.getByText('Для сохранения прогресса нажми «Играть» в чате бота. Здесь доступны тренировки.').waitFor();
        await late.getByRole('heading',{name:'Игровой центр'}).waitFor();
        await late.unroute('https://telegram.org/**');
        await late.route('https://telegram.org/**',route=>route.abort());
        await late.goto(telegramBase+'/?launch=fragment#tgWebAppData='+encodeURIComponent(params.toString()));
        await late.getByRole('heading',{name:'Игровой центр'}).waitFor();
      } finally {await late.close();}
    }
    assert.deepEqual(errors,[]);
    console.log(`Chromium: 12 игровых экранов, пауза и выход, 7 ширин, сезон, рейтинг, профиль, тема, офлайн. Скриншоты: ${shots}`);
  } finally { await browser.close(); }
}
main().catch((error)=>{console.error(error);process.exitCode=1;});
