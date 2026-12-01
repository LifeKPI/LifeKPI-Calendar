import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { ROUTES } from '@/constants';
import { LoadingScreen } from '@/components/layout/LoadingScreen';
import { getUserProfile } from '@/services/profile';
import { auth } from '@/lib/firebase';

export const AuthCallbackPage: React.FC = () => {
  const navigate = useNavigate();
  const { signInWithEmailLink, isSignInWithEmailLink } = useAuth();
  const { t } = useLanguage();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const handleEmailLinkSignIn = async () => {
      try {
        const emailLink = window.location.href;

        // Check if this is a valid sign-in link first
        if (!isSignInWithEmailLink(emailLink)) {
          setError('Invalid sign-in link. Please request a new one.');
          setLoading(false);
          setTimeout(() => navigate(ROUTES.HOME), 3000);
          return;
        }

        // Get the email from localStorage (set when user requested the link)
        let emailForSignIn = window.localStorage.getItem('emailForSignIn');

        // If email is not in localStorage (link opened on different device),
        // redirect to calendar (auth modal will open)
        if (!emailForSignIn) {
          setError('Please request a new sign-in link.');
          setLoading(false);
          setTimeout(() => navigate(ROUTES.HOME), 3000);
          return;
        }

        // Sign in with the email link
        await signInWithEmailLink(emailForSignIn, emailLink);

        // Check if this was a registration (new user)
        const isPendingRegistration = window.localStorage.getItem('pendingRegistration');
        
        // Clear the email and registration flag from localStorage
        window.localStorage.removeItem('emailForSignIn');
        window.localStorage.removeItem('pendingRegistration');

        // Check if profile is already completed by checking Firestore
        let profileCompleted = false;
        try {
          const currentUser = auth.currentUser;
          if (currentUser) {
            const profile = await getUserProfile(currentUser.uid);
            if (profile && profile.displayName && profile.username) {
              // User already has a complete profile
              window.localStorage.setItem('profileCompleted', 'true');
              profileCompleted = true;
            }
          }
        } catch (error) {
          console.error('Error checking profile:', error);
          // Fallback to localStorage check
          profileCompleted = window.localStorage.getItem('profileCompleted') === 'true';
        }
        
        // Redirect to complete profile if it's a new user and profile not completed, otherwise to calendar
        if (isPendingRegistration && !profileCompleted) {
          navigate(ROUTES.COMPLETE_PROFILE);
        } else {
          navigate(ROUTES.HOME);
        }
      } catch (err) {
        const errorMessage = err instanceof Error ? err.message : 'Failed to sign in';
        setError(errorMessage);
        setLoading(false);
        setTimeout(() => navigate(ROUTES.HOME), 3000);
      }
    };

    handleEmailLinkSignIn();
  }, [navigate, signInWithEmailLink, isSignInWithEmailLink]);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gray-50 dark:bg-gray-900">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-12 w-12 border-4 border-solid border-blue-600 border-r-transparent"></div>
          <p className="mt-4 text-gray-600 dark:text-gray-400">{t('auth.completingSignIn')}</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gray-50 dark:bg-gray-900">
        <div className="max-w-md w-full mx-auto px-4 sm:px-0">
          <div className="bg-white border border-red-200 rounded-xl shadow-sm dark:bg-gray-800 dark:border-red-800 p-6">
            <div className="text-center">
              <div className="mb-4">
                <svg
                  className="mx-auto size-12 text-red-500"
                  xmlns="http://www.w3.org/2000/svg"
                  width="24"
                  height="24"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <circle cx="12" cy="12" r="10" />
                  <line x1="12" y1="8" x2="12" y2="12" />
                  <line x1="12" y1="16" x2="12.01" y2="16" />
                </svg>
              </div>
              <h3 className="text-lg font-semibold text-gray-800 dark:text-white mb-2">Error</h3>
              <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">{error}</p>
              <p className="text-xs text-gray-500 dark:text-gray-500">
                Redirecting to login page...
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return <LoadingScreen />;
};

