import React from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { useTheme } from '@/contexts/ThemeContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { getAccentTextClasses, getAccentButtonClasses } from '@/utils/theme';
import { ROUTES } from '@/constants';

interface WelcomeModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const WelcomeModal: React.FC<WelcomeModalProps> = ({ isOpen, onClose }) => {
  const { accentColor } = useTheme();
  const { t } = useLanguage();

  if (!isOpen) return null;
  if (typeof document === 'undefined' || !document.body) return null;

  const modalContent = (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black bg-opacity-50 dark:bg-opacity-70"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-gray-800 rounded-lg shadow-xl w-full max-w-md mx-4 relative"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Content */}
        <div className="p-8">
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
                  stroke="currentColor"
                  className="text-black dark:text-white"
                  strokeWidth="5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  fill="none"
                />
              </svg>
            </div>
          </div>

          {/* Title */}
          <h2 className="text-3xl font-bold text-center text-gray-900 dark:text-white mb-2">
            {t('welcome.title')}
          </h2>

          {/* Description */}
          <p className="text-center text-gray-600 dark:text-gray-400 mb-6">
            {t('welcome.description1')}
          </p>

          {/* Start Button */}
          <button
            type="button"
            onClick={onClose}
            className={`w-full py-3 px-4 inline-flex justify-center items-center text-sm font-medium rounded-lg text-white shadow-sm transition-colors ${getAccentButtonClasses(accentColor)}`}
          >
            {t('welcome.startButton')}
          </button>

          {/* Legal text */}
          <p className="text-xs text-center text-gray-500 dark:text-gray-400 mt-6">
            {t('welcome.legal.text')}{' '}
            <Link
              to={ROUTES.OFFER}
              className={`${getAccentTextClasses(accentColor)} hover:underline`}
            >
              {t('auth.userAgreement')}
            </Link>
            {' '}{t('welcome.legal.and')}{' '}
            <Link
              to={ROUTES.PRIVACY}
              className={`${getAccentTextClasses(accentColor)} hover:underline`}
            >
              {t('auth.privacyPolicy')}
            </Link>
            .
          </p>
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
};

