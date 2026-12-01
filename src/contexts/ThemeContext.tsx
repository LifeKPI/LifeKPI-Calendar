import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import type { ThemeContextType, AccentColor } from '@/types';

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export const useTheme = () => {
  const context = useContext(ThemeContext);
  if (context === undefined) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
};

interface ThemeProviderProps {
  children: ReactNode;
}

export const ThemeProvider = ({ children }: ThemeProviderProps) => {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem('theme');
    if (saved) {
      return saved as 'light' | 'dark';
    }
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });

  const [accentColor, setAccentColorState] = useState<AccentColor>(() => {
    const saved = localStorage.getItem('accentColor');
    return (saved as AccentColor) || 'blue';
  });

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem('theme', theme);
    
    // Обновляем theme-color для PWA title bar
    const themeColorMeta = document.querySelector('meta[name="theme-color"]');
    if (themeColorMeta) {
      themeColorMeta.setAttribute('content', theme === 'dark' ? '#1f2937' : '#ffffff');
    }
  }, [theme]);

  useEffect(() => {
    const root = document.documentElement;
    // Устанавливаем CSS переменные для акцентного цвета
    const colorMap: Record<AccentColor, { light: string; dark: string }> = {
      red: { light: '#dc2626', dark: '#ef4444' },
      orange: { light: '#ea580c', dark: '#f97316' },
      yellow: { light: '#ca8a04', dark: '#eab308' },
      green: { light: '#16a34a', dark: '#22c55e' },
      teal: { light: '#0d9488', dark: '#14b8a6' },
      cyan: { light: '#0891b2', dark: '#06b6d4' },
      blue: { light: '#2563eb', dark: '#3b82f6' },
      indigo: { light: '#4f46e5', dark: '#6366f1' },
      purple: { light: '#9333ea', dark: '#a855f7' },
      pink: { light: '#db2777', dark: '#ec4899' },
    };

    const colors = colorMap[accentColor] || colorMap.blue;
    root.style.setProperty('--accent-color', colors.light);
    root.style.setProperty('--accent-color-dark', colors.dark);
    root.setAttribute('data-accent-color', accentColor);
    localStorage.setItem('accentColor', accentColor);
  }, [accentColor]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  };

  const setAccentColor = (color: AccentColor) => {
    setAccentColorState(color);
  };

  const value: ThemeContextType = {
    theme,
    accentColor,
    toggleTheme,
    setAccentColor,
  };

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};




