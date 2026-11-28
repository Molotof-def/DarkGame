import { api } from './api.js';
export const state = { me: null, tab: 'home' };
export async function refreshMe() {
  state.me = await api.get('/me');
  window.dispatchEvent(new CustomEvent('dg:me'));
  return state.me;
}
