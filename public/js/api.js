export let tg = window.Telegram?.WebApp;
const launchData = new URLSearchParams(location.hash.slice(1)).get('tgWebAppData');
document.querySelector('#telegram-sdk')?.addEventListener('load',()=>{
  tg=window.Telegram?.WebApp;
  window.dispatchEvent(new Event('dg:telegram-ready'));
});

export class ApiError extends Error {
  constructor(message, status) { super(message); this.status = status; }
}

async function call(method, url, body) {
  let res;
  const requestHeaders = { 'Content-Type':'application/json' };
  const signed = tg?.initData || launchData;
  if (signed) requestHeaders['X-Telegram-Init-Data'] = signed;
  else if (['localhost','127.0.0.1'].includes(location.hostname)) {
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
  if (!res.ok) throw new ApiError(data?.error || `Ошибка запроса (${res.status})`, res.status);
  if (url === '/session' && data?.token) { try { sessionStorage.setItem('dg-session',data.token); } catch (_) {} }
  return data;
}
export const api = {
  get: (u) => call('GET', u),
  post: (u, b = {}) => call('POST', u, b),
  del: (u) => call('DELETE', u),
};

