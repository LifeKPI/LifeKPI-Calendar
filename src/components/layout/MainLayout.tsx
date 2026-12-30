import React, { useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { DashboardSidebar } from './DashboardSidebar';
import { ProductsHeader } from './ProductsHeader';
import { ROUTES } from '@/constants';
import { useSidebar } from '@/contexts/SidebarContext';

export const MainLayout: React.FC = () => {
  const location = useLocation();
  const { sidebarOpen, setSidebarOpen } = useSidebar();
  const debugLayout =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).has('debugLayout');

  // Keep layout height synced with the *visual* viewport.
  // This makes the right AI chat (and its input footer) stay anchored correctly when browser zoom changes.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const vv = window.visualViewport;
    let lastH = 0;
    const computeH = () => (vv?.height ?? window.innerHeight);
    const setVh = () => {
      const h = computeH();
      // Ignore tiny fluctuations
      if (Math.abs(h - lastH) < 0.5) return;
      lastH = h;
      document.documentElement.style.setProperty('--app-vh', `${h * 0.01}px`);
    };
    setVh();
    window.addEventListener('resize', setVh);
    vv?.addEventListener('resize', setVh);
    // visualViewport can change on zoom and browser UI changes; scroll also fires in some cases (mobile/zoom)
    vv?.addEventListener('scroll', setVh);
    // Some desktop zoom changes don't reliably trigger resize events; poll lightly as a safety net.
    // Увеличено с 250ms до 1000ms для экономии памяти
    const interval = window.setInterval(setVh, 1000);
    return () => {
      window.removeEventListener('resize', setVh);
      vv?.removeEventListener('resize', setVh);
      vv?.removeEventListener('scroll', setVh);
      window.clearInterval(interval);
    };
  }, []);

  return (
    <div
      className="flex flex-col bg-gray-50 dark:bg-gray-900 overflow-hidden relative"
      style={{ height: 'calc(var(--app-vh, 1vh) * 100)' }}
    >
      {debugLayout && (
        <div className="fixed bottom-2 left-2 z-[9999] text-[11px] leading-tight bg-black/70 text-white rounded px-2 py-1 pointer-events-none">
          <div>innerH: {typeof window !== 'undefined' ? window.innerHeight : '-'}</div>
          <div>vvH: {typeof window !== 'undefined' ? window.visualViewport?.height?.toFixed(1) ?? '-' : '-'}</div>
          <div>docH: {typeof window !== 'undefined' ? document.documentElement.clientHeight : '-'}</div>
          <div>
            --app-vh:{' '}
            {typeof window !== 'undefined'
              ? getComputedStyle(document.documentElement).getPropertyValue('--app-vh')?.trim() || '-'
              : '-'}
          </div>
        </div>
      )}
      <ProductsHeader />
      {/* Mobile: Кнопка раскрытия sidebar (видна только когда sidebar скрыт) */}
      {!sidebarOpen && (
        <button
          type="button"
          className="lg:hidden absolute top-[61px] left-2 z-40 size-10 flex justify-center items-center gap-x-2 border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:text-gray-900 dark:hover:text-gray-100 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors shadow-sm"
          aria-label="Открыть меню"
          onClick={() => setSidebarOpen(true)}
        >
          <span className="sr-only">Открыть меню</span>
          <svg className="shrink-0 size-5" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect width="18" height="18" x="3" y="3" rx="2"/>
            <path d="M15 3v18"/>
            <path d="m8 9 3 3-3 3"/>
          </svg>
        </button>
      )}

      {/* Desktop: Sidebar fixed, content with margin */}
      {/* Mobile: Sidebar and content in flex container */}
      <div className="flex-1 flex overflow-hidden lg:overflow-visible">
        {/* Sidebar - part of flex container on mobile, fixed on desktop */}
        <DashboardSidebar />

        {/* Content */}
        <div className={`flex-1 flex flex-col overflow-hidden transition-all duration-300 lg:ml-16`}>
          <div className={location.pathname === ROUTES.HOME ? 'flex-1 min-h-0 overflow-hidden' : 'flex-1 min-h-0 p-4 md:p-8 overflow-auto'}>
            <Outlet />
          </div>
        </div>
      </div>
    </div>
  );
};
