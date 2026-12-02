import { api } from '../api.js';

const STORAGE = 'dg-pending-result';

export function storePending(player, session, log) {
  try { sessionStorage.setItem(STORAGE, JSON.stringify({ player, session, log })); }
  catch (_) { /* Временное хранилище может быть отключено. */ }
}

export function forgetPending(session) {
  try {
    const current=JSON.parse(sessionStorage.getItem(STORAGE)||'null');
    if(current?.session===session)sessionStorage.removeItem(STORAGE);
  } catch (_) { /* Не участвует в серверном начислении. */ }
}

export async function replayPending(player) {
  let payload;
  try { payload=JSON.parse(sessionStorage.getItem(STORAGE)||'null'); }
  catch (_) { return null; }
  if(!payload||payload.player!==player)return null;
  try {
    const result=await api.post(`/games/${payload.session}/action`,{type:'submit',log:payload.log});
    forgetPending(payload.session);
    return result;
  } catch(error) {
    if([400,404,409,410,422].includes(error.status))forgetPending(payload.session);
    return null;
  }
}
