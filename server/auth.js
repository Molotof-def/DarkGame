const crypto = require('crypto');
function validateInitData(initData, botToken){
 if (!initData || !botToken) return null;
 const params = new URLSearchParams(initData);
 const hash = params.get('hash'); params.delete('hash');
 if (!hash) return null;
 const dataCheck = [...params.entries()].sort(([a],[b])=>a.localeCompare(b))
   .map(([k,v])=>`${k}=${v}`).join('\n');
 const secret = crypto.createHmac('sha256','WebAppData').update(botToken).digest();
 const calculated = crypto.createHmac('sha256',secret).update(dataCheck).digest('hex');
 const a=Buffer.from(calculated,'hex'), b=Buffer.from(hash,'hex');
 if(a.length!==b.length || !crypto.timingSafeEqual(a,b)) return null;
 const authDate=Number(params.get('auth_date')||0);
 if(!authDate || Date.now()/1000-authDate>86400) return null;
 try { return JSON.parse(params.get('user')); } catch { return null; }
}
function auth(req,res,next){
 const user=validateInitData(req.get('x-telegram-init-data'),process.env.TELEGRAM_BOT_TOKEN);
 if(user){req.user=user;return next();}
 if(process.env.NODE_ENV!=='production' && req.get('x-dev-user')==='1'){
  req.user={id:100001,first_name:'Тестовый игрок',username:'demo'}; return next();
 }
 return res.status(401).json({error:'Откройте приложение через Telegram'});
}
module.exports={auth};
