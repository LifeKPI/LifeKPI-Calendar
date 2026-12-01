import { doc, getDoc, setDoc, deleteDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import toast from 'react-hot-toast';

export interface GoogleCalendarTokens {
  accessToken: string;
  refreshToken: string;
  expiryDate: number;
}

/**
 * Проверяет, подключен ли Google Calendar для пользователя
 */
export async function checkGoogleCalendarAuth(uid: string): Promise<boolean> {
  try {
    const tokensRef = doc(db, 'users', uid, 'integrations', 'googleCalendar');
    const tokensSnap = await getDoc(tokensRef);
    
    if (!tokensSnap.exists()) {
      return false;
    }

    const data = tokensSnap.data() as GoogleCalendarTokens;
    
    // Проверяем, не истек ли токен
    if (data.expiryDate && Date.now() >= data.expiryDate) {
      // Токен истек, нужно обновить
      return false;
    }

    return !!data.accessToken;
  } catch (error) {
    console.error('Error checking Google Calendar auth:', error);
    return false;
  }
}

/**
 * Инициирует OAuth поток для подключения Google Calendar
 */
export async function connectGoogleCalendar(uid: string): Promise<boolean> {
  try {
    // Создаем URL для OAuth авторизации
    const redirectUri = `${window.location.origin}/auth/google-calendar-callback`;
    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
    
    if (!clientId) {
      console.error('VITE_GOOGLE_CLIENT_ID is not set');
      toast.error('Google Calendar integration is not configured');
      return false;
    }

    const scope = 'https://www.googleapis.com/auth/calendar.events';
    const responseType = 'code';
    const accessType = 'offline';
    const prompt = 'consent';

    const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?` +
      `client_id=${encodeURIComponent(clientId)}&` +
      `redirect_uri=${encodeURIComponent(redirectUri)}&` +
      `response_type=${responseType}&` +
      `scope=${encodeURIComponent(scope)}&` +
      `access_type=${accessType}&` +
      `prompt=${prompt}&` +
      `state=${encodeURIComponent(uid)}`;

    // Открываем окно авторизации
    const authWindow = window.open(
      authUrl,
      'Google Calendar Authorization',
      'width=500,height=600,scrollbars=yes,resizable=yes'
    );

    // Ждем завершения авторизации через postMessage
    return new Promise((resolve) => {
      const messageHandler = (event: MessageEvent) => {
        if (event.origin !== window.location.origin) {
          return;
        }

        if (event.data.type === 'GOOGLE_CALENDAR_AUTH_SUCCESS') {
          window.removeEventListener('message', messageHandler);
          if (authWindow) {
            authWindow.close();
          }
          resolve(true);
        } else if (event.data.type === 'GOOGLE_CALENDAR_AUTH_ERROR') {
          window.removeEventListener('message', messageHandler);
          if (authWindow) {
            authWindow.close();
          }
          resolve(false);
        }
      };

      window.addEventListener('message', messageHandler);

      // Таймаут на случай, если пользователь закроет окно
      setTimeout(() => {
        window.removeEventListener('message', messageHandler);
        if (authWindow) {
          authWindow.close();
        }
        resolve(false);
      }, 300000); // 5 минут
    });
  } catch (error) {
    console.error('Error connecting Google Calendar:', error);
    return false;
  }
}

/**
 * Сохраняет токены Google Calendar для пользователя
 */
export async function saveGoogleCalendarTokens(
  uid: string,
  tokens: GoogleCalendarTokens
): Promise<void> {
  const tokensRef = doc(db, 'users', uid, 'integrations', 'googleCalendar');
  await setDoc(tokensRef, tokens);
}

/**
 * Получает токены Google Calendar для пользователя
 */
export async function getGoogleCalendarTokens(uid: string): Promise<GoogleCalendarTokens | null> {
  try {
    const tokensRef = doc(db, 'users', uid, 'integrations', 'googleCalendar');
    const tokensSnap = await getDoc(tokensRef);
    
    if (!tokensSnap.exists()) {
      return null;
    }

    return tokensSnap.data() as GoogleCalendarTokens;
  } catch (error) {
    console.error('Error getting Google Calendar tokens:', error);
    return null;
  }
}

/**
 * Обновляет access token используя refresh token
 */
async function refreshAccessToken(refreshToken: string): Promise<string | null> {
  try {
    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
    const clientSecret = import.meta.env.VITE_GOOGLE_CLIENT_SECRET;

    if (!clientId || !clientSecret) {
      console.error('Google OAuth credentials are not set');
      return null;
    }

    const response = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: refreshToken,
        grant_type: 'refresh_token',
      }),
    });

    if (!response.ok) {
      throw new Error('Failed to refresh token');
    }

    const data = await response.json();
    return data.access_token;
  } catch (error) {
    console.error('Error refreshing access token:', error);
    return null;
  }
}

/**
 * Получает валидный access token (обновляет при необходимости)
 */
export async function getValidAccessToken(uid: string): Promise<string | null> {
  const tokens = await getGoogleCalendarTokens(uid);
  
  if (!tokens) {
    return null;
  }

  // Если токен еще не истек, возвращаем его
  if (tokens.expiryDate && Date.now() < tokens.expiryDate - 60000) { // 1 минута запас
    return tokens.accessToken;
  }

  // Токен истек, обновляем
  const newAccessToken = await refreshAccessToken(tokens.refreshToken);
  
  if (!newAccessToken) {
    return null;
  }

  // Сохраняем обновленный токен
  const newTokens: GoogleCalendarTokens = {
    ...tokens,
    accessToken: newAccessToken,
    expiryDate: Date.now() + 3600000, // 1 час
  };

  await saveGoogleCalendarTokens(uid, newTokens);
  return newAccessToken;
}

/**
 * Отключает Google Calendar для пользователя
 */
export async function disconnectGoogleCalendar(uid: string): Promise<void> {
  const tokensRef = doc(db, 'users', uid, 'integrations', 'googleCalendar');
  await deleteDoc(tokensRef);
}

/**
 * Создает событие в Google Calendar
 */
async function createCalendarEvent(
  accessToken: string,
  title: string,
  date: string,
  time?: string
): Promise<string | null> {
  try {
    const startDateTime = time 
      ? `${date}T${time}:00`
      : `${date}T00:00:00`;
    
    const endDateTime = time
      ? `${date}T${time}:00`
      : `${date}T23:59:59`;

    const event = {
      summary: title,
      start: {
        dateTime: startDateTime,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      },
      end: {
        dateTime: endDateTime,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      },
    };

    const response = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(event),
    });

    if (!response.ok) {
      const error = await response.text();
      console.error('Error creating calendar event:', error);
      return null;
    }

    const data = await response.json();
    return data.id;
  } catch (error) {
    console.error('Error creating calendar event:', error);
    return null;
  }
}

/**
 * Синхронизирует задачи пользователя с Google Calendar
 */
export async function syncTasksToGoogleCalendar(uid: string): Promise<{ success: boolean; syncedCount: number; error?: string }> {
  try {
    const accessToken = await getValidAccessToken(uid);
    
    if (!accessToken) {
      return { success: false, syncedCount: 0, error: 'No valid access token' };
    }

    // Загружаем задачи пользователя
    const { listenUserTasks } = await import('./tasks');
    
    return new Promise((resolve) => {
      const unsubscribe = listenUserTasks(
        uid,
        async (tasks) => {
          unsubscribe();
          
          let syncedCount = 0;
          const errors: string[] = [];

          // Получаем уже синхронизированные задачи из Firestore
          const syncRef = doc(db, 'users', uid, 'integrations', 'googleCalendarSync');
          const syncSnap = await getDoc(syncRef);
          const syncedTasks = syncSnap.exists() ? (syncSnap.data().taskEventMap || {}) : {};

          for (const task of tasks) {
            if (!task.date) continue; // Пропускаем задачи без даты

            // Проверяем, была ли задача уже синхронизирована
            if (syncedTasks[task.id]) {
              // Задача уже синхронизирована, пропускаем
              continue;
            }

            const dateStr = task.date.toString(); // YYYY-MM-DD
            const eventId = await createCalendarEvent(
              accessToken,
              task.title,
              dateStr,
              task.time
            );

            if (eventId) {
              syncedTasks[task.id] = eventId;
              syncedCount++;
            } else {
              errors.push(`Failed to sync: ${task.title}`);
            }
          }

          // Сохраняем обновленную карту синхронизированных задач
          if (syncedCount > 0) {
            await setDoc(syncRef, { taskEventMap: syncedTasks }, { merge: true });
          }

          resolve({
            success: errors.length === 0,
            syncedCount,
            error: errors.length > 0 ? errors.join(', ') : undefined,
          });
        },
        (error) => {
          resolve({
            success: false,
            syncedCount: 0,
            error: error instanceof Error ? error.message : 'Unknown error',
          });
        }
      );
    });
  } catch (error) {
    console.error('Error syncing tasks to Google Calendar:', error);
    return {
      success: false,
      syncedCount: 0,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

