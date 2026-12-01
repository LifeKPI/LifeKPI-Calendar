import React, { useMemo, useState } from 'react';
import { useLocale } from '@react-aria/i18n';
import {
  today,
  getLocalTimeZone,
  CalendarDate,
} from '@internationalized/date';

export const CalendarPage: React.FC = () => {
  const { locale } = useLocale();
  const [focusedDate] = useState<CalendarDate>(() =>
    today(getLocalTimeZone()).toDate(getLocalTimeZone())
      ? today(getLocalTimeZone())
      : new CalendarDate(2024, 1, 1)
  );

  const monthLabel = useMemo(() => {
    const jsDate = focusedDate.toDate(getLocalTimeZone());
    return new Intl.DateTimeFormat(locale, {
      month: 'long',
      year: 'numeric',
    }).format(jsDate);
  }, [focusedDate, locale]);

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 p-4 md:p-8">
      <div className="max-w-4xl mx-auto bg-white dark:bg-neutral-800 rounded-2xl shadow-sm border border-gray-200 dark:border-neutral-700 p-4 sm:p-6">
        <header className="flex items-center justify-between mb-4 sm:mb-6">
          <h1 className="text-2xl font-semibold text-gray-900 dark:text-white">
            {monthLabel}
          </h1>
          <div className="inline-flex gap-2">
            <button
              type="button"
              className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-gray-200 text-gray-700 hover:bg-gray-100 dark:border-neutral-600 dark:text-neutral-200 dark:hover:bg-neutral-700"
              // Навигация по месяцам будет добавлена позже
              disabled
            >
              <span className="sr-only">Previous month</span>
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="w-4 h-4"
              >
                <polyline points="15 18 9 12 15 6" />
              </svg>
            </button>
            <button
              type="button"
              className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-gray-200 text-gray-700 hover:bg-gray-100 dark:border-neutral-600 dark:text-neutral-200 dark:hover:bg-neutral-700"
              disabled
            >
              <span className="sr-only">Next month</span>
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="w-4 h-4"
              >
                <polyline points="9 18 15 12 9 6" />
              </svg>
            </button>
          </div>
        </header>

        <div className="grid grid-cols-7 gap-2 text-center text-xs font-medium text-gray-500 dark:text-neutral-400 mb-2 sm:mb-3">
          {Array.from({ length: 7 }).map((_, index) => {
            const baseDate = new Date(2021, 7, 1 + index); // неделя с воскресенья
            const formatter = new Intl.DateTimeFormat(locale, {
              weekday: 'short',
            });
            return (
              <div key={index} className="uppercase tracking-wide">
                {formatter.format(baseDate)}
              </div>
            );
          })}
        </div>

        <div className="grid grid-cols-7 gap-2 text-sm">
          {Array.from({ length: 42 }).map((_, index) => (
            <button
              key={index}
              type="button"
              className="aspect-square w-full rounded-xl border border-dashed border-gray-200 text-gray-900 dark:border-neutral-700 dark:text-neutral-100 flex items-center justify-center hover:bg-gray-50 dark:hover:bg-neutral-700/60"
              disabled
            >
              {/* Placeholder for day numbers */}
            </button>
          ))}
        </div>

        <p className="mt-4 text-xs text-gray-500 dark:text-neutral-400">
          Calendar functionality (navigation, events) будет добавлена на
          следующем шаге. Сейчас используется локаль браузера через
          <code className="mx-1 px-1 rounded bg-gray-100 dark:bg-neutral-700 text-[0.7rem]">
            @react-aria/i18n
          </code>
          и даты из
          <code className="mx-1 px-1 rounded bg-gray-100 dark:bg-neutral-700 text-[0.7rem]">
            @internationalized/date
          </code>
          .
        </p>
      </div>
    </div>
  );
};
