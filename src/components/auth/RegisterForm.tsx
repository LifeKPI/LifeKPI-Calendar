import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { ROUTES } from '@/constants';
import { getUserProfile } from '@/services/profile';
import { auth } from '@/lib/firebase';
import { isTelegramMiniApp, getTelegramWebApp } from '@/utils/telegram';

interface RegisterFormProps {
  onSwitchToLogin?: () => void;
  onAuthed?: () => void;
  variant?: 'page' | 'modal';
}

export const RegisterForm: React.FC<RegisterFormProps> = ({ onSwitchToLogin, onAuthed, variant = 'page' }) => {
  const [isLoading, setIsLoading] = useState(false);
  const [authCode, setAuthCode] = useState('');
  const [showCodeInput, setShowCodeInput] = useState(false);
  const { signInWithGoogle, signInWithTelegramCode } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const isMiniApp = isTelegramMiniApp();

  const handleOpenGoogleAuth = () => {
    const tg = getTelegramWebApp();
    if (tg) {
      const authUrl = `${window.location.origin}${ROUTES.TELEGRAM_GOOGLE_AUTH}`;
      tg.openLink(authUrl);
      setShowCodeInput(true);
    }
  };

  const handleSubmitCode = async () => {
    if (!authCode.trim()) return;
    
    setIsLoading(true);
    try {
      await signInWithTelegramCode(authCode);
      onAuthed?.();
      
      try {
        const currentUser = auth.currentUser;
        if (currentUser) {
          const profile = await getUserProfile(currentUser.uid);
          if (profile && profile.displayName && profile.username) {
            window.localStorage.setItem('profileCompleted', 'true');
            navigate(ROUTES.HOME);
            return;
          }
        }
      } catch (error) {
        console.error('Error checking profile:', error);
      }
      
      const profileCompleted = window.localStorage.getItem('profileCompleted');
      if (!profileCompleted) {
        navigate(ROUTES.COMPLETE_PROFILE);
      } else {
        navigate(ROUTES.HOME);
      }
    } catch (error) {
      console.error('Code auth error:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setIsLoading(true);
    try {
      await signInWithGoogle();
      onAuthed?.();
      
      // Check if profile is completed by checking Firestore
      try {
        const currentUser = auth.currentUser;
        if (currentUser) {
          const profile = await getUserProfile(currentUser.uid);
          if (profile && profile.displayName && profile.username) {
            // User already has a complete profile
            window.localStorage.setItem('profileCompleted', 'true');
            navigate(ROUTES.HOME);
            return;
          }
        }
      } catch (error) {
        console.error('Error checking profile:', error);
      }
      
      // Check localStorage as fallback
      const profileCompleted = window.localStorage.getItem('profileCompleted');
      if (!profileCompleted) {
        navigate(ROUTES.COMPLETE_PROFILE);
      } else {
        navigate(ROUTES.HOME);
      }
    } catch (error) {
      console.error('Google sign in error:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const renderTelegramAuthUI = () => {
    if (showCodeInput) {
      return (
        <div className="space-y-4">
          <p className="text-sm text-center text-gray-600 dark:text-gray-400 mb-4">
            Авторизуйтесь в браузере и введите код:
          </p>
          
          <input
            type="text"
            value={authCode}
            onChange={(e) => setAuthCode(e.target.value.toUpperCase())}
            placeholder="XXXXXX"
            maxLength={6}
            className="w-full py-3 px-4 text-center text-2xl font-mono font-bold tracking-widest uppercase border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          />
          
          <button
            type="button"
            onClick={handleSubmitCode}
            disabled={isLoading || authCode.length < 6}
            className="w-full py-3 px-4 inline-flex justify-center items-center gap-x-2 text-sm font-medium rounded-lg bg-green-600 text-white hover:bg-green-700 disabled:opacity-50 disabled:pointer-events-none transition-colors"
          >
            {isLoading ? 'Проверка...' : 'Зарегистрироваться'}
          </button>
          
          <div className="flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={handleOpenGoogleAuth}
              className="text-sm text-blue-600 dark:text-blue-400 hover:underline"
            >
              Открыть авторизацию
            </button>
            <span className="text-gray-400">|</span>
            <button
              type="button"
              onClick={() => setShowCodeInput(false)}
              className="text-sm text-gray-500 dark:text-gray-400 hover:underline"
            >
              Назад
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={handleOpenGoogleAuth}
          disabled={isLoading}
          className="w-full py-3 px-4 inline-flex justify-center items-center gap-x-2 text-sm font-medium rounded-lg border border-gray-200 bg-white text-gray-800 shadow-sm hover:bg-gray-50 disabled:opacity-50 dark:bg-gray-800 dark:border-gray-700 dark:text-white dark:hover:bg-gray-700"
        >
          <svg className="w-4 h-auto" width="46" height="47" viewBox="0 0 46 47" fill="none">
            <path d="M46 24.0287C46 22.09 45.8533 20.68 45.5013 19.2112H23.4694V27.9356H36.4069C36.1429 30.1094 34.7347 33.37 31.5957 35.5731L31.5663 35.8669L38.5191 41.2719L38.9885 41.3306C43.4477 37.2181 46 31.1669 46 24.0287Z" fill="#4285F4"/>
            <path d="M23.4694 47C29.8061 47 35.1161 44.9144 39.0179 41.3012L31.625 35.5437C29.6301 36.9244 26.9898 37.8937 23.4987 37.8937C17.2793 37.8937 12.0281 33.7812 10.1505 28.1412L9.88649 28.1706L2.61097 33.7812L2.52296 34.0456C6.36608 41.7125 14.287 47 23.4694 47Z" fill="#34A853"/>
            <path d="M10.1212 28.1413C9.62245 26.6725 9.32908 25.1156 9.32908 23.5C9.32908 21.8844 9.62245 20.3275 10.0918 18.8588V18.5356L2.75765 12.8369L2.52296 12.9544C0.909439 16.1269 0 19.7106 0 23.5C0 27.2894 0.909439 30.8731 2.49362 34.0456L10.1212 28.1413Z" fill="#FBBC05"/>
            <path d="M23.4694 9.07688C27.8699 9.07688 30.8622 10.9863 32.5344 12.5725L39.1645 6.11C35.0867 2.32063 29.8061 0 23.4694 0C14.287 0 6.36607 5.2875 2.49362 12.9544L10.0918 18.8588C11.9987 13.1894 17.25 9.07688 23.4694 9.07688Z" fill="#EB4335"/>
          </svg>
          {t('auth.signUpWithGoogle')}
        </button>
        
        <p className="text-xs text-center text-gray-500 dark:text-gray-400">
          Откроется браузер для авторизации
        </p>
        
        <button
          type="button"
          onClick={() => setShowCodeInput(true)}
          className="w-full py-2 text-sm text-blue-600 dark:text-blue-400 hover:underline"
        >
          У меня есть код
        </button>
      </div>
    );
  };

  const content = (
    <div className={variant === 'modal' ? 'p-4 sm:p-6' : 'p-4 sm:p-7'}>
      {variant === 'page' && (
        <div className="text-center">
          <h1 className="block text-2xl font-bold text-gray-800 dark:text-white">{t('auth.register')}</h1>
          <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">
            {t('auth.alreadyHaveAccount')}{' '}
            {onSwitchToLogin ? (
              <button
                type="button"
                onClick={onSwitchToLogin}
                className="text-blue-600 decoration-2 hover:underline focus:outline-hidden focus:underline font-medium dark:text-blue-500"
              >
                {t('auth.signInHere')}
              </button>
            ) : null}
          </p>
        </div>
      )}

      <div className={variant === 'page' ? 'mt-5' : ''}>
        {isMiniApp ? (
          renderTelegramAuthUI()
        ) : (
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={isLoading}
            className="w-full py-3 px-4 inline-flex justify-center items-center gap-x-2 text-sm font-medium rounded-lg border border-gray-200 bg-white text-gray-800 shadow-sm hover:bg-gray-50 disabled:opacity-50 disabled:pointer-events-none dark:bg-gray-800 dark:border-gray-700 dark:text-white dark:hover:bg-gray-700 dark:focus:outline-none dark:focus:ring-1 dark:focus:ring-gray-600"
          >
            <svg className="w-4 h-auto" width="46" height="47" viewBox="0 0 46 47" fill="none">
              <path d="M46 24.0287C46 22.09 45.8533 20.68 45.5013 19.2112H23.4694V27.9356H36.4069C36.1429 30.1094 34.7347 33.37 31.5957 35.5731L31.5663 35.8669L38.5191 41.2719L38.9885 41.3306C43.4477 37.2181 46 31.1669 46 24.0287Z" fill="#4285F4"/>
              <path d="M23.4694 47C29.8061 47 35.1161 44.9144 39.0179 41.3012L31.625 35.5437C29.6301 36.9244 26.9898 37.8937 23.4987 37.8937C17.2793 37.8937 12.0281 33.7812 10.1505 28.1412L9.88649 28.1706L2.61097 33.7812L2.52296 34.0456C6.36608 41.7125 14.287 47 23.4694 47Z" fill="#34A853"/>
              <path d="M10.1212 28.1413C9.62245 26.6725 9.32908 25.1156 9.32908 23.5C9.32908 21.8844 9.62245 20.3275 10.0918 18.8588V18.5356L2.75765 12.8369L2.52296 12.9544C0.909439 16.1269 0 19.7106 0 23.5C0 27.2894 0.909439 30.8731 2.49362 34.0456L10.1212 28.1413Z" fill="#FBBC05"/>
              <path d="M23.4694 9.07688C27.8699 9.07688 30.8622 10.9863 32.5344 12.5725L39.1645 6.11C35.0867 2.32063 29.8061 0 23.4694 0C14.287 0 6.36607 5.2875 2.49362 12.9544L10.0918 18.8588C11.9987 13.1894 17.25 9.07688 23.4694 9.07688Z" fill="#EB4335"/>
            </svg>
            {t('auth.signUpWithGoogle')}
          </button>
        )}
      </div>
    </div>
  );

  if (variant === 'modal') {
    return content;
  }

  return (
    <div className="max-w-md w-full mx-auto px-4 sm:px-0">
      <div className="mt-7 bg-white border border-gray-200 rounded-xl shadow-sm dark:bg-gray-800 dark:border-gray-700">
        {content}
      </div>
    </div>
  );
};
