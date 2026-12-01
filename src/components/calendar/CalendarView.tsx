import React, { useMemo, useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  DndContext,
  closestCenter,
  PointerSensor,
  TouchSensor,
  type DragEndEvent,
  useSensor,
  useSensors,
  useDroppable,
} from '@dnd-kit/core';
import { SortableContext, arrayMove, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  today,
  getLocalTimeZone,
  CalendarDate,
  startOfWeek,
  isSameDay,
  parseDate,
} from '@internationalized/date';
import { Bot, GripVertical } from 'lucide-react';
import { useLanguage } from '@/contexts/LanguageContext';
import type { Language } from '@/types';
import { useTheme } from '@/contexts/ThemeContext';
import { useAuth } from '@/contexts/AuthContext';
import { useAuthModal } from '@/contexts/AuthModalContext';
import { useCalendar } from '@/contexts/CalendarContext';
import { useSidebar } from '@/contexts/SidebarContext';
import { listenUserTasks, upsertTask, patchTask, removeTask, loadTasksFromCache, type UserTask } from '@/services/tasks';
import toast from 'react-hot-toast';
import { getAccentTextBaseClasses, getAccentButtonClasses, getAccentFocusRingClasses, getAccentBorderBaseClasses, getAccentDashedBorderClasses, getAccentCellHoverClasses } from '@/utils/theme';

type TaskStatus = 'todo' | 'in-progress' | 'completed';

interface CalendarEvent {
  id: string;
  title: string;
  date: CalendarDate | null;
  time?: string;
  type: 'to-do' | 'event';
  status?: TaskStatus;
  order?: number;
}

interface CalendarViewProps {
  onToggleChat?: () => void;
  isChatVisible?: boolean;
  variant?: 'full' | 'background';
  /**
   * Allows parent components (e.g. chat) to register a function that can add tasks into this calendar instance.
   * We use registration instead of refs/imperative handles to keep the component API simple.
   */
  onRegisterAddTask?: (fn: ((title: string, date: CalendarDate | null, time?: string) => void) | null) => void;
  /**
   * Allows parent components (e.g. chat) to register a function that can update tasks (status, time) by title.
   */
  onRegisterUpdateTask?: (fn: ((taskTitle: string, updates: { status?: TaskStatus; time?: string }) => Promise<boolean>) | null) => void;
}

