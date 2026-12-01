import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

// Chromium-only event (Chrome/Edge/Brave/Opera)
export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

type InstallOutcome = 'accepted' | 'dismissed' | 'unavailable' | 'error';

interface PwaInstallContextType {
  isInstalled: boolean;
  canPromptInstall: boolean;
  promptInstall: () => Promise<InstallOutcome>;
}

const PwaInstallContext = createContext<PwaInstallContextType | undefined>(undefined);

function isAppInstalled() {
  // Chrome/Edge/Brave/Opera
  const isStandalone = window.matchMedia?.('(display-mode: standalone)')?.matches;
  const isFullscreen = window.matchMedia?.('(display-mode: fullscreen)')?.matches;
  // iOS Safari
  const isIOSStandalone = (window.navigator as any).standalone === true;
  return Boolean(isStandalone || isFullscreen || isIOSStandalone);
}

export function PwaInstallProvider({ children }: { children: React.ReactNode }) {
  const deferredPromptRef = useRef<BeforeInstallPromptEvent | null>(null);
  const [canPromptInstall, setCanPromptInstall] = useState(false);
  const [isInstalled, setIsInstalled] = useState(false);

  useEffect(() => {
    setIsInstalled(isAppInstalled());

    const handleBeforeInstallPrompt = (e: Event) => {
      // Prevent default browser mini-infobar
      e.preventDefault();
      const installEvent = e as BeforeInstallPromptEvent;
      
      // Проверяем, что событие содержит необходимые методы
      if (typeof installEvent.prompt === 'function') {
        deferredPromptRef.current = installEvent;
        setCanPromptInstall(true);
        setIsInstalled(false);
        console.log('[PWA Install] beforeinstallprompt event received');
      } else {
        console.warn('[PWA Install] beforeinstallprompt event received but prompt method is not available');
      }
    };

    const handleAppInstalled = () => {
      deferredPromptRef.current = null;
      setCanPromptInstall(false);
      setIsInstalled(true);
    };

    // Some browsers can change display-mode without firing appinstalled in our page
    const mq = window.matchMedia?.('(display-mode: standalone)');
    const handleDisplayModeChange = () => {
      const installed = isAppInstalled();
      setIsInstalled(installed);
      if (installed) {
        deferredPromptRef.current = null;
        setCanPromptInstall(false);
      }
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt as EventListener);
    window.addEventListener('appinstalled', handleAppInstalled);
    mq?.addEventListener?.('change', handleDisplayModeChange);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt as EventListener);
      window.removeEventListener('appinstalled', handleAppInstalled);
      mq?.removeEventListener?.('change', handleDisplayModeChange);
    };
  }, []);

  const promptInstall = useCallback(async (): Promise<InstallOutcome> => {
    if (isAppInstalled()) {
      deferredPromptRef.current = null;
      setCanPromptInstall(false);
      setIsInstalled(true);
      return 'unavailable';
    }

    const deferred = deferredPromptRef.current;
    if (!deferred) {
      console.warn('[PWA Install] No deferred prompt available. Event may not have fired yet.');
      return 'unavailable';
    }

    // Проверяем, что метод prompt существует (для совместимости с разными браузерами)
    if (typeof deferred.prompt !== 'function') {
      console.error('[PWA Install] Prompt method is not available');
      deferredPromptRef.current = null;
      setCanPromptInstall(false);
      return 'error';
    }

    try {
      await deferred.prompt();
      const { outcome } = await deferred.userChoice;
      // Event is one-shot by spec
      deferredPromptRef.current = null;
      setCanPromptInstall(false);
      return outcome;
    } catch (e) {
      console.error('[PWA Install] Error calling prompt:', e);
      deferredPromptRef.current = null;
      setCanPromptInstall(false);
      return 'error';
    }
  }, []);

  const value = useMemo<PwaInstallContextType>(
    () => ({ isInstalled, canPromptInstall, promptInstall }),
    [isInstalled, canPromptInstall, promptInstall]
  );

  return <PwaInstallContext.Provider value={value}>{children}</PwaInstallContext.Provider>;
}

export function usePwaInstall() {
  const ctx = useContext(PwaInstallContext);
  if (!ctx) throw new Error('usePwaInstall must be used within a PwaInstallProvider');
  return ctx;
}






