export interface User {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
}

export interface AuthContextType {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, displayName: string) => Promise<void>;
  logout: () => Promise<void>;
  sendSignInLinkToEmail: (email: string) => Promise<void>;
  signInWithEmailLink: (email: string, emailLink: string) => Promise<void>;
  isSignInWithEmailLink: (emailLink: string) => boolean;
  signInWithGoogle: () => Promise<void>;
  signInWithYandex: () => Promise<void>;
  signInWithTelegramCode: (code: string) => Promise<void>;
  sendVerificationCode: (email: string) => Promise<void>;
  verifyCode: (email: string, code: string) => Promise<void>;
  sendPasswordResetEmail: (email: string) => Promise<void>;
}

export type AccentColor = 'red' | 'orange' | 'green' | 'blue' | 'purple' | 'pink' | 'indigo' | 'cyan' | 'teal' | 'yellow';

export interface ThemeContextType {
  theme: 'light' | 'dark';
  accentColor: AccentColor;
  toggleTheme: () => void;
  setAccentColor: (color: AccentColor) => void;
}

export interface AppContextType {
  isLoading: boolean;
  setIsLoading: (loading: boolean) => void;
}

export type Language = 'en' | 'ru';

export interface LanguageContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (key: string) => string;
}

