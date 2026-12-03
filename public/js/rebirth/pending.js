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

export function pendingResult(player) {
  try {
    const payload=JSON.parse(sessionStorage.getItem(STORAGE)||'null');
    return payload?.player===player?payload:null;
  } catch (_) { return null; }
}

export async function replayPending(player) {
  const payload=pendingResult(player);
  if(!payload)return null;
  try {
    const result=await api.post(`/games/${payload.session}/action`,{type:'submit',log:payload.log});
    forgetPending(payload.session);
    return result;
  } catch(error) {
    if([400,404,409,410,422].includes(error.status))forgetPending(payload.session);
    return null;
  }
}
