import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLanguage } from '@/contexts/LanguageContext';
import { useTheme } from '@/contexts/ThemeContext';
import { getAccentButtonClasses } from '@/utils/theme';
import { ROUTES } from '@/constants';
import { auth } from '@/lib/firebase';
import { updateProfile } from 'firebase/auth';
import { CalendarView } from '@/components/calendar/CalendarView';
import toast from 'react-hot-toast';
import { upsertUserProfileDoc } from '@/services/profile';

export const CompleteProfilePage: React.FC = () => {
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errors, setErrors] = useState<{ name?: string; username?: string }>({});
  const { t } = useLanguage();
  const { accentColor } = useTheme();
  const navigate = useNavigate();

  const validateUsername = (value: string): boolean => {
    // 3-12 characters, lowercase letters and numbers only
    const usernameRegex = /^[a-z0-9]{3,12}$/;
    return usernameRegex.test(value);
  };

  const handleNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setName(e.target.value);
    if (errors.name) {
      setErrors({ ...errors, name: undefined });
    }
  };

  const handleUsernameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value.toLowerCase().replace(/[^a-z0-9]/g, '');
    setUsername(value);
    if (errors.username) {
      setErrors({ ...errors, username: undefined });
    }
  };

  const validateForm = (): boolean => {
    const newErrors: { name?: string; username?: string } = {};

    if (!name.trim()) {
      newErrors.name = t('profile.nameRequired') || 'Name is required';
    }

    if (!username.trim()) {
      newErrors.username = t('profile.usernameRequired') || 'Username is required';
    } else if (!validateUsername(username)) {
      newErrors.username = t('profile.usernameInvalid') || '3-12 characters, lowercase letters and numbers only';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validateForm()) {
      return;
    }

    if (!auth.currentUser) {
      toast.error('User not authenticated');
      navigate(ROUTES.HOME);
      return;
    }

    setIsLoading(true);
    try {
      // Update Firebase Auth profile
      await updateProfile(auth.currentUser, {
        displayName: name.trim(),
      });

      // Update Firestore profile
      await upsertUserProfileDoc({
        uid: auth.currentUser.uid,
        email: auth.currentUser.email ?? null,
        displayName: name.trim(),
        username: username.trim(),
        photoURL: auth.currentUser.photoURL ?? null,
      });

      // Mark profile as completed
      window.localStorage.setItem('profileCompleted', 'true');

      toast.success(t('profile.completed') || 'Profile completed successfully!');
      
      // Navigate to home (calendar)
      navigate(ROUTES.HOME);
    } catch (error) {
      console.error('Error updating profile:', error);
      toast.error(t('profile.updateError') || 'Failed to update profile');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen bg-gray-50 dark:bg-gray-900 overflow-hidden">
      {/* Calendar Background */}
      <div className="absolute inset-0 opacity-50 pointer-events-none">
        <CalendarView variant="background" onToggleChat={() => {}} isChatVisible={false} />
      </div>

      {/* Overlay for better modal visibility */}
      <div className="absolute inset-0 bg-gray-50/10 dark:bg-gray-900/10" />

      {/* Form Content */}
      <div className="relative z-10 flex items-center justify-center min-h-screen">
        <div className="max-w-md w-full mx-auto px-4 sm:px-0">
          <div className="bg-white border border-gray-200 rounded-xl shadow-sm dark:bg-gray-800 dark:border-gray-700">
            <div className="p-6 sm:p-8">
              {/* Logo */}
              <div className="flex justify-center mb-6">
                <div className="w-20 h-20 flex items-center justify-center">
                  <img 
                    src="/favicon.ico/favicon.svg" 
                    alt="LifeKPI Logo" 
                    className="w-full h-full"
                  />
                </div>
              </div>

              {/* Title */}
              <div className="text-center mb-8">
                <h1 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">
                  {t('profile.completeTitle')}
                </h1>
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  {t('profile.completeSubtitle')}
                </p>
              </div>

              {/* Form */}
              <form onSubmit={handleSubmit} className="space-y-6">
                {/* Name Field */}
                <div>
                  <label htmlFor="name" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    {t('profile.name')}
                  </label>
                  <input
                    type="text"
                    id="name"
                    value={name}
                    onChange={handleNameChange}
                    placeholder={t('profile.namePlaceholder')}
                    disabled={isLoading}
                    className={`w-full px-4 py-3 border rounded-lg focus:ring-2 focus:ring-offset-0 focus:outline-none transition-colors ${
                      errors.name
                        ? 'border-red-500 focus:ring-red-500'
                        : 'border-gray-300 dark:border-gray-600 focus:ring-blue-500'
                    } bg-white dark:bg-gray-700 text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 disabled:opacity-50 disabled:cursor-not-allowed`}
                  />
                  {errors.name && (
                    <p className="mt-1 text-sm text-red-600 dark:text-red-400">{errors.name}</p>
                  )}
                </div>

                {/* Username Field */}
                <div>
                  <label htmlFor="username" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    {t('profile.username')}
                  </label>
                  <input
                    type="text"
                    id="username"
                    value={username}
                    onChange={handleUsernameChange}
                    placeholder={t('profile.usernamePlaceholder')}
                    disabled={isLoading}
                    maxLength={12}
                    className={`w-full px-4 py-3 border rounded-lg focus:ring-2 focus:ring-offset-0 focus:outline-none transition-colors ${
                      errors.username
                        ? 'border-red-500 focus:ring-red-500'
                        : 'border-gray-300 dark:border-gray-600 focus:ring-blue-500'
                    } bg-white dark:bg-gray-700 text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 disabled:opacity-50 disabled:cursor-not-allowed`}
                  />
                  {errors.username ? (
                    <p className="mt-1 text-sm text-red-600 dark:text-red-400">{errors.username}</p>
                  ) : (
                    <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                      {t('profile.usernameHint')}
                    </p>
                  )}
                </div>

                {/* Submit Button */}
                <button
                  type="submit"
                  disabled={isLoading}
                  className={`w-full px-4 py-3 rounded-lg font-medium text-white transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${getAccentButtonClasses(accentColor)}`}
                >
                  {isLoading ? t('common.loading') : t('profile.continue')}
                </button>
              </form>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};


