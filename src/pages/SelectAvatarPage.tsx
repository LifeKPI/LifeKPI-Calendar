import React, { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { useTheme } from '@/contexts/ThemeContext';
import { getAccentButtonClasses } from '@/utils/theme';
import { ROUTES } from '@/constants';
import { auth } from '@/lib/firebase';
import { CalendarView } from '@/components/calendar/CalendarView';
import toast from 'react-hot-toast';
import { uploadAvatarAndSetProfile, upsertUserProfileDoc } from '@/services/profile';

export const SelectAvatarPage: React.FC = () => {
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { user } = useAuth();
  const { t } = useLanguage();
  const { accentColor } = useTheme();
  const navigate = useNavigate();

  const getInitials = () => {
    if (user?.displayName) {
      return user.displayName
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

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      // Validate file type
      if (!file.type.startsWith('image/')) {
        toast.error(t('avatar.invalidFile') || 'Please select an image file');
        return;
      }
      
      // Validate file size (max 5MB)
      if (file.size > 5 * 1024 * 1024) {
        toast.error(t('avatar.fileTooLarge') || 'Image size should be less than 5MB');
        return;
      }

      setAvatarFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setAvatarPreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleUploadClick = () => {
    fileInputRef.current?.click();
  };

  const handleSkip = () => {
    navigate(ROUTES.HOME);
  };

  const handleComplete = async () => {
    if (!auth.currentUser) {
      toast.error('User not authenticated');
      navigate(ROUTES.HOME);
      return;
    }

    setIsLoading(true);
    try {
      if (avatarFile) {
        await uploadAvatarAndSetProfile(avatarFile);
        toast.success(t('avatar.uploaded') || 'Profile picture uploaded successfully');
      } else {
        // still persist current profile snapshot to Firestore
        await upsertUserProfileDoc({
          uid: auth.currentUser.uid,
          email: auth.currentUser.email ?? null,
          displayName: auth.currentUser.displayName ?? null,
          photoURL: auth.currentUser.photoURL ?? null,
        });
      }

      navigate(ROUTES.HOME);
    } catch (error) {
      console.error('Error uploading avatar:', error);
      toast.error(t('avatar.uploadError') || 'Failed to upload profile picture');
      // Still navigate even if upload fails
      navigate(ROUTES.HOME);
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
                  <svg width="80" height="80" viewBox="0 0 71 69" fill="none" xmlns="http://www.w3.org/2000/svg">
                    {/* Красный сегмент (левый нижний) */}
                    <path
                      d="M25.4544 67.0789C17.2969 64.7885 10.2656 59.7169 5.65311 52.7966C1.04064 45.8762 -0.842889 37.5724 0.348845 29.4118C1.54058 21.2513 5.72746 13.7825 12.1397 8.3789C18.5519 2.97525 26.7584 -6.29798e-05 35.2503 9.98853e-10L35.2501 16.7781C30.9227 16.7781 26.7406 18.2943 23.473 21.048C20.2053 23.8017 18.0717 27.6078 17.4643 31.7664C16.857 35.9251 17.8169 40.1567 20.1674 43.6833C22.5179 47.2099 26.1011 49.7944 30.2581 50.9616L25.4544 67.0789Z"
                      fill="#FF7474"
                    />
                    {/* Синий сегмент (правый верхний) */}
                    <path
                      d="M57.7398 7.86801C63.976 12.8831 68.2429 19.8294 69.8228 27.539C71.4026 35.2485 70.1992 43.2509 66.4148 50.2004C62.6305 57.15 56.496 62.6228 49.043 65.6986C41.59 68.7743 33.2731 69.2654 25.4909 67.0891L30.2719 50.9832C34.2416 52.0933 38.484 51.8428 42.2858 50.2739C46.0875 48.7049 49.2167 45.9132 51.1471 42.3683C53.0775 38.8233 53.6914 34.7413 52.8855 30.8087C52.0796 26.8761 49.9031 23.3328 46.722 20.7746L57.7398 7.86801Z"
                      fill="#4D8EF6"
                    />
                    {/* Зеленый сегмент (левый верхний) */}
                    <path
                      d="M35.25 0C43.4596 9.50189e-08 51.4117 2.78118 57.7344 7.86368L46.7189 20.7728C43.4938 18.1803 39.4376 16.7617 35.25 16.7617V0Z"
                      fill="#50D280"
                    />
                    {/* Галочка (checkmark) */}
                    <path
                      d="M42.2501 28.4669L31.0633 39.4669L27.2501 35.7173"
                      stroke="white"
                      strokeWidth="4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </div>
              </div>

              {/* Title */}
              <div className="text-center mb-8">
                <h1 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">
                  {t('avatar.completeTitle')}
                </h1>
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  {t('avatar.subtitle')}
                </p>
              </div>

              {/* Avatar Preview */}
              <div className="flex flex-col items-center mb-8">
                <div className="relative w-32 h-32 rounded-full overflow-hidden mb-4 bg-gradient-to-br from-pink-500 to-red-500 flex items-center justify-center">
                  {avatarPreview ? (
                    <img
                      src={avatarPreview}
                      alt="Profile"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-4xl font-bold text-white">
                      {getInitials()}
                    </span>
                  )}
                </div>

                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleAvatarChange}
                  accept="image/*"
                  className="hidden"
                />

                <button
                  type="button"
                  onClick={handleUploadClick}
                  disabled={isLoading}
                  className="px-4 py-2 bg-gray-800 dark:bg-gray-700 text-white rounded-lg hover:bg-gray-700 dark:hover:bg-gray-600 transition-colors text-sm font-medium flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 16 16"
                    fill="none"
                    xmlns="http://www.w3.org/2000/svg"
                  >
                    <path
                      d="M8 11V5M5 8L8 5L11 8"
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
                  {t('avatar.uploadPhoto')}
                </button>
              </div>

              {/* Buttons */}
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={handleSkip}
                  disabled={isLoading}
                  className="flex-1 px-4 py-3 bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-lg hover:bg-gray-300 dark:hover:bg-gray-600 transition-colors font-medium disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {t('avatar.skip')}
                </button>
                <button
                  type="button"
                  onClick={handleComplete}
                  disabled={isLoading}
                  className={`flex-1 px-4 py-3 rounded-lg font-medium text-white transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${getAccentButtonClasses(accentColor)}`}
                >
                  {isLoading ? t('common.loading') : t('avatar.completeSetup')}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

