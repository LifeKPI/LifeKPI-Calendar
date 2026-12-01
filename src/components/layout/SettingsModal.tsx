import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { Language, AccentColor } from '@/types';
import { UpgradeModal } from './UpgradeModal';
import { getAccentButtonClasses, getAccentTextClasses } from '@/utils/theme';
import { updateProfile } from 'firebase/auth';
import { auth } from '@/lib/firebase';
import toast from 'react-hot-toast';
import { getUserProfile, upsertUserProfileDoc, uploadAvatarAndSetProfile } from '@/services/profile';
import { ROUTES } from '@/constants';
import { GoogleCalendarSync } from './GoogleCalendarSync';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ isOpen, onClose }) => {
  const { user } = useAuth();
  const { theme, toggleTheme, accentColor, setAccentColor } = useTheme();
  const { t, language, setLanguage } = useLanguage();
  const [isEditing, setIsEditing] = useState(false);
  const [isUpgradeModalOpen, setIsUpgradeModalOpen] = useState(false);
  const [isDeleteAccountModalOpen, setIsDeleteAccountModalOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isMobile, setIsMobile] = useState(window.innerWidth < 1024);
  const [name, setName] = useState(user?.displayName || '');
  const [username, setUsername] = useState(() => {
    return window.localStorage.getItem('userUsername') || user?.email?.split('@')[0] || '';
  });
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [avatarLoadFailed, setAvatarLoadFailed] = useState(false);
  const [selectedEmoji, setSelectedEmoji] = useState<string | null>(() => {
    // Проверяем, сохранен ли эмоджи в localStorage
    return window.localStorage.getItem('userEmoji') || null;
  });
  const [userPlan, setUserPlan] = useState<'free' | 'plus'>('free');
  const [subscriptionType, setSubscriptionType] = useState<'monthly' | 'forever' | null>(null);

  // Track window size for mobile/desktop
  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 1024);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Update state when user changes
  useEffect(() => {
    if (user?.displayName) {
      setName(user.displayName);
    }
    const savedUsername = window.localStorage.getItem('userUsername');
    if (savedUsername) {
      setUsername(savedUsername);
    } else if (user?.email) {
      setUsername(user.email.split('@')[0]);
    }
    
    // Load avatar from Firebase or localStorage
    if (user?.photoURL) {
      setAvatarPreview(user.photoURL);
    } else {
      const savedAvatar = window.localStorage.getItem('userAvatar');
      if (savedAvatar) {
        setAvatarPreview(savedAvatar);
      }
    }
    
    // Load emoji from localStorage
    const savedEmoji = window.localStorage.getItem('userEmoji');
    if (savedEmoji) {
      setSelectedEmoji(savedEmoji);
    }
  }, [user]);

  // Track window size for mobile/desktop
  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 1024);
    };
    handleResize(); // Initial check
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Load profile from Firestore (source of truth)
  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      if (!isOpen || !user?.uid) return;
      try {
        const doc = await getUserProfile(user.uid);
        if (!doc || cancelled) return;
        if (doc.displayName) setName(doc.displayName);
        if (doc.username) setUsername(doc.username);
        // Проверяем активность подписки с учетом срока действия
        const { isPlusActive } = await import('@/services/profile');
        const isActive = isPlusActive(doc);
        setUserPlan(isActive ? 'plus' : 'free');
        // Сохраняем тип подписки
        if (isActive && doc.subscriptionType) {
          setSubscriptionType(doc.subscriptionType as 'monthly' | 'forever');
        } else {
          setSubscriptionType(null);
        }
        // Приоритет: photoURL (может быть Storage URL или base64 data URL), затем avatarBase64
        if (doc.photoURL) {
          setAvatarPreview(doc.photoURL);
        } else if (doc.avatarBase64) {
          setAvatarPreview(doc.avatarBase64);
        }
      } catch (e) {
        // ignore Firestore read failures; we still have auth/local fallbacks
      }
    };
    run();
    return () => {
      cancelled = true;
    };
  }, [isOpen, user?.uid]);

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
          const isActive = isPlusActive(data as any);
          setUserPlan(isActive ? 'plus' : 'free');
          // Сохраняем тип подписки
          if (isActive && data?.subscriptionType) {
            setSubscriptionType(data.subscriptionType as 'monthly' | 'forever');
          } else {
            setSubscriptionType(null);
          }
        }
      },
      (error) => {
        console.error('Error listening to user plan:', error);
      }
    );

    return () => unsubscribe();
  }, [user?.uid]);

  const getInitials = () => {
    // Используем локальное состояние name при редактировании, иначе user.displayName
    const displayName = name || user?.displayName;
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

  const handleEditProfile = () => {
    setIsEditing(true);
  };

  const handleSaveProfile = async () => {
    if (!auth.currentUser) {
      toast.error('Please sign in to save your profile');
      return;
    }
    
    if (isSaving) return; // Prevent multiple clicks
    
    setIsSaving(true);
    
    try {
      // 1) Update displayName in Auth
      await updateProfile(auth.currentUser, { displayName: name });

      // 2) Upload avatar to Storage if new file chosen (with base64 fallback)
      let photoURL: string | null = auth.currentUser.photoURL ?? null;
      if (avatarFile) {
        try {
          photoURL = await uploadAvatarAndSetProfile(avatarFile);
          setAvatarPreview(photoURL);
          setAvatarLoadFailed(false);
          // Показываем информационное сообщение если использован base64 fallback
          if (photoURL.startsWith('data:')) {
            toast.success('Avatar saved (using base64 storage - Firebase Storage unavailable)', { duration: 3000 });
          }
        } catch (error) {
          console.error('Avatar upload error:', error);
          const errorMessage = error instanceof Error ? error.message : 'Failed to upload avatar';
          toast.error(errorMessage);
          setIsSaving(false);
          throw error; // Re-throw to prevent saving profile without avatar
        }
      }

      // 3) Persist profile to Firestore (and cache locally for UI)
      const isBase64 = photoURL?.startsWith('data:') ?? false;
      await upsertUserProfileDoc({
        uid: auth.currentUser.uid,
        email: auth.currentUser.email ?? null,
        displayName: name,
        username,
        photoURL,
        avatarBase64: isBase64 ? photoURL : null, // Сохраняем base64 только если используется
      });

      window.localStorage.setItem('userUsername', username);
      // Ограничиваем размер base64 в localStorage (максимум 100KB)
      if (photoURL) {
        // Если это base64 и он слишком большой, не сохраняем в localStorage
        if (photoURL.startsWith('data:') && photoURL.length > 100 * 1024) {
          console.warn('Avatar base64 too large for localStorage, skipping cache');
        } else {
          window.localStorage.setItem('userAvatar', photoURL);
        }
      }
      
      // Сохраняем эмоджи
      if (selectedEmoji) {
        window.localStorage.setItem('userEmoji', selectedEmoji);
      } else {
        window.localStorage.removeItem('userEmoji');
      }
      
      setIsEditing(false);
      setIsSaving(false);
      toast.success(t('settings.profile.saved') || 'Profile saved successfully');
      
      // Clear file input
      setAvatarFile(null);
    } catch (error) {
      console.error('Error saving profile:', error);
      setIsSaving(false);
      toast.error(t('settings.profile.saveError') || 'Failed to save profile');
    }
  };


  const handleDeleteAccount = async () => {
    if (!auth.currentUser) return;

    const confirmWord = language === 'ru' ? 'удалить' : 'delete';
    if (deleteConfirmText.toLowerCase().trim() !== confirmWord) {
      toast.error(t('settings.deleteAccount.wrongWord'));
      return;
    }

    setIsDeleting(true);
    try {
      // Delete user data from Firestore
      if (auth.currentUser.uid) {
        try {
          const { deleteDoc, doc } = await import('firebase/firestore');
          const { db } = await import('@/lib/firebase');
          await deleteDoc(doc(db, 'users', auth.currentUser.uid));
        } catch (error) {
          console.error('Error deleting user data from Firestore:', error);
        }

        // Skip avatar deletion from Storage to avoid CORS issues
        // Avatars will be cleaned up automatically by Firebase Storage lifecycle rules if needed
        // This is not critical for account deletion - user data in Firestore is the main concern
        console.log('Avatar deletion skipped - not critical for account deletion');
      }

      // Delete Firebase Auth account
      const { deleteUser } = await import('firebase/auth');
      await deleteUser(auth.currentUser);
      
      toast.success(t('settings.deleteAccount.success'));
      // Navigate to calendar
      setTimeout(() => {
        window.location.href = ROUTES.HOME;
      }, 1000);
    } catch (error: any) {
      console.error('Error deleting account:', error);
      if (error?.code === 'auth/requires-recent-login') {
        toast.error(t('settings.deleteAccount.reauthRequired'));
      } else {
        toast.error(t('settings.deleteAccount.error'));
      }
      setIsDeleting(false);
      setIsDeleteAccountModalOpen(false);
      setDeleteConfirmText('');
    }
  };

  if (!isOpen) return null;

  // Проверяем доступность document.body для createPortal
  if (typeof document === 'undefined' || !document.body) return null;

  const modalContent = (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black bg-opacity-50"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-gray-900 rounded-lg shadow-xl w-full max-w-4xl mx-4 h-[90vh] overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between p-6 border-b border-gray-200 dark:border-gray-700">
          <div>
            <h2 className="text-2xl font-semibold text-gray-900 dark:text-white">{t('settings.title')}</h2>
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">{t('settings.subtitle')}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors"
          >
            <svg
              className="w-6 h-6"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6 custom-scrollbar">
          {/* Profile Section */}
          <div className="mb-8 pb-8 border-b border-gray-200 dark:border-gray-700">
            <div className="flex items-center gap-3 mb-2">
              <svg
                className="w-5 h-5 text-gray-500 dark:text-gray-400"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
                />
              </svg>
              <h3 className="text-lg font-medium text-gray-900 dark:text-white">{t('settings.profile.title')}</h3>
            </div>
            <p className="text-sm text-gray-500 dark:text-gray-400 mb-6 ml-8">
              {t('settings.profile.subtitle')}
            </p>

            {/* Profile Avatar */}
            <div className="ml-8 mb-6">
              <div className="relative w-20 h-20 rounded-full bg-gradient-to-br from-pink-500 to-red-500 flex items-center justify-center flex-shrink-0 mb-4">
                {selectedEmoji ? (
                  <span className="text-4xl">{selectedEmoji}</span>
                ) : !avatarLoadFailed && (avatarPreview || user?.photoURL) ? (
                  <img
                    src={avatarPreview || user?.photoURL || ''}
                    alt="Avatar"
                    className="w-20 h-20 rounded-full object-cover flex-shrink-0"
                    onError={() => {
                      // Fallback to initials if image fails to load
                      setAvatarLoadFailed(true);
                    }}
                  />
                ) : (
                  <span className="text-white text-2xl font-semibold">{getInitials()}</span>
                )}
              </div>
            </div>

            {/* Profile Info */}
            <div className="space-y-4 ml-8">
                <div>
                  <label className="block text-sm text-gray-500 dark:text-gray-400 mb-1">
                    {t('settings.profile.name')}
                  </label>
                  {isEditing ? (
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full px-3 py-2 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 rounded-lg text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  ) : (
                    <p className="text-base text-gray-900 dark:text-white">{name}</p>
                  )}
                </div>

                <div>
                  <label className="block text-sm text-gray-500 dark:text-gray-400 mb-1">
                    {t('settings.profile.username')}
                  </label>
                  <p className="text-base text-gray-900 dark:text-white">@{username || user?.email?.split('@')[0] || 'username'}</p>
                </div>

                <div>
                  <label className="block text-sm text-gray-500 dark:text-gray-400 mb-1">
                    {t('settings.profile.email')}
                  </label>
                  <p className="text-base text-gray-900 dark:text-white">{user?.email || 'No email'}</p>
                </div>
              </div>

            {/* Edit Profile Button */}
            {!isEditing ? (
              <button
                type="button"
                onClick={handleEditProfile}
                className="px-4 py-2 bg-gray-800 dark:bg-gray-700 text-white rounded-lg hover:bg-gray-700 dark:hover:bg-gray-600 transition-colors text-sm font-medium ml-8 mt-4"
              >
                {t('settings.profile.edit')}
              </button>
            ) : (
              <div className="flex gap-3 ml-8 mt-4">
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    handleSaveProfile();
                  }}
                  disabled={isSaving}
                  className={`px-4 py-2 ${getAccentButtonClasses(accentColor)} text-white rounded-lg transition-colors text-sm font-medium ${isSaving ? 'opacity-50 cursor-not-allowed' : ''}`}
                >
                  {isSaving ? t('common.loading') || 'Saving...' : t('settings.profile.save')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsEditing(false);
                    setName(user?.displayName || '');
                    const savedUsername = window.localStorage.getItem('userUsername');
                    setUsername(savedUsername || user?.email?.split('@')[0] || '');
                    setAvatarFile(null);
                    // Reset avatar preview to saved value
                    if (user?.photoURL) {
                      setAvatarPreview(user.photoURL);
                    } else {
                      const savedAvatar = window.localStorage.getItem('userAvatar');
                      setAvatarPreview(savedAvatar || null);
                    }
                    // Reset emoji to saved value
                    const savedEmoji = window.localStorage.getItem('userEmoji');
                    setSelectedEmoji(savedEmoji || null);
                  }}
                  className="px-4 py-2 bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-lg hover:bg-gray-300 dark:hover:bg-gray-600 transition-colors text-sm font-medium"
                >
                  {t('common.cancel')}
                </button>
              </div>
            )}
          </div>

          {/* Subscription Section */}
          <div className="mb-8 pb-8 border-b border-gray-200 dark:border-gray-700">
            <div className="flex items-center gap-3 mb-2">
              <svg
                className="w-5 h-5 text-gray-500 dark:text-gray-400"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z"
                />
              </svg>
              <h3 className="text-lg font-medium text-gray-900 dark:text-white">{t('settings.subscription.title')}</h3>
            </div>
            <p className="text-sm text-gray-500 dark:text-gray-400 mb-4 ml-8">
              {t('settings.subscription.subtitle')}
            </p>
            <div className="ml-8 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  {userPlan === 'plus' ? (
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center gap-2">
                        <p className="text-base font-medium text-gray-900 dark:text-white">
                          {language === 'ru' ? 'Тариф PLUS' : 'Plus Plan'}
                        </p>
                        <span className="px-2 py-1 bg-blue-600 text-white text-xs font-bold rounded">
                          PLUS
                        </span>
                      </div>
                      {subscriptionType && (
                        <p className="text-sm text-gray-500 dark:text-gray-400">
                          {subscriptionType === 'forever' 
                            ? (language === 'ru' ? 'Навсегда' : 'Forever')
                            : (language === 'ru' ? 'Ежемесячно' : 'Monthly')
                          }
                        </p>
                      )}
                    </div>
                  ) : (
                    <p className="text-base font-medium text-gray-900 dark:text-white">{t('settings.subscription.free')}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setIsUpgradeModalOpen(true)}
                  className={`px-4 py-2 ${getAccentButtonClasses(accentColor)} text-white rounded-lg transition-colors text-sm font-medium`}
                >
                  {userPlan === 'plus' 
                    ? (isMobile 
                        ? (language === 'ru' ? 'Все тарифы' : 'All Plans')
                        : t('menu.viewPlans'))
                    : t('menu.upgradeToPlus')}
                </button>
              </div>
            </div>
          </div>

          {/* Language Section */}
          <div className="mb-8 pb-8 border-b border-gray-200 dark:border-gray-700">
            <div className="flex items-center gap-3 mb-2">
              <svg
                className="w-5 h-5 text-gray-500 dark:text-gray-400"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M3 5h12M9 3v2m1.048 9.5A18.022 18.022 0 016.412 9m6.088 9h7M11 21l5-10 5 10M12.751 5C11.783 10.77 8.07 15.61 3 18.129"
                />
              </svg>
              <h3 className="text-lg font-medium text-gray-900 dark:text-white">{t('menu.language')}</h3>
            </div>
            <p className="text-sm text-gray-500 dark:text-gray-400 mb-4 ml-8">
              {t('settings.language.subtitle')}
            </p>
            <div className="ml-8 flex flex-wrap gap-2">
              {[
                { code: 'ru', name: 'Русский' },
                { code: 'en', name: 'English' },
              ].map((lang) => (
                <button
                  key={lang.code}
                  type="button"
                  onClick={() => {
                    if (['en', 'ru'].includes(lang.code)) {
                      setLanguage(lang.code as Language);
                    }
                  }}
                  className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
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
          <div className="mb-8 pb-8 border-b border-gray-200 dark:border-gray-700">
            <div className="flex items-center gap-3 mb-2">
              <svg
                className="w-5 h-5 text-gray-500 dark:text-gray-400"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z"
                />
              </svg>
              <h3 className="text-lg font-medium text-gray-900 dark:text-white">{t('menu.theme')}</h3>
            </div>
            {/* Light/Dark Mode */}
            <p className="text-sm text-gray-500 dark:text-gray-400 mb-3 ml-8">
              {t('settings.theme.modeSubtitle')}
            </p>
            <div className="ml-8 flex gap-2 mb-6">
              <button
                type="button"
                onClick={() => {
                  if (theme !== 'light') toggleTheme();
                }}
                className={`flex-1 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                  theme === 'light'
                    ? `${getAccentButtonClasses(accentColor)} text-white`
                    : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'
                }`}
              >
                {t('theme.light')}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (theme !== 'dark') toggleTheme();
                }}
                className={`flex-1 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                  theme === 'dark'
                    ? `${getAccentButtonClasses(accentColor)} text-white`
                    : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'
                }`}
              >
                {t('theme.dark')}
              </button>
            </div>

            {/* Accent Color */}
            <p className="text-sm text-gray-500 dark:text-gray-400 mb-3 ml-8">
              {t('settings.theme.accentSubtitle')}
            </p>
            <div className="ml-8 flex flex-wrap gap-2">
              {[
                { name: 'Red', value: 'red', class: 'bg-red-600' },
                { name: 'Orange', value: 'orange', class: 'bg-orange-500' },
                { name: 'Yellow', value: 'yellow', class: 'bg-yellow-500' },
                { name: 'Green', value: 'green', class: 'bg-green-600' },
                { name: 'Teal', value: 'teal', class: 'bg-teal-600' },
                { name: 'Cyan', value: 'cyan', class: 'bg-cyan-500' },
                { name: 'Blue', value: 'blue', class: 'bg-blue-600' },
                { name: 'Indigo', value: 'indigo', class: 'bg-indigo-600' },
                { name: 'Purple', value: 'purple', class: 'bg-purple-600' },
                { name: 'Pink', value: 'pink', class: 'bg-pink-600' },
              ].map((color) => (
                <button
                  key={color.value}
                  type="button"
                  onClick={() => setAccentColor(color.value as AccentColor)}
                  className={`w-12 h-12 rounded-lg ${color.class} transition-all ${
                    accentColor === color.value
                      ? 'ring-4 ring-offset-2 ring-gray-400 dark:ring-gray-600 scale-110'
                      : 'hover:scale-105 opacity-70 hover:opacity-100'
                  }`}
                  title={color.name}
                />
              ))}
            </div>
          </div>

          {/* Google Calendar Section */}
          <div className="mb-8 pb-8 border-b border-gray-200 dark:border-gray-700">
            <div className="flex items-center gap-3 mb-2">
              <svg
                className="w-5 h-5 text-gray-500 dark:text-gray-400"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
                />
              </svg>
              <h3 className="text-lg font-medium text-gray-900 dark:text-white">{t('settings.googleCalendar.title')}</h3>
            </div>
            <p className="text-sm text-gray-500 dark:text-gray-400 mb-4 ml-8">
              {t('settings.googleCalendar.subtitle')}
            </p>
            <div className="ml-8 space-y-3">
              <GoogleCalendarSync />
            </div>
          </div>

          {/* Integrations Section */}
          <div className="mb-8 pb-8 border-b border-gray-200 dark:border-gray-700">
            <div className="flex items-center gap-3 mb-2">
              <svg
                className="w-5 h-5 text-gray-500 dark:text-gray-400"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1"
                />
              </svg>
              <h3 className="text-lg font-medium text-gray-900 dark:text-white">{t('settings.integrations.title')}</h3>
            </div>
            <div className="ml-8 space-y-4">
              <div className="flex items-center justify-between py-2">
                <div>
                  <p className="text-base font-medium text-gray-900 dark:text-white">Notion</p>
                  <p className="text-sm text-gray-500 dark:text-gray-400">
                    {t('settings.integrations.notion.description')}
                  </p>
                </div>
                <span className="px-3 py-1 bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-400 text-xs font-medium rounded">
                  {t('common.comingSoon')}
                </span>
              </div>
              <div className="flex items-center justify-between py-2">
                <div>
                  <p className="text-base font-medium text-gray-900 dark:text-white">Telegram</p>
                  <p className="text-sm text-gray-500 dark:text-gray-400">
                    {t('settings.integrations.telegram.description')}
                  </p>
                </div>
                <span className="px-3 py-1 bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-400 text-xs font-medium rounded">
                  {t('common.comingSoon')}
                </span>
              </div>
            </div>
          </div>

          {/* Terms of Service */}
          <div className="mb-8 pb-8 border-b border-gray-200 dark:border-gray-700">
            <div className="ml-8">
              <h3 className="text-base font-medium text-gray-900 dark:text-white mb-2">
                {t('settings.terms.title')}
              </h3>
              <div className="flex flex-wrap gap-2 items-center">
                <a
                  href="https://lifekpi.ru/user-agreement"
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`text-sm ${getAccentTextClasses(accentColor)} hover:underline`}
                >
                  {t('settings.terms.view')}
                </a>
                <span className="text-gray-400 dark:text-gray-500">•</span>
                <a
                  href="https://lifekpi.ru/oferta"
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`text-sm ${getAccentTextClasses(accentColor)} hover:underline`}
                >
                  {language === 'ru' ? 'Публичная оферта' : 'Public Offer'}
                </a>
                <span className="text-gray-400 dark:text-gray-500">•</span>
                <a
                  href="https://lifekpi.ru/marketing-privacy-policy"
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`text-sm ${getAccentTextClasses(accentColor)} hover:underline`}
                >
                  {language === 'ru' ? 'Политика рассылок' : 'Marketing Privacy Policy'}
                </a>
              </div>
            </div>
          </div>

          {/* Delete Account */}
          <div className="mb-8">
            <div className="ml-8">
              <h3 className="text-base font-medium text-red-600 dark:text-red-400 mb-2">
                {t('settings.deleteAccount.title')}
              </h3>
              <p className="text-sm text-gray-500 dark:text-gray-400 mb-3">
                {t('settings.deleteAccount.subtitle')}
              </p>
              <button
                type="button"
                className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors text-sm font-medium"
                onClick={() => {
                  setIsDeleteAccountModalOpen(true);
                }}
              >
                {t('settings.deleteAccount.action')}
              </button>
            </div>
          </div>

          {/* Inspiration Credit & Copyright */}
          <div className="mb-6 pb-6 border-t border-gray-200 dark:border-gray-700 pt-6">
            <div className="ml-8 flex justify-between items-center flex-wrap gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <p className="text-xs text-gray-400 dark:text-gray-500">
                  © {new Date().getFullYear()} LifeKPI. {language === 'ru' ? 'Все права защищены' : 'All rights reserved'}
                </p>
                <span className="text-gray-400 dark:text-gray-500">•</span>
                <a
                  href="https://t.me/sanno08"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300 underline transition-colors"
                >
                  {language === 'ru' ? 'Связь с основателем' : 'Contact founder'}
                </a>
              </div>
              <p className="text-xs text-gray-400 dark:text-gray-500">
                {language === 'ru' ? 'Идея взята с ' : 'Inspired by '}
                <a
                  href="https://www.snaptodo.app/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300 underline transition-colors"
                >
                  snaptodo.app
                </a>
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  const deleteAccountModalContent = isDeleteAccountModalOpen ? (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center bg-black bg-opacity-50 dark:bg-opacity-70"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          setIsDeleteAccountModalOpen(false);
          setDeleteConfirmText('');
        }
      }}
    >
      <div
        className="bg-white dark:bg-gray-800 rounded-lg shadow-xl w-full max-w-md mx-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-6">
          <h3 className="text-xl font-semibold text-gray-900 dark:text-white mb-4">
            {t('settings.deleteAccount.confirmTitle')}
          </h3>
          
          <p className="text-sm text-gray-600 dark:text-gray-400 mb-6">
            {t('settings.deleteAccount.confirmDescription')}
          </p>

          <div className="mb-6">
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              {t('settings.deleteAccount.typeWord')}
            </label>
            <input
              type="text"
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              className="w-full px-4 py-2 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-lg text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-red-500"
              placeholder={language === 'ru' ? 'удалить' : 'delete'}
              disabled={isDeleting}
            />
          </div>

          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => {
                setIsDeleteAccountModalOpen(false);
                setDeleteConfirmText('');
              }}
              disabled={isDeleting}
              className="flex-1 px-4 py-2 bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-lg hover:bg-gray-300 dark:hover:bg-gray-600 transition-colors font-medium disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {t('common.cancel')}
            </button>
            <button
              type="button"
              onClick={handleDeleteAccount}
              disabled={isDeleting || deleteConfirmText.toLowerCase().trim() !== (language === 'ru' ? 'удалить' : 'delete')}
              className="flex-1 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors font-medium disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isDeleting ? t('common.loading') : t('settings.deleteAccount.confirmButton')}
            </button>
          </div>
        </div>
      </div>
    </div>
  ) : null;

  return (
    <>
      {createPortal(modalContent, document.body)}
      {isDeleteAccountModalOpen && createPortal(deleteAccountModalContent, document.body)}
      <UpgradeModal isOpen={isUpgradeModalOpen} onClose={() => setIsUpgradeModalOpen(false)} />
    </>
  );
};

