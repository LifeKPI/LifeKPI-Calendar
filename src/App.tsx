import { Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { ThemeProvider } from '@/contexts/ThemeContext';
import { AppProvider } from '@/contexts/AppContext';
import { LanguageProvider } from '@/contexts/LanguageContext';
import { SEOMetaTags } from '@/components/SEOMetaTags';
import { AuthModalProvider } from '@/contexts/AuthModalContext';
import { ChatProvider } from '@/contexts/ChatContext';
import { CalendarProvider } from '@/contexts/CalendarContext';
import { SidebarProvider } from '@/contexts/SidebarContext';
import { DeadlineProvider } from '@/contexts/DeadlineContext';
import { PwaInstallProvider } from '@/contexts/PwaInstallContext';
import { MainLayout } from '@/components/layout/MainLayout';
import { ToastProvider } from '@/components/layout/ToastProvider';
import { LoadingScreen } from '@/components/layout/LoadingScreen';
import { PrivateRoute } from '@/components/PrivateRoute';
import { DashboardPage } from '@/pages/DashboardPage';
import { ChatPage } from '@/pages/ChatPage';
import { AuthCallbackPage } from '@/pages/AuthCallbackPage';
import { GoogleCalendarCallbackPage } from '@/pages/GoogleCalendarCallbackPage';
import { ForgotPasswordPage } from '@/pages/ForgotPasswordPage';
import { CompleteProfilePage } from '@/pages/CompleteProfilePage';
import { SelectAvatarPage } from '@/pages/SelectAvatarPage';
import { PricingPage } from '@/pages/PricingPage';
import { DeliveryPage } from '@/pages/DeliveryPage';
import { OfferPage } from '@/pages/OfferPage';
import { PrivacyPolicyPage } from '@/pages/PrivacyPolicyPage';
import { ContactsPage } from '@/pages/ContactsPage';
import { RequisitesPage } from '@/pages/RequisitesPage';
import { PolicyPage } from '@/pages/PolicyPage';
import { TelegramGoogleAuthPage } from '@/pages/TelegramGoogleAuthPage';
import { ROUTES } from '@/constants';

// Component to show loading overlay during auth check
function AuthLoadingOverlay() {
  const { loading } = useAuth();
  if (!loading) return null;
  return <LoadingScreen />;
}

function AppContent() {
  return (
    <>
      <AuthLoadingOverlay />
      <SEOMetaTags />
      <AppProvider>
        <Routes>
                {/* Main app is visible to guests; actions are gated by modal auth */}
                <Route path={ROUTES.FORGOT_PASSWORD} element={<ForgotPasswordPage />} />
                <Route path={ROUTES.AUTH_CALLBACK} element={<AuthCallbackPage />} />
                <Route path={ROUTES.GOOGLE_CALENDAR_CALLBACK} element={<GoogleCalendarCallbackPage />} />
                <Route path={ROUTES.TELEGRAM_GOOGLE_AUTH} element={<TelegramGoogleAuthPage />} />
                {/* Public info pages (for payment provider verification) */}
                <Route path={ROUTES.POLICY} element={<PolicyPage />} />
                <Route path={ROUTES.PRICING} element={<PricingPage />} />
                <Route path={ROUTES.DELIVERY} element={<DeliveryPage />} />
                <Route path={ROUTES.OFFER} element={<OfferPage />} />
                <Route path={ROUTES.PRIVACY} element={<PrivacyPolicyPage />} />
                <Route path={ROUTES.CONTACTS} element={<ContactsPage />} />
                <Route path={ROUTES.REQUISITES} element={<RequisitesPage />} />
              <Route
                path={ROUTES.COMPLETE_PROFILE}
                element={
                  <PrivateRoute>
                    <CompleteProfilePage />
                  </PrivateRoute>
                }
              />
              <Route
                path={ROUTES.SELECT_AVATAR}
                element={
                  <PrivateRoute>
                    <SelectAvatarPage />
                  </PrivateRoute>
                }
              />
              <Route
                path={ROUTES.HOME}
                element={<MainLayout />}
              >
                <Route index element={<DashboardPage />} />
              </Route>
              <Route
                path={ROUTES.CHAT}
                element={<MainLayout />}
              >
                <Route index element={<ChatPage />} />
              </Route>
        <Route path="*" element={<Navigate to={ROUTES.HOME} replace />} />
        </Routes>
      </AppProvider>
    </>
  );
}

function App() {
  return (
    <ThemeProvider>
      <ToastProvider />
      <LanguageProvider>
        <AuthProvider>
          <AuthModalProvider>
            <ChatProvider>
              <CalendarProvider>
                <SidebarProvider>
                  <DeadlineProvider>
                    <PwaInstallProvider>
                      <AppContent />
                    </PwaInstallProvider>
                  </DeadlineProvider>
                </SidebarProvider>
              </CalendarProvider>
            </ChatProvider>
          </AuthModalProvider>
        </AuthProvider>
      </LanguageProvider>
    </ThemeProvider>
  );
}

export default App;

