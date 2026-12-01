import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Share2 } from 'lucide-react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { usePwaInstall } from '@/contexts/PwaInstallContext';
import { Language } from '@/types';
import { SettingsModal } from './SettingsModal';
import { UpgradeModal } from './UpgradeModal';
import { useAuthModal } from '@/contexts/AuthModalContext';
import { getAccentButtonClasses, getAccentTextClasses } from '@/utils/theme';
import toast from 'react-hot-toast';

export const UserMenuDropdown: React.FC = () => {
  const { user, logout } = useAuth();
  const { theme, toggleTheme, accentColor } = useTheme();
  const { t, language, setLanguage } = useLanguage();
  const { openAuthModal } = useAuthModal();
  const { isInstalled, promptInstall } = usePwaInstall();
  const [isOpen, setIsOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isUpgradeModalOpen, setIsUpgradeModalOpen] = useState(false);
  const [isInstallModalOpen, setIsInstallModalOpen] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [avatarLoadFailed, setAvatarLoadFailed] = useState(false);
  const [profileDisplayName, setProfileDisplayName] = useState<string | null>(null);
  const [userEmoji, setUserEmoji] = useState<string | null>(() => {
    return window.localStorage.getItem('userEmoji') || null;
  });
  const [userPlan, setUserPlan] = useState<'free' | 'plus'>('free');
  const dropdownRef = useRef<HTMLDivElement>(null);
  const avatarButtonRef = useRef<HTMLButtonElement>(null);
  const [dropdownPosition, setDropdownPosition] = useState<{ top: number; bottom: number; left: number } | null>(null);

  // Подгружаем аватарку и имя из профиля (Firebase Auth / Firestore / localStorage), чтобы они отображались в sidebar
  useEffect(() => {
    if (!user) {
      setAvatarUrl(null);
      setAvatarLoadFailed(false);
       setProfileDisplayName(null);
      return;
    }

    const loadAvatar = async () => {
      // Сохраняем photoURL из Firebase Auth как фоллбек
      const authPhotoURL = user.photoURL;
      
      // 1) Основной источник — photoURL и displayName из Firebase Auth
      if (authPhotoURL) {
        setAvatarUrl(authPhotoURL);
        setAvatarLoadFailed(false);
      }
      if (user.displayName) {
        setProfileDisplayName(user.displayName);
      }

      // 2) Загружаем из Firestore (может содержать avatarBase64 и план)
      try {
        const { getUserProfile, isPlusActive, upsertUserProfileDoc } = await import('@/services/profile');
        const profile = await getUserProfile(user.uid);
        if (profile?.displayName) {
          setProfileDisplayName(profile.displayName);
        }
        // Проверяем активность подписки с учетом срока действия
        setUserPlan(isPlusActive(profile) ? 'plus' : 'free');
        
        // Если в Firestore есть photoURL, используем его
        if (profile?.photoURL) {
          setAvatarUrl(profile.photoURL);
          setAvatarLoadFailed(false);
          return;
        }
        
        // Если в Firestore есть avatarBase64, используем его
        if (profile?.avatarBase64) {
          setAvatarUrl(profile.avatarBase64);
          setAvatarLoadFailed(false);
          return;
        }
        
        // Если в Firestore нет photoURL, но есть в Firebase Auth (например, из Google), сохраняем его в Firestore
        if (authPhotoURL && !profile?.photoURL && !profile?.avatarBase64) {
          try {
            await upsertUserProfileDoc({
              uid: user.uid,
              email: user.email ?? null,
              displayName: user.displayName ?? null,
              photoURL: authPhotoURL,
            });
            // После сохранения используем photoURL из Auth
            setAvatarUrl(authPhotoURL);
            setAvatarLoadFailed(false);
            return;
          } catch (error) {
            console.log('Failed to save photoURL to Firestore:', error);
            // Продолжаем с authPhotoURL
          }
        }
      } catch (error) {
        console.log('Failed to load avatar from Firestore:', error);
      }

      // 3) Фоллбек — локальный кэш из настроек профиля
      try {
        const savedAvatar = window.localStorage.getItem('userAvatar');
        if (savedAvatar) {
          setAvatarUrl(savedAvatar);
          setAvatarLoadFailed(false);
        } else if (authPhotoURL) {
          // Если нет в localStorage, но есть в Auth, используем его (не устанавливаем null)
          setAvatarUrl(authPhotoURL);
          setAvatarLoadFailed(false);
        } else {
          // Только если нет нигде, устанавливаем null
          setAvatarUrl(null);
        }
      } catch {
        // При ошибке используем authPhotoURL если есть
        if (authPhotoURL) {
          setAvatarUrl(authPhotoURL);
          setAvatarLoadFailed(false);
        } else {
          setAvatarUrl(null);
        }
      }
    };

      loadAvatar();
      
      // Загружаем эмоджи из localStorage
      const savedEmoji = window.localStorage.getItem('userEmoji');
      setUserEmoji(savedEmoji || null);
  }, [user]);

  // Слушаем изменения плана пользователя в Firestore
  useEffect(() => {
    if (!user?.uid) {
      setUserPlan('free');
      return;
    }

    const unsubscribe = onSnapshot(
      doc(db, 'users', user.uid),
      async (snapshot) => {
        if (snapshot.exists()) {
          const data = snapshot.data();
          const { isPlusActive } = await import('@/services/profile');
          // Проверяем активность подписки с учетом срока действия
          setUserPlan(isPlusActive(data as any) ? 'plus' : 'free');
        }
      },
      (error) => {
        console.error('Error listening to user plan:', error);
      }
    );

    return () => unsubscribe();
  }, [user?.uid]);
  
  // Слушаем изменения эмоджи в localStorage (когда пользователь меняет его в настройках)
  useEffect(() => {
    const handleStorageChange = () => {
      const savedEmoji = window.localStorage.getItem('userEmoji');
      setUserEmoji(savedEmoji || null);
    };
    
    window.addEventListener('storage', handleStorageChange);
    // Также проверяем при фокусе окна (на случай, если эмоджи изменилось в другой вкладке)
    window.addEventListener('focus', handleStorageChange);
    
    return () => {
      window.removeEventListener('storage', handleStorageChange);
      window.removeEventListener('focus', handleStorageChange);
    };
  }, []);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        dropdownRef.current && 
        !dropdownRef.current.contains(event.target as Node) &&
        avatarButtonRef.current &&
        !avatarButtonRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
        setDropdownPosition(null);
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  const handleLogout = async () => {
    try {
      await logout();
      toast.success(t('toast.logoutSuccess'));
    } catch (error) {
      console.error('Logout error:', error);
      toast.error(t('toast.logoutError'));
    }
    setIsOpen(false);
  };

  const handleAvatarClick = () => {
    if (!user) {
      // Если пользователь не залогинен, открываем модалку авторизации
      openAuthModal('register');
      return;
    }
    // Обновляем эмоджи при открытии меню
    const savedEmoji = window.localStorage.getItem('userEmoji');
    setUserEmoji(savedEmoji || null);
    
    // Если залогинен, открываем/закрываем меню
    if (avatarButtonRef.current) {
      const rect = avatarButtonRef.current.getBoundingClientRect();
      if (window.innerWidth < 1024) {
        // На мобильных вычисляем позицию и используем портал
        setDropdownPosition({
          top: 0,
          bottom: window.innerHeight - rect.top + 8, // 8px отступ снизу
          left: rect.left,
        });
      } else {
        // На десктопе позиционируем справа от sidebar, нижний край dropdown на уровне нижнего края кнопки
        setDropdownPosition({
          top: 0,
          bottom: window.innerHeight - rect.bottom, // Нижний край dropdown на уровне нижнего края кнопки
          left: rect.right + 8, // 8px справа от кнопки
        });
      }
    }
    setIsOpen(!isOpen);
  };

  const handleCopyBookingLink = () => {
    const bookingLink = window.location.origin;
    navigator.clipboard.writeText(bookingLink);
    toast.success(t('toast.linkCopied'));
    setIsOpen(false);
  };

  useEffect(() => {
    const handleAppInstalled = () => {
      toast.success(language === 'ru' ? 'Приложение успешно установлено!' : 'App successfully installed!');
    };

    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, [language]);

  // Определяем тип устройства и браузера
  const getDeviceInfo = () => {
    const userAgent = navigator.userAgent || navigator.vendor || (window as any).opera;
    const isIOS = /iPad|iPhone|iPod/.test(userAgent) && !(window as any).MSStream;
    const isAndroid = /android/i.test(userAgent);
    const isSafari = /^((?!chrome|android).)*safari/i.test(userAgent);
    const isChrome = /chrome/i.test(userAgent) && !/edg/i.test(userAgent);
    // const isEdge = /edg/i.test(userAgent);
    // const isFirefox = /firefox/i.test(userAgent);
    const isMobile = window.innerWidth < 1024 || isIOS || isAndroid;

    if (isIOS && isSafari) {
      return { type: 'ios-safari', isMobile: true };
    } else if (isAndroid && isChrome) {
      return { type: 'android-chrome', isMobile: true };
    } else if (isMobile) {
      return { type: 'mobile-other', isMobile: true };
    } else {
      return { type: 'desktop', isMobile: false };
    }
  };

  const handleInstallApp = async () => {
    const deviceInfo = getDeviceInfo();
    
    // В мобильной версии показываем модальное окно с инструкциями
    if (deviceInfo.isMobile) {
      setIsInstallModalOpen(true);
      setIsOpen(false);
      return;
    }

    // На десктопе пытаемся открыть нативное окно установки браузера
    const outcome = await promptInstall();
    if (outcome === 'error') {
      toast.error(
        language === 'ru' 
          ? 'Не удалось открыть окно установки. Убедитесь, что приложение еще не установлено и браузер поддерживает установку PWA.' 
          : 'Failed to open install prompt. Make sure the app is not already installed and your browser supports PWA installation.'
      );
    } else if (outcome === 'unavailable') {
      toast.error(
        language === 'ru' 
          ? 'Установка недоступна. Возможно, приложение уже установлено или браузер не поддерживает установку PWA.' 
          : 'Installation unavailable. The app may already be installed or your browser does not support PWA installation.'
      );
    } else if (outcome === 'dismissed') {
      // Пользователь отклонил установку - не показываем ошибку
    } else if (outcome === 'accepted') {
      // Установка началась - сообщение покажется через событие appinstalled
    }
    setIsOpen(false);
  };

  const getInitials = () => {
    // Приоритет: displayName из Firestore / локального профиля, затем user.displayName, затем email
    const displayName = profileDisplayName || user?.displayName;
    if (displayName) {
      return displayName
        .split(' ')
        .map((n) => n[0])
        .join('')
        .toUpperCase()
        .slice(0, 2);
    }
    if (user?.email) {
      return user.email[0].toUpperCase() + (user.email[1]?.toUpperCase() || '');
    }
    return 'CA';
  };

  // Основные языки для быстрого доступа в меню
  const quickLanguages = [
    { code: 'ru', name: 'Русский' },
    { code: 'en', name: 'English' },
  ];

  return (
    <div className="relative">
      {/* Avatar Button */}
      <button
        ref={avatarButtonRef}
        type="button"
        onClick={handleAvatarClick}
        className="border-2 border-gray-300 dark:border-neutral-600 hover:border-gray-400 dark:hover:border-neutral-500 transition-colors cursor-pointer rounded-full relative"
        title={user ? t('menu.profile') : t('auth.login')}
        aria-label={user ? 'User menu' : 'Sign in'}
      >
        {user ? (
          <>
            {userEmoji ? (
              <div className="rounded-full flex items-center justify-center w-10 h-10 bg-rose-500 relative">
                <span className="text-2xl">{userEmoji}</span>
                {userPlan === 'plus' && (
                  <span className="absolute bottom-0 left-[60%] -translate-x-1/2 translate-y-1/2 bg-blue-600 dark:bg-blue-600 text-white text-[7px] font-semibold px-1 py-0.5 rounded whitespace-nowrap shadow-lg" style={{
                    textShadow: '0 0 1px rgba(59, 130, 246, 0.8), 0 0 1px rgba(239, 68, 68, 0.8), 0 0 2px rgba(59, 130, 246, 0.6), 0 0 2px rgba(239, 68, 68, 0.6)'
                  }}>
                    PLUS
                  </span>
                )}
              </div>
            ) : !avatarLoadFailed && avatarUrl ? (
              <div className="relative">
                <img
                  src={avatarUrl}
                  alt="User avatar"
                  className="w-10 h-10 rounded-full object-cover"
                  onError={() => {
                    // Если картинка не загрузилась, переключаемся на инициалы
                    setAvatarLoadFailed(true);
                  }}
                />
                {userPlan === 'plus' && (
                  <span className="absolute bottom-0 left-[60%] -translate-x-1/2 translate-y-1/2 bg-blue-600 dark:bg-blue-600 text-white text-[7px] font-semibold px-1 py-0.5 rounded whitespace-nowrap shadow-lg" style={{
                    textShadow: '0 0 1px rgba(59, 130, 246, 0.8), 0 0 1px rgba(239, 68, 68, 0.8), 0 0 2px rgba(59, 130, 246, 0.6), 0 0 2px rgba(239, 68, 68, 0.6)'
                  }}>
                    PLUS
                  </span>
                )}
              </div>
            ) : (
              <div className="rounded-full flex items-center justify-center font-semibold text-white w-10 h-10 text-sm bg-rose-500 relative">
                {getInitials()}
                {userPlan === 'plus' && (
                  <span className="absolute bottom-0 left-[60%] -translate-x-1/2 translate-y-1/2 bg-blue-600 dark:bg-blue-600 text-white text-[7px] font-semibold px-1 py-0.5 rounded whitespace-nowrap shadow-lg" style={{
                    textShadow: '0 0 1px rgba(59, 130, 246, 0.8), 0 0 1px rgba(239, 68, 68, 0.8), 0 0 2px rgba(59, 130, 246, 0.6), 0 0 2px rgba(239, 68, 68, 0.6)'
                  }}>
                    PLUS
                  </span>
                )}
              </div>
            )}
          </>
        ) : (
          <div className="rounded-full flex items-center justify-center w-10 h-10 bg-gray-300 dark:bg-gray-600">
            <svg
              width="20"
              height="20"
              viewBox="0 0 16 16"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className="text-gray-700 dark:text-gray-300"
            >
              <path
                d="M6 14H3C2.44772 14 2 13.5523 2 13V3C2 2.44772 2.44772 2 3 2H6M11 11L14 8M14 8L11 5M14 8H6"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
        )}
      </button>

      {/* Desktop & Mobile Dropdown Portal */}
      {isOpen && dropdownPosition && typeof document !== 'undefined' && document.body && (
        createPortal(
          <>
            {/* Overlay - только для мобильных */}
            {window.innerWidth < 1024 && (
              <div
                className="fixed inset-0 z-[9998] bg-transparent"
                onClick={(e) => {
                  // Закрываем только если клик был именно на overlay, а не на dropdown
                  if (e.target === e.currentTarget) {
                    setIsOpen(false);
                    setDropdownPosition(null);
                  }
                }}
              />
            )}
            {/* Dropdown */}
            <div
              ref={dropdownRef}
              className="fixed z-[9999] w-64 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-xl overflow-hidden max-h-[calc(100vh-2rem)] overflow-y-auto"
              style={{
                bottom: `${dropdownPosition.bottom}px`,
                top: 'auto',
                left: `${dropdownPosition.left}px`,
              }}
            >
              {/* Language Section */}
              <div className="p-4 border-b border-gray-200 dark:border-gray-700">
                <div className="flex items-center gap-2 mb-3 text-gray-700 dark:text-gray-300 text-sm">
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 16 16"
                    fill="none"
                    xmlns="http://www.w3.org/2000/svg"
                  >
                    <circle cx="8" cy="8" r="7" stroke="currentColor" strokeWidth="1.5" />
                    <path
                      d="M8 1C10 3 11 5 11 8C11 11 10 13 8 15C6 13 5 11 5 8C5 5 6 3 8 1Z"
                      stroke="currentColor"
                      strokeWidth="1.5"
                    />
                  </svg>
                  <span className="font-medium">{t('menu.language')}</span>
                </div>
                <div className="flex gap-2 mb-2">
                  {quickLanguages.map((lang) => (
                    <button
                      key={lang.code}
                      type="button"
                      onClick={() => {
                        setLanguage(lang.code as Language);
                      }}
                      className={`flex-1 px-3 py-2 rounded text-sm font-medium transition-colors ${
                        language === lang.code
                          ? `${getAccentButtonClasses(accentColor)} text-white`
                          : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'
                      }`}
                    >
                      {lang.name}
                    </button>
                  ))}
                </div>
              </div>

              {/* Theme Section */}
              <div className="p-4 border-b border-gray-200 dark:border-gray-700">
                <div className="flex items-center gap-2 mb-3 text-gray-700 dark:text-gray-300 text-sm">
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 16 16"
                    fill="none"
                    xmlns="http://www.w3.org/2000/svg"
                  >
                    <path
                      d="M8 1V3M8 13V15M15 8H13M3 8H1M13.364 2.636L11.95 4.05M4.05 11.95L2.636 13.364M13.364 13.364L11.95 11.95M4.05 4.05L2.636 2.636"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                    />
                    <circle cx="8" cy="8" r="3" stroke="currentColor" strokeWidth="1.5" />
                  </svg>
                  <span className="font-medium">{t('menu.theme')}</span>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (theme !== 'light') toggleTheme();
                    }}
                    className={`flex-1 px-3 py-2 rounded text-sm font-medium transition-colors flex items-center justify-center gap-2 ${
                      theme === 'light'
                        ? `${getAccentButtonClasses(accentColor)} text-white`
                        : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'
                    }`}
                  >
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 14 14"
                      fill="none"
                      xmlns="http://www.w3.org/2000/svg"
                    >
                      <circle cx="7" cy="7" r="3" stroke="currentColor" strokeWidth="1.5" />
                      <path
                        d="M7 1V2M7 12V13M13 7H12M2 7H1M11.657 2.343L11.071 2.929M2.929 11.071L2.343 11.657M11.657 11.657L11.071 11.071M2.929 2.929L2.343 2.343"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                      />
                    </svg>
                    {t('theme.light')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (theme !== 'dark') toggleTheme();
                    }}
                    className={`flex-1 px-3 py-2 rounded text-sm font-medium transition-colors flex items-center justify-center gap-2 ${
                      theme === 'dark'
                        ? `${getAccentButtonClasses(accentColor)} text-white`
                        : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'
                    }`}
                  >
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 14 14"
                      fill="none"
                      xmlns="http://www.w3.org/2000/svg"
                    >
                      <path
                        d="M7 10C8.65685 10 10 8.65685 10 7C10 5.34315 8.65685 4 7 4C5.34315 4 4 5.34315 4 7C4 8.65685 5.34315 10 7 10Z"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        fill="none"
                      />
                      <path
                        d="M7 1V2M7 12V13M13 7H12M2 7H1M11.657 2.343L11.071 2.929M2.929 11.071L2.343 11.657M11.657 11.657L11.071 11.071M2.929 2.929L2.343 2.343"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                      />
                    </svg>
                    {t('theme.dark')}
                  </button>
                </div>
              </div>

              {/* Menu Items - only show if user is logged in */}
              {user && (
                <div className="py-2">
                  <button
                    type="button"
                    onClick={() => {
                      handleCopyBookingLink();
                      setDropdownPosition(null);
                    }}
                    className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
                  >
                    <Share2 className="w-4 h-4" />
                    {t('menu.shareLinkWithFriends')}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsUpgradeModalOpen(true);
                      setIsOpen(false);
                      setDropdownPosition(null);
                    }}
                    className={`w-full flex items-center gap-3 px-4 py-2.5 text-sm ${getAccentTextClasses(accentColor)} hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors font-medium`}
                  >
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 16 16"
                      fill="none"
                      xmlns="http://www.w3.org/2000/svg"
                    >
                      <path
                        d="M8 1L10.4721 5.76393L15.7082 6.52786L12 9.97214L12.9443 15.2361L8 12.7639L3.05573 15.2361L4 9.97214L0.291796 6.52786L5.52786 5.76393L8 1Z"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        fill="none"
                      />
                    </svg>
                    {t('menu.upgradeToPlus')}
                  </button>

                  {!isInstalled && (
                    <button
                      type="button"
                      onClick={() => {
                        handleInstallApp();
                        setDropdownPosition(null);
                      }}
                      className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
                    >
                      <svg
                        width="16"
                        height="16"
                        viewBox="0 0 16 16"
                        fill="none"
                        xmlns="http://www.w3.org/2000/svg"
                      >
                        <path
                          d="M8 1V11M8 11L5 8M8 11L11 8"
                          stroke="currentColor"
                          strokeWidth="1.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                        <path
                          d="M2 13H14"
                          stroke="currentColor"
                          strokeWidth="1.5"
                          strokeLinecap="round"
                        />
                      </svg>
                      {t('menu.installApp')}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setIsSettingsOpen(true);
                      setIsOpen(false);
                      setDropdownPosition(null);
                    }}
                    className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
                  >
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 16 16"
                      fill="none"
                      xmlns="http://www.w3.org/2000/svg"
                    >
                      <circle cx="8" cy="8" r="2" stroke="currentColor" strokeWidth="1.5" />
                      <path
                        d="M8 1V3M8 13V15M15 8H13M3 8H1M13.364 2.636L11.95 4.05M4.05 11.95L2.636 13.364M13.364 13.364L11.95 11.95M4.05 4.05L2.636 2.636"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                      />
                    </svg>
                    {t('navigation.settings')}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      handleLogout();
                      setDropdownPosition(null);
                    }}
                    className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
                  >
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 16 16"
                      fill="none"
                      xmlns="http://www.w3.org/2000/svg"
                    >
                      <path
                        d="M6 14H3C2.44772 14 2 13.5523 2 13V3C2 2.44772 2.44772 2 3 2H6M11 11L14 8M14 8L11 5M14 8H6"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                    {t('auth.logout')}
                  </button>
                </div>
              )}
            </div>
          </>,
          document.body
        )
      )}

      {/* Settings Modal */}
      <SettingsModal isOpen={isSettingsOpen} onClose={() => setIsSettingsOpen(false)} />
      
      {/* Upgrade Modal */}
      <UpgradeModal isOpen={isUpgradeModalOpen} onClose={() => setIsUpgradeModalOpen(false)} />

      {/* Install Instructions Modal */}
      {isInstallModalOpen && typeof document !== 'undefined' && document.body && createPortal(
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center bg-black bg-opacity-50 dark:bg-opacity-70"
          onClick={() => setIsInstallModalOpen(false)}
        >
          <div
            className={`${theme === 'dark' ? 'bg-gray-900' : 'bg-white'} rounded-2xl shadow-2xl w-full max-w-sm mx-4 overflow-hidden`}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Logo and Title */}
            <div className="flex flex-col items-center pt-8 pb-6 px-6">
              <div className="mb-4 w-20 h-20 flex items-center justify-center">
                <img 
                  src="/pwa-icon.svg" 
                  alt="LIFEKPI Logo" 
                  className="w-full h-full object-contain"
                />
              </div>
              <h2 className={`text-2xl font-bold mb-2 ${theme === 'dark' ? 'text-white' : 'text-gray-900'}`}>
                {language === 'ru' ? 'Установить LIFEKPI' : 'Install LIFEKPI'}
              </h2>
              <p className={`text-sm text-center ${theme === 'dark' ? 'text-gray-400' : 'text-gray-600'}`}>
                {language === 'ru' 
                  ? 'Добавьте LIFEKPI на главный экран для лучшего опыта'
                  : 'Add LIFEKPI to your home screen for the best experience'}
              </p>
            </div>

            {/* Instructions */}
            <div className="px-6 pb-6 space-y-4">
              {(() => {
                const deviceInfo = getDeviceInfo();
                if (deviceInfo.type === 'ios-safari') {
                  return (
                    <>
                      {/* Step 1 */}
                      <div className="flex items-start gap-4">
                        <div className="flex-shrink-0 w-10 h-10 rounded-full bg-blue-600 flex items-center justify-center">
                          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <path d="M10 3V13M10 13L7 10M10 13L13 10" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                            <path d="M3 15H17" stroke="white" strokeWidth="2" strokeLinecap="round"/>
                          </svg>
                        </div>
                        <div className="flex-1">
                          <p className={`font-medium mb-1 ${theme === 'dark' ? 'text-white' : 'text-gray-900'}`}>
                            {language === 'ru' ? '1. Нажмите кнопку "Поделиться"' : '1. Tap the Share button'}
                          </p>
                          <p className={`text-sm ${theme === 'dark' ? 'text-gray-400' : 'text-gray-600'}`}>
                            {language === 'ru' ? 'Внизу экрана браузера' : 'At the bottom of the browser'}
                          </p>
                        </div>
                      </div>

                      {/* Step 2 */}
                      <div className="flex items-start gap-4">
                        <div className="flex-shrink-0 w-10 h-10 rounded-full bg-blue-600 flex items-center justify-center">
                          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <path d="M10 4V10M10 10L7 7M10 10L13 7" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                            <path d="M4 12H16" stroke="white" strokeWidth="2" strokeLinecap="round"/>
                          </svg>
                        </div>
                        <div className="flex-1">
                          <p className={`font-medium mb-1 ${theme === 'dark' ? 'text-white' : 'text-gray-900'}`}>
                            {language === 'ru' ? '2. "На экран Домой"' : '2. Add to Home Screen'}
                          </p>
                          <p className={`text-sm ${theme === 'dark' ? 'text-gray-400' : 'text-gray-600'}`}>
                            {language === 'ru' 
                              ? 'Прокрутите вниз и нажмите "На экран Домой"'
                              : 'Scroll down and tap "Add to Home Screen"'}
                          </p>
                        </div>
                      </div>

                      {/* Step 3 */}
                      <div className="flex items-start gap-4">
                        <div className="flex-shrink-0 w-10 h-10 rounded-full bg-green-600 flex items-center justify-center">
                          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <path d="M16 6L8 14L4 10" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                          </svg>
                        </div>
                        <div className="flex-1">
                          <p className={`font-medium mb-1 ${theme === 'dark' ? 'text-white' : 'text-gray-900'}`}>
                            {language === 'ru' ? '3. Нажмите "Добавить"' : '3. Tap Add'}
                          </p>
                          <p className={`text-sm ${theme === 'dark' ? 'text-gray-400' : 'text-gray-600'}`}>
                            {language === 'ru' ? 'Подтвердите установку приложения' : 'Confirm to install the app'}
                          </p>
                        </div>
                      </div>
                    </>
                  );
                } else if (deviceInfo.type === 'android-chrome') {
                  return (
                    <>
                      {/* Step 1 */}
                      <div className="flex items-start gap-4">
                        <div className="flex-shrink-0 w-10 h-10 rounded-full bg-blue-600 flex items-center justify-center">
                          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <path d="M10 3V13M10 13L7 10M10 13L13 10" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                            <path d="M3 15H17" stroke="white" strokeWidth="2" strokeLinecap="round"/>
                          </svg>
                        </div>
                        <div className="flex-1">
                          <p className={`font-medium mb-1 ${theme === 'dark' ? 'text-white' : 'text-gray-900'}`}>
                            {language === 'ru' ? '1. Откройте меню браузера' : '1. Open browser menu'}
                          </p>
                          <p className={`text-sm ${theme === 'dark' ? 'text-gray-400' : 'text-gray-600'}`}>
                            {language === 'ru' ? 'Нажмите на три точки в правом верхнем углу' : 'Tap the three dots in the top right corner'}
                          </p>
                        </div>
                      </div>

                      {/* Step 2 */}
                      <div className="flex items-start gap-4">
                        <div className="flex-shrink-0 w-10 h-10 rounded-full bg-blue-600 flex items-center justify-center">
                          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <path d="M10 4V10M10 10L7 7M10 10L13 7" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                            <path d="M4 12H16" stroke="white" strokeWidth="2" strokeLinecap="round"/>
                          </svg>
                        </div>
                        <div className="flex-1">
                          <p className={`font-medium mb-1 ${theme === 'dark' ? 'text-white' : 'text-gray-900'}`}>
                            {language === 'ru' ? '2. "Установить приложение"' : '2. Install app'}
                          </p>
                          <p className={`text-sm ${theme === 'dark' ? 'text-gray-400' : 'text-gray-600'}`}>
                            {language === 'ru' 
                              ? 'Выберите "Установить приложение" или "Добавить на главный экран"'
                              : 'Select "Install app" or "Add to Home screen"'}
                          </p>
                        </div>
                      </div>

                      {/* Step 3 */}
                      <div className="flex items-start gap-4">
                        <div className="flex-shrink-0 w-10 h-10 rounded-full bg-green-600 flex items-center justify-center">
                          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <path d="M16 6L8 14L4 10" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                          </svg>
                        </div>
                        <div className="flex-1">
                          <p className={`font-medium mb-1 ${theme === 'dark' ? 'text-white' : 'text-gray-900'}`}>
                            {language === 'ru' ? '3. Подтвердите установку' : '3. Confirm installation'}
                          </p>
                          <p className={`text-sm ${theme === 'dark' ? 'text-gray-400' : 'text-gray-600'}`}>
                            {language === 'ru' ? 'Нажмите "Установить" в диалоговом окне' : 'Tap "Install" in the dialog'}
                          </p>
                        </div>
                      </div>
                    </>
                  );
                } else {
                  return (
                    <>
                      {/* Step 1 */}
                      <div className="flex items-start gap-4">
                        <div className="flex-shrink-0 w-10 h-10 rounded-full bg-blue-600 flex items-center justify-center">
                          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <path d="M10 3V13M10 13L7 10M10 13L13 10" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                            <path d="M3 15H17" stroke="white" strokeWidth="2" strokeLinecap="round"/>
                          </svg>
                        </div>
                        <div className="flex-1">
                          <p className={`font-medium mb-1 ${theme === 'dark' ? 'text-white' : 'text-gray-900'}`}>
                            {language === 'ru' ? '1. Откройте меню браузера' : '1. Open browser menu'}
                          </p>
                          <p className={`text-sm ${theme === 'dark' ? 'text-gray-400' : 'text-gray-600'}`}>
                            {language === 'ru' ? 'Найдите опцию установки приложения' : 'Find the install app option'}
                          </p>
                        </div>
                      </div>

                      {/* Step 2 */}
                      <div className="flex items-start gap-4">
                        <div className="flex-shrink-0 w-10 h-10 rounded-full bg-blue-600 flex items-center justify-center">
                          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <path d="M10 4V10M10 10L7 7M10 10L13 7" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                            <path d="M4 12H16" stroke="white" strokeWidth="2" strokeLinecap="round"/>
                          </svg>
                        </div>
                        <div className="flex-1">
                          <p className={`font-medium mb-1 ${theme === 'dark' ? 'text-white' : 'text-gray-900'}`}>
                            {language === 'ru' ? '2. Установите приложение' : '2. Install app'}
                          </p>
                          <p className={`text-sm ${theme === 'dark' ? 'text-gray-400' : 'text-gray-600'}`}>
                            {language === 'ru' 
                              ? 'Следуйте инструкциям вашего браузера'
                              : 'Follow your browser instructions'}
                          </p>
                        </div>
                      </div>

                      {/* Step 3 */}
                      <div className="flex items-start gap-4">
                        <div className="flex-shrink-0 w-10 h-10 rounded-full bg-green-600 flex items-center justify-center">
                          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <path d="M16 6L8 14L4 10" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                          </svg>
                        </div>
                        <div className="flex-1">
                          <p className={`font-medium mb-1 ${theme === 'dark' ? 'text-white' : 'text-gray-900'}`}>
                            {language === 'ru' ? '3. Готово!' : '3. Done!'}
                          </p>
                          <p className={`text-sm ${theme === 'dark' ? 'text-gray-400' : 'text-gray-600'}`}>
                            {language === 'ru' ? 'Приложение будет установлено' : 'The app will be installed'}
                          </p>
                        </div>
                      </div>
                    </>
                  );
                }
              })()}
            </div>

            {/* Got it button */}
            <div className="px-6 pb-6">
              <button
                type="button"
                onClick={() => setIsInstallModalOpen(false)}
                className={`w-full font-medium py-3 px-4 rounded-xl transition-colors ${getAccentButtonClasses(accentColor)} text-white`}
              >
                {language === 'ru' ? 'Понятно' : 'Got it'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

