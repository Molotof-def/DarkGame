import {tg} from './api.js';

export async function shareText({text,url},fallback){
  if(url&&tg?.openTelegramLink){
    try{
      const params=new URLSearchParams({url,text});
      tg.openTelegramLink('https://t.me/share/url?'+params);
      return 'Выбери чат в Telegram';
    }catch (_) { /* Try the device share sheet. */ }
  }
  if(navigator.share){
    try{
      await navigator.share({text,...(url?{url}:{})});
      return 'Готово';
    }catch (error) {
      if(error.name==='AbortError')return '';
    }
  }
  const value=url?text+'\n'+url:text;
  try {
    if(navigator.clipboard){
      await navigator.clipboard.writeText(value);return 'Скопировано';
    }
  }catch (_) { /* Show selectable text when clipboard access is denied. */ }
  fallback.value=value;fallback.hidden=false;fallback.focus();fallback.select();
  return 'Скопируй текст';
}

export function hasPreparedSharing(){
  return typeof tg?.shareMessage==='function'&&Boolean(tg.isVersionAtLeast?.('8.0'));
}

export function sharePrepared(id,callback){
  return tg.shareMessage(id,callback);
}
