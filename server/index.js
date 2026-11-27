const express=require('express');
const helmet=require('helmet');
const rateLimit=require('express-rate-limit');
const path=require('path');
const {pool,init}=require('./db');
const {auth}=require('./auth');
const app=express();
app.use(helmet({contentSecurityPolicy:false}));
app.use(express.json({limit:'30kb'}));
app.use('/api/',rateLimit({windowMs:60000,max:100}));
app.use(express.static(path.join(__dirname,'../public')));
const games=['Memory Rush','Dark Maze','Beat Master','Number Clash','Reaction X'];
const xpForLevel=l=>Math.floor(100*Math.pow(l,1.35));
async function player(id){return (await pool.query('SELECT * FROM players WHERE telegram_id=$1',[id])).rows[0];}
app.get('/api/health',(req,res)=>res.json({ok:true,service:'DARKGAMES',version:'0.1.0'}));
app.use('/api',auth);
app.post('/api/session',async(req,res)=>{
 const u=req.user;
 await pool.query(`INSERT INTO players(telegram_id,username,first_name) VALUES($1,$2,$3)
 ON CONFLICT(telegram_id) DO UPDATE SET username=EXCLUDED.username,first_name=EXCLUDED.first_name,last_seen=NOW()`,
 [u.id,u.username||null,u.first_name||'Игрок']);
 res.json(await player(u.id));
});
app.get('/api/me',async(req,res)=>{let p=await player(req.user.id); if(!p) return res.status(404).json({error:'Нет профиля'});res.json(p);});
app.get('/api/leaderboard',async(req,res)=>{
 const r=await pool.query(`SELECT telegram_id,username,first_name,level,rating,avatar,frame,
 RANK() OVER(ORDER BY rating DESC) AS place FROM players ORDER BY rating DESC LIMIT 50`);
 res.json(r.rows);
});
app.get('/api/stats',async(req,res)=>{
 const r=await pool.query(`SELECT COUNT(*)::int games,COALESCE(MAX(score),0)::int best,
 COALESCE(AVG(score),0)::int average FROM matches WHERE telegram_id=$1`,[req.user.id]);
 const p=await player(req.user.id);res.json({...r.rows[0],level:p.level,xp:p.xp,rating:p.rating});
});
app.get('/api/matches',async(req,res)=>res.json((await pool.query(
 'SELECT * FROM matches WHERE telegram_id=$1 ORDER BY played_at DESC LIMIT 50',[req.user.id])).rows));
app.get('/api/notifications',async(req,res)=>res.json((await pool.query(
 'SELECT * FROM notifications WHERE telegram_id=$1 ORDER BY created_at DESC LIMIT 50',[req.user.id])).rows));
app.post('/api/notifications/read',async(req,res)=>{
 await pool.query('UPDATE notifications SET read=true WHERE telegram_id=$1',[req.user.id]);res.json({ok:true});
});
app.get('/api/achievements',async(req,res)=>{
 const r=await pool.query(`SELECT a.*,pa.unlocked_at,(pa.telegram_id IS NOT NULL) unlocked
 FROM achievements a LEFT JOIN player_achievements pa ON pa.achievement_id=a.id AND pa.telegram_id=$1
 WHERE a.secret=false OR pa.telegram_id IS NOT NULL ORDER BY unlocked DESC,a.title`,[req.user.id]);res.json(r.rows);
});
app.post('/api/daily-claim',async(req,res)=>{
 const c=await pool.query('INSERT INTO daily_claims(telegram_id) VALUES($1) ON CONFLICT DO NOTHING RETURNING *',[req.user.id]);
 if(!c.rowCount)return res.status(409).json({error:'Награда уже получена сегодня'});
 await pool.query('UPDATE players SET dark_tokens=dark_tokens+20 WHERE telegram_id=$1',[req.user.id]);
 await pool.query('INSERT INTO notifications(telegram_id,title,body) VALUES($1,$2,$3)',[req.user.id,'Ежедневная награда','Ты получил 20 DarkToken']);
 res.json({ok:true,reward:20});
});
app.post('/api/profile',async(req,res)=>{
 const allowed=['avatar','frame','profile_bg','title'];const sets=[],vals=[req.user.id];
 for(const k of allowed){if(typeof req.body[k]==='string' && req.body[k].length<40){vals.push(req.body[k]);sets.push(`${k}=$${vals.length}`);}}
 if(!sets.length)return res.status(400).json({error:'Нет изменений'});
 await pool.query(`UPDATE players SET ${sets.join(',')} WHERE telegram_id=$1`,vals);res.json({ok:true});
});
app.post('/api/match',async(req,res)=>{
 const {game,score}=req.body;
 if(!games.includes(game)||!Number.isInteger(score)||score<0||score>100000)
  return res.status(400).json({error:'Некорректный результат'});
 // Score is bounded and validated server-side; production competitive modes should use server-authoritative gameplay.
 const xp=Math.min(50,Math.max(5,Math.floor(score/10)+5)),tokens=Math.min(15,Math.floor(score/25)+2);
 const client=await pool.connect();
 try{
  await client.query('BEGIN');
  const p=(await client.query('SELECT * FROM players WHERE telegram_id=$1 FOR UPDATE',[req.user.id])).rows[0];
  let level=p.level,x=p.xp+xp;
  while(level<100 && x>=xpForLevel(level)){x-=xpForLevel(level);level++;}
  const rating=Math.max(0,p.rating+Math.min(12,Math.floor(score/20)));
  await client.query('UPDATE players SET xp=$2,level=$3,rating=$4,dark_tokens=dark_tokens+$5 WHERE telegram_id=$1',[req.user.id,x,level,rating,tokens]);
  await client.query('INSERT INTO matches(telegram_id,game,score,xp_gain,token_gain,rating_change) VALUES($1,$2,$3,$4,$5,$6)',
   [req.user.id,game,score,xp,tokens,rating-p.rating]);
  await client.query('INSERT INTO notifications(telegram_id,title,body) VALUES($1,$2,$3)',[req.user.id,'Матч завершён',`${game}: +${xp} EXP и +${tokens} DT`]);
  await client.query('COMMIT');res.json({ok:true,xp,tokens,level,rating});
 }catch(e){await client.query('ROLLBACK');console.error(e);res.status(500).json({error:'Не удалось сохранить матч'});}
 finally{client.release();}
});
app.get('/api/admin',async(req,res)=>{
 const ids=(process.env.ADMIN_TELEGRAM_IDS||'').split(',').map(x=>x.trim());
 if(!ids.includes(String(req.user.id)))return res.status(403).json({error:'Доступ запрещён'});
 const [players,matches]=await Promise.all([pool.query('SELECT COUNT(*)::int n FROM players'),pool.query('SELECT COUNT(*)::int n FROM matches')]);
 res.json({players:players.rows[0].n,matches:matches.rows[0].n});
});
app.get('*',(req,res)=>res.sendFile(path.join(__dirname,'../public/index.html')));
const port=process.env.PORT||10000;
init().then(()=>app.listen(port,()=>console.log(`DARKGAMES listening on ${port}`))).catch(e=>{console.error(e);process.exit(1)});
