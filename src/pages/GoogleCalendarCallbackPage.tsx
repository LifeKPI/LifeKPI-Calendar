import React, { useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { saveGoogleCalendarTokens } from '@/services/googleCalendar';
import { LoadingScreen } from '@/components/layout/LoadingScreen';

export const GoogleCalendarCallbackPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  useEffect(() => {
    const handleCallback = async () => {
      const code = searchParams.get('code');
      const state = searchParams.get('state'); // uid пользователя
      const error = searchParams.get('error');

      if (error) {
        // Ошибка авторизации
        if (window.opener) {
          window.opener.postMessage(
            { type: 'GOOGLE_CALENDAR_AUTH_ERROR', error },
            window.location.origin
          );
        }
        window.close();
        return;
      }

      if (!code || !state) {
        if (window.opener) {
          window.opener.postMessage(
            { type: 'GOOGLE_CALENDAR_AUTH_ERROR', error: 'Missing code or state' },
            window.location.origin
          );
        }
        window.close();
        return;
      }

      try {
        // Обмениваем код на токены через сервер
        const response = await fetch('/api/google-calendar/token', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            code,
            redirectUri: `${window.location.origin}/auth/google-calendar-callback`,
          }),
        });

        if (!response.ok) {
          throw new Error('Failed to exchange code for tokens');
        }

        const data = await response.json();
        const { access_token, refresh_token, expires_in } = data;

        // Сохраняем токены
        await saveGoogleCalendarTokens(state, {
          accessToken: access_token,
          refreshToken: refresh_token,
          expiryDate: Date.now() + (expires_in * 1000),
        });

        // Отправляем сообщение родительскому окну
        if (window.opener) {
          window.opener.postMessage(
            { type: 'GOOGLE_CALENDAR_AUTH_SUCCESS' },
            window.location.origin
          );
        }

        window.close();
      } catch (error) {
        console.error('Error handling Google Calendar callback:', error);
        if (window.opener) {
          window.opener.postMessage(
            { type: 'GOOGLE_CALENDAR_AUTH_ERROR', error: error instanceof Error ? error.message : 'Unknown error' },
            window.location.origin
          );
        }
        window.close();
      }
    };

    handleCallback();
  }, [searchParams, navigate]);

  return <LoadingScreen />;
};















