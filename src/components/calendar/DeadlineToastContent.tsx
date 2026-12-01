import React, { useState, useEffect, useRef } from 'react';
import { formatTimeUntil } from '@/services/deadlineReminder';
import type { DeadlineInfo } from '@/services/deadlineReminder';

interface DeadlineToastContentProps {
  deadline: DeadlineInfo;
  onClose: () => void;
  language: string;
}

export const DeadlineToastContent: React.FC<DeadlineToastContentProps> = ({ deadline, onClose, language }) => {
  const [timeText, setTimeText] = useState(() => formatTimeUntil(deadline.timeUntil));
  const deadlineTimeRef = useRef(deadline.deadlineTime);

  // Обновляем ref при изменении дедлайна
  useEffect(() => {
    deadlineTimeRef.current = deadline.deadlineTime;
  }, [deadline.deadlineTime]);

  // Обновляем время каждую минуту
  useEffect(() => {
    const updateTime = () => {
      // Пересчитываем время до дедлайна
      const now = new Date();
      const diff = deadlineTimeRef.current.getTime() - now.getTime();
      
      const totalMinutes = Math.floor(diff / (1000 * 60));
      const days = Math.floor(totalMinutes / (24 * 60));
      const hours = Math.floor((totalMinutes % (24 * 60)) / 60);
      const minutes = totalMinutes % 60;
      
      const timeUntil = {
        days,
        hours,
        minutes,
        totalMinutes,
      };
      
      setTimeText(formatTimeUntil(timeUntil));
    };

    // Обновляем сразу
    updateTime();

    // Обновляем каждую минуту
    const interval = setInterval(updateTime, 60000);

    return () => clearInterval(interval);
  }, []); // Пустой массив зависимостей, используем ref

  return (
    <div className="flex items-center gap-3">
      <div className="flex-1">
        <div className="font-semibold text-sm">
          {language === 'ru' ? 'Напоминание о дедлайне' : 'Deadline Reminder'}
        </div>
        <div className="text-sm mt-1">
          <span className="font-medium">"{deadline.task.title}"</span>
          <span className="ml-2 opacity-75">- {timeText}</span>
        </div>
      </div>
      <button
        onClick={onClose}
        className="flex-shrink-0 p-1 hover:bg-black/10 dark:hover:bg-white/10 rounded transition-colors"
        aria-label={language === 'ru' ? 'Закрыть' : 'Close'}
      >
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>
    </div>
  );
};

