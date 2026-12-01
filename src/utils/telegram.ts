/**
 * Utility functions for Telegram Mini App integration
 */

/**
 * Checks if the app is running inside Telegram Mini App
 */
export const isTelegramMiniApp = (): boolean => {
  if (typeof window === 'undefined') return false;
  
  const tg = (window as any).Telegram?.WebApp;
  if (!tg) return false;
  
  // Additional check: Telegram WebApp should have initData or version
  return !!(tg.initData || tg.initDataUnsafe || tg.version);
};

/**
 * Gets Telegram WebApp instance if available
 */
export const getTelegramWebApp = (): any => {
  if (typeof window === 'undefined') return null;
  return (window as any).Telegram?.WebApp || null;
};

/**
 * Opens a link in external browser (for Telegram Mini App)
 * Falls back to window.open for regular browsers
 */
export const openExternalLink = (url: string): void => {
  const tg = getTelegramWebApp();
  if (tg) {
    tg.openLink(url);
  } else {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
};
