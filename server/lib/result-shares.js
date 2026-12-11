'use strict';

const {randomBytes}=require('node:crypto');
const path=require('node:path');
const R=require('./rebirth');

const slugPattern=/^[A-Za-z0-9_-]{24}$/;
const uuidPattern=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const columnList="s.slug,m.game,m.score,m.won,m.stats,p.friend_code,(g.state->'rebirth'->>'mode'='endless') AS duel";
const medium=path.join(__dirname,'..','..','public','media');
const accent={
  dead_frequency:'#a9f6df',
  magnet_rift:'#8cdeee',comet_relay:'#8edbd9',canyon_rush:'#ffbf88',pulse_stage:'#ddbbf8',
  orbit_flick:'#b1d1ff',patch_bay:'#9ae2da',crate_shift:'#f0cc88',crystal_sort:'#a8dfb2',
  dive_veil:'#9debe0',hex_bloom:'#f0cca5',
};
const escape=(value)=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const scoreFormat=new Intl.NumberFormat('ru-RU');
const safeInteger=(value)=>Number.isInteger(value)&&value>=0?value:null;

async function findShare(db,slug){
  if(typeof slug!=='string'||!slugPattern.test(slug))return null;
  const {rows:[row]}=await db.query(`SELECT ${columnList} FROM result_shares s JOIN matches m ON m.id=s.match_id
    JOIN players p ON p.telegram_id=m.telegram_id LEFT JOIN game_sessions g ON g.id=m.session_id WHERE s.slug=$1 AND NOT p.banned`,[slug]);
  if(!row||!Object.hasOwn(R.metadata,row.game))return null;
  row.duel=Boolean(row.duel&&R.spotlight.includes(row.game));
  return row;
}

async function makeShare(db,session,player){
  if(typeof session!=='string'||!uuidPattern.test(session))return null;
  const result=await db.query(`INSERT INTO result_shares(slug,match_id)
    SELECT $3,id FROM matches WHERE session_id=$1 AND telegram_id=$2 AND game=ANY($4)
    ON CONFLICT(match_id) DO UPDATE SET match_id=EXCLUDED.match_id RETURNING slug`,
  [session,player,randomBytes(18).toString('base64url'),R.ids]);
  return result.rowCount?findShare(db,result.rows[0].slug):null;
}

function details(row){
  const game=row.game.replace(/_run$/,'');
  const score=scoreFormat.format(row.score);
  const title=R.metadata[row.game].replace(/ · Архив$/,'');
  const failed=!row.won||row.stats?.ending==='loss';
  const waves=safeInteger(row.stats?.waves);
  const difficulty=['','Лёгкая','Обычная','Высокая'][safeInteger(row.stats?.difficulty)]||'';
  const status=failed?'Поражение':row.stats?.mode==='endless'?'Успешный забег':'Победа';
  const extra=[row.stats?.challengeDay?'Забег дня':difficulty,waves===null?'':`Серии: ${waves}`].filter(Boolean).join('   ·   ');
  return {game,title,score,status,extra,tone:failed?'#ffc0aa':accent[game]||'#a9defb'};
}

async function renderCard(row){
  const sharp=require('sharp');
  const {game,title,score,status,extra,tone}=details(row);
  const backdrop=await sharp(path.join(medium,`${game}.webp`)).resize(960,504,{fit:'cover',position:'attention'}).toBuffer();
  const overlay=Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="960" height="504" viewBox="0 0 960 504">
    <defs>
      <linearGradient id="shade"><stop stop-color="#080c13" stop-opacity=".97"/><stop offset=".58" stop-color="#080c13" stop-opacity=".77"/><stop offset="1" stop-color="#080c13" stop-opacity=".03"/></linearGradient>
      <linearGradient id="floor" x2="0" y2="1"><stop stop-color="#121420" stop-opacity=".14"/><stop offset="1" stop-color="#080c13" stop-opacity=".83"/></linearGradient>
    </defs>
    <rect width="960" height="504" fill="url(#floor)"/><rect width="960" height="504" fill="url(#shade)"/>
    <path d="M37 73V37h36M887 37h36v36M37 431v36h36M887 467h36v-36" fill="none" stroke="${tone}" stroke-width="2" opacity=".8"/>
    <g font-family="DejaVu Sans,sans-serif">
      <text x="58" y="83" font-size="24" font-weight="800" letter-spacing="3" fill="#f3f5ff">DARK GAME</text>
      <text x="58" y="179" fill="${tone}" font-size="27" font-weight="600">${escape(status)}</text>
      <text x="58" y="231" fill="#f4f6ff" font-size="43" font-weight="800">${escape(title)}</text>
      <text x="58" y="347" fill="#f4f6ff" font-size="94" font-weight="800">${escape(score)}</text>
      <text x="62" y="389" fill="${tone}" font-size="24" font-weight="700">ОЧКИ</text>
      <text x="62" y="440" fill="#e1e9f4" font-size="20">${escape(extra)}</text>
    </g>
  </svg>`);
  return sharp(backdrop).composite([{input:overlay}]).jpeg({quality:87,mozjpeg:true}).toBuffer();
}

module.exports={details,escape,findShare,makeShare,renderCard,slugPattern};
