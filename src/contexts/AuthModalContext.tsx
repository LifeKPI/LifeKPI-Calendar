import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { AuthModal } from '@/components/auth/AuthModal';

type AuthModalMode = 'login' | 'register';

interface AuthModalContextType {
  isOpen: boolean;
  mode: AuthModalMode;
  openAuthModal: (mode?: AuthModalMode) => void;
  closeAuthModal: () => void;
  requireAuth: (mode?: AuthModalMode) => boolean;
}

const AuthModalContext = createContext<AuthModalContextType | undefined>(undefined);

export const useAuthModal = (): AuthModalContextType => {
  const ctx = useContext(AuthModalContext);
  if (!ctx) throw new Error('useAuthModal must be used within AuthModalProvider');
  return ctx;
};

export const AuthModalProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const location = useLocation();
  const [isOpen, setIsOpen] = useState(false);
  const [mode, setMode] = useState<AuthModalMode>('register');

  const openAuthModal = useCallback((nextMode: AuthModalMode = 'register') => {
    setMode(nextMode);
    setIsOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setIsOpen(false);
  }, []);

  const requireAuth = useCallback(
    (preferredMode: AuthModalMode = 'register') => {
      if (user) return true;
      openAuthModal(preferredMode);
      return false;
    },
    [openAuthModal, user],
  );

  // If some route redirected with a request to open auth modal
  useEffect(() => {
    const shouldOpen = Boolean((location.state as any)?.openAuthModal);
    if (shouldOpen && !user) {
      openAuthModal('register');
    }
  }, [location.state, openAuthModal, user]);

  // Close modal automatically once user is authenticated
  useEffect(() => {
    if (user && isOpen) closeAuthModal();
  }, [user, isOpen, closeAuthModal]);

  const value = useMemo<AuthModalContextType>(
    () => ({ isOpen, mode, openAuthModal, closeAuthModal, requireAuth }),
    [isOpen, mode, openAuthModal, closeAuthModal, requireAuth],
  );

  return (
    <AuthModalContext.Provider value={value}>
      {children}
      <AuthModal
        isOpen={isOpen}
        onClose={closeAuthModal}
      />
    </AuthModalContext.Provider>
  );
};



























