import React, { useState, useRef, useEffect, useLayoutEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarView } from '@/components/calendar/CalendarView';
import { AIChatPanel } from '@/components/calendar/AIChatPanel';
import { useTheme } from '@/contexts/ThemeContext';
import { useChat } from '@/contexts/ChatContext';
import { getAccentResizeHandleClasses } from '@/utils/theme';
import { CalendarDate } from '@internationalized/date';
import { ROUTES } from '@/constants';

import type { TaskStatus } from '@/services/tasks';

export const DashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const addTaskRef = useRef<((title: string, date: CalendarDate | null, time?: string) => void) | null>(null);
  const updateTaskRef = useRef<((taskTitle: string, updates: { status?: TaskStatus; time?: string }) => Promise<boolean>) | null>(null);
  const { isChatVisible, toggleChat } = useChat();
  const [isMobile, setIsMobile] = useState(() => (typeof window !== 'undefined' ? window.matchMedia('(max-width: 767px)').matches : false));
  const [chatWidth, setChatWidth] = useState(() => {
    const saved = localStorage.getItem('chatWidth');
    return saved ? parseInt(saved, 10) : 384; // 384 = w-96 (96 * 4px)
  });
  // Если экран становится узким (в том числе из‑за увеличения масштаба), отключаем боковую панель чата
  const [disableSideChat, setDisableSideChat] = useState(() => {
    if (typeof window === 'undefined') return false;
    // Порог ~1100px — чат исчезает только при масштабе 125% и выше на ноутбуках
    // При 100% масштабе чат виден на ноутбуках (1366px, 1920px), при 125% чат скрывается
    return window.innerWidth < 1100;
  });
  const [isResizing, setIsResizing] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const resizeRef = useRef<HTMLDivElement>(null);
  const { accentColor } = useTheme();
  const minChatWidth = 320;
  const minCalendarWidth = 400;
  // Жёсткий потолок ширины чата (как на скриншоте). Можно легко подкрутить.
  const maxChatWidthCap = 520;
  const safetyPx = 2; // учитываем бордеры/субпиксели, чтобы календарь не "подрезался"

  const getMaxChatWidth = () => {
    const container = containerRef.current;
    if (!container) return minChatWidth;
    const containerRect = container.getBoundingClientRect();
    const handleWidth = resizeRef.current?.getBoundingClientRect().width ?? 0;
    // Учитываем реальную доступную ширину контейнера (уже с учетом sidebar через lg:ml-16)
    const maxByCalendar = containerRect.width - minCalendarWidth - handleWidth - safetyPx;
    return Math.min(maxChatWidthCap, Math.max(minChatWidth, maxByCalendar));
  };

  // Keep a reactive "isMobile" flag (do not read window.innerWidth directly in JSX).
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 767px)');
    const onChange = () => setIsMobile(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Следим за реальной шириной окна, чтобы отключать боковой чат при сильном увеличении масштаба
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleResize = () => {
      // Порог ~1100px — чат исчезает только при масштабе 125% и выше на ноутбуках
      // При 100% масштабе чат виден на ноутбуках (1366px, 1920px), при 125% чат скрывается
      setDisableSideChat(window.innerWidth < 1100);
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // When the chat opens on desktop, clamp width so it cannot "eat" the calendar.
  useLayoutEffect(() => {
    if (!isChatVisible || isMobile || disableSideChat) return;
    // Run after layout so refs have correct sizes
    const maxWidth = getMaxChatWidth();
    setChatWidth((prev) => Math.min(Math.max(prev, minChatWidth), Math.max(minChatWidth, maxWidth)));
  }, [isChatVisible, isMobile, minChatWidth]);

  useEffect(() => {
    // Сохраняем ширину в localStorage
    localStorage.setItem('chatWidth', chatWidth.toString());
  }, [chatWidth]);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isResizing) return;

      const container = containerRef.current;
      if (!container) return;

      const containerRect = container.getBoundingClientRect();
      // Вычисляем ширину чата как расстояние от правого края контейнера до позиции мыши
      const newWidth = containerRect.right - e.clientX;
      
      const maxWidth = getMaxChatWidth();
      
      if (newWidth >= minChatWidth && newWidth <= maxWidth) {
        setChatWidth(newWidth);
      } else if (newWidth < minChatWidth) {
        setChatWidth(minChatWidth);
      } else if (newWidth > maxWidth) {
        setChatWidth(Math.max(minChatWidth, maxWidth));
      }
    };

    const handleMouseUp = () => {
      setIsResizing(false);
    };

    if (isResizing) {
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
      document.body.style.cursor = 'col-resize';
      document.body.style.userSelect = 'none';
    }

    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
  }, [isResizing, minCalendarWidth, minChatWidth]);

  // Если окно изменило ширину — поджимаем ширину чата, чтобы календарь не "обрезался"
  useEffect(() => {
    if (isMobile || disableSideChat) return;
    
    const handleResize = () => {
      // Используем requestAnimationFrame для более плавного обновления
      requestAnimationFrame(() => {
        const maxWidth = getMaxChatWidth();
        setChatWidth((prev) => Math.min(Math.max(prev, minChatWidth), Math.max(minChatWidth, maxWidth)));
      });
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [minCalendarWidth, minChatWidth, isMobile]);

  // Дополнительно обновляем при изменении видимости чата или размера окна
  useLayoutEffect(() => {
    if (isMobile || disableSideChat || !isChatVisible) return;
    const maxWidth = getMaxChatWidth();
    setChatWidth((prev) => Math.min(Math.max(prev, minChatWidth), Math.max(minChatWidth, maxWidth)));
  }, [isChatVisible, isMobile, minChatWidth]);

  // На мобильных: при открытии чата переходим на отдельную страницу
  // НО только если мы еще не на странице чата
  useEffect(() => {
    if (isMobile && isChatVisible && location.pathname !== ROUTES.CHAT) {
      // Небольшая задержка, чтобы избежать конфликтов с состоянием
      const timer = setTimeout(() => {
        navigate(ROUTES.CHAT);
      }, 0);
      return () => clearTimeout(timer);
    }
  }, [isMobile, isChatVisible, navigate, location.pathname]);


  return (
    <div ref={containerRef} className="flex flex-col md:flex-row flex-1 min-h-0 h-full overflow-hidden">
      {/* Calendar Section - Left */}
      {/* Календарь всегда виден и занимает всю высоту на мобильных */}
      <div 
        className="flex-1 overflow-hidden min-h-0 md:min-w-[400px] relative z-0 h-full"
      >
        <CalendarView 
          onToggleChat={toggleChat} 
          isChatVisible={isChatVisible}
          onRegisterAddTask={(fn) => {
            addTaskRef.current = fn;
          }}
          onRegisterUpdateTask={(fn) => {
            updateTaskRef.current = fn;
          }}
        />
      </div>
      
      {/* AI Chat Section - Right */}
      {/* На мобильных: чат открывается на отдельной странице, здесь показываем только на десктопе */}
      {!isMobile && (
        <div
          className="relative overflow-hidden transition-[width] duration-300 ease-out flex-shrink-0 h-full"
          style={{
            width: isChatVisible && !disableSideChat ? `${chatWidth}px` : '0px',
            maxWidth: '100%',
          }}
        >
          <div
            className="absolute inset-y-0 right-0 transition-transform duration-300 ease-out"
            style={{
              width: `${chatWidth}px`,
              maxWidth: '100%',
              height: 'calc(var(--app-vh, 1vh) * 100)',
              top: 0,
              bottom: 0,
              transform: isChatVisible && !disableSideChat ? 'translateX(0px)' : `translateX(${chatWidth}px)`,
              transition: isResizing ? 'none' : undefined,
            }}
          >
            <div className="h-full bg-gray-100 dark:bg-gray-900 border-l border-r border-gray-200 dark:border-neutral-700 flex flex-col relative select-none overflow-hidden min-h-0">
              {/* Resize Handle (inside panel, like the example) */}
              {isChatVisible && !disableSideChat && (
                <div
                  ref={resizeRef}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    setIsResizing(true);
                  }}
                  className={`absolute left-0 top-0 bottom-0 w-1 cursor-col-resize transition-colors z-10 ${getAccentResizeHandleClasses(accentColor)}`}
                  style={{ cursor: 'col-resize' }}
                />
              )}
              <AIChatPanel onAddTaskRef={addTaskRef} onUpdateTaskRef={updateTaskRef} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
