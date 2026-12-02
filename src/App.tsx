import { Routes, Route, Navigate } from 'react-router-dom';
import { ThemeProvider } from '@/contexts/ThemeContext';
import { AppProvider } from '@/contexts/AppContext';
import { LanguageProvider } from '@/contexts/LanguageContext';
import { SEOMetaTags } from '@/components/SEOMetaTags';
import { ChatProvider } from '@/contexts/ChatContext';
import { CalendarProvider } from '@/contexts/CalendarContext';
import { SidebarProvider } from '@/contexts/SidebarContext';
import { DeadlineProvider } from '@/contexts/DeadlineContext';
import { PwaInstallProvider } from '@/contexts/PwaInstallContext';
import { MainLayout } from '@/components/layout/MainLayout';
import { ToastProvider } from '@/components/layout/ToastProvider';
import { DashboardPage } from '@/pages/DashboardPage';
import { ChatPage } from '@/pages/ChatPage';
import { PrivacyPolicyPage } from '@/pages/PrivacyPolicyPage';
import { ROUTES } from '@/constants';

export default function App() {
  return <ThemeProvider><ToastProvider /><LanguageProvider>
    <ChatProvider><CalendarProvider><SidebarProvider><DeadlineProvider><PwaInstallProvider>
      <SEOMetaTags /><AppProvider><Routes>
        <Route path={ROUTES.PRIVACY} element={<PrivacyPolicyPage />} />
        <Route path={ROUTES.HOME} element={<MainLayout />}><Route index element={<DashboardPage />} /></Route>
        <Route path={ROUTES.CHAT} element={<MainLayout />}><Route index element={<ChatPage />} /></Route>
        <Route path="*" element={<Navigate to={ROUTES.HOME} replace />} />
      </Routes></AppProvider>
    </PwaInstallProvider></DeadlineProvider></SidebarProvider></CalendarProvider></ChatProvider>
  </LanguageProvider></ThemeProvider>;
}
