import { createContext, useContext, useEffect, useState, ReactNode, useCallback, useRef } from 'react';
import { useAuth } from './AuthContext';
import { loadTasksFromCache, listenUserTasks, type UserTask } from '@/services/tasks';
import { checkDeadlines, formatTimeUntil, wasReminderShown, markReminderAsShown, type DeadlineInfo } from '@/services/deadlineReminder';
import toast, { type Toast } from 'react-hot-toast';
import { useLanguage } from './LanguageContext';
import { DeadlineToastContent } from '@/components/calendar/DeadlineToastContent';

interface DeadlineContextType {
  deadlines: DeadlineInfo[];
  hasActiveDeadlines: boolean;
  requestNotificationPermission: () => Promise<boolean>;
  notificationPermission: NotificationPermission;
}

const DeadlineContext = createContext<DeadlineContextType | undefined>(undefined);

export const useDeadline = () => {
  const context = useContext(DeadlineContext);
  if (context === undefined) {
    throw new Error('useDeadline must be used within a DeadlineProvider');
  }
  return context;
};

interface DeadlineProviderProps {
  children: ReactNode;
}

export const DeadlineProvider = ({ children }: DeadlineProviderProps) => {
  const { user } = useAuth();
  const { language } = useLanguage();
  const [deadlines, setDeadlines] = useState<DeadlineInfo[]>([]);
  const [tasks, setTasks] = useState<UserTask[]>([]);
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission>(
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'denied'
  );
  // Храним ID активных toast-уведомлений, чтобы не показывать дубликаты
  const activeToastIds = useRef<Map<string, string>>(new Map());

  // Загружаем задачи пользователя
  useEffect(() => {
    if (!user?.uid) {
      setTasks([]);
      setDeadlines([]);
      return;
    }

    // Загружаем из кеша сразу
    const cachedTasks = loadTasksFromCache(user.uid);
    if (cachedTasks) {
      setTasks(cachedTasks);
    }

    // Подписываемся на обновления из Firestore
    const unsubscribe = listenUserTasks(
      user.uid,
      (newTasks) => {
        setTasks(newTasks);
      },
      (error) => {
        console.error('Error loading tasks for deadlines:', error);
      }
    );

    return () => {
      unsubscribe();
    };
  }, [user?.uid]);

  // Загружаем настройки уведомлений
  const [notificationSettings, setNotificationSettings] = useState<{
    methods: { toast: boolean; browser: boolean };
    timing: '15min' | '1hour' | '1day';
  }>(() => {
    if (typeof window === 'undefined') {
      return {
        methods: { toast: true, browser: true },
        timing: '1hour',
      };
    }
    const methods = localStorage.getItem('deadlineNotificationMethods');
    const timing = localStorage.getItem('deadlineNotificationTiming');
    if (methods) {
      try {
        const parsed = JSON.parse(methods);
        // Удаляем aiChat из сохраненных настроек, если он есть
        const { aiChat, ...rest } = parsed;
        return {
          methods: rest,
          timing: (timing as '15min' | '1hour' | '1day') || '1hour',
        };
      } catch {
        // Если ошибка парсинга, используем значения по умолчанию
      }
    }
    return {
      methods: { toast: true, browser: true },
      timing: (timing as '15min' | '1hour' | '1day') || '1hour',
    };
  });

  // Слушаем изменения настроек
  useEffect(() => {
    const handleStorageChange = () => {
      const methods = localStorage.getItem('deadlineNotificationMethods');
      const timing = localStorage.getItem('deadlineNotificationTiming');
      if (methods) {
        try {
          const parsed = JSON.parse(methods);
          // Удаляем aiChat из сохраненных настроек, если он есть
          const { aiChat, ...rest } = parsed;
          setNotificationSettings({
            methods: rest,
            timing: (timing as '15min' | '1hour' | '1day') || '1hour',
          });
        } catch {
          setNotificationSettings({
            methods: { toast: true, browser: true },
            timing: (timing as '15min' | '1hour' | '1day') || '1hour',
          });
        }
      } else {
        setNotificationSettings({
          methods: { toast: true, browser: true },
          timing: (timing as '15min' | '1hour' | '1day') || '1hour',
        });
      }
    };

    window.addEventListener('storage', handleStorageChange);
    // Также слушаем изменения в том же окне через кастомное событие
    const customHandler = () => handleStorageChange();
    window.addEventListener('deadlineSettingsChanged', customHandler);

    return () => {
      window.removeEventListener('storage', handleStorageChange);
      window.removeEventListener('deadlineSettingsChanged', customHandler);
    };
  }, []);

  // Проверяем дедлайны при изменении задач и настроек
  useEffect(() => {
    const activeDeadlines = checkDeadlines(tasks, notificationSettings.timing);
    setDeadlines(activeDeadlines);
  }, [tasks, notificationSettings.timing]);

  // Запрашиваем разрешение на уведомления
  const requestNotificationPermission = useCallback(async (): Promise<boolean> => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return false;
    }

    if (Notification.permission === 'granted') {
      setNotificationPermission('granted');
      return true;
    }

    if (Notification.permission === 'denied') {
      setNotificationPermission('denied');
      return false;
    }

    try {
      const permission = await Notification.requestPermission();
      setNotificationPermission(permission);
      return permission === 'granted';
    } catch (error) {
      console.error('Error requesting notification permission:', error);
      return false;
    }
  }, []);

  // Показываем toast-уведомления и браузерные уведомления для новых напоминаний
  useEffect(() => {
    if (deadlines.length === 0) {
      return;
    }

    deadlines.forEach((deadline) => {
      // Проверяем, было ли уже показано это напоминание
      if (wasReminderShown(deadline.task.id, deadline.reminderType)) {
        return;
      }

      const toastKey = `deadline_${deadline.task.id}_${deadline.reminderType}`;

      // Проверяем, не показываем ли мы уже toast для этого дедлайна
      if (activeToastIds.current.has(toastKey)) {
        return;
      }

      // Определяем стиль в зависимости от типа напоминания
      let toastStyle: {
        icon?: string;
        duration?: number;
        style?: React.CSSProperties;
      } = {};

      if (deadline.reminderType === 'overdue') {
        toastStyle = {
          icon: '⚠️',
          duration: Infinity, // Просроченные не закрываются автоматически
          style: {
            background: '#fee2e2',
            color: '#991b1b',
            border: '1px solid #fca5a5',
          },
        };
      } else if (deadline.reminderType === '15min') {
        toastStyle = {
          icon: '🔴',
          duration: Infinity, // Критичные не закрываются автоматически
          style: {
            background: '#fef3c7',
            color: '#92400e',
            border: '1px solid #fcd34d',
          },
        };
      } else if (deadline.reminderType === '1hour') {
        toastStyle = {
          icon: '🟡',
          duration: 10000, // 10 секунд
          style: {
            background: '#fef3c7',
            color: '#92400e',
            border: '1px solid #fcd34d',
          },
        };
      } else if (deadline.reminderType === '1day') {
        toastStyle = {
          icon: '📅',
          duration: 8000, // 8 секунд
          style: {
            background: '#dbeafe',
            color: '#1e40af',
            border: '1px solid #93c5fd',
          },
        };
      }

      // Показываем toast-уведомление только если включено в настройках
      let toastId: string | undefined;
      if (notificationSettings.methods.toast) {
        toastId = toast(
          (t: Toast) => (
            <DeadlineToastContent
              deadline={deadline}
              language={language}
              onClose={() => {
                toast.dismiss(t.id);
                activeToastIds.current.delete(toastKey);
              }}
            />
          ),
          {
            id: toastKey,
            ...toastStyle,
          }
        );
        // Сохраняем ID toast
        activeToastIds.current.set(toastKey, toastId);
      }

      // Помечаем как показанное
      markReminderAsShown(deadline.task.id, deadline.reminderType);

      // Удаляем из активных после закрытия
      if (toastStyle.duration && toastStyle.duration !== Infinity) {
        setTimeout(() => {
          activeToastIds.current.delete(toastKey);
        }, toastStyle.duration);
      }

      // Показываем браузерное уведомление (если разрешено и включено в настройках)
      if (notificationSettings.methods.browser && notificationPermission === 'granted' && deadline.reminderType !== 'overdue') {
        const timeText = formatTimeUntil(deadline.timeUntil);
        const notification = new Notification('LifeKPI: Напоминание о дедлайне', {
          body: `"${deadline.task.title}" - ${timeText}`,
          icon: '/favicon.ico',
          tag: toastKey,
          requireInteraction: deadline.reminderType === '15min',
        });

        if (deadline.reminderType !== '15min') {
          setTimeout(() => {
            notification.close();
          }, 5000);
        }
      }

    });
  }, [deadlines, notificationPermission, language, notificationSettings.methods]);

  // Периодическая проверка дедлайнов (каждые 5 минут)
  useEffect(() => {
    const interval = setInterval(() => {
      if (tasks.length > 0) {
        const activeDeadlines = checkDeadlines(tasks);
        setDeadlines(activeDeadlines);
      }
    }, 5 * 60 * 1000); // 5 минут

    return () => clearInterval(interval);
  }, [tasks]);

  const value: DeadlineContextType = {
    deadlines,
    hasActiveDeadlines: deadlines.length > 0,
    requestNotificationPermission,
    notificationPermission,
  };

  return (
    <DeadlineContext.Provider value={value}>
      {children}
    </DeadlineContext.Provider>
  );
};

