'use strict';
const {weekKey}=require('./dates');
const ROUTE=['canyon_rush_run','dive_veil_run','foldline_run'];
async function recordLeg(db,player,game,match,now){
  if(!ROUTE.includes(game))return;
  const {rows:[membership]}=await db.query('SELECT club FROM game_club_members WHERE player=$1',[player]);
  if(!membership)return;
  await db.query('SELECT id FROM game_clubs WHERE id=$1 FOR UPDATE',[membership.club]);
  const {rows:[size]}=await db.query('SELECT COUNT(*)::int count FROM game_club_members WHERE club=$1',[membership.club]);
  if(size.count<3)return;
  const week=weekKey(now);
  const {rows}=await db.query('SELECT player,leg FROM game_club_legs WHERE club=$1 AND week=$2 ORDER BY leg',[membership.club,week]);
  if(ROUTE[rows.length]!==game||rows.some(row=>String(row.player)===String(player)))return;
  await db.query(`INSERT INTO game_club_legs(club,week,leg,player,match)
    SELECT club,$3,$4,$1,$5 FROM game_club_members WHERE player=$1 AND club=$2`,
    [player,membership.club,week,rows.length+1,match]);
}
module.exports={ROUTE,recordLeg};
