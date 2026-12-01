import React, { useRef, useEffect } from 'react';
import { AIChatPanel } from '@/components/calendar/AIChatPanel';
import { CalendarDate } from '@internationalized/date';
import type { TaskStatus } from '@/services/tasks';
import { useChat } from '@/contexts/ChatContext';

export const ChatPage: React.FC = () => {
  const { setChatVisible } = useChat();
  const addTaskRef = useRef<((title: string, date: CalendarDate | null, time?: string) => void) | null>(null);
  const updateTaskRef = useRef<((taskTitle: string, updates: { status?: TaskStatus; time?: string }) => Promise<boolean>) | null>(null);

  // При монтировании страницы открываем чат
  useEffect(() => {
    setChatVisible(true);
    // При размонтировании (например, при переходе назад) закрываем чат
    return () => {
      setChatVisible(false);
    };
  }, [setChatVisible]);

  return (
    <div className="h-full flex flex-col bg-white dark:bg-gray-800 overflow-hidden relative z-0">
      {/* Chat Panel */}
      <div className="flex-1 overflow-hidden">
        <AIChatPanel onAddTaskRef={addTaskRef} onUpdateTaskRef={updateTaskRef} />
      </div>
    </div>
  );
};