export const CalendarView: React.FC<CalendarViewProps> = ({ onToggleChat, isChatVisible = true, variant = 'full', onRegisterAddTask, onRegisterUpdateTask }) => {
  const { language, t } = useLanguage();
  const { accentColor } = useTheme();
  const { user } = useAuth();
  const { requireAuth } = useAuthModal();
  const { setOnAddTask, setOnToggleTasks, isTasksHidden: contextIsTasksHidden } = useCalendar();
  const { sidebarOpen } = useSidebar(); // Теперь безопасно, так как useSidebar возвращает значения по умолчанию
  const isBackground = variant === 'background';
  const syncWarnedRef = useRef(false);
  
  // Генерация уникального ID для задач (как в AIChatPanel)
  const genTaskId = useCallback(() => {
    return typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }, []);
  
  // Преобразуем язык в локаль для форматирования дат
  const localeMap: Record<Language, string> = {
    en: 'en-US',
    ru: 'ru-RU',
  };
  const locale = localeMap[language];
  // Removed unused selectedDate state
  const [displayedWeekStart, setDisplayedWeekStart] = useState<CalendarDate>(() => {
    const todayDate = today(getLocalTimeZone());
    return startOfWeek(todayDate, locale);
  });

  // На очень узких экранах (или при большом масштабе) отключаем боковой чат и кнопку его переключения
  const [disableChatControls, setDisableChatControls] = useState(() => {
    if (typeof window === 'undefined') return false;
    return window.innerWidth < 1536;
  });

  // Генерируем массив из 7 дней начиная с displayedWeekStart
  const calendarDates = useMemo(() => {
    const dates: CalendarDate[] = [];
    let current = displayedWeekStart;
    for (let i = 0; i < 7; i++) {
      dates.push(current);
      current = current.add({ days: 1 });
    }
    return dates;
  }, [displayedWeekStart]);

  // Разбиваем: первая строка - 4 дня, вторая строка - 3 дня
  const calendarRows = useMemo(() => {
    const firstRow = calendarDates.slice(0, 4);
    const secondRow = calendarDates.slice(4, 7);
    return [firstRow, secondRow];
  }, [calendarDates]);

  const demoTextByLanguage: Record<Language, { tasks: string[]; hint: string }> = {
    en: {
      tasks: [
        'Review goals',
        'Workout',
        'Deep work: project',
        'Call family',
        'English practice',
        'Plan the week',
        'Pay bills',
        'Read 15 pages',
        'Walk 8k steps',
        'Grocery shopping',
        'Inbox zero',
        'Drink water',
      ],
      hint: 'Try: “Add a task for tomorrow at 18:00”',
    },
    ru: {
      tasks: [
        'Проверить цели',
        'Тренировка',
        'Фокус: проект',
        'Позвонить близким',
        'Английский 20 минут',
        'План на неделю',
        'Оплатить счета',
        'Чтение 15 страниц',
        'Прогулка 8k шагов',
        'Купить продукты',
        'Разобрать почту',
        'Выпить воду',
      ],
      hint: 'Пример: «добавь задачу на завтра в 18:00»',
    },
  };

  // Следим за шириной окна, чтобы синхронизироваться с логикой в DashboardPage (порог ~1536px)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleResize = () => {
      setDisableChatControls(window.innerWidth < 1536);
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const createDemoEvents = (): CalendarEvent[] => {
    const todayDate = today(getLocalTimeZone());
    const weekStartDate = startOfWeek(todayDate, locale);

    const demo = demoTextByLanguage[language] ?? demoTextByLanguage.en;
    const day0 = weekStartDate;
    const day1 = weekStartDate.add({ days: 1 });
    const day2 = weekStartDate.add({ days: 2 });
    const day3 = weekStartDate.add({ days: 3 });
    const day4 = weekStartDate.add({ days: 4 });
    const day5 = weekStartDate.add({ days: 5 });
    const day6 = weekStartDate.add({ days: 6 });

    return [
      // Spread tasks across the whole week (keep <=4/day so the scrollbar doesn't appear in background)
      { id: 'demo-1', title: demo.tasks[5], date: day0, type: 'to-do', status: 'todo' }, // plan the week
      { id: 'demo-2', title: demo.tasks[0], date: day0, time: '10:00', type: 'to-do', status: 'in-progress' },

      { id: 'demo-3', title: demo.tasks[2], date: day1, time: '11:00', type: 'to-do', status: 'todo' },
      { id: 'demo-4', title: demo.tasks[11], date: day1, type: 'to-do', status: 'completed' },

      { id: 'demo-5', title: demo.tasks[1], date: day2, time: '19:00', type: 'to-do', status: 'in-progress' },
      { id: 'demo-6', title: demo.tasks[7], date: day2, type: 'to-do', status: 'todo' },

      { id: 'demo-7', title: demo.tasks[9], date: day3, time: '18:30', type: 'to-do', status: 'todo' },
      { id: 'demo-8', title: demo.tasks[4], date: day3, type: 'to-do', status: 'in-progress' },

      { id: 'demo-9', title: demo.tasks[8], date: day4, type: 'to-do', status: 'todo' },
      { id: 'demo-10', title: demo.tasks[6], date: day4, type: 'to-do', status: 'todo' },

      { id: 'demo-11', title: demo.tasks[3], date: day5, time: '16:00', type: 'to-do', status: 'todo' },
      { id: 'demo-12', title: demo.tasks[10], date: day5, type: 'to-do', status: 'completed' },

      { id: 'demo-13', title: demo.tasks[9], date: day6, type: 'to-do', status: 'todo' },
      { id: 'demo-14', title: demo.tasks[2], date: day6, type: 'to-do', status: 'todo' },

      // Unscheduled: include a visible hint + a couple more demo items
      { id: 'demo-hint', title: demo.hint, date: null, type: 'to-do', status: 'todo' },
      { id: 'demo-u1', title: demo.tasks[6], date: null, type: 'to-do', status: 'todo' },
      { id: 'demo-u2', title: demo.tasks[7], date: null, type: 'to-do', status: 'todo' },
    ];
  };

  // Events:
  // - background: demo always
  // - guest: demo
  // - authed user: realtime tasks from Firestore
  const [events, setEvents] = useState<CalendarEvent[]>(() => (isBackground || !user ? createDemoEvents() : []));

  // Realtime sync tasks for authenticated users
  useEffect(() => {
    if (isBackground) return;
    if (!user?.uid) {
      setEvents(createDemoEvents());
      return;
    }

    // Clear demo immediately when user is present (avoids "demo stays after login")
    setEvents([]);

    // Try to load from cache first for instant display (offline support)
    const cachedTasks = loadTasksFromCache(user.uid);
    if (cachedTasks && cachedTasks.length > 0) {
      const mapped: CalendarEvent[] = cachedTasks.map((t) => ({
        id: t.id,
        title: t.title,
        date: t.date,
        time: t.time,
        type: 'to-do',
        status: t.status,
        order: t.order,
      }));
      setEvents(mapped);
    }

    const unsub = listenUserTasks(
      user.uid,
      (tasks: UserTask[]) => {
      const mapped: CalendarEvent[] = tasks.map((t) => ({
        id: t.id,
        title: t.title,
        date: t.date,
        time: t.time,
        type: 'to-do',
        status: t.status,
        order: t.order,
      }));
      // Мержим с локальными изменениями вместо полной замены
      // Это предотвращает потерю задач, которые были созданы локально, но еще не синхронизированы
      setEvents((prevEvents) => {
        // Создаем Map для быстрого поиска задач из Firestore
        const firestoreTasksMap = new Map(mapped.map(t => [t.id, t]));
        // Находим локальные задачи, которых еще нет в Firestore (оптимистичные обновления)
        const localOnlyTasks = prevEvents.filter(e => !firestoreTasksMap.has(e.id));
        // Объединяем: сначала задачи из Firestore, потом локальные (которые еще не синхронизировались)
        return [...mapped, ...localOnlyTasks];
      });
      // If tasks were hidden, show them after sync to avoid "nothing happened" feeling
      setIsTasksHidden(false);
      },
      (err) => {
        const code = (err as any)?.code;
        if (code === 'permission-denied' && !syncWarnedRef.current) {
          syncWarnedRef.current = true;
          toast.error('Нет доступа к Firestore для задач. Опубликуй правила Firestore (users/{uid}/tasks).');
        } else if ((code === 'unavailable' || code === 'deadline-exceeded') && cachedTasks && cachedTasks.length > 0) {
          // Silent offline mode - using cached data
          console.log('[calendar] Using cached tasks - offline mode');
        }
      },
    );

    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid, isBackground]);

  // Keep demo content updated when language/locale changes (auth pages background is non-interactive)
  useEffect(() => {
    // Update demo only in non-authed context (guest or background)
    if (isBackground || !user) {
      setEvents(createDemoEvents());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isBackground, language, locale, user]);

  // Обновляем индикаторы скролла при изменении задач
  useEffect(() => {
    // Проверяем все скроллируемые контейнеры после обновления задач
    const checkAllScrollable = () => {
      scrollContainerRefs.current.forEach((element, key) => {
        checkScrollable(key, element);
      });
    };

    // Небольшая задержка для того, чтобы DOM успел обновиться
    const timeoutId = setTimeout(checkAllScrollable, 100);
    return () => clearTimeout(timeoutId);
  }, [events]);

  // Состояние для inline редактирования задачи
  const [editingCell, setEditingCell] = useState<{ date: CalendarDate | null; index: number } | null>(null);
  const [editingText, setEditingText] = useState('');
  
  // Состояние для создания задачи в мобильной версии
  const [mobileEditingDate, setMobileEditingDate] = useState<CalendarDate | null>(null);
  const [mobileEditingRowIndex, setMobileEditingRowIndex] = useState<number | null>(null);
  const [mobileEditingText, setMobileEditingText] = useState('');
  const mobileInputRef = useRef<HTMLInputElement>(null);

  // Состояние для модального окна добавления задачи
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalTaskDate, setModalTaskDate] = useState<CalendarDate | null>(null);
  const [modalTaskTitle, setModalTaskTitle] = useState('');
  const [modalTaskTime, setModalTaskTime] = useState('');
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);
  const [eventToDelete, setEventToDelete] = useState<string | null>(null);
  const [dontShowAgain, setDontShowAgain] = useState(false);

  // Состояние для редактирования времени задачи
  const [editingTime, setEditingTime] = useState<{ eventId: string; time: string } | null>(null);
  const timeInputRef = useRef<HTMLInputElement>(null);
  const mobileNativeTimeInputRef = useRef<HTMLInputElement>(null);
  const [mobileNativeTime, setMobileNativeTime] = useState<{ eventId: string; value: string } | null>(null);

  // Состояние для редактирования текста задачи
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editingTaskTitle, setEditingTaskTitle] = useState('');
  const taskTitleInputRef = useRef<HTMLInputElement>(null);
  const lastMobileTapRef = useRef<{ eventId: string | null; ts: number }>({ eventId: null, ts: 0 });
  
  // Ref для мобильного поля ввода
  useEffect(() => {
    if (mobileEditingDate && mobileEditingRowIndex !== null && mobileInputRef.current) {
      mobileInputRef.current.focus();
    }
  }, [mobileEditingDate, mobileEditingRowIndex]);

  // Состояние для drag and drop
  const [draggedEventId, setDraggedEventId] = useState<string | null>(null);
  const [dragOverDate, setDragOverDate] = useState<CalendarDate | null>(null);
  const [dragInsertIndex, setDragInsertIndex] = useState<number | null>(null);
  const [dragInsertDate, setDragInsertDate] = useState<CalendarDate | null>(null);

  // Состояние для скрытия задач - синхронизируем с контекстом
  const [isTasksHidden, setIsTasksHidden] = useState(false);

  // Состояние для отслеживания скролла в блоках дней
  const [scrollableBlocks, setScrollableBlocks] = useState<Map<string, boolean>>(new Map());
  
  // Состояние для процента прокрутки каждого контейнера
  const [scrollProgress, setScrollProgress] = useState<Map<string, number>>(new Map());

  // Refs для скроллируемых контейнеров
  const scrollContainerRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  // Mobile drag&drop (touch friendly). We keep desktop HTML5 DnD as-is.
  const mobileDndSensors = useSensors(
    useSensor(TouchSensor, {
      activationConstraint: { delay: 180, tolerance: 6 },
    }),
    useSensor(PointerSensor, {
      activationConstraint: { distance: 8 },
    }),
  );

  // Синхронизируем локальное состояние с контекстом
  useEffect(() => {
    setIsTasksHidden(contextIsTasksHidden);
  }, [contextIsTasksHidden]);
  
  // Функция для проверки скролла контейнера
  const checkScrollable = (key: string, element: HTMLDivElement | null) => {
    if (!element) return;
    const isScrollable = element.scrollHeight > element.clientHeight;
    
    // Вычисляем начальный прогресс
    if (isScrollable) {
      const scrollTop = element.scrollTop;
      const scrollHeight = element.scrollHeight;
      const clientHeight = element.clientHeight;
      const maxScroll = scrollHeight - clientHeight;
      const progress = maxScroll > 0 ? (scrollTop / maxScroll) * 100 : 0;
      
      setScrollProgress(prev => {
        const newMap = new Map(prev);
        newMap.set(key, progress);
        return newMap;
      });
    }
    
    setScrollableBlocks(prev => {
      const prevScrollable = prev.get(key) === true;
      if (prevScrollable === isScrollable) return prev;
      const newMap = new Map(prev);
      if (isScrollable) {
        newMap.set(key, true);
      } else {
        newMap.delete(key);
      }
      return newMap;
    });
  };
  
  // Обработчик скролла
  const handleScroll = (key: string) => (e: React.UIEvent<HTMLDivElement>) => {
    const element = e.currentTarget;
    const isScrollable = element.scrollHeight > element.clientHeight;
    
    // Вычисляем процент прокрутки
    const scrollTop = element.scrollTop;
    const scrollHeight = element.scrollHeight;
    const clientHeight = element.clientHeight;
    const maxScroll = scrollHeight - clientHeight;
    const progress = maxScroll > 0 ? (scrollTop / maxScroll) * 100 : 0;
    
    setScrollableBlocks(prev => {
      const prevScrollable = prev.get(key) === true;
      if (prevScrollable === isScrollable) return prev;
      const newMap = new Map(prev);
      if (isScrollable) {
        newMap.set(key, true);
      } else {
        newMap.delete(key);
      }
      return newMap;
    });
    
    setScrollProgress(prev => {
      const newMap = new Map(prev);
      if (isScrollable) {
        newMap.set(key, progress);
      } else {
        newMap.delete(key);
      }
      return newMap;
    });
  };
  
  

  const monthLabel = useMemo(() => {
    const jsDate = displayedWeekStart.toDate(getLocalTimeZone());
    let label = new Intl.DateTimeFormat(locale, {
      month: 'long',
      year: 'numeric',
    }).format(jsDate);
    
    // Капитализируем первую букву месяца для русской локали
    if (language === 'ru') {
      label = label.charAt(0).toUpperCase() + label.slice(1);
    }
    
    return label;
  }, [displayedWeekStart, locale, language]);


  const navigatePage = (direction: 'prev' | 'next') => {
    setDisplayedWeekStart((prev) => prev.add({ days: direction === 'next' ? 7 : -7 }));
  };

  const getEventsForDate = (date: CalendarDate) => {
    return events
      .filter((event) => event.date && isSameDay(event.date, date))
      .sort((a, b) => (a.order || 0) - (b.order || 0));
  };

  // Задачи без даты ("Без даты" / Unscheduled).
  // Раньше здесь попадали все задачи, дата которых не входит в текущую неделю,
  // из‑за этого в колонке "Без даты" показывались задачи будущих дней.
  // Теперь оставляем только те задачи, у которых date === null.
  const pendingEvents = events
    .filter((event) => event.date === null)
    .sort((a, b) => (a.order || 0) - (b.order || 0));


  const isToday = (date: CalendarDate) => {
    const todayDate = today(getLocalTimeZone());
    return isSameDay(date, todayDate);
  };


  const handleEmptyCellClick = (date: CalendarDate | null, index: number) => {
    if (isBackground) return;
    if (!requireAuth('register')) return;
    
    // Сохраняем текущую задачу, если есть незавершенное редактирование
    // Сохраняем текущие значения перед изменением состояния
    const currentEditingCell = editingCell;
    const currentEditingText = editingText;
    
    // Сначала устанавливаем новую ячейку
    setEditingCell({ date, index });
    setEditingText('');
    
    // Затем сохраняем предыдущую задачу, если она была
    // clearEditing = false, так как мы уже установили новую ячейку
    if (currentEditingCell && currentEditingText.trim()) {
      saveTaskWithParams(currentEditingCell, currentEditingText, false);
    }
  };

  // Вспомогательная функция для сохранения задачи с заданными параметрами
  const saveTaskWithParams = (cell: { date: CalendarDate | null; index: number }, text: string, clearEditing: boolean = true) => {
    if (!text.trim() || !cell) return;
    if (!requireAuth('register')) return;

    // Calculate order for the new task
    const existingTasks = cell.date ? getEventsForDate(cell.date) : events.filter(e => e.date === null);
    const maxOrder = existingTasks.reduce((max, task) => Math.max(max, task.order || 0), 0);

    const newEvent: CalendarEvent = {
      id: genTaskId(),
      title: text.trim(),
      date: cell.date,
      type: 'to-do',
      status: 'todo',
      order: maxOrder + 1,
    };

    setEvents((prev) => [...prev, newEvent]);

    if (clearEditing) {
      setEditingCell(null);
      setEditingText('');
    }

    if (user?.uid) {
      upsertTask(user.uid, {
        id: newEvent.id,
        title: newEvent.title,
        date: newEvent.date,
        time: undefined,
        status: newEvent.status,
        order: newEvent.order,
      }).catch(console.error);
    }
  };

  const handleSaveTask = () => {
    if (!editingText.trim() || !editingCell) return;
    saveTaskWithParams(editingCell, editingText);
  };

  const handleOpenModal = useCallback(() => {
    if (!requireAuth('register')) return;
    const todayDate = today(getLocalTimeZone());
    setModalTaskDate(todayDate);
    setModalTaskTitle('');
    setModalTaskTime('');
    setIsModalOpen(true);
  }, [requireAuth]);
  
  // Регистрируем функции в контексте для использования в sidebar
  useEffect(() => {
    setOnAddTask(() => handleOpenModal);
    setOnToggleTasks(() => handleToggleTasks);

    return () => {
      setOnAddTask(null);
      setOnToggleTasks(null);
    };
  }, [setOnAddTask, setOnToggleTasks, handleOpenModal]);

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setModalTaskTitle('');
    setModalTaskTime('');
    setModalTaskDate(null);
  };

  // Функция для добавления задачи (используется внутри компонента + вызывается из чата)
  const addTaskInternal = useCallback((title: string, date: CalendarDate | null, time?: string) => {
    console.log('[CalendarView] addTaskInternal called with:', { title, date, time });
    if (!title.trim()) {
      console.log('[CalendarView] addTaskInternal: title is empty, returning');
      return;
    }
    if (!requireAuth('register')) {
      console.log('[CalendarView] addTaskInternal: auth check failed, returning');
      return;
    }

    // Calculate order for the new task
    const existingTasks = date ? getEventsForDate(date) : events.filter(e => e.date === null);
    const maxOrder = existingTasks.reduce((max, task) => Math.max(max, task.order || 0), 0);

    const newEvent: CalendarEvent = {
      id: genTaskId(),
      title: title.trim(),
      date: date,
      time: time?.trim() || undefined,
      type: 'to-do',
      status: 'todo',
      order: maxOrder + 1,
    };

    console.log('[CalendarView] addTaskInternal: Adding event to state:', newEvent);
    setEvents((prev) => {
      const updated = [...prev, newEvent];
      console.log('[CalendarView] addTaskInternal: Events updated, new count:', updated.length);
      return updated;
    });
    // Чтобы пользователь ВИЗУАЛЬНО увидел добавление — переводим календарь на нужную неделю/день
    if (date) {
      setDisplayedWeekStart(startOfWeek(date, locale));
      console.log('[CalendarView] addTaskInternal: Updated displayed week start to:', date);
    }
    // Если пользователь ранее скрыл задачи — показываем, иначе кажется, что "ничего не добавилось"
    setIsTasksHidden(false);

    if (user?.uid) {
      console.log('[CalendarView] addTaskInternal: Saving task to Firebase for user:', user.uid);
      upsertTask(user.uid, {
        id: newEvent.id,
        title: newEvent.title,
        date: newEvent.date,
        time: newEvent.time,
        status: newEvent.status,
        order: newEvent.order,
      }).then(() => {
        console.log('[CalendarView] addTaskInternal: Task saved to Firebase successfully');
      }).catch((error) => {
        console.error('[CalendarView] addTaskInternal: Error saving task to Firebase:', error);
      });
    } else {
      console.log('[CalendarView] addTaskInternal: No user UID, skipping Firebase save');
    }
  }, [locale, requireAuth, user?.uid, genTaskId, events, getEventsForDate]);

  // Регистрируем функцию добавления задач для внешнего использования (чат/родитель)
  useEffect(() => {
    if (!onRegisterAddTask) return;
    onRegisterAddTask(addTaskInternal);
    return () => onRegisterAddTask(null);
  }, [onRegisterAddTask, addTaskInternal]);

  const handleToggleTasks = useCallback(() => {
    setIsTasksHidden((prev) => {
      const newValue = !prev;
      return newValue;
    });
  }, []);

  // Функция для обновления задачи по названию (для чата)
  const updateTaskByTitle = useCallback(async (
    taskTitle: string,
    updates: { status?: TaskStatus; time?: string; date?: CalendarDate }
  ): Promise<boolean> => {
    if (!user?.uid) return false;
    
    // Ищем задачу по названию (нечувствительно к регистру, частичное совпадение)
    const lowerTitle = taskTitle.toLowerCase().trim();
    const foundTask = events.find(
      (event) => event.title.toLowerCase().includes(lowerTitle) || lowerTitle.includes(event.title.toLowerCase())
    );
    
    if (!foundTask) {
      return false;
    }
    
    // Если нужно переключить статус на "другой", определяем следующий статус
    // Проверяем, был ли передан статус 'todo' как маркер для переключения
    // (это происходит когда пользователь говорит "на другой" или "на следующий")
    // Определяем следующий статус в цикле: todo -> in-progress -> completed -> todo
    if (updates.status === 'todo' && foundTask.status) {
      if (foundTask.status === 'todo') {
        updates.status = 'in-progress';
      } else if (foundTask.status === 'in-progress') {
        updates.status = 'completed';
      } else if (foundTask.status === 'completed') {
        updates.status = 'todo';
      }
    }
    
    // Обновляем задачу
    setEvents((prev) =>
      prev.map((event) =>
        event.id === foundTask.id
          ? { ...event, ...updates }
          : event
      )
    );
    
    // Сохраняем в Firestore
    try {
      await patchTask(user.uid, foundTask.id, updates);
      return true;
    } catch (error) {
      console.error('Failed to update task:', error);
      return false;
    }
  }, [user?.uid, events]);

  // Регистрируем функцию обновления задачи для чата
  useEffect(() => {
    if (!onRegisterUpdateTask) return;
    onRegisterUpdateTask(updateTaskByTitle);
    return () => onRegisterUpdateTask(null);
  }, [onRegisterUpdateTask, updateTaskByTitle]);

  const handleAddTaskFromModal = () => {
    if (!modalTaskTitle.trim() || !modalTaskDate) return;

    addTaskInternal(modalTaskTitle.trim(), modalTaskDate, modalTaskTime.trim());
    handleCloseModal();
  };

  const handleCancelEdit = () => {
    setEditingCell(null);
    setEditingText('');
  };

  const handleTimeClick = (eventId: string, currentTime: string | undefined, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingTime({ eventId, time: currentTime || '' });
  };

  const openMobileTimePicker = (eventId: string, currentTime?: string) => {
    // Prefer native mobile picker (iOS/Android) for a professional UX.
    // We'll open a hidden input[type=time] and let the OS render the wheel UI.
    const value = (currentTime || '').trim();
    setMobileNativeTime({ eventId, value });
    // Ensure the element exists before opening
    requestAnimationFrame(() => {
      const el = mobileNativeTimeInputRef.current;
      if (!el) return;
      try {
        // Chromium supports showPicker(); iOS Safari will open on focus.
        if ('showPicker' in el && typeof (el as any).showPicker === 'function') {
          (el as any).showPicker();
        }
      } catch {
        // ignore
      }
      el.focus();
    });
  };

  const handleTimeChange = (eventId: string, newTime: string) => {
    if (!requireAuth('register')) return;
    setEvents((prev) =>
      prev.map((event) =>
        event.id === eventId ? { ...event, time: newTime || undefined } : event
      )
    );
    setEditingTime(null);

    if (user?.uid) {
      patchTask(user.uid, eventId, { time: newTime || undefined }).catch(console.error);
    }
  };

  const handleTimeCancel = () => {
    setEditingTime(null);
  };

  // Обработчик двойного клика для редактирования текста задачи
  const handleTaskDoubleClick = (eventId: string, currentTitle: string, e: React.MouseEvent) => {
    // Не открываем редактирование, если клик был на кнопке или интерактивном элементе
    const target = e.target as HTMLElement;
    if (target.closest('button') || target.closest('input') || target.closest('svg')) {
      return;
    }
    e.stopPropagation();
    if (!requireAuth('register')) return;
    // Если уже редактируется другая задача, сначала завершаем её редактирование
    if (editingTaskId && editingTaskId !== eventId) {
      handleTaskTitleChange(editingTaskId, editingTaskTitle);
    }
    setEditingTaskId(eventId);
    setEditingTaskTitle(currentTitle);
    // Фокусируемся на input после небольшой задержки, чтобы состояние обновилось
    setTimeout(() => {
      taskTitleInputRef.current?.focus();
      taskTitleInputRef.current?.select();
    }, 0);
  };

  // На мобильных "dblclick" работает нестабильно, поэтому поддерживаем double-tap.
  const handleMobileTaskTap = (eventId: string, currentTitle: string, e: React.MouseEvent) => {
    // Только для мобильного списка (md:hidden)
    if (typeof window !== 'undefined' && window.innerWidth >= 768) return;
    // Не вмешиваемся, если тапнули по кнопкам/инпутам внутри карточки
    const targetEl = e.target as HTMLElement | null;
    if (targetEl?.closest?.('button, input, textarea, select, a')) return;

    const now = Date.now();
    const last = lastMobileTapRef.current;
    const isDoubleTap = last.eventId === eventId && now - last.ts < 350;

    lastMobileTapRef.current = isDoubleTap ? { eventId: null, ts: 0 } : { eventId, ts: now };

    if (isDoubleTap) {
      handleTaskDoubleClick(eventId, currentTitle, e);
    }
  };

  // Сохранение изменённого текста задачи
  const handleTaskTitleChange = (eventId: string, newTitle: string) => {
    if (!requireAuth('register')) return;
    
    const trimmedTitle = newTitle.trim();
    if (!trimmedTitle) {
      // Если текст пустой, отменяем редактирование
      setEditingTaskId(null);
      setEditingTaskTitle('');
      return;
    }

    // Обновляем задачу в состоянии
    setEvents((prev) =>
      prev.map((event) =>
        event.id === eventId ? { ...event, title: trimmedTitle } : event
      )
    );
    
    setEditingTaskId(null);
    setEditingTaskTitle('');

    // Сохраняем в Firestore
    if (user?.uid) {
      patchTask(user.uid, eventId, { title: trimmedTitle }).catch(console.error);
    }
  };

  // Отмена редактирования текста задачи
  const handleTaskTitleCancel = () => {
    setEditingTaskId(null);
    setEditingTaskTitle('');
  };

  const handleDayClick = useCallback((date: CalendarDate) => {
    // Click on a day "background" should not crash and should gracefully exit edit modes.
    // Important: do NOT auto-create tasks here; empty rows handle task creation.
    // Cancel inline creation (empty cell input)
    if (editingCell) {
      setEditingCell(null);
      setEditingText('');
    }
    // Cancel title editing
    if (editingTaskId) {
      setEditingTaskId(null);
      setEditingTaskTitle('');
    }
    // Cancel time editing
    if (editingTime) {
      setEditingTime(null);
    }
    // Clear any drag indicators (desktop DnD)
    setDragOverDate(null);
    setDragInsertIndex(null);
    setDragInsertDate(null);

    // Keep the current week in sync (safe no-op when date is already in the current week)
    setDisplayedWeekStart(startOfWeek(date, locale));
  }, [editingCell, editingTaskId, editingTime, locale]);

  const handleMobileSortEnd = useCallback(
    (dndEvent: DragEndEvent) => {
      const { active, over } = dndEvent;
      if (!over) return;
      if (active.id === over.id) return;

      // Находим исходную задачу
      const draggedTask = events.find((e) => e.id === active.id);
      if (!draggedTask || !draggedTask.date) return;

      const sourceDate = draggedTask.date;
      
      // Определяем целевой день
      let targetDate: CalendarDate | null = null;
      
      // Если over.id начинается с "droppable-day-", это droppable зона дня
      if (typeof over.id === 'string' && over.id.startsWith('droppable-day-')) {
        const dateStr = over.id.replace('droppable-day-', '');
        targetDate = parseDate(dateStr);
      } else {
        // Иначе это другая задача - берем её дату
        const targetTask = events.find((e) => e.id === over.id);
        if (targetTask?.date) {
          targetDate = targetTask.date;
        }
      }

      if (!targetDate) return;

      const sourceTasks = getEventsForDate(sourceDate);
      const targetTasks = getEventsForDate(targetDate);
      
      const sourceIndex = sourceTasks.findIndex((t) => t.id === active.id);
      if (sourceIndex < 0) return;

      // Если перетаскиваем в другой день
      if (!isSameDay(sourceDate, targetDate)) {
        // Удаляем задачу из исходного дня
        const updatedSourceTasks = sourceTasks.filter((t) => t.id !== active.id);
        // Обновляем порядок задач в исходном дне
        const reorderedSource = updatedSourceTasks.map((task, index) => ({
          ...task,
          order: index,
        }));

        // Добавляем задачу в целевой день
        const updatedTargetTasks = [...targetTasks, { ...draggedTask, date: targetDate, order: targetTasks.length }];
        const reorderedTarget = updatedTargetTasks.map((task, index) => ({
          ...task,
          order: index,
        }));

        setEvents((prev) => {
          const otherTasks = prev.filter(
            (event) => !(event.date && (isSameDay(event.date, sourceDate) || isSameDay(event.date, targetDate)))
          );
          return [...otherTasks, ...reorderedSource, ...reorderedTarget];
        });

        if (user?.uid) {
          // Обновляем исходный день
          Promise.all(reorderedSource.map((task) => patchTask(user.uid!, task.id, { order: task.order }))).catch(console.error);
          // Обновляем целевую задачу (меняем дату)
          patchTask(user.uid!, draggedTask.id, { date: targetDate, order: reorderedTarget.length - 1 }).catch(console.error);
          // Обновляем порядок в целевом дне
          Promise.all(reorderedTarget.map((task) => patchTask(user.uid!, task.id, { order: task.order }))).catch(console.error);
        }
      } else {
        // Перетаскиваем внутри того же дня
        const targetIndex = targetTasks.findIndex((t) => t.id === over.id);
        if (targetIndex < 0) return;

        const reordered = arrayMove(targetTasks, sourceIndex, targetIndex).map((task, index) => ({
          ...task,
          order: index,
        }));

        setEvents((prev) => {
          const otherTasks = prev.filter((event) => !(event.date && isSameDay(event.date, sourceDate)));
          return [...otherTasks, ...reordered];
        });

        if (user?.uid) {
          Promise.all(reordered.map((task) => patchTask(user.uid!, task.id, { order: task.order }))).catch(console.error);
        }
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [user?.uid, events],
  );

  // Компонент для droppable зоны дня
  const DroppableDay: React.FC<{ date: CalendarDate; children: React.ReactNode }> = ({ date, children }) => {
    const { setNodeRef } = useDroppable({
      id: `droppable-day-${date.toString()}`,
    });

    return <div ref={setNodeRef}>{children}</div>;
  };

  const MobileSortableTaskRow: React.FC<{ event: CalendarEvent }> = ({ event }) => {
    const isSortingDisabled =
      editingTaskId === event.id ||
      editingTime?.eventId === event.id ||
      mobileNativeTime?.eventId === event.id;
    const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
      id: event.id,
      disabled: isSortingDisabled,
    });

    const style: React.CSSProperties = {
      transform: CSS.Transform.toString(transform),
      transition,
      opacity: isDragging ? 0.6 : 1,
    };

    return (
      <div
        ref={setNodeRef}
        style={style}
        onClick={(e) => handleMobileTaskTap(event.id, event.title, e)}
        className={`h-12 flex items-center bg-white dark:bg-gray-800 border-b border-gray-400 dark:border-neutral-500 ${
          draggedEventId === event.id ? 'opacity-50' : ''
        }`}
      >
        {/* Drag handle (mobile) */}
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          className="px-1.5 text-gray-400 dark:text-gray-500 cursor-grab active:cursor-grabbing touch-none"
          aria-label="Reorder task"
          draggable={false}
        >
          <GripVertical className="w-4 h-4" />
        </button>

        <div className="flex-1 px-2 min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            {editingTaskId === event.id ? (
              <input
                ref={taskTitleInputRef}
                type="text"
                value={editingTaskTitle}
                onChange={(e) => {
                  e.stopPropagation();
                  setEditingTaskTitle(e.target.value);
                }}
                onBlur={(e) => {
                  e.stopPropagation();
                  handleTaskTitleChange(event.id, editingTaskTitle);
                }}
                onKeyDown={(e) => {
                  e.stopPropagation();
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleTaskTitleChange(event.id, editingTaskTitle);
                  } else if (e.key === 'Escape') {
                    e.preventDefault();
                    handleTaskTitleCancel();
                  }
                }}
                onClick={(e) => e.stopPropagation()}
                className="flex-1 min-w-0 px-2 py-1 text-sm border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                style={{ fontSize: '16px' }}
                autoFocus
              />
            ) : (
              <span className="flex-1 min-w-0 text-sm text-black dark:text-white truncate">
                {event.title}
              </span>
            )}

            {event.time ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (typeof window !== 'undefined' && window.innerWidth < 768) {
                    openMobileTimePicker(event.id, event.time);
                  } else {
                    handleTimeClick(event.id, event.time, e);
                  }
                }}
                className="text-xs text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300 flex-shrink-0 whitespace-nowrap"
                draggable={false}
              >
                {event.time}
              </button>
            ) : (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (typeof window !== 'undefined' && window.innerWidth < 768) {
                    openMobileTimePicker(event.id, undefined);
                  } else {
                    handleTimeClick(event.id, undefined, e);
                  }
                }}
                className="text-xs text-gray-400 dark:text-gray-500"
                draggable={false}
              >
                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"></path>
                </svg>
              </button>
            )}

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleToggleTaskStatus(event.id, event.status);
              }}
              className={`text-xs px-2 py-1 border rounded flex-shrink-0 whitespace-nowrap ${getStatusButtonClasses(event.status)}`}
              draggable={false}
            >
              {getStatusButtonTextShort(event.status)}
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleDeleteEvent(event.id);
              }}
              className="text-gray-400 dark:text-gray-500 hover:text-red-600 dark:hover:text-red-400 text-sm flex-shrink-0"
              draggable={false}
            >
              ×
            </button>
          </div>
        </div>
      </div>
    );
  };

  // Drag and Drop handlers
  const handleDragStart = (eventId: string, e: React.DragEvent) => {
    // Перетаскивание задач доступно всем; изменения в Firestore сохраняем только если есть user.uid
    setDraggedEventId(eventId);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', eventId);
    // Делаем элемент полупрозрачным во время перетаскивания
    if (e.currentTarget instanceof HTMLElement) {
      e.currentTarget.style.opacity = '0.5';
    }
  };

  const handleDragEnd = (e: React.DragEvent) => {
    setDraggedEventId(null);
    setDragOverDate(null);
    setDragInsertIndex(null);
    setDragInsertDate(null);
    // Восстанавливаем прозрачность
    if (e.currentTarget instanceof HTMLElement) {
      e.currentTarget.style.opacity = '1';
    }
  };

  const handleDragOver = (date: CalendarDate | null, e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'move';
    setDragOverDate(date);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    // Проверяем, что мы действительно покинули область
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX;
    const y = e.clientY;

    if (x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) {
      setDragOverDate(null);
      setDragInsertIndex(null);
      setDragInsertDate(null);
    }
  };

  const handleDragOverTask = (eventId: string, date: CalendarDate | null, e: React.DragEvent) => {
    e.preventDefault();
    // НЕ останавливаем распространение события, чтобы контейнер мог обработать onDragOver
    // e.stopPropagation(); // УДАЛЕНО - это блокировало drop на контейнере

    if (!draggedEventId || draggedEventId === eventId) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const y = e.clientY;
    const middleY = rect.top + rect.height / 2;

    // Определяем, в какую часть задачи перетаскиваем (верхнюю или нижнюю половину)
    const insertBefore = y < middleY;

    // Получаем задачи для этого дня
    const dayTasks = date ? getEventsForDate(date) : pendingEvents.filter(e => e.date === null);
    const currentTaskIndex = dayTasks.findIndex(task => task.id === eventId);

    if (currentTaskIndex === -1) return;

    let insertIndex = currentTaskIndex;
    if (!insertBefore) {
      insertIndex = currentTaskIndex + 1;
    }

    setDragInsertIndex(insertIndex);
    setDragInsertDate(date);
    
    // Также обновляем dragOverDate для контейнера
    setDragOverDate(date);
  };

  const handleDrop = (targetDate: CalendarDate | null, e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (!draggedEventId) return;

    const draggedEvent = events.find(event => event.id === draggedEventId);
    if (!draggedEvent) return;

    // Проверяем, перетаскиваем ли мы в пределах одного дня
    const isSameDayDrop = draggedEvent.date === targetDate ||
      (draggedEvent.date && targetDate && isSameDay(draggedEvent.date, targetDate));

    if (isSameDayDrop && dragInsertIndex !== null) {
      // Переупорядочивание внутри одного дня
      const dayTasks = targetDate ? getEventsForDate(targetDate) : pendingEvents.filter(e => e.date === null);

      // Удаляем перетаскиваемую задачу из текущего положения
      const filteredTasks = dayTasks.filter(task => task.id !== draggedEventId);

      // Вставляем задачу на новую позицию
      filteredTasks.splice(dragInsertIndex, 0, draggedEvent);

      // Пересчитываем порядок для всех задач в этом дне
      const updatedTasks = filteredTasks.map((task, index) => ({
        ...task,
        order: index
      }));

      // Обновляем состояние
      setEvents((prev) => {
        const otherTasks = prev.filter(event =>
          !(event.date === targetDate ||
            (event.date && targetDate && isSameDay(event.date, targetDate)) ||
            (event.date === null && targetDate === null))
        );
        return [...otherTasks, ...updatedTasks];
      });

      // Сохраняем изменения в Firestore
      if (user?.uid) {
        const updatePromises = updatedTasks.map(task =>
          patchTask(user.uid!, task.id, { order: task.order })
        );
        Promise.all(updatePromises).catch(console.error);
      }
    } else {
      // Перетаскивание между разными днями
      setEvents((prev) =>
        prev.map((event) =>
          event.id === draggedEventId
            ? { ...event, date: targetDate }
            : event
        )
      );

      if (user?.uid) {
        patchTask(user.uid, draggedEventId, { date: targetDate }).catch(console.error);
      }
    }

    setDraggedEventId(null);
    setDragOverDate(null);
    setDragInsertIndex(null);
    setDragInsertDate(null);
  };

  const handleToggleTaskStatus = (eventId: string, currentStatus?: TaskStatus) => {
    if (!requireAuth('register')) return;
    
    let nextStatus: TaskStatus;
    
    if (!currentStatus || currentStatus === 'todo') {
      nextStatus = 'in-progress';
    } else if (currentStatus === 'in-progress') {
      nextStatus = 'completed';
    } else {
      nextStatus = 'todo';
    }

    setEvents((prev) =>
      prev.map((event) =>
        event.id === eventId ? { ...event, status: nextStatus } : event
      )
    );

    if (user?.uid) {
      patchTask(user.uid, eventId, { status: nextStatus }).catch(console.error);
    }
  };

  const handleDeleteEvent = (eventId: string) => {
    if (!requireAuth('register')) return;
    
    // Проверяем настройку в localStorage
    const skipDeleteConfirm = localStorage.getItem('skipDeleteConfirm') === 'true';
    
    if (skipDeleteConfirm) {
      // Если настройка включена, удаляем сразу
      setEvents((prev) => prev.filter((event) => event.id !== eventId));
      if (user?.uid) removeTask(user.uid, eventId).catch(console.error);
    } else {
      // Иначе открываем модальное окно подтверждения
      setEventToDelete(eventId);
      setIsDeleteConfirmOpen(true);
    }
  };

  const handleConfirmDelete = () => {
    if (!eventToDelete) return;
    if (!requireAuth('register')) return;

    // Если чекбокс включен, сохраняем настройку
    if (dontShowAgain) {
      localStorage.setItem('skipDeleteConfirm', 'true');
    }

    // Удаляем событие
    setEvents((prev) => prev.filter((event) => event.id !== eventToDelete));
    if (user?.uid) removeTask(user.uid, eventToDelete).catch(console.error);
    
    // Закрываем модальное окно и сбрасываем состояние
    setIsDeleteConfirmOpen(false);
    setEventToDelete(null);
    setDontShowAgain(false);
  };

  const handleCancelDelete = () => {
    setIsDeleteConfirmOpen(false);
    setEventToDelete(null);
    setDontShowAgain(false);
  };

  const getStatusButtonClasses = (status?: TaskStatus) => {
    switch (status) {
      case 'in-progress':
        return 'border-yellow-300 dark:border-yellow-600 bg-yellow-100 dark:bg-yellow-900/30 text-yellow-700 dark:text-yellow-300 hover:bg-yellow-200 dark:hover:bg-yellow-800';
      case 'completed':
        return 'border-green-300 dark:border-green-600 bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300 hover:bg-green-200 dark:hover:bg-green-800';
      case 'todo':
      default:
        return 'border-gray-300 dark:border-neutral-600 bg-gray-100 dark:bg-neutral-900/30 text-gray-700 dark:text-neutral-300 hover:bg-gray-200 dark:hover:bg-gray-900';
    }
  };

  const getStatusButtonText = (status?: TaskStatus) => {
    switch (status) {
      case 'in-progress':
        return t('calendar.status.inProgress');
      case 'completed':
        return t('calendar.status.completed');
      case 'todo':
      default:
        return t('calendar.status.todo');
    }
  };

  const getStatusButtonTextShort = (status?: TaskStatus) => {
    switch (status) {
      case 'in-progress':
        return t('calendar.status.inProgressShort');
      case 'completed':
        return t('calendar.status.completedShort');
      case 'todo':
      default:
        return t('calendar.status.todoShort');
    }
  };

  return (
    <div className="flex flex-col h-full bg-white dark:bg-gray-800">
      {/* Header */}
      <div className="flex items-center justify-between py-4 border-b border-gray-200 dark:border-neutral-700 flex-shrink-0 bg-gray-50 dark:bg-gray-900">
          <div className={`flex items-center gap-3 pl-3 transition-all duration-300 ${!sidebarOpen ? 'lg:ml-0 ml-[40px]' : 'lg:ml-0 ml-0'}`}>
            <h2 className="text-2xl font-bold text-black dark:text-white select-none">{monthLabel}</h2>
          </div>
          {/* Right side buttons - actions and navigation */}
          <div className="flex items-center gap-2 pr-3">
            {/* Action buttons - только на десктопе */}
            {!isBackground && (
              <div className="hidden lg:flex items-center gap-2 select-none">
                <button
                  type="button"
                  onClick={handleOpenModal}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors select-none bg-gray-100 text-gray-700 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-100 dark:hover:bg-gray-700"
                >
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4"></path>
                  </svg>
                  <span>{t('calendar.addTask')}</span>
                </button>
                <button
                  type="button"
                  draggable={false}
                  onClick={handleToggleTasks}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors select-none bg-gray-100 text-gray-700 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-100 dark:hover:bg-gray-700"
                >
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    {isTasksHidden ? (
                      <>
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"></path>
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"></path>
                      </>
                    ) : (
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21"></path>
                    )}
                  </svg>
                  <span className="hidden sm:inline">{isTasksHidden ? t('calendar.showTasks') : t('calendar.hideTasks')}</span>
                </button>
                {onToggleChat && !disableChatControls && (
                  <button
                    type="button"
                    onClick={onToggleChat}
                    className="w-8 h-8 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-100 flex items-center justify-center hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
                    title={isChatVisible ? t('calendar.hideChat') : t('calendar.showChat')}
                  >
                    <Bot className="w-4 h-4" />
                  </button>
                )}
              </div>
            )}
            {/* Navigation buttons - круглые кнопки со стрелками (самые правые) */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                draggable={false}
                onClick={() => navigatePage('prev')}
                className="w-8 h-8 rounded-full bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300 flex items-center justify-center hover:bg-gray-300 dark:hover:bg-gray-600 transition-colors"
                title={t('calendar.previousWeek')}
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2.5">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5"></path>
                </svg>
              </button>
              <button
                type="button"
                draggable={false}
                onClick={() => navigatePage('next')}
                className="w-8 h-8 rounded-full bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300 flex items-center justify-center hover:bg-gray-300 dark:hover:bg-gray-600 transition-colors"
                title={t('calendar.nextWeek')}
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2.5">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5"></path>
                </svg>
              </button>
            </div>
          </div>
        </div>

        {/* Desktop Calendar Grid - скрыт на мобильных */}
        <div className="hidden md:flex flex-1 flex-col min-h-0">
          <div className="flex-1 flex flex-col min-h-0">
            {/* Calendar Days - 2 строки по 4 колонки */}
            {calendarRows.map((row, rowIndex) => (
              <div key={rowIndex} className="flex flex-1 min-h-0">
                {row.map((date) => {
              const dayEvents = getEventsForDate(date);
              const isTodayDate = isToday(date);
              const dayJsDate = date.toDate(getLocalTimeZone());
              let dayMonth = new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric' }).format(dayJsDate);
              let dayWeekday = new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(dayJsDate);
              
              // Капитализируем первую букву месяца для русской локали
              if (language === 'ru') {
                // Капитализируем первую букву месяца после числа (например, "13 дек." -> "13 Дек.")
                dayMonth = dayMonth.replace(/(\d+\s+)([а-яёА-ЯЁ])(.+)/, (_match, num, firstLetter, rest) => {
                  return num + firstLetter.toUpperCase() + rest;
                });
              }

              return (
                <div
                  key={date.toString()}
                  onClick={() => handleDayClick(date)}
                  onMouseDown={(e) => {
                    // Не предотвращаем default для draggable элементов, чтобы не блокировать drag
                    const target = e.target as HTMLElement;
                    if (target.closest('[draggable="true"]')) {
                      return; // Позволяем drag работать
                    }
                    e.preventDefault();
                  }}
                  className="flex-1 min-w-0 flex flex-col min-h-0 transition-all duration-200 overflow-hidden bg-white dark:bg-transparent active:bg-white dark:active:bg-transparent focus:outline-none"
                  tabIndex={-1}
                >
                  <div className="px-3 py-2 select-none" draggable={false} onMouseDown={(e) => e.preventDefault()} style={{ userSelect: 'none', WebkitUserSelect: 'none' }}>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className={`text-lg font-bold ${isTodayDate ? getAccentTextBaseClasses(accentColor) : 'text-black dark:text-white'} active:text-black dark:active:text-white`}>
                          {dayMonth}
                        </div>
                        <div className="text-sm font-medium text-gray-500 dark:text-gray-400 active:text-gray-500 dark:active:text-gray-400">
                          {dayWeekday}
                        </div>
                      </div>
                      {/* Круговой индикатор прогресса скролла - появляется только когда есть скролл */}
                      {scrollableBlocks.get(date.toString()) && (() => {
                        const progress = scrollProgress.get(date.toString()) || 0;
                        const circumference = 2 * Math.PI * 4; // радиус 4
                        const offset = circumference - (progress / 100) * circumference;
                        return (
                          <div className="flex items-center">
                            <svg className="w-3 h-3 transform -rotate-90" viewBox="0 0 12 12">
                              {/* Фон круга */}
                              <circle
                                cx="6"
                                cy="6"
                                r="4"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="1.5"
                                className="text-gray-200 dark:text-gray-700"
                              />
                              {/* Прогресс */}
                              <circle
                                cx="6"
                                cy="6"
                                r="4"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="1.5"
                                strokeDasharray={circumference}
                                strokeDashoffset={offset}
                                strokeLinecap="round"
                                className="text-gray-400 dark:text-gray-500 transition-all duration-150"
                              />
                            </svg>
                          </div>
                        );
                      })()}
                    </div>
                  </div>
                  <div className="px-3">
                    <div className={`border-b-2 ${isTodayDate ? getAccentBorderBaseClasses(accentColor) : 'border-gray-200 dark:border-neutral-600'}`}></div>
                  </div>
                  <div
                    ref={(el) => {
                      if (el) {
                        scrollContainerRefs.current.set(date.toString(), el);
                        // Проверяем скролл после монтирования и при изменении количества задач
                        setTimeout(() => checkScrollable(date.toString(), el), 0);
                      }
                    }}
                    className={`${dayEvents.length >= 6 ? 'overflow-y-auto overflow-x-visible' : 'overflow-visible'} flex flex-col custom-scrollbar bg-white dark:bg-transparent border-2 transition-colors ${
                      dragOverDate && isSameDay(dragOverDate, date) 
                        ? `${getAccentDashedBorderClasses(accentColor)} bg-blue-50 dark:bg-blue-900/20` 
                        : 'border-transparent'
                    }`}
                    style={dayEvents.length > 0 ? { height: '336px', flexShrink: 0 } : { height: 'auto', flexShrink: 0 }}
                    onDragOver={(e) => handleDragOver(date, e)}
                    onDragLeave={handleDragLeave}
                    onDrop={(e) => handleDrop(date, e)}
                    onScroll={handleScroll(date.toString())}
                  >
                    {/* Мобильная версия: всегда 8 строк с разделителями */}
                    <div className="lg:hidden">
                      {Array.from({ length: 8 }).map((_, rowIndex) => {
                        const event = dayEvents[rowIndex];
                        const isEmpty = !event;
                        const cellIndex = rowIndex;
                        const isEditing = editingCell?.date && isSameDay(editingCell.date, date) && editingCell.index === cellIndex;
                        
                        if (isEmpty && isTasksHidden) {
                          // Если задачи скрыты, показываем только разделитель
                          return (
                            <div
                              key={`empty-mobile-${rowIndex}`}
                              className="h-[48px] flex items-center relative flex-shrink-0 overflow-visible"
                              style={{ transform: 'translateY(0px)' }}
                            >
                              <div className="absolute bottom-0 left-0 right-0 px-3">
                                <div className="border-b border-gray-400 dark:border-neutral-500"></div>
                              </div>
                            </div>
                          );
                        }

                        if (isEmpty) {
                          // Пустая строка для добавления задачи
                          return (
                            <div
                              key={`empty-mobile-${rowIndex}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                if (!isEditing && !isTasksHidden) {
                                  handleEmptyCellClick(date, cellIndex);
                                }
                              }}
                              className={`h-[48px] flex items-center cursor-pointer hover:bg-gray-50 ${getAccentCellHoverClasses(accentColor)} transition-colors relative flex-shrink-0 overflow-visible`}
                              style={{ transform: 'translateY(0px)' }}
                            >
                              {isEditing ? (
                                <div className="w-full p-1 overflow-visible">
                                  <input
                                    type="text"
                                    value={editingText}
                                    onChange={(e) => setEditingText(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        e.preventDefault();
                                        handleSaveTask();
                                      } else if (e.key === 'Escape') {
                                        e.preventDefault();
                                        handleCancelEdit();
                                      }
                                    }}
                                    onBlur={handleSaveTask}
                                    autoFocus
                                    placeholder={t('calendar.enterTaskTitle')}
                                    className={`w-full px-2 py-1 text-sm border ${getAccentBorderBaseClasses(accentColor)} rounded bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:outline-none focus:ring-2 ${getAccentFocusRingClasses(accentColor)}`}
                                    onClick={(e) => e.stopPropagation()}
                                  />
                                </div>
                              ) : null}
                              <div className="absolute bottom-0 left-0 right-0 px-3">
                                <div className="border-b border-gray-400 dark:border-neutral-500"></div>
                              </div>
                            </div>
                          );
                        }

                        // Строка с задачей
                        return (
                          <div
                            key={event.id}
                            draggable
                            onDragStart={(e) => handleDragStart(event.id, e)}
                            onDragEnd={handleDragEnd}
                            onDragOver={(e) => handleDragOverTask(event.id, date, e)}
                            onDoubleClick={(e) => {
                              // Не открываем редактирование, если клик был на кнопке или интерактивном элементе
                              const target = e.target as HTMLElement;
                              if (target.closest('button') || target.closest('input') || target.closest('svg')) {
                                return;
                              }
                              handleTaskDoubleClick(event.id, event.title, e);
                            }}
                            className={`h-[48px] flex items-center cursor-move hover:bg-gray-50 ${getAccentCellHoverClasses(accentColor)} transition-colors relative flex-shrink-0 overflow-visible ${draggedEventId === event.id ? 'opacity-50' : ''} ${
                              dragInsertDate && isSameDay(dragInsertDate, date) && dragInsertIndex === rowIndex
                                ? `border-t-2 ${getAccentBorderBaseClasses(accentColor)}`
                                : ''
                            } ${
                              dragInsertDate && isSameDay(dragInsertDate, date) && dragInsertIndex === rowIndex + 1
                                ? `border-b-2 ${getAccentBorderBaseClasses(accentColor)}`
                                : ''
                            }`}
                            style={{ transform: 'translateY(0px)' }}
                          >
                            <div className="w-full p-1 overflow-visible">
                              <div className="group text-sm text-black dark:text-white cursor-move hover:bg-gray-50 dark:hover:bg-gray-700 py-1 px-2 rounded transition-colors select-none opacity-100">
                                <div className="flex items-center gap-2">
                                  {editingTaskId === event.id ? (
                                    <input
                                      ref={taskTitleInputRef}
                                      type="text"
                                      value={editingTaskTitle}
                                      onChange={(e) => {
                                        e.stopPropagation();
                                        setEditingTaskTitle(e.target.value);
                                      }}
                                      onBlur={(e) => {
                                        e.stopPropagation();
                                        handleTaskTitleChange(event.id, editingTaskTitle);
                                      }}
                                      onKeyDown={(e) => {
                                        e.stopPropagation();
                                        if (e.key === 'Enter') {
                                          e.preventDefault();
                                          handleTaskTitleChange(event.id, editingTaskTitle);
                                        } else if (e.key === 'Escape') {
                                          e.preventDefault();
                                          handleTaskTitleCancel();
                                        }
                                      }}
                                      onClick={(e) => e.stopPropagation()}
                                      className="flex-1 px-1 py-0.5 text-sm border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-blue-500 dark:focus:ring-blue-400"
                                      style={{ fontSize: '16px' }}
                                      autoFocus
                                    />
                                  ) : (
                                  <span className="flex-1 line-clamp-2 break-words text-black dark:text-white">{event.title}</span>
                                  )}
                                  {editingTime?.eventId === event.id ? (
                                    <input
                                      ref={timeInputRef}
                                      type="time"
                                      draggable={false}
                                      value={editingTime.time}
                                      onChange={(e) => {
                                        e.stopPropagation();
                                        setEditingTime({ eventId: event.id, time: e.target.value });
                                      }}
                                      onBlur={(e) => {
                                        e.stopPropagation();
                                        handleTimeChange(event.id, editingTime.time);
                                      }}
                                      onKeyDown={(e) => {
                                        e.stopPropagation();
                                        if (e.key === 'Enter') {
                                          e.preventDefault();
                                          handleTimeChange(event.id, editingTime.time);
                                        } else if (e.key === 'Escape') {
                                          e.preventDefault();
                                          handleTimeCancel();
                                        }
                                      }}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        try {
                                          e.currentTarget.showPicker?.();
                                        } catch (error) {
                                          // showPicker requires a user gesture, ignore error
                                        }
                                      }}
                                      onFocus={(e) => {
                                        e.stopPropagation();
                                        // Don't call showPicker on focus as it requires user gesture
                                      }}
                                      className={`px-1 py-0.5 text-xs border ${getAccentBorderBaseClasses(accentColor)} rounded bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-1 ${getAccentFocusRingClasses(accentColor)} cursor-pointer`}
                                      style={{ minWidth: '70px' }}
                                    />
                                  ) : event.time ? (
                                    <button
                                      type="button"
                                      draggable={false}
                                      onClick={(e) => handleTimeClick(event.id, event.time, e)}
                                      className="px-1 transition-colors text-xs text-gray-700 dark:text-neutral-300 hover:text-gray-900 dark:hover:text-neutral-100"
                                      title={event.time}
                                    >
                                      <span className="font-medium">{event.time}</span>
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      draggable={false}
                                      onClick={(e) => handleTimeClick(event.id, undefined, e)}
                                      className="px-1 transition-colors text-xs text-gray-500 dark:text-neutral-400 hover:text-gray-700 dark:hover:text-neutral-300"
                                      title={t('calendar.setTime')}
                                    >
                                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"></path>
                                      </svg>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    draggable={false}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleToggleTaskStatus(event.id, event.status);
                                    }}
                                    className={`text-[10px] min-[1000px]:text-xs px-1 min-[1000px]:px-2 py-0.5 min-[1000px]:py-1 border rounded transition-colors flex-shrink-0 cursor-pointer ${getStatusButtonClasses(event.status)}`}
                                  >
                                    <span className="min-[1000px]:hidden">{getStatusButtonTextShort(event.status)}</span>
                                    <span className="hidden min-[1000px]:inline">{getStatusButtonText(event.status)}</span>
                                  </button>
                                  <button
                                    type="button"
                                    draggable={false}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleDeleteEvent(event.id);
                                    }}
                                    className="opacity-0 group-hover:opacity-100 text-gray-400 dark:text-neutral-500 hover:text-red-600 dark:hover:text-red-400 text-sm transition-opacity cursor-pointer"
                                  >
                                    ×
                                  </button>
                                </div>
                            </div>
                          </div>
                          <div className="absolute bottom-0 left-0 right-0 px-3">
                            <div className="border-b border-gray-400 dark:border-neutral-500"></div>
                          </div>
                        </div>
                      );
                    })}
                    </div>
                    {/* Десктопная версия: все задачи как раньше */}
                    <div className="hidden lg:block">
                      {!isTasksHidden && dayEvents.map((event, index) => (
                        <div
                          key={event.id}
                          draggable
                          onDragStart={(e) => handleDragStart(event.id, e)}
                          onDragEnd={handleDragEnd}
                          onDragOver={(e) => handleDragOverTask(event.id, date, e)}
                          onDoubleClick={(e) => {
                            // Не открываем редактирование, если клик был на кнопке или интерактивном элементе
                            const target = e.target as HTMLElement;
                            if (target.closest('button') || target.closest('input') || target.closest('svg')) {
                              return;
                            }
                            handleTaskDoubleClick(event.id, event.title, e);
                          }}
                          className={`h-[48px] flex items-center cursor-move hover:bg-gray-50 ${getAccentCellHoverClasses(accentColor)} transition-colors relative flex-shrink-0 overflow-visible ${draggedEventId === event.id ? 'opacity-50' : ''} ${
                            dragInsertDate && isSameDay(dragInsertDate, date) && dragInsertIndex === index
                              ? `border-t-2 ${getAccentBorderBaseClasses(accentColor)}`
                              : ''
                          } ${
                            dragInsertDate && isSameDay(dragInsertDate, date) && dragInsertIndex === index + 1
                              ? `border-b-2 ${getAccentBorderBaseClasses(accentColor)}`
                              : ''
                          }`}
                          style={{ transform: 'translateY(0px)' }}
                        >
                          <div className="w-full p-1 overflow-visible">
                            <div className="group text-sm text-black dark:text-white cursor-move hover:bg-gray-50 dark:hover:bg-gray-700 py-1 px-2 rounded transition-colors select-none opacity-100">
                              <div className="flex items-center gap-2">
                                {editingTaskId === event.id ? (
                                  <input
                                    ref={taskTitleInputRef}
                                    type="text"
                                    value={editingTaskTitle}
                                    onChange={(e) => {
                                      e.stopPropagation();
                                      setEditingTaskTitle(e.target.value);
                                    }}
                                    onBlur={(e) => {
                                      e.stopPropagation();
                                      handleTaskTitleChange(event.id, editingTaskTitle);
                                    }}
                                    onKeyDown={(e) => {
                                      e.stopPropagation();
                                      if (e.key === 'Enter') {
                                        e.preventDefault();
                                        handleTaskTitleChange(event.id, editingTaskTitle);
                                      } else if (e.key === 'Escape') {
                                        e.preventDefault();
                                        handleTaskTitleCancel();
                                      }
                                    }}
                                    onClick={(e) => e.stopPropagation()}
                                    className="flex-1 px-1 py-0.5 text-sm border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-blue-500 dark:focus:ring-blue-400"
                                    style={{ fontSize: '16px' }}
                                    autoFocus
                                  />
                                ) : (
                                <span className="flex-1 line-clamp-2 break-words text-black dark:text-white">{event.title}</span>
                                )}
                                {editingTime?.eventId === event.id ? (
                                  <input
                                    ref={timeInputRef}
                                    type="time"
                                    draggable={false}
                                    value={editingTime.time}
                                    onChange={(e) => {
                                      e.stopPropagation();
                                      setEditingTime({ eventId: event.id, time: e.target.value });
                                    }}
                                    onBlur={(e) => {
                                      e.stopPropagation();
                                      handleTimeChange(event.id, editingTime.time);
                                    }}
                                    onKeyDown={(e) => {
                                      e.stopPropagation();
                                      if (e.key === 'Enter') {
                                        e.preventDefault();
                                        handleTimeChange(event.id, editingTime.time);
                                      } else if (e.key === 'Escape') {
                                        e.preventDefault();
                                        handleTimeCancel();
                                      }
                                    }}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      try {
                                        e.currentTarget.showPicker?.();
                                      } catch (error) {
                                        // showPicker requires a user gesture, ignore error
                                      }
                                    }}
                                    onFocus={(e) => {
                                      e.stopPropagation();
                                      // Don't call showPicker on focus as it requires user gesture
                                    }}
                                    className={`px-1 py-0.5 text-xs border ${getAccentBorderBaseClasses(accentColor)} rounded bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-1 ${getAccentFocusRingClasses(accentColor)} cursor-pointer`}
                                    style={{ minWidth: '70px' }}
                                  />
                                ) : event.time ? (
                                  <button
                                    type="button"
                                    draggable={false}
                                    onClick={(e) => handleTimeClick(event.id, event.time, e)}
                                    className="px-1 transition-colors text-xs text-gray-700 dark:text-neutral-300 hover:text-gray-900 dark:hover:text-neutral-100"
                                    title={event.time}
                                  >
                                    <span className="font-medium">{event.time}</span>
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    draggable={false}
                                    onClick={(e) => handleTimeClick(event.id, undefined, e)}
                                    className="px-1 transition-colors text-xs text-gray-500 dark:text-neutral-400 hover:text-gray-700 dark:hover:text-neutral-300"
                                    title={t('calendar.setTime')}
                                  >
                                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"></path>
                                    </svg>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  draggable={false}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleToggleTaskStatus(event.id, event.status);
                                  }}
                                  className={`text-[10px] min-[1000px]:text-xs px-1 min-[1000px]:px-2 py-0.5 min-[1000px]:py-1 border rounded transition-colors flex-shrink-0 cursor-pointer ${getStatusButtonClasses(event.status)}`}
                                >
                                  <span className="min-[1000px]:hidden">{getStatusButtonTextShort(event.status)}</span>
                                  <span className="hidden min-[1000px]:inline">{getStatusButtonText(event.status)}</span>
                                </button>
                                <button
                                  type="button"
                                  draggable={false}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleDeleteEvent(event.id);
                                  }}
                                  className="opacity-0 group-hover:opacity-100 text-gray-400 dark:text-neutral-500 hover:text-red-600 dark:hover:text-red-400 text-sm transition-opacity cursor-pointer"
                                >
                                  ×
                                </button>
                              </div>
                            </div>
                          </div>
                          <div className="absolute bottom-0 left-0 right-0 px-3">
                            <div className="border-b border-gray-200 dark:border-neutral-700"></div>
                          </div>
                        </div>
                      ))}
                      {/* Empty rows для десктопа */}
                      {Array.from({ length: 7 }).map((_, idx) => {
                        const cellIndex = dayEvents.length + idx;
                        const isEditing = editingCell?.date && isSameDay(editingCell.date, date) && editingCell.index === cellIndex;
                        return (
                          <div
                            key={`empty-desktop-${idx}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (!isEditing && !isTasksHidden) {
                                handleEmptyCellClick(date, cellIndex);
                              }
                            }}
                            className={`h-[48px] flex items-center cursor-pointer hover:bg-gray-50 ${getAccentCellHoverClasses(accentColor)} transition-colors relative flex-shrink-0 overflow-visible`}
                            style={{ transform: 'translateY(0px)' }}
                          >
                            {isEditing ? (
                              <div className="w-full p-1 overflow-visible">
                                <input
                                  type="text"
                                  value={editingText}
                                  onChange={(e) => setEditingText(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      handleSaveTask();
                                    } else if (e.key === 'Escape') {
                                      e.preventDefault();
                                      handleCancelEdit();
                                    }
                                  }}
                                  onBlur={handleSaveTask}
                                  autoFocus
                                  placeholder={t('calendar.enterTaskTitle')}
                                  className={`w-full px-2 py-1 text-sm border ${getAccentBorderBaseClasses(accentColor)} rounded bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:outline-none focus:ring-2 ${getAccentFocusRingClasses(accentColor)}`}
                                  onClick={(e) => e.stopPropagation()}
                                />
                              </div>
                            ) : null}
                            <div className="absolute bottom-0 left-0 right-0 px-3">
                              <div className="border-b border-gray-200 dark:border-neutral-700"></div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
                );
              })}
              {/* Вторая строка: добавляем столбец pending вместо 4-го дня */}
              {rowIndex === 1 && (
                <div className="flex-1 min-w-0 flex flex-col min-h-0 transition-all duration-200 overflow-hidden bg-white dark:bg-transparent">
                  <div className="px-3 py-2 select-none" draggable={false}>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="text-lg font-bold text-black dark:text-neutral-400">{t('calendar.unscheduled')}</div>
                      </div>
                      {/* Круговой индикатор прогресса скролла для колонки "Без даты" - появляется только когда есть скролл */}
                      {scrollableBlocks.get('pending') && (() => {
                          const progress = scrollProgress.get('pending') || 0;
                          const circumference = 2 * Math.PI * 4; // радиус 4
                          const offset = circumference - (progress / 100) * circumference;
                          return (
                            <div className="flex items-center">
                              <svg className="w-3 h-3 transform -rotate-90" viewBox="0 0 12 12">
                                {/* Фон круга */}
                                <circle
                                  cx="6"
                                  cy="6"
                                  r="4"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="1.5"
                                  className="text-gray-200 dark:text-gray-700"
                                />
                                {/* Прогресс */}
                                <circle
                                  cx="6"
                                  cy="6"
                                  r="4"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="1.5"
                                  strokeDasharray={circumference}
                                  strokeDashoffset={offset}
                                  strokeLinecap="round"
                                  className="text-gray-400 dark:text-gray-500 transition-all duration-150"
                                />
                              </svg>
                            </div>
                          );
                        })()}
                    </div>
                  </div>
                  <div className="px-3">
                    <div className="border-b-2 border-gray-200 dark:border-neutral-600"></div>
                  </div>
                  <div
                    ref={(el) => {
                      if (el) {
                        scrollContainerRefs.current.set('pending', el);
                        // Проверяем скролл после монтирования и при изменении количества задач
                        setTimeout(() => checkScrollable('pending', el), 0);
                      }
                    }}
                    className={`${pendingEvents.length >= 6 ? 'overflow-y-auto overflow-x-visible' : 'overflow-visible'} flex flex-col custom-scrollbar bg-white dark:bg-transparent border-2 transition-colors ${
                      dragOverDate === null && draggedEventId 
                        ? `${getAccentDashedBorderClasses(accentColor)} bg-blue-50 dark:bg-blue-900/20` 
                        : 'border-transparent'
                    }`}
                    style={pendingEvents.length > 0 ? { height: '336px', flexShrink: 0 } : { height: 'auto', flexShrink: 0 }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      e.dataTransfer.dropEffect = 'move';
                      setDragOverDate(null);
                    }}
                    onDragLeave={(e) => {
                      // Проверяем, что мы действительно покинули область pending
                      if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                        setDragOverDate(null);
                      }
                    }}
                    onDrop={(e) => handleDrop(null, e)}
                    onScroll={handleScroll('pending')}
                  >
                    {!isTasksHidden && pendingEvents.map((event, index) => (
                      <div
                        key={event.id}
                        draggable
                        onDragStart={(e) => handleDragStart(event.id, e)}
                        onDragEnd={handleDragEnd}
                        onDragOver={(e) => handleDragOverTask(event.id, null, e)}
                        onDoubleClick={(e) => {
                          // Не открываем редактирование, если клик был на кнопке или интерактивном элементе
                          const target = e.target as HTMLElement;
                          if (target.closest('button') || target.closest('input') || target.closest('svg')) {
                            return;
                          }
                          handleTaskDoubleClick(event.id, event.title, e);
                        }}
                        className={`h-[48px] flex items-center cursor-move hover:bg-gray-50 ${getAccentCellHoverClasses(accentColor)} transition-colors relative flex-shrink-0 overflow-visible ${draggedEventId === event.id ? 'opacity-50' : ''} ${
                          dragInsertDate === null && dragInsertIndex === index
                            ? `border-t-2 ${getAccentBorderBaseClasses(accentColor)}`
                            : ''
                        } ${
                          dragInsertDate === null && dragInsertIndex === index + 1
                            ? `border-b-2 ${getAccentBorderBaseClasses(accentColor)}`
                            : ''
                        }`}
                        style={{ transform: 'translateY(0px)' }}
                      >
                        <div className="w-full p-1 overflow-visible">
                          <div className="group text-sm text-black dark:text-white cursor-move hover:bg-gray-50 dark:hover:bg-gray-800 py-1 px-2 rounded transition-colors select-none opacity-100">
                            <div className="flex items-center gap-2">
                              {editingTaskId === event.id ? (
                                <input
                                  ref={taskTitleInputRef}
                                  type="text"
                                  value={editingTaskTitle}
                                  onChange={(e) => {
                                    e.stopPropagation();
                                    setEditingTaskTitle(e.target.value);
                                  }}
                                  onBlur={(e) => {
                                    e.stopPropagation();
                                    handleTaskTitleChange(event.id, editingTaskTitle);
                                  }}
                                  onKeyDown={(e) => {
                                    e.stopPropagation();
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      handleTaskTitleChange(event.id, editingTaskTitle);
                                    } else if (e.key === 'Escape') {
                                      e.preventDefault();
                                      handleTaskTitleCancel();
                                    }
                                  }}
                                  onClick={(e) => e.stopPropagation()}
                                  className="flex-1 px-1 py-0.5 text-sm border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-blue-500 dark:focus:ring-blue-400"
                                  style={{ fontSize: '16px' }}
                                  autoFocus
                                />
                              ) : (
                              <span className="flex-1 line-clamp-2 break-words text-black dark:text-white">{event.title}</span>
                              )}
                              {editingTime?.eventId === event.id ? (
                                <input
                                  ref={timeInputRef}
                                  type="time"
                                  draggable={false}
                                  value={editingTime.time}
                                  onChange={(e) => {
                                    e.stopPropagation();
                                    setEditingTime({ eventId: event.id, time: e.target.value });
                                  }}
                                  onBlur={(e) => {
                                    e.stopPropagation();
                                    handleTimeChange(event.id, editingTime.time);
                                  }}
                                  onKeyDown={(e) => {
                                    e.stopPropagation();
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      handleTimeChange(event.id, editingTime.time);
                                    } else if (e.key === 'Escape') {
                                      e.preventDefault();
                                      handleTimeCancel();
                                    }
                                  }}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    try {
                                      e.currentTarget.showPicker?.();
                                    } catch (error) {
                                      // showPicker requires a user gesture, ignore error
                                    }
                                  }}
                                  onFocus={(e) => {
                                    e.stopPropagation();
                                    // Don't call showPicker on focus as it requires user gesture
                                  }}
                                  className={`px-1 py-0.5 text-xs border ${getAccentBorderBaseClasses(accentColor)} rounded bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-1 ${getAccentFocusRingClasses(accentColor)} cursor-pointer`}
                                  style={{ minWidth: '70px' }}
                                />
                              ) : event.time ? (
                                <button
                                  type="button"
                                  draggable={false}
                                  onClick={(e) => handleTimeClick(event.id, event.time, e)}
                                  className="px-1 transition-colors text-xs text-gray-700 dark:text-neutral-300 hover:text-gray-900 dark:hover:text-neutral-100"
                                  title={event.time}
                                >
                                  <span className="font-medium">{event.time}</span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  draggable={false}
                                  onClick={(e) => handleTimeClick(event.id, undefined, e)}
                                  className="px-1 transition-colors text-xs text-gray-500 dark:text-neutral-400 hover:text-gray-700 dark:hover:text-neutral-300"
                                  title={t('calendar.setTime')}
                                >
                                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"></path>
                                  </svg>
                                </button>
                              )}
                              <button
                                type="button"
                                draggable={false}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleToggleTaskStatus(event.id, event.status);
                                }}
                                className={`text-[10px] min-[1000px]:text-xs px-1 min-[1000px]:px-2 py-0.5 min-[1000px]:py-1 border rounded transition-colors flex-shrink-0 cursor-pointer ${getStatusButtonClasses(event.status)}`}
                              >
                                <span className="min-[1000px]:hidden">{getStatusButtonTextShort(event.status)}</span>
                                <span className="hidden min-[1000px]:inline">{getStatusButtonText(event.status)}</span>
                              </button>
                              <button
                                type="button"
                                draggable={false}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeleteEvent(event.id);
                                }}
                                className="opacity-0 group-hover:opacity-100 text-gray-400 dark:text-neutral-500 hover:text-red-600 dark:hover:text-red-400 text-sm transition-opacity cursor-pointer"
                              >
                                ×
                              </button>
                            </div>
                          </div>
                        </div>
                        <div className="absolute bottom-0 left-0 right-0 px-3">
                          <div className="border-b border-gray-200 dark:border-neutral-700"></div>
                        </div>
                      </div>
                    ))}
                    {/* Empty rows для pending - всегда показываем 7 пустых строк для визуальной сетки/добавления задач */}
                    {Array.from({ length: 7 }).map((_, idx) => {
                      const cellIndex = pendingEvents.length + idx;
                      const isEditingPending = editingCell?.date === null && editingCell.index === cellIndex;
                      return (
                        <div
                          key={`empty-pending-${idx}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            // При скрытых задачах не открываем инпут, но оставляем видимой строку-сетку
                            if (!isEditingPending && !isTasksHidden) {
                              handleEmptyCellClick(null, cellIndex);
                            }
                          }}
                          className={`h-[48px] flex items-center cursor-pointer hover:bg-gray-50 ${getAccentCellHoverClasses(accentColor)} transition-colors relative flex-shrink-0 overflow-visible`}
                          style={{ transform: 'translateY(0px)' }}
                        >
                          {isEditingPending ? (
                            <div className="w-full p-1 overflow-visible">
                              <input
                                type="text"
                                value={editingText}
                                onChange={(e) => setEditingText(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    if (editingText.trim()) {
                                      const existingTasks = events.filter(e => e.date === null);
                                      const maxOrder = existingTasks.reduce((max, task) => Math.max(max, task.order || 0), 0);
                                      const newEvent: CalendarEvent = {
                                        id: genTaskId(),
                                        title: editingText.trim(),
                                        date: null,
                                        type: 'to-do',
                                        status: 'todo',
                                        order: maxOrder + 1,
                                      };
                                      setEvents((prev) => [...prev, newEvent]);
                                      if (user?.uid) {
                                        upsertTask(user.uid, {
                                          id: newEvent.id,
                                          title: newEvent.title,
                                          date: newEvent.date,
                                          time: undefined,
                                          status: newEvent.status,
                                          order: newEvent.order,
                                        }).catch(console.error);
                                      }
                                    }
                                    setEditingCell(null);
                                    setEditingText('');
                                  } else if (e.key === 'Escape') {
                                    e.preventDefault();
                                    handleCancelEdit();
                                  }
                                }}
                                onBlur={() => {
                                  if (editingText.trim()) {
                                    const existingTasks = events.filter(e => e.date === null);
                                    const maxOrder = existingTasks.reduce((max, task) => Math.max(max, task.order || 0), 0);

                                    const newEvent: CalendarEvent = {
                                      id: genTaskId(),
                                      title: editingText.trim(),
                                      date: null,
                                      type: 'to-do',
                                      status: 'todo',
                                      order: maxOrder + 1,
                                    };
                                    setEvents((prev) => [...prev, newEvent]);
                                    if (user?.uid) {
                                      upsertTask(user.uid, {
                                        id: newEvent.id,
                                        title: newEvent.title,
                                        date: newEvent.date,
                                        time: undefined,
                                        status: newEvent.status,
                                        order: newEvent.order,
                                      }).catch(console.error);
                                    }
                                  }
                                  setEditingCell(null);
                                  setEditingText('');
                                }}
                                autoFocus
                                placeholder={t('calendar.enterTaskTitle')}
                                className={`w-full px-2 py-1 text-sm border ${getAccentBorderBaseClasses(accentColor)} rounded bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:outline-none focus:ring-2 ${getAccentFocusRingClasses(accentColor)}`}
                                onClick={(e) => e.stopPropagation()}
                              />
                            </div>
                          ) : null}
                          <div className="absolute bottom-0 left-0 right-0 px-3">
                            <div className="border-b border-gray-200 dark:border-neutral-700"></div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
              </div>
            ))}
          </div>
        </div>

        {/* Mobile Calendar - вертикальный список дней (только на мобильных) */}
        <div className="md:hidden flex-1 overflow-y-auto bg-white dark:bg-gray-800">
          <DndContext
            sensors={mobileDndSensors}
            collisionDetection={closestCenter}
            onDragEnd={handleMobileSortEnd}
          >
            <SortableContext items={events.map((e) => e.id)} strategy={verticalListSortingStrategy}>
              <div className="px-4 py-2">
                {calendarDates.map((date) => {
              const dayEvents = getEventsForDate(date);
              const isTodayDate = isToday(date);
              const dayJsDate = date.toDate(getLocalTimeZone());
              
              // Форматируем дату как "Dec 15 Mon" для мобильной версии
              const dayMonth = new Intl.DateTimeFormat(locale === 'ru-RU' ? 'ru-RU' : 'en-US', { 
                month: 'short', 
                day: 'numeric' 
              }).format(dayJsDate);
              const dayWeekday = new Intl.DateTimeFormat(locale === 'ru-RU' ? 'ru-RU' : 'en-US', { 
                weekday: 'short' 
              }).format(dayJsDate);
              
              return (
                <div key={date.toString()} className="mb-6">
                  {/* Заголовок дня */}
                  <div 
                    onClick={() => {
                      handleDayClick(date);
                    }}
                    className="mb-2"
                  >
                    <div className={`text-base font-bold ${isTodayDate ? getAccentTextBaseClasses(accentColor) : 'text-black dark:text-white'}`}>
                      {dayMonth} {dayWeekday}
                    </div>
                    {/* Оранжевая линия под текущим днем */}
                    {isTodayDate && (
                      <div 
                        className={`mt-1 h-0.5 ${getAccentBorderBaseClasses(accentColor)}`}
                        style={{ 
                          backgroundColor: accentColor === 'orange' ? 'rgb(249 115 22)' : 
                                         accentColor === 'red' ? 'rgb(239 68 68)' :
                                         accentColor === 'green' ? 'rgb(34 197 94)' :
                                         accentColor === 'blue' ? 'rgb(59 130 246)' :
                                         accentColor === 'purple' ? 'rgb(168 85 247)' :
                                         accentColor === 'pink' ? 'rgb(236 72 153)' :
                                         accentColor === 'indigo' ? 'rgb(99 102 241)' :
                                         accentColor === 'cyan' ? 'rgb(6 182 212)' :
                                         accentColor === 'teal' ? 'rgb(20 184 166)' :
                                         accentColor === 'yellow' ? 'rgb(234 179 8)' :
                                         'rgb(59 130 246)'
                        }}
                      ></div>
                    )}
                  </div>
                  
                  {/* Задачи дня */}
                  <DroppableDay date={date}>
                    <div>
                      {(() => {
                        // Мобильная версия: минимум 8 строк (как "тетрадная" сетка),
                        // но если задач больше — показываем все.
                        const minRows = 8;
                        const totalRows = Math.max(minRows, dayEvents.length);

                        return Array.from({ length: totalRows }).map((_, rowIndex) => {
                          const event = dayEvents[rowIndex];
                          const isEditingThisRow = mobileEditingDate && isSameDay(mobileEditingDate, date) && mobileEditingRowIndex === rowIndex;

                          // Строка с задачей
                          if (event && !isTasksHidden) {
                            return <MobileSortableTaskRow key={event.id} event={event} />;
                          }

                          // Пустая строка (или строки при скрытых задачах) — всегда показываем разделитель
                          return (
                            <div
                              key={`mobile-empty-${date.toString()}-${rowIndex}`}
                              className={`h-12 bg-white dark:bg-gray-800 border-b border-gray-400 dark:border-neutral-500 ${
                                isTasksHidden ? '' : `cursor-pointer hover:bg-gray-50 ${getAccentCellHoverClasses(accentColor)}`
                              } transition-colors`}
                            >
                              {isEditingThisRow ? (
                                <div className="p-2">
                                  <input
                                    ref={mobileInputRef}
                                    type="text"
                                    value={mobileEditingText}
                                    onChange={(e) => setMobileEditingText(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter' && mobileEditingText.trim()) {
                                        e.preventDefault();
                                        if (!requireAuth('register')) return;
                                        addTaskInternal(mobileEditingText.trim(), date);
                                        setMobileEditingDate(null);
                                        setMobileEditingRowIndex(null);
                                        setMobileEditingText('');
                                      } else if (e.key === 'Escape') {
                                        e.preventDefault();
                                        setMobileEditingDate(null);
                                        setMobileEditingRowIndex(null);
                                        setMobileEditingText('');
                                      }
                                    }}
                                    onBlur={() => {
                                      if (mobileEditingText.trim()) {
                                        if (!requireAuth('register')) return;
                                        addTaskInternal(mobileEditingText.trim(), date);
                                      }
                                      setMobileEditingDate(null);
                                      setMobileEditingRowIndex(null);
                                      setMobileEditingText('');
                                    }}
                                    onClick={(e) => e.stopPropagation()}
                                    placeholder={t('calendar.enterTaskTitle')}
                                    className={`w-full px-3 py-2 text-sm border ${getAccentBorderBaseClasses(accentColor)} rounded bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:outline-none focus:ring-2 ${getAccentFocusRingClasses(accentColor)}`}
                                    style={{ fontSize: '16px' }}
                                    autoFocus
                                  />
                                </div>
                              ) : (
                                <div
                                  onClick={() => {
                                    if (isTasksHidden) return;
                                    if (!requireAuth('register')) return;
                                    setMobileEditingDate(date);
                                    setMobileEditingRowIndex(rowIndex);
                                    setMobileEditingText('');
                                  }}
                                  className="h-full w-full"
                                />
                              )}
                            </div>
                          );
                        });
                      })()}
                    </div>
                  </DroppableDay>
                  
                </div>
              );
            })}
              </div>
            </SortableContext>
          </DndContext>
        </div>

      {/* Modal for delete confirmation (via portal to cover sidebar) */}
      {!isBackground &&
        isDeleteConfirmOpen &&
        typeof document !== 'undefined' &&
        document.body &&
        createPortal(
          <div
            className="fixed inset-0 z-[110] flex items-center justify-center bg-black bg-opacity-50"
          onClick={handleCancelDelete}
        >
          <div
            className="bg-white dark:bg-gray-800 rounded-lg shadow-xl p-6 w-full max-w-md mx-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-xl font-semibold text-gray-900 dark:text-white mb-4">
              {t('calendar.delete.title')}
            </h3>
            <p className="text-gray-700 dark:text-gray-300 mb-6">
              {t('calendar.delete.subtitle')}
            </p>
            <div className="flex items-center mb-6">
              <input
                type="checkbox"
                id="dontShowAgain"
                checked={dontShowAgain}
                onChange={(e) => setDontShowAgain(e.target.checked)}
                className={`w-4 h-4 ${getAccentTextBaseClasses(accentColor)} bg-gray-100 border-gray-300 rounded ${getAccentFocusRingClasses(accentColor)} dark:ring-offset-gray-800 focus:ring-2 dark:bg-gray-700 dark:border-gray-600`}
              />
              <label
                htmlFor="dontShowAgain"
                className="ml-2 text-sm font-medium text-gray-700 dark:text-gray-300 cursor-pointer"
              >
                {t('calendar.delete.dontShowAgain')}
              </label>
            </div>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={handleCancelDelete}
                className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-700 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-4 py-2 text-sm font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 transition-colors"
              >
                {t('common.delete')}
              </button>
            </div>
          </div>
          </div>,
          document.body
      )}

      {/* Modal for adding task (via portal to cover sidebar) */}
      {!isBackground &&
        isModalOpen &&
        typeof document !== 'undefined' &&
        document.body &&
        createPortal(
        <div
            className="fixed inset-0 z-[110] flex items-center justify-center bg-black bg-opacity-50"
          onClick={handleCloseModal}
        >
          <div
            className="bg-white dark:bg-gray-800 rounded-lg shadow-xl p-6 w-full max-w-md mx-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-xl font-semibold text-gray-900 dark:text-white mb-4">
              {t('calendar.addTask')}
            </h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  {t('calendar.modal.title')}
                </label>
                <input
                  type="text"
                  value={modalTaskTitle}
                  onChange={(e) => setModalTaskTitle(e.target.value)}
                  placeholder={t('calendar.modal.titlePlaceholder')}
                  className={`w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 ${getAccentFocusRingClasses(accentColor)}`}
                  autoFocus
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddTaskFromModal();
                    } else if (e.key === 'Escape') {
                      handleCloseModal();
                    }
                  }}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  {t('calendar.modal.date')}
                </label>
                <input
                  type="date"
                  value={modalTaskDate ? `${modalTaskDate.year}-${String(modalTaskDate.month).padStart(2, '0')}-${String(modalTaskDate.day).padStart(2, '0')}` : ''}
                  onChange={(e) => {
                    if (e.target.value) {
                      const [year, month, day] = e.target.value.split('-').map(Number);
                      setModalTaskDate(new CalendarDate(year, month, day));
                    } else {
                      setModalTaskDate(null);
                    }
                  }}
                  onClick={(e) => {
                    // Открываем пикер при клике на любое место поля
                    try {
                      (e.currentTarget as HTMLInputElement).showPicker?.();
                    } catch (error) {
                      // showPicker требует пользовательский жест, игнорируем ошибку
                    }
                  }}
                  className={`w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none cursor-pointer ${getAccentFocusRingClasses(accentColor)}`}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  {t('calendar.modal.time')}
                </label>
                <input
                  type="time"
                  value={modalTaskTime}
                  onChange={(e) => setModalTaskTime(e.target.value)}
                  onClick={(e) => {
                    // Открываем пикер при клике на любое место поля
                    try {
                      (e.currentTarget as HTMLInputElement).showPicker?.();
                    } catch (error) {
                      // showPicker требует пользовательский жест, игнорируем ошибку
                    }
                  }}
                  className={`w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none cursor-pointer ${getAccentFocusRingClasses(accentColor)}`}
                />
              </div>
            </div>
            <div className="flex justify-end gap-3 mt-6">
              <button
                type="button"
                onClick={handleCloseModal}
                className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-700 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                onClick={handleAddTaskFromModal}
                disabled={!modalTaskTitle.trim()}
                className={`px-4 py-2 text-sm font-medium text-white ${getAccentButtonClasses(accentColor)} rounded-lg disabled:opacity-50 disabled:cursor-not-allowed transition-colors`}
              >
                {t('calendar.addTask')}
              </button>
            </div>
          </div>
          </div>,
          document.body
      )}

      {/* Mobile native time picker trigger (hidden) */}
      {!isBackground && (
        <input
          ref={mobileNativeTimeInputRef}
          type="time"
          value={mobileNativeTime?.value ?? ''}
          onChange={(e) => {
            if (!mobileNativeTime) return;
            handleTimeChange(mobileNativeTime.eventId, e.target.value);
            setMobileNativeTime(null);
          }}
          onBlur={() => {
            // If user cancels the native picker without selecting a time
            setMobileNativeTime(null);
          }}
          aria-hidden="true"
          tabIndex={-1}
          className="fixed -top-20 left-0 h-0 w-0 opacity-0 pointer-events-none"
        />
      )}
    </div>
  );
};


