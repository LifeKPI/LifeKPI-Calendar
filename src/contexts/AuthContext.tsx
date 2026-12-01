import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  updateProfile,
  sendSignInLinkToEmail,
  signInWithEmailLink,
  isSignInWithEmailLink,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signInWithCustomToken,
  GoogleAuthProvider,
  OAuthProvider,
  sendPasswordResetEmail,
  type User as FirebaseUser,
} from 'firebase/auth';
import { auth } from '@/lib/firebase';
import { sendVerificationEmail } from '@/lib/emailjs';
import type { AuthContextType, User } from '@/types';
import toast from 'react-hot-toast';
import { isTelegramMiniApp } from '@/utils/telegram';

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

interface AuthProviderProps {
  children: ReactNode;
}

export const AuthProvider = ({ children }: AuthProviderProps) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Check for redirect result (for Telegram Mini App flow)
    const checkRedirectResult = async () => {
      try {
        const result = await getRedirectResult(auth);
        if (result?.user) {
          toast.success('Signed in successfully!');
        }
      } catch (error: any) {
        // Only log errors, don't show toast for redirect errors
        if (error?.code !== 'auth/popup-blocked' && error?.code !== 'auth/popup-closed-by-user') {
          console.error('Redirect auth error:', error);
        }
      }
    };

    checkRedirectResult();

    const unsubscribe = onAuthStateChanged(auth, (firebaseUser: FirebaseUser | null) => {
      if (firebaseUser) {
        setUser({
          uid: firebaseUser.uid,
          email: firebaseUser.email,
          displayName: firebaseUser.displayName,
          photoURL: firebaseUser.photoURL,
        });
      } else {
        setUser(null);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const login = async (email: string, password: string): Promise<void> => {
    try {
      await signInWithEmailAndPassword(auth, email, password);
      toast.success('Logged in successfully');
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Login failed';
      toast.error(errorMessage);
      throw error;
    }
  };

  const register = async (email: string, password: string, displayName: string): Promise<void> => {
    try {
      const userCredential = await createUserWithEmailAndPassword(auth, email, password);
      await updateProfile(userCredential.user, { displayName });
      toast.success('Registered successfully');
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Registration failed';
      toast.error(errorMessage);
      throw error;
    }
  };

  const logout = async (): Promise<void> => {
    try {
      await signOut(auth);
      toast.success('Logged out successfully');
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Logout failed';
      toast.error(errorMessage);
      throw error;
    }
  };

  const sendSignInLinkToEmailHandler = async (email: string): Promise<void> => {
    try {
      const actionCodeSettings = {
        url: `${window.location.origin}/auth/callback`,
        handleCodeInApp: true,
      };
      await sendSignInLinkToEmail(auth, email, actionCodeSettings);
      toast.success('Sign-in link sent to your email!');
    } catch (error: any) {
      // Check for quota exceeded error
      if (error?.code === 'auth/quota-exceeded') {
        toast.error('Daily email quota exceeded. Please try again tomorrow or use Google sign-in.', {
          duration: 6000,
        });
      } else {
        const errorMessage = error instanceof Error ? error.message : 'Failed to send sign-in link';
        toast.error(errorMessage);
      }
      throw error;
    }
  };

  const signInWithEmailLinkHandler = async (email: string, emailLink: string): Promise<void> => {
    try {
      await signInWithEmailLink(auth, email, emailLink);
      toast.success('Signed in successfully!');
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to sign in with email link';
      toast.error(errorMessage);
      throw error;
    }
  };

  const isSignInWithEmailLinkHandler = (emailLink: string): boolean => {
    return isSignInWithEmailLink(auth, emailLink);
  };

  const signInWithGoogleHandler = async (): Promise<void> => {
    try {
      // In Telegram Mini App, OAuth doesn't work due to iframe/cookie restrictions
      // Show clear message and don't attempt auth
      if (isTelegramMiniApp()) {
        toast.error(
          'Вход через Google недоступен в Telegram Mini App. Пожалуйста, используйте вход по email или откройте сайт calendar.lifekpi.ru в браузере.',
          { duration: 6000 }
        );
        return;
      }
      
      const provider = new GoogleAuthProvider();
      
      // Regular browser - use popup
      await signInWithPopup(auth, provider);
      toast.success('Signed in with Google successfully!');
    } catch (error: any) {
      // Handle popup-blocked error specifically
      if (error?.code === 'auth/popup-blocked') {
        // Fallback to redirect even in regular browser if popup is blocked
        try {
          const provider = new GoogleAuthProvider();
          await signInWithRedirect(auth, provider);
          toast('Popup blocked. Redirecting to sign-in page...');
          return;
        } catch (redirectError) {
          const errorMessage = redirectError instanceof Error ? redirectError.message : 'Failed to sign in with Google';
          toast.error(errorMessage);
          throw redirectError;
        }
      }
      
      if (error?.code === 'auth/popup-closed-by-user') {
        // User closed popup - don't show error
        return;
      }
      
      const errorMessage = error instanceof Error ? error.message : 'Failed to sign in with Google';
      toast.error(errorMessage);
      throw error;
    }
  };

  const signInWithYandexHandler = async (): Promise<void> => {
    try {
      // In Telegram Mini App, OAuth doesn't work due to iframe/cookie restrictions
      if (isTelegramMiniApp()) {
        toast.error(
          'Вход через Яндекс недоступен в Telegram Mini App. Пожалуйста, используйте вход по email или откройте сайт calendar.lifekpi.ru в браузере.',
          { duration: 6000 }
        );
        return;
      }
      
      // Попробуем оба варианта Provider ID для совместимости
      // Сначала пробуем oidc.yandex (OpenID Connect), если не работает - пробуем yandex.com (Generic OAuth)
      let provider: OAuthProvider;
      
      try {
        provider = new OAuthProvider('oidc.yandex');
        console.log('Attempting Yandex sign-in with provider: oidc.yandex');
      } catch {
        // Если не найден oidc.yandex, пробуем yandex.com
        provider = new OAuthProvider('yandex.com');
        console.log('Attempting Yandex sign-in with provider: yandex.com');
      }
      
      // Scopes обычно настраиваются в Firebase Console, но можно добавить и здесь
      provider.addScope('login:email');
      provider.addScope('login:info');
      
      // Regular browser - use popup
      await signInWithPopup(auth, provider);
      toast.success('Signed in with Yandex successfully!');
    } catch (error: any) {
      // Обработка различных ошибок
      console.error('Yandex auth full error:', error);
      console.error('Error code:', error?.code);
      console.error('Error message:', error?.message);
      
      if (error?.code === 'auth/operation-not-allowed') {
        toast.error('Yandex sign-in is not enabled. Please configure it in Firebase Console.');
      } else if (error?.code === 'auth/invalid-credential') {
        toast.error(
          'Invalid Yandex credentials. Возможные причины:\n' +
          '1. Provider ID не совпадает (проверь Firebase Console)\n' +
          '2. Redirect URI не совпадает: https://lifekpi-3ab73.firebaseapp.com/__/auth/handler\n' +
          '3. Client ID/Secret неверны\n' +
          '4. Проблема с OpenID Connect - попробуй Generic OAuth Provider'
        );
      } else if (error?.code === 'auth/popup-blocked') {
        // Fallback to redirect if popup is blocked
        try {
          let provider: OAuthProvider;
          try {
            provider = new OAuthProvider('oidc.yandex');
          } catch {
            provider = new OAuthProvider('yandex.com');
          }
          provider.addScope('login:email');
          provider.addScope('login:info');
          await signInWithRedirect(auth, provider);
          toast('Popup blocked. Redirecting to sign-in page...');
          return;
        } catch (redirectError) {
          const errorMessage = redirectError instanceof Error ? redirectError.message : 'Failed to sign in with Yandex';
          toast.error(`Yandex auth error: ${errorMessage}`);
          throw redirectError;
        }
      } else if (error?.code === 'auth/popup-closed-by-user') {
        // Пользователь закрыл окно - не показываем ошибку
        return;
      } else {
        const errorMessage = error instanceof Error ? error.message : 'Failed to sign in with Yandex';
        toast.error(`Yandex auth error: ${errorMessage}`);
      }
      throw error;
    }
  };

  // Sign in with code from Telegram Mini App external auth
  const signInWithTelegramCodeHandler = async (code: string): Promise<void> => {
    try {
      const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001';
      
      const response = await fetch(`${backendUrl}/api/auth/exchange-code`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: code.toUpperCase().trim() }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        if (response.status === 404) {
          throw new Error('Неверный код. Проверьте и попробуйте снова.');
        } else if (response.status === 410) {
          throw new Error('Код истёк. Пройдите авторизацию заново.');
        }
        throw new Error(errorData.error || 'Ошибка авторизации');
      }

      const { customToken } = await response.json();
      
      // Sign in with custom token
      await signInWithCustomToken(auth, customToken);
      
      toast.success('Вы успешно вошли через Google!');
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Ошибка при вводе кода';
      toast.error(errorMessage);
      throw error;
    }
  };

  const sendVerificationCode = async (email: string): Promise<void> => {
    try {
      // Generate a 4-digit verification code
      const code = Math.floor(1000 + Math.random() * 9000).toString();
      const expiresAt = Date.now() + 10 * 60 * 1000; // 10 minutes

      // Store code in localStorage
      const verificationData = {
        code,
        email,
        expiresAt,
      };
      localStorage.setItem(`verification_${email}`, JSON.stringify(verificationData));

      // Send verification code via EmailJS
      try {
        await sendVerificationEmail(email, code);
        toast.success('Verification code sent to your email!');
      } catch (emailError) {
        // If EmailJS fails, fallback to console log for development
        console.error('EmailJS error:', emailError);
        console.log(`[DEV] Verification code for ${email}: ${code}`);
        toast.success('Verification code generated (check console for development)');
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to send verification code';
      toast.error(errorMessage);
      throw error;
    }
  };

  const verifyCode = async (email: string, code: string): Promise<void> => {
    try {
      const storedData = localStorage.getItem(`verification_${email}`);
      
      if (!storedData) {
        throw new Error('No verification code found. Please request a new one.');
      }

      const verificationData = JSON.parse(storedData);

      if (Date.now() > verificationData.expiresAt) {
        localStorage.removeItem(`verification_${email}`);
        throw new Error('Verification code expired. Please request a new one.');
      }

      if (verificationData.code !== code) {
        throw new Error('Invalid verification code. Please try again.');
      }

      // Code is valid - create user account with email link authentication
      // For passwordless registration, we'll use the email link method
      // Store email for sign-in link completion
      localStorage.setItem('emailForSignIn', email);
      
      // Clear verification data
      localStorage.removeItem(`verification_${email}`);

      // Create a temporary password and register the user
      // Note: This is a workaround - ideally you'd use a backend service
      // For now, we'll create the user with a random password and then they can use email link
      const tempPassword = Math.random().toString(36).slice(-12) + Math.random().toString(36).slice(-12);
      const displayNameFromEmail = email.split('@')[0];
      
      try {
        await createUserWithEmailAndPassword(auth, email, tempPassword);
        await updateProfile(auth.currentUser!, { displayName: displayNameFromEmail });
        // Send password reset to allow passwordless future logins
        toast.success('Email verified! Account created successfully.');
      } catch (error: unknown) {
        // User might already exist, try to sign in
        if (error instanceof Error && error.message.includes('already-in-use')) {
          // User exists, just verify they can sign in
          toast.success('Email verified! You can now sign in.');
        } else {
          throw error;
        }
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to verify code';
      toast.error(errorMessage);
      throw error;
    }
  };

  const sendPasswordResetEmailHandler = async (email: string): Promise<void> => {
    try {
      await sendPasswordResetEmail(auth, email);
      toast.success('Password reset email sent! Check your inbox.');
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to send password reset email';
      toast.error(errorMessage);
      throw error;
    }
  };

  const value: AuthContextType = {
    user,
    loading,
    login,
    register,
    logout,
    sendSignInLinkToEmail: sendSignInLinkToEmailHandler,
    signInWithEmailLink: signInWithEmailLinkHandler,
    isSignInWithEmailLink: isSignInWithEmailLinkHandler,
    signInWithGoogle: signInWithGoogleHandler,
    signInWithYandex: signInWithYandexHandler,
    signInWithTelegramCode: signInWithTelegramCodeHandler,
    sendVerificationCode,
    verifyCode,
    sendPasswordResetEmail: sendPasswordResetEmailHandler,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

