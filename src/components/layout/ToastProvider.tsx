import React from 'react';
import { Toaster } from 'react-hot-toast';
import { useTheme } from '@/contexts/ThemeContext';

export const ToastProvider: React.FC = () => {
  const { theme } = useTheme();

  return (
    <Toaster
      key={theme}
      position="top-right"
      toastOptions={{
        className: '',
        style: {
          background: theme === 'dark' ? '#1f2937' : '#ffffff',
          color: theme === 'dark' ? '#fff' : '#111827',
          border: theme === 'dark' ? '1px solid #374151' : '1px solid #e5e7eb',
        },
        success: {
          iconTheme: {
            primary: '#10b981',
            secondary: '#fff',
          },
        },
        error: {
          iconTheme: {
            primary: '#ef4444',
            secondary: '#fff',
          },
        },
      }}
    />
  );
};

