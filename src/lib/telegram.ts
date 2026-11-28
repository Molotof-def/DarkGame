// Telegram WebApp SDK typed wrapper (loaded via script tag in index.html)

interface TelegramUser {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  photo_url?: string;
  language_code?: string;
}

interface TelegramWebApp {
  initData: string;
  initDataUnsafe?: { user?: TelegramUser; auth_date?: number; hash?: string };
  version?: string;
  platform?: string;
  colorScheme?: 'light' | 'dark';
  themeParams?: Record<string, string>;
  isExpanded?: boolean;
  viewportHeight?: number;
  viewportStableHeight?: number;
  safeAreaInset?: { top?: number; bottom?: number; left?: number; right?: number };
  headerColor?: string;
  backgroundColor?: string;
  ready: () => void;
  expand: () => void;
  close: () => void;
  enableClosingConfirmation?: () => void;
  disableVerticalSwipes?: () => void;
  setBackButtonVisible: (visible: boolean) => void;
  onEvent: (event: string, cb: () => void) => void;
  offEvent: (event: string, cb: () => void) => void;
  openTelegramLink: (url: string) => void;
  shareMessage?: (msgId: string, cb: (success: boolean) => void) => void;
  HapticFeedback?: {
    impactOccurred: (style: string) => void;
    notificationOccurred: (type: string) => void;
    selectionChanged: () => void;
  };
}

declare global {
  interface Window {
    Telegram?: { WebApp?: TelegramWebApp };
  }
}

export const tg: TelegramWebApp | undefined =
  typeof window !== 'undefined' ? window.Telegram?.WebApp : undefined;

export function isInsideTelegram(): boolean {
  return Boolean(tg && tg.initData && tg.initData.length > 0);
}

export function getTelegramUser(): TelegramUser | null {
  return tg?.initDataUnsafe?.user ?? null;
}

export function haptic(type: 'light' | 'medium' | 'heavy' | 'success' | 'error' | 'warning' = 'light') {
  if (!tg?.HapticFeedback) return;
  try {
    if (type === 'success' || type === 'error' || type === 'warning') {
      tg.HapticFeedback.notificationOccurred(type);
    } else {
      tg.HapticFeedback.impactOccurred(type);
    }
  } catch {
    /* ignore */
  }
}

export function setBackButton(visible: boolean) {
  try {
    tg?.setBackButtonVisible(visible);
  } catch {
    /* ignore */
  }
}

export function shareTelegram(text: string) {
  try {
    const url = `https://t.me/share/url?url=${encodeURIComponent('https://t.me/darkgames')}&text=${encodeURIComponent(text)}`;
    tg?.openTelegramLink(url);
  } catch {
    /* ignore */
  }
}

export function readyTelegram() {
  try {
    tg?.ready();
    tg?.expand();
    tg?.disableVerticalSwipes?.();
  } catch {
    /* ignore */
  }
}
