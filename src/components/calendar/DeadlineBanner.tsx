import React, { useState, useEffect } from 'react';
import { useDeadline } from '@/contexts/DeadlineContext';
import { formatTimeUntil } from '@/services/deadlineReminder';
import { useLanguage } from '@/contexts/LanguageContext';

// Иконки для баннера
const XIcon = ({ className = "w-4 h-4" }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
  </svg>
);

const BellIcon = () => (
  <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
  </svg>
);

const BellOffIcon = () => (
  <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
  </svg>
);

export const DeadlineBanner: React.FC = () => {
  const { deadlines, requestNotificationPermission, notificationPermission } = useDeadline();
  const { language } = useLanguage();
  const [isDismissed, setIsDismissed] = useState(false);
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(new Set());

  // Загружаем список закрытых баннеров из localStorage
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const saved = localStorage.getItem('deadline_banner_dismissed');
      if (saved) {
        setDismissedIds(new Set(JSON.parse(saved)));
      }
    } catch (error) {
      console.warn('Failed to load dismissed banners:', error);
    }
  }, []);

  // Фильтруем дедлайны, исключая закрытые
  const visibleDeadlines = deadlines.filter(
    (deadline) => !dismissedIds.has(deadline.task.id)
  );

  // Если нет видимых дедлайнов или баннер закрыт, не показываем
  if (visibleDeadlines.length === 0 || isDismissed) {
    return null;
  }

  // Группируем дедлайны по типу
  const overdue = visibleDeadlines.filter((d) => d.reminderType === 'overdue');
  const upcoming = visibleDeadlines.filter((d) => d.reminderType !== 'overdue');

  const handleDismiss = (taskId: string) => {
    setDismissedIds((prev) => {
      const newSet = new Set(prev);
      newSet.add(taskId);
      // Сохраняем в localStorage
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem('deadline_banner_dismissed', JSON.stringify(Array.from(newSet)));
        } catch (error) {
          console.warn('Failed to save dismissed banners:', error);
        }
      }
      return newSet;
    });
  };

  const handleDismissAll = () => {
    setIsDismissed(true);
    // Сохраняем все ID как закрытые
    const allIds = new Set(deadlines.map((d) => d.task.id));
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('deadline_banner_dismissed', JSON.stringify(Array.from(allIds)));
      } catch (error) {
        console.warn('Failed to save dismissed banners:', error);
      }
    }
  };

  const handleRequestNotifications = async () => {
    await requestNotificationPermission();
  };

  return (
    <div className="w-full bg-gradient-to-r from-orange-50 to-red-50 dark:from-orange-900/20 dark:to-red-900/20 border-b border-orange-200 dark:border-orange-800/50">
      <div className="px-4 py-3">
        <div className="flex items-start justify-between gap-4">
          <div className="flex-1 min-w-0">
            {/* Заголовок */}
            <div className="flex items-center gap-2 mb-2">
              <div className="flex-shrink-0 w-5 h-5 rounded-full bg-orange-500 dark:bg-orange-600 flex items-center justify-center">
                <span className="text-white text-xs font-bold">!</span>
              </div>
              <h3 className="text-sm font-semibold text-gray-900 dark:text-white">
                {language === 'ru' ? 'Приближающиеся дедлайны' : 'Upcoming Deadlines'}
              </h3>
              {notificationPermission !== 'granted' && (
                <button
                  type="button"
                  onClick={handleRequestNotifications}
                  className="ml-2 flex items-center gap-1 text-xs text-orange-600 dark:text-orange-400 hover:text-orange-700 dark:hover:text-orange-300 transition-colors"
                  title={language === 'ru' ? 'Включить уведомления' : 'Enable notifications'}
                >
                  {notificationPermission === 'default' ? (
                    <>
                      <BellIcon />
                      <span>{language === 'ru' ? 'Включить' : 'Enable'}</span>
                    </>
                  ) : (
                    <>
                      <BellOffIcon />
                      <span className="text-gray-500 dark:text-gray-400">
                        {language === 'ru' ? 'Заблокировано' : 'Blocked'}
                      </span>
                    </>
                  )}
                </button>
              )}
            </div>

            {/* Просроченные задачи */}
            {overdue.length > 0 && (
              <div className="mb-2">
                {overdue.map((deadline) => (
                  <div
                    key={deadline.task.id}
                    className="flex items-center justify-between gap-2 mb-1 p-2 bg-red-100 dark:bg-red-900/30 rounded text-sm"
                  >
                    <div className="flex-1 min-w-0">
                      <span className="font-medium text-red-900 dark:text-red-100">
                        {deadline.task.title}
                      </span>
                      <span className="text-red-700 dark:text-red-300 ml-2">
                        ({formatTimeUntil(deadline.timeUntil)})
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDismiss(deadline.task.id)}
                      className="flex-shrink-0 p-1 text-red-600 dark:text-red-400 hover:text-red-800 dark:hover:text-red-200 transition-colors"
                      aria-label={language === 'ru' ? 'Закрыть' : 'Close'}
                    >
                      <XIcon className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Приближающиеся задачи */}
            {upcoming.length > 0 && (
              <div className="space-y-1">
                {upcoming.slice(0, 3).map((deadline) => (
                  <div
                    key={deadline.task.id}
                    className="flex items-center justify-between gap-2 p-2 bg-white/50 dark:bg-gray-800/50 rounded text-sm"
                  >
                    <div className="flex-1 min-w-0">
                      <span className="font-medium text-gray-900 dark:text-white">
                        {deadline.task.title}
                      </span>
                      <span className="text-gray-600 dark:text-gray-400 ml-2">
                        ({formatTimeUntil(deadline.timeUntil)})
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDismiss(deadline.task.id)}
                      className="flex-shrink-0 p-1 text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-300 transition-colors"
                      aria-label={language === 'ru' ? 'Закрыть' : 'Close'}
                    >
                      <XIcon className="w-4 h-4" />
                    </button>
                  </div>
                ))}
                {upcoming.length > 3 && (
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                    {language === 'ru'
                      ? `и еще ${upcoming.length - 3} ${upcoming.length - 3 === 1 ? 'дедлайн' : upcoming.length - 3 < 5 ? 'дедлайна' : 'дедлайнов'}`
                      : `and ${upcoming.length - 3} more deadline${upcoming.length - 3 !== 1 ? 's' : ''}`}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Кнопка закрыть все */}
          <button
            type="button"
            onClick={handleDismissAll}
            className="flex-shrink-0 p-1 text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-300 transition-colors"
            aria-label={language === 'ru' ? 'Закрыть все' : 'Close all'}
            title={language === 'ru' ? 'Закрыть все' : 'Close all'}
          >
                      <XIcon className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

