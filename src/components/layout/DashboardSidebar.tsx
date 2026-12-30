import React from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { Bot, Calendar } from 'lucide-react';
import { ROUTES } from '@/constants';
import { UserMenuDropdown } from './UserMenuDropdown';
import { useCalendar } from '@/contexts/CalendarContext';
import { useChat } from '@/contexts/ChatContext';
import { useSidebar } from '@/contexts/SidebarContext';

export const DashboardSidebar: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { sidebarOpen, setSidebarOpen } = useSidebar();
  const { onAddTask, onToggleTasks, isTasksHidden } = useCalendar();
  const { isChatVisible, toggleChat, setChatVisible } = useChat();
  
  // Определяем, мобильное ли устройство
  const [isMobile, setIsMobile] = React.useState(() => 
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 767px)').matches : false
  );
  
  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 767px)');
    const onChange = () => setIsMobile(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  
  // Определяем активную страницу для мобильных
  const isCalendarPage = location.pathname === ROUTES.HOME;
  const isChatPage = location.pathname === ROUTES.CHAT;
  
  return (
    <div
      className={`bg-gray-100 dark:bg-gray-800 border-r border-gray-200 dark:border-gray-700 flex flex-col items-center flex-shrink-0 transition-all duration-300 ${
        sidebarOpen ? 'w-16 translate-x-0 z-[60] relative' : 'w-0 -translate-x-full overflow-hidden'
      } lg:w-16 lg:translate-x-0 lg:fixed lg:left-0 lg:top-[53px] lg:z-50`}
      style={{ height: 'calc(var(--app-vh, 1vh) * 100 - 53px)' }}
    >
      {/* Mobile Close Button - только на мобильных, вверху sidebar */}
      <div className="lg:hidden flex-shrink-0 w-full flex justify-center pt-2 pb-1">
        <button
          type="button"
          className="size-8 flex justify-center items-center gap-x-2 border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 hover:text-gray-900 dark:hover:text-gray-100 hover:bg-gray-200 dark:hover:bg-gray-700 rounded-lg transition-colors"
          aria-label="Закрыть меню"
          onClick={() => setSidebarOpen(false)}
        >
          <span className="sr-only">Закрыть меню</span>
          <svg className="shrink-0 size-4" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M18 6L6 18"/>
            <path d="M6 6l12 12"/>
          </svg>
        </button>
      </div>

      {/* Logo with Beta Badge */}
      <div className="relative flex-shrink-0 mb-3 mt-4">
        <Link
          to={ROUTES.HOME}
          className="w-14 h-14 flex items-center justify-center hover:opacity-80 transition-opacity cursor-pointer"
          title="Back to my todos"
          onClick={() => setSidebarOpen(false)}
        >
          <svg width="48" height="48" viewBox="0 0 71 69" fill="none" xmlns="http://www.w3.org/2000/svg">
            {/* Красный сегмент (левый нижний) */}
            <path
              d="M25.4544 67.0789C17.2969 64.7885 10.2656 59.7169 5.65311 52.7966C1.04064 45.8762 -0.842889 37.5724 0.348845 29.4118C1.54058 21.2513 5.72746 13.7825 12.1397 8.3789C18.5519 2.97525 26.7584 -6.29798e-05 35.2503 9.98853e-10L35.2501 16.7781C30.9227 16.7781 26.7406 18.2943 23.473 21.048C20.2053 23.8017 18.0717 27.6078 17.4643 31.7664C16.857 35.9251 17.8169 40.1567 20.1674 43.6833C22.5179 47.2099 26.1011 49.7944 30.2581 50.9616L25.4544 67.0789Z"
              fill="#FF7474"
            />
            {/* Синий сегмент (правый верхний) */}
            <path
              d="M57.7398 7.86801C63.976 12.8831 68.2429 19.8294 69.8228 27.539C71.4026 35.2485 70.1992 43.2509 66.4148 50.2004C62.6305 57.15 56.496 62.6228 49.043 65.6986C41.59 68.7743 33.2731 69.2654 25.4909 67.0891L30.2719 50.9832C34.2416 52.0933 38.484 51.8428 42.2858 50.2739C46.0875 48.7049 49.2167 45.9132 51.1471 42.3683C53.0775 38.8233 53.6914 34.7413 52.8855 30.8087C52.0796 26.8761 49.9031 23.3328 46.722 20.7746L57.7398 7.86801Z"
              fill="#4D8EF6"
            />
            {/* Зеленый сегмент (левый верхний) */}
            <path
              d="M35.25 0C43.4596 9.50189e-08 51.4117 2.78118 57.7344 7.86368L46.7189 20.7728C43.4938 18.1803 39.4376 16.7617 35.25 16.7617V0Z"
              fill="#50D280"
            />
              {/* Галочка (checkmark) */}
              <path
                d="M42.2501 28.4669L31.0633 39.4669L27.2501 35.7173"
                stroke="currentColor"
                className="text-black dark:text-white"
                strokeWidth="5"
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
              />
          </svg>
        </Link>
        <button
          className="absolute bottom-0 left-1/2 -translate-x-1/2 bg-gray-400 dark:bg-neutral-600 text-white text-[10px] font-semibold px-2 py-0.5 rounded-md whitespace-nowrap hover:bg-gray-500 dark:hover:bg-neutral-500 transition-colors cursor-pointer"
          title="Back to my todos"
        >
          beta
        </button>
      </div>

      {/* Mobile buttons - только на мобильных, под логотипом */}
      <div className="flex flex-col items-center gap-3 w-full px-2 lg:hidden">
        {/* Add Task Button */}
        {onAddTask && (
          <button
            type="button"
            onClick={onAddTask}
            className="w-10 h-10 rounded-full bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300 flex items-center justify-center hover:bg-gray-300 dark:hover:bg-gray-600 transition-colors"
            title="Добавить задачу"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4"></path>
            </svg>
          </button>
        )}

        {/* Toggle Tasks Button */}
        {onToggleTasks && (
          <button
            type="button"
            onClick={onToggleTasks}
            aria-pressed={isTasksHidden}
            className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors ${
              isTasksHidden
                ? 'bg-gray-300 dark:bg-gray-600 text-gray-900 dark:text-gray-100' // Активно: задачи скрыты
                : 'bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-300 dark:hover:bg-gray-600' // Неактивно
            }`}
            title={isTasksHidden ? "Показать задачи" : "Скрыть задачи"}
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              {isTasksHidden ? (
                <>
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"></path>
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"></path>
                </>
              ) : (
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21"></path>
              )}
            </svg>
          </button>
        )}

        {/* Calendar Button - показывает календарь */}
        <button
          type="button"
          onClick={() => {
            setSidebarOpen(false); // Закрываем sidebar на мобильных
            // Проверяем, мобильное ли устройство по ширине экрана
            const isMobileDevice = typeof window !== 'undefined' && window.innerWidth < 768;
            if (isMobileDevice) {
              // На мобильных: закрываем чат и переходим на страницу календаря
              setChatVisible(false);
              navigate(ROUTES.HOME);
            } else {
              // На десктопе: просто закрываем чат
              if (isChatVisible) {
                toggleChat();
              }
            }
          }}
          className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors relative z-[100] ${
            (isMobile ? isCalendarPage : !isChatVisible)
              ? 'bg-gray-300 dark:bg-gray-600 text-gray-900 dark:text-gray-100' // Активная кнопка
              : 'bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-300 dark:hover:bg-gray-600' // Неактивная кнопка
          }`}
          title="Показать календарь"
        >
          <Calendar className="w-5 h-5" />
        </button>

        {/* AI Chat Button - показывает чат */}
        <button
          type="button"
          onClick={() => {
            setSidebarOpen(false); // Закрываем sidebar на мобильных
            // Проверяем, мобильное ли устройство по ширине экрана
            const isMobileDevice = typeof window !== 'undefined' && window.innerWidth < 768;
            if (isMobileDevice) {
              // На мобильных: переходим на страницу чата
              navigate(ROUTES.CHAT);
            } else {
              // На десктопе: просто открываем чат
              if (!isChatVisible) {
                toggleChat();
              }
            }
          }}
          className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors ${
            (isMobile ? isChatPage : isChatVisible)
              ? 'bg-gray-300 dark:bg-gray-600 text-gray-900 dark:text-gray-100' // Активная кнопка
              : 'bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-300 dark:hover:bg-gray-600' // Неактивная кнопка
          }`}
          title="Показать AI чат"
        >
          <Bot className="w-5 h-5" />
        </button>
      </div>

      {/* Footer - Avatar */}
      <div className="mt-auto mb-4 flex-shrink-0">
        <UserMenuDropdown />
      </div>
    </div>
  );
};
