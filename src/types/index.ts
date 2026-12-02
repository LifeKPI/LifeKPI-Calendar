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

