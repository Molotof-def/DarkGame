const tg = window.Telegram && window.Telegram.WebApp;
const headers = { 'Content-Type': 'application/json' };
if (tg && tg.initData) headers['X-Telegram-Init-Data'] = tg.initData;
else {
  // Local development only: the server honours this header solely when ALLOW_DEV_AUTH=1 and NODE_ENV != production.
  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  if (local) headers['X-Dev-User'] = new URLSearchParams(location.search).get('dev') || '1';
}

export class ApiError extends Error {
  constructor(message, status) { super(message); this.status = status; }
}

async function call(method, url, body) {
  let res;
  const requestHeaders = {...headers};
  try { const token = sessionStorage.getItem('dg-session'); if (token) requestHeaders.Authorization = `Bearer ${token}`; } catch (_) {}
  const controller = new AbortController();
  const timer = setTimeout(()=>controller.abort(),12000);
  try {
    res = await fetch('/api' + url, { method, headers:requestHeaders, signal:controller.signal, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch (e) {
    throw new ApiError('Нет соединения с сервером', 0);
  } finally { clearTimeout(timer); }
  let data = null;
  try { data = await res.json(); } catch (_) { /* empty */ }
  if (!res.ok) throw new ApiError((data && data.error) || 'Ошибка запроса', res.status);
  if (url === '/session' && data?.token) { try { sessionStorage.setItem('dg-session',data.token); } catch (_) {} }
  return data;
}
export const api = {
  get: (u) => call('GET', u),
  post: (u, b = {}) => call('POST', u, b),
  del: (u) => call('DELETE', u),
};
export { tg };
