import React from 'react';
import { useLanguage } from '@/contexts/LanguageContext';

export const GoogleCalendarSync: React.FC = () => {
  const { language } = useLanguage();

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400">
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
        <span>{language === 'ru' ? 'Скоро будет доступно' : 'Coming soon'}</span>
      </div>
    </div>
  );
};
