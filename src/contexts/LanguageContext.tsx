import { createContext, useContext, useEffect, useState, useMemo, ReactNode } from 'react';
import type { LanguageContextType, Language } from '@/types';
import enTranslations from '@/translations/en.json';
import ruTranslations from '@/translations/ru.json';

const translations = {
  en: enTranslations,
  ru: ruTranslations,
};

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

export const useLanguage = () => {
  const context = useContext(LanguageContext);
  if (context === undefined) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return context;
};

interface LanguageProviderProps {
  children: ReactNode;
}

const getNestedValue = (obj: Record<string, unknown>, path: string): string => {
  return path.split('.').reduce((acc, key) => {
    if (acc && typeof acc === 'object' && key in acc) {
      return (acc as Record<string, unknown>)[key];
    }
    return path;
  }, obj as unknown) as string;
};

export const LanguageProvider = ({ children }: LanguageProviderProps) => {
  const [language, setLanguageState] = useState<Language>(() => {
    if (typeof window !== 'undefined') {
      const requested = new URLSearchParams(window.location.search).get('lang');
      if (requested === 'ru' || requested === 'en') return requested;
      const saved = localStorage.getItem('language');
      const validLanguages: Language[] = ['en', 'ru'];
      if (saved && validLanguages.includes(saved as Language)) {
        return saved as Language;
      }
      return 'ru';
    }
    return 'ru';
  });

  useEffect(() => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('language', language);
    }
  }, [language]);

  const setLanguage = useMemo(() => {
    return (lang: Language) => {
      setLanguageState(lang);
      const url = new URL(window.location.href);
      if (url.searchParams.has('lang')) {
        url.searchParams.set('lang', lang);
        window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
      }
    };
  }, []);

  const t = useMemo(() => {
    return (key: string): string => {
      try {
        const translation = getNestedValue(translations[language], key);
        return translation || key;
      } catch (error) {
        console.error('Translation error:', error);
        return key;
      }
    };
  }, [language]);

  const value: LanguageContextType = useMemo(() => ({
    language,
    setLanguage,
    t,
  }), [language, setLanguage, t]);

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
};

