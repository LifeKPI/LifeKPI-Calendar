import React, { useEffect, useState } from 'react';
import { signInWithPopup, GoogleAuthProvider } from 'firebase/auth';
import { auth } from '@/lib/firebase';

type AuthState = 'loading' | 'signing-in' | 'generating-code' | 'success' | 'error';

export const TelegramGoogleAuthPage: React.FC = () => {
  const [state, setState] = useState<AuthState>('loading');
  const [code, setCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const performAuth = async () => {
      try {
        setState('signing-in');
        
        // Sign in with Google
        const provider = new GoogleAuthProvider();
        const result = await signInWithPopup(auth, provider);
        
        if (!result.user) {
          throw new Error('No user returned from Google sign-in');
        }

        setState('generating-code');
        
        // Get ID token
        const idToken = await result.user.getIdToken();
        
        // Call backend to generate auth code
        const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001';
        const response = await fetch(`${backendUrl}/api/auth/generate-code`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken }),
        });

        if (!response.ok) {
          const errorData = await response.json();
          throw new Error(errorData.error || 'Failed to generate auth code');
        }

        const { code: authCode } = await response.json();
        setCode(authCode);
        setState('success');
        
        // Sign out from this browser session (we only need the code)
        await auth.signOut();
        
      } catch (err: any) {
        console.error('Auth error:', err);
        
        if (err?.code === 'auth/popup-closed-by-user') {
          setError('Вы закрыли окно авторизации. Попробуйте снова.');
        } else if (err?.code === 'auth/popup-blocked') {
          setError('Браузер заблокировал всплывающее окно. Разрешите popup для этого сайта.');
        } else {
          setError(err.message || 'Произошла ошибка при авторизации');
        }
        setState('error');
      }
    };

    performAuth();
  }, []);

  const handleRetry = () => {
    window.location.reload();
  };

  const handleCopyCode = () => {
    if (code) {
      navigator.clipboard.writeText(code);
    }
  };

  if (state === 'loading' || state === 'signing-in') {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl shadow-xl p-8 max-w-md w-full text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-4 border-blue-600 border-t-transparent mx-auto mb-4"></div>
          <h2 className="text-xl font-semibold text-gray-800 mb-2">
            Авторизация через Google
          </h2>
          <p className="text-gray-600">
            {state === 'loading' ? 'Загрузка...' : 'Выберите аккаунт Google...'}
          </p>
        </div>
      </div>
    );
  }

  if (state === 'generating-code') {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl shadow-xl p-8 max-w-md w-full text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-4 border-green-600 border-t-transparent mx-auto mb-4"></div>
          <h2 className="text-xl font-semibold text-gray-800 mb-2">
            Создание кода авторизации
          </h2>
          <p className="text-gray-600">
            Подождите немного...
          </p>
        </div>
      </div>
    );
  }

  if (state === 'error') {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl shadow-xl p-8 max-w-md w-full text-center">
          <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <svg className="w-8 h-8 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </div>
          <h2 className="text-xl font-semibold text-gray-800 mb-2">
            Ошибка авторизации
          </h2>
          <p className="text-gray-600 mb-6">
            {error}
          </p>
          <button
            onClick={handleRetry}
            className="w-full py-3 px-4 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 transition-colors"
          >
            Попробовать снова
          </button>
        </div>
      </div>
    );
  }

  // Success state
  return (
    <div className="min-h-screen bg-gradient-to-b from-blue-50 to-white flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl p-8 max-w-md w-full text-center">
        <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-6">
          <svg className="w-10 h-10 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
          </svg>
        </div>
        
        <h2 className="text-2xl font-bold text-gray-800 mb-2">
          Авторизация успешна!
        </h2>
        
        <p className="text-gray-600 mb-6">
          Вернитесь в Telegram и введите этот код:
        </p>
        
        <div className="relative mb-6">
          <div 
            className="bg-gray-100 rounded-xl py-4 px-6 text-3xl font-mono font-bold tracking-widest text-gray-800 select-all cursor-pointer"
            onClick={handleCopyCode}
          >
            {code}
          </div>
          <button
            onClick={handleCopyCode}
            className="absolute right-3 top-1/2 -translate-y-1/2 p-2 text-gray-500 hover:text-gray-700 transition-colors"
            title="Скопировать код"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
            </svg>
          </button>
        </div>
        
        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 mb-6">
          <p className="text-sm text-yellow-800">
            ⏱️ Код действителен <strong>5 минут</strong>
          </p>
        </div>
        
        <p className="text-sm text-gray-500">
          После ввода кода вы будете авторизованы в Mini App
        </p>
      </div>
    </div>
  );
};
