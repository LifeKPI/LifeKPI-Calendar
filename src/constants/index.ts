export const APP_NAME = 'LifeKPI';

export const ROUTES = {
  DASHBOARD: '/dashboard',
  CALENDAR: '/calendar',
  CHAT: '/chat',
  HOME: '/',
  AUTH_CALLBACK: '/auth/callback',
  GOOGLE_CALENDAR_CALLBACK: '/auth/google-calendar-callback',
  TELEGRAM_GOOGLE_AUTH: '/auth/telegram-google',
  FORGOT_PASSWORD: '/forgot-password',
  COMPLETE_PROFILE: '/complete-profile',
  SELECT_AVATAR: '/select-avatar',
  PRICING: '/pricing',
  DELIVERY: '/delivery',
  OFFER: '/offer',
  PRIVACY: '/privacy-policy',
  CONTACTS: '/contacts',
  REQUISITES: '/requisites',
  POLICY: '/policy',
} as const;

export const SUPPORTED_LANGUAGES: Array<{ code: string; name: string }> = [
  { code: 'en', name: 'English' },
  { code: 'ru', name: 'Русский' },
];

// Boosty subscription links
export const BOOSTY_LINKS = {
  monthly: 'https://boosty.to/caho/purchase/3721994?ssource=DIRECT&share=subscription_link',
  forever: 'https://boosty.to/caho/purchase/3722040?ssource=DIRECT&share=subscription_link',
  support: 'https://boosty.to/caho/donate',
} as const;
