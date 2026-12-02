export let tg = window.Telegram?.WebApp;
const launch = new URLSearchParams(location.hash.slice(1).replace(/^\?/, ''));
const signedLaunch = launch.get('tgWebAppData') || '';
export const telegramLaunch = Boolean(signedLaunch || launch.has('tgWebAppPlatform') || tg?.initData);
export const devHost = ['localhost','127.0.0.1'].includes(location.hostname);

export const telegramReady = new Promise((resolve) => {
  if (tg) { resolve(); return; }
  const sdk = document.createElement('script');
  sdk.src = 'https://telegram.org/js/telegram-web-app.js';
  sdk.async = true;
  sdk.onload = () => {
    tg = window.Telegram?.WebApp;
    resolve();
    window.dispatchEvent(new Event('dg:telegram-ready'));
  };
  sdk.onerror = resolve;
  document.head.append(sdk);
});

export function hasLaunchCredentials() {
  if (tg?.initData || signedLaunch || devHost) return true;
  try { return Boolean(sessionStorage.getItem('dg-session')); }
  catch (_) { return false; }
}

export class ApiError extends Error {
  constructor(message, status, code) { super(message); this.status = status; this.code = code; }
}

async function call(method, url, body) {
  let res;
  const requestHeaders = { 'Content-Type':'application/json' };
  const signed = signedLaunch || tg?.initData;
  if (signed) requestHeaders['X-Telegram-Init-Data'] = signed;
  else if (devHost) {
    requestHeaders['X-Dev-User'] = new URLSearchParams(location.search).get('dev') || '1';
  }
  try { const token = sessionStorage.getItem('dg-session'); if (token) requestHeaders.Authorization = `Bearer ${token}`; } catch (_) {}
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), url === '/session' ? 75000 : 35000);
  let data;
  try {
    res = await fetch('/api' + url, { method, headers:requestHeaders, cache:'no-store', signal:controller.signal, body: body === undefined ? undefined : JSON.stringify(body) });
    if (!res.headers.get('content-type')?.includes('application/json')) {
      throw new ApiError(res.status >= 500 ? 'Сервис запускается или временно недоступен. Повтори запрос.' : 'По адресу API пришла веб-страница. Проверь адрес Mini App на Render.', res.status || 502);
    }
    data = await res.json();
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (controller.signal.aborted) throw new ApiError('Сервер долго отвечает. Попробуй ещё раз.', 408);
    if (error instanceof SyntaxError) throw new ApiError('Пришёл неполный ответ сервера. Повтори запрос.', 502);
    throw new ApiError(navigator.onLine === false ? 'Устройство сейчас без интернета.' : 'Запрос прервался до получения ответа. Проверь сеть и повтори.', 0);
  } finally { clearTimeout(timer); }
  if (!res.ok) throw new ApiError(data?.error || `Ошибка запроса (${res.status})`, res.status, data?.code);
  if (url === '/session' && data?.token) { try { sessionStorage.setItem('dg-session',data.token); } catch (_) {} }
  return data;
}
export const api = {
  get: (u) => call('GET', u),
  post: (u, b = {}) => call('POST', u, b),
  del: (u) => call('DELETE', u),
};

