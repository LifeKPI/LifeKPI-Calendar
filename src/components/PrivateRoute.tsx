import React, { useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { useAuthModal } from '@/contexts/AuthModalContext';
import { LoadingScreen } from './layout/LoadingScreen';
import { ROUTES } from '@/constants';
import { getUserProfile } from '@/services/profile';

interface PrivateRouteProps {
  children: React.ReactElement;
}

export const PrivateRoute: React.FC<PrivateRouteProps> = ({ children }) => {
  const { user, loading } = useAuth();
  const { openAuthModal } = useAuthModal();
  const location = useLocation();
  const [profileCheckLoading, setProfileCheckLoading] = useState(true);
  const [shouldShowCompleteProfile, setShouldShowCompleteProfile] = useState(false);

  useEffect(() => {
    if (!loading && !user) {
      // Открываем модалку авторизации и редиректим на календарь
      openAuthModal('register');
    }
  }, [user, loading, openAuthModal]);

  // Check if profile is completed by checking Firestore
  useEffect(() => {
    const checkProfile = async () => {
      if (!user || loading) {
        setProfileCheckLoading(false);
        return;
      }

      // Skip check if already on complete-profile or select-avatar page
      if (location.pathname === ROUTES.COMPLETE_PROFILE || location.pathname === ROUTES.SELECT_AVATAR) {
        setProfileCheckLoading(false);
        setShouldShowCompleteProfile(false);
        return;
      }

      try {
        // Check localStorage first (fast check)
        const profileCompleted = window.localStorage.getItem('profileCompleted');
        if (profileCompleted === 'true') {
          setShouldShowCompleteProfile(false);
          setProfileCheckLoading(false);
          return;
        }

        // Check Firestore profile to see if user already has displayName and username
        const profile = await getUserProfile(user.uid);
        if (profile && profile.displayName && profile.username) {
          // User already has a complete profile, mark as completed
          window.localStorage.setItem('profileCompleted', 'true');
          setShouldShowCompleteProfile(false);
        } else {
          // User needs to complete profile
          setShouldShowCompleteProfile(true);
        }
      } catch (error) {
        console.error('Error checking profile:', error);
        // On error, check localStorage as fallback
        const profileCompleted = window.localStorage.getItem('profileCompleted');
        setShouldShowCompleteProfile(!profileCompleted);
      } finally {
        setProfileCheckLoading(false);
      }
    };

    checkProfile();
  }, [user, loading, location.pathname]);

  if (loading || profileCheckLoading) {
    return <LoadingScreen />;
  }

  if (!user) {
    // Редиректим на календарь (модалка откроется через useEffect)
    return <Navigate to={ROUTES.HOME} replace />;
  }

  // Redirect to complete profile if needed
  if (shouldShowCompleteProfile && location.pathname !== ROUTES.COMPLETE_PROFILE && location.pathname !== ROUTES.SELECT_AVATAR) {
    return <Navigate to={ROUTES.COMPLETE_PROFILE} replace />;
  }

  return children;
};





