import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { useLanguage } from '@/contexts/LanguageContext';
import { useTheme } from '@/contexts/ThemeContext';
import { useAuth } from '@/contexts/AuthContext';
import { useAuthModal } from '@/contexts/AuthModalContext';
import { getAccentGroupHoverClasses, getAccentChatMessageClasses, getAccentTextBaseClasses, getAccentFocusRingClasses, getAccentTextClasses } from '@/utils/theme';
import { parseTaskCommand, formatDateForResponse } from '@/utils/taskParser';
import { getUserChats, saveChat, deleteChat, type ChatHistory, type ChatMessage } from '@/services/chats';
import { checkRateLimit, recordMessage, getMessagesRemaining } from '@/services/rateLimiter';
import { callAI } from '@/services/aiApi';
import type { TaskStatus, UserTask } from '@/services/tasks';
import { loadTasksFromCache } from '@/services/tasks';
import { getUserProfile } from '@/services/profile';
import { today, getLocalTimeZone, isSameDay, startOfWeek, CalendarDate } from '@internationalized/date';
import toast from 'react-hot-toast';
import { UpgradeModal } from '@/components/layout/UpgradeModal';


interface AIChatPanelProps {
  onAddTaskRef?: React.MutableRefObject<((title: string, date: CalendarDate | null, time?: string) => void) | null>;
  onUpdateTaskRef?: React.MutableRefObject<((taskTitle: string, updates: { status?: TaskStatus; time?: string }) => Promise<boolean>) | null>;
}

export const AIChatPanel: React.FC<AIChatPanelProps> = ({ onAddTaskRef, onUpdateTaskRef }) => {
  const { t, language } = useLanguage();
  const { accentColor } = useTheme();
  const { user } = useAuth();
  const { requireAuth } = useAuthModal();
  
  const localeMap: Record<string, string> = {
    en: 'en-US',
    ru: 'ru-RU',
  };
  const locale = localeMap[language] || 'ru-RU';
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isUpgradeModalOpen, setIsUpgradeModalOpen] = useState(false);
  
  // Состояние для модального окна подтверждения удаления
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);
  const [chatToDelete, setChatToDelete] = useState<string | null>(null);
  const [dontShowAgain, setDontShowAgain] = useState(false);
  
  // Получаем имя пользователя из профиля или используем fallback
  const [userName, setUserName] = useState<string>('User');
  
  // Загружаем имя пользователя из профиля
  useEffect(() => {
    const loadUserName = async () => {
      if (!user?.uid) {
        setUserName('User');
        return;
      }
      
      try {
        const profile = await getUserProfile(user.uid);
        if (profile?.displayName) {
          setUserName(profile.displayName);
        } else if (user?.displayName) {
          setUserName(user.displayName);
        } else if (user?.email) {
          setUserName(user.email.split('@')[0]);
        } else {
          setUserName('User');
        }
      } catch (error) {
        // Fallback на данные из auth
        setUserName(user?.displayName || user?.email?.split('@')[0] || 'User');
      }
    };
    
    loadUserName();
  }, [user?.uid, user?.displayName, user?.email]);
  
  const [chatHistory, setChatHistory] = useState<ChatHistory[]>([]);
  // Текущий активный чат
  const [currentChatId, setCurrentChatId] = useState<string | null>(null);
  // Начинаем с пустого массива сообщений
  const [messages, setMessages] = useState<ChatMessage[]>([]);

  const genId = () =>
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  
  // Загружаем чаты из Firestore при монтировании и при изменении пользователя
  useEffect(() => {
    if (!user?.uid) {
      // Очищаем все состояние чата при выходе пользователя
      setChatHistory([]);
      setMessages([]);
      setCurrentChatId(null);
      setUserName('User');
      return;
    }

    const loadChats = async () => {
      try {
        const chats = await getUserChats(user.uid);
        setChatHistory(chats);
        // Auto-open the most recent chat on first load
        if (!currentChatId && chats.length > 0) {
          setCurrentChatId(chats[0].id);
          setMessages(chats[0].messages ?? []);
        }
      } catch (error) {
        console.error('Failed to load chats:', error);
      }
    };

    loadChats();
  }, [user?.uid]);


  // Функция для сохранения чата в Firestore
  const saveChatToFirestore = async (chat: ChatHistory) => {
    if (!user?.uid) {
      // Не сохраняем чат, если пользователь не авторизован
      return;
    }
    try {
      await saveChat(user.uid, chat);
    } catch (error) {
      // Игнорируем ошибки сохранения, чтобы не прерывать работу UI
      console.error('Failed to save chat to Firestore:', error);
    }
  };

  // Функция для удаления чата
  const handleDeleteChat = async (chatId: string) => {
    if (!user?.uid) return;
    
    // Оптимистичное обновление - сразу удаляем из UI
    setChatHistory((prev) => prev.filter((chat) => chat.id !== chatId));
    
    // Если удалили текущий чат, очищаем сообщения
    if (currentChatId === chatId) {
      setMessages([]);
      setCurrentChatId(null);
    }
    
    // Синхронизируем с Firestore в фоне
    try {
      await deleteChat(user.uid, chatId);
    } catch (error) {
      console.error('Failed to delete chat:', error);
      // В случае ошибки загружаем актуальный список
      try {
        const updatedChats = await getUserChats(user.uid);
        setChatHistory(updatedChats);
      } catch (reloadError) {
        console.error('Failed to reload chats:', reloadError);
      }
      toast.error(language === 'ru' ? 'Не удалось удалить чат' : 'Failed to delete chat');
    }
  };

  // Обработчик подтверждения удаления
  const handleConfirmDelete = () => {
    if (!chatToDelete) return;
    
    // Если чекбокс включен, сохраняем настройку
    if (dontShowAgain) {
      localStorage.setItem('skipDeleteChatConfirm', 'true');
    }
    
    // Удаляем чат
    handleDeleteChat(chatToDelete);
    
    // Закрываем модальное окно и сбрасываем состояние
    setIsDeleteConfirmOpen(false);
    setChatToDelete(null);
    setDontShowAgain(false);
  };

  // Обработчик отмены удаления
  const handleCancelDelete = () => {
    setIsDeleteConfirmOpen(false);
    setChatToDelete(null);
    setDontShowAgain(false);
  };

  const upsertChat = async (params: { title: string; preview: string; messages: ChatMessage[] }) => {
    const chatId = currentChatId ?? genId();
    const chat: ChatHistory = {
      id: chatId,
      title: params.title || 'New chat',
      preview: params.preview,
      timestamp: new Date(),
      messages: params.messages,
    };

    if (!currentChatId) setCurrentChatId(chatId);

    setChatHistory((prev) => {
      const without = prev.filter((c) => c.id !== chatId);
      return [chat, ...without].slice(0, 10);
    });

    await saveChatToFirestore(chat);
    return chatId;
  };
  
  // Проверяем, показывать ли приветственный экран (нет сообщений или только приветственное)
  const showWelcome = messages.length === 0;
  const [inputValue, setInputValue] = useState('');
  const [selectedModel, setSelectedModel] = useState('DeepSeek Chat');
  const [isModelDropdownOpen, setIsModelDropdownOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [messagesRemaining, setMessagesRemaining] = useState<number>(30);
  const [modelRemainingCounts, setModelRemainingCounts] = useState<Record<string, number>>({});
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const modelDropdownRef = useRef<HTMLDivElement>(null);
  const modelButtonRef = useRef<HTMLButtonElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const savedScrollPositionRef = useRef<number>(0);
  const isTextareaFocusedRef = useRef<boolean>(false);
  const [modelDropdownPosition, setModelDropdownPosition] = useState<{ top: number; left: number; width: number } | null>(null);

  // Обновляем счетчик оставшихся сообщений периодически
  useEffect(() => {
    const updateRemaining = async () => {
      const remaining = await getMessagesRemaining(user?.uid, selectedModel);
      setMessagesRemaining(remaining);
    };
    updateRemaining();
    const interval = setInterval(() => {
      updateRemaining();
    }, 30000); // Обновляем каждые 30 секунд (было 5 секунд - слишком часто)

    return () => clearInterval(interval);
  }, [user?.uid, selectedModel]);

  // Обновляем счетчики для всех моделей при открытии выпадающего списка
  useEffect(() => {
    if (isModelDropdownOpen) {
      const updateAllModelCounts = async () => {
        const counts: Record<string, number> = {};
        for (const model of models) {
          const remaining = await getMessagesRemaining(user?.uid, model.value);
          counts[model.value] = remaining;
        }
        setModelRemainingCounts(counts);
      };
      updateAllModelCounts();
    }
  }, [isModelDropdownOpen, user?.uid]);

  const scrollToBottom = () => {
    // fast + widely supported (vs 'smooth')
    messagesEndRef.current?.scrollIntoView({ behavior: 'auto' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // Автоматическое изменение высоты textarea при вводе текста
  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    // Сбрасываем высоту, чтобы получить правильный scrollHeight
    textarea.style.height = 'auto';
    
    // Устанавливаем максимальную высоту (примерно 6 строк)
    const maxHeight = 150; // примерно 6 строк по 25px
    const minHeight = 84; // минимальная высота (3 строки)
    
    // Вычисляем новую высоту
    const newHeight = Math.min(Math.max(textarea.scrollHeight, minHeight), maxHeight);
    textarea.style.height = `${newHeight}px`;
    
    // Если текст превышает максимальную высоту, включаем скролл
    if (textarea.scrollHeight > maxHeight) {
      textarea.style.overflowY = 'auto';
    } else {
      textarea.style.overflowY = 'hidden';
    }
  }, [inputValue]);

  // Предотвращаем автоматическую прокрутку страницы на мобильных при фокусе на textarea
  useEffect(() => {
    if (typeof window === 'undefined' || window.innerWidth >= 768) return;

    const textarea = textareaRef.current;
    if (!textarea) return;

    let scrollTimeout: number | null = null;
    let focusTime = 0;

    const handleFocus = () => {
      isTextareaFocusedRef.current = true;
      focusTime = Date.now();
      // Сохраняем текущую позицию прокрутки
      savedScrollPositionRef.current = window.pageYOffset || document.documentElement.scrollTop;
    };

    const handleBlur = () => {
      isTextareaFocusedRef.current = false;
      if (scrollTimeout) {
        clearTimeout(scrollTimeout);
        scrollTimeout = null;
      }
    };

    const handleScroll = () => {
      // Если textarea в фокусе и прошло менее 500ms с момента фокуса
      if (isTextareaFocusedRef.current && Date.now() - focusTime < 500) {
        const currentScroll = window.pageYOffset || document.documentElement.scrollTop;
        const scrollDiff = Math.abs(currentScroll - savedScrollPositionRef.current);
        // Если прокрутка изменилась значительно (более чем на 50px), это автоматическая прокрутка браузера
        if (scrollDiff > 50) {
          // Отменяем автоматическую прокрутку
          if (scrollTimeout) {
            clearTimeout(scrollTimeout);
          }
          scrollTimeout = window.setTimeout(() => {
            window.scrollTo({
              top: savedScrollPositionRef.current,
              behavior: 'auto'
            });
          }, 10);
        }
      }
    };

    textarea.addEventListener('focus', handleFocus);
    textarea.addEventListener('blur', handleBlur);
    window.addEventListener('scroll', handleScroll, { passive: true });

    return () => {
      textarea.removeEventListener('focus', handleFocus);
      textarea.removeEventListener('blur', handleBlur);
      window.removeEventListener('scroll', handleScroll);
      if (scrollTimeout) {
        clearTimeout(scrollTimeout);
      }
    };
  }, []);

  // Закрытие dropdown при клике вне его
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (modelDropdownRef.current && !modelDropdownRef.current.contains(event.target as Node)) {
        setIsModelDropdownOpen(false);
      }
    };

    if (isModelDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isModelDropdownOpen]);

  const models = [
    { value: 'DeepSeek Chat', label: 'DeepSeek Chat', description: t('chat.models.deepseekChat') },
    { value: 'Google Flash', label: 'Google Flash', description: t('chat.models.googleFlash') },
  ];

  const selectedModelLabel = models.find(m => m.value === selectedModel)?.label || 'DeepSeek Chat';

  /**
   * Парсит команду обновления задачи (статус, время или дата)
   * Возвращает объект с taskTitle и updates, или null если команда не распознана
   */
  const parseUpdateCommand = (text: string): { taskTitle: string; updates: { status?: TaskStatus; time?: string; date?: CalendarDate } } | null => {
    // ВАЖНО: сначала проверяем, не является ли это командой создания задачи
    // Если это команда создания задачи, не обрабатываем как обновление
    // Учитываем все формы: "добавь", "добавить", "добавьте", "создай", "создать", "создайте", "сделай", "сделать" и т.д.
    // Также учитываем возможные слова между командой и "задачу": "запланировать выполнение задачи", "создать задачу", "добавить задачу" и т.д.
    // Используем более гибкий паттерн с .*? для захвата любых символов между командой и "задачу" (но не более 100 символов)
    // Учитываем, что перед командой могут быть приветствия: "Привет, сделай задачу"
    const createTaskKeywords1 = /(?:^|[\s,\.!?])(?:добавь(?:те)?|добавить|создай(?:те)?|создать|запланир(?:уй(?:те)?|овать)?|поставь(?:те)?|поставить|сделай(?:те)?|сделать|необходимо|прошу|пожалуйста)\s+.{0,100}?(?:задачу|задач|task)/i;
    // Также учитываем конструкции, где "задачу" идет первой, а команда в конце: "Задачу на пятницу не забудь поставить"
    const createTaskKeywords2 = /(?:задачу|задач|task)\s+.{0,100}?(?:не\s+забудь|забудь|поставь(?:те)?|поставить|создай(?:те)?|создать|добавь(?:те)?|добавить|сделай(?:те)?|сделать)/i;
    // Также учитываем конструкции типа "Не забудь про задачу": "Не забудь про задачу на четверг"
    const createTaskKeywords3 = /(?:не\s+забудь|забудь)\s+(?:про\s+)?(?:задачу|задач|task)/i;
    const isCreateCommand = createTaskKeywords1.test(text) || createTaskKeywords2.test(text) || createTaskKeywords3.test(text);
    console.log('[parseUpdateCommand] Checking create task keywords:', text);
    console.log('[parseUpdateCommand] Pattern 1 result:', createTaskKeywords1.test(text));
    console.log('[parseUpdateCommand] Pattern 2 result:', createTaskKeywords2.test(text));
    console.log('[parseUpdateCommand] Pattern 3 result:', createTaskKeywords3.test(text));
    console.log('[parseUpdateCommand] Final result:', isCreateCommand);
    if (isCreateCommand) {
      console.log('[parseUpdateCommand] Detected create task command, returning null');
      return null;
    }
    
    // Вспомогательная функция для очистки названия задачи от дат
    const cleanTaskTitle = (title: string): string => {
      return title
        .replace(/\s+(?:на|с)\s+\d{1,2}\s+(?:декабря|января|февраля|марта|апреля|мая|июня|июля|августа|сентября|октября|ноября|декабря)/gi, '')
        .replace(/\s+с\s+\d{1,2}\s+(?:декабря|января|февраля|марта|апреля|мая|июня|июля|августа|сентября|октября|ноября|декабря)/gi, '')
        .replace(/\s+\d{1,2}[./]\d{1,2}(?:[./]\d{2,4})?/g, '')
        .replace(/\s+на\s+другой/gi, '')
        .trim();
    };
    
    // Сначала проверяем команды переноса на другую дату (они более специфичны)
    // "перенеси задачу X с 21 декабря на 20 декабря" или "перенеси задачу X на 20 декабря"
    // Поддерживаем кавычки: "перенеси задачу "зарядка" с 21 декабря на 20 декабря"
    const dateMovePattern = /(?:перенеси|перенести|перемести|переместить)\s+(?:задачу|задач|task)?\s*(["']?)([^"']+?)\1(?:\s+с\s+\d{1,2}\s+(?:декабря|января|февраля|марта|апреля|мая|июня|июля|августа|сентября|октября|ноября|декабря))?\s+на\s+(\d{1,2})\s+(декабря|января|февраля|марта|апреля|мая|июня|июля|августа|сентября|октября|ноября|декабря)/i;
    const dateMoveMatch = text.match(dateMovePattern);
    if (dateMoveMatch) {
      let taskTitle = dateMoveMatch[2]?.trim();
      const dayStr = dateMoveMatch[3];
      const monthStr = dateMoveMatch[4];
      
      if (taskTitle && dayStr && monthStr) {
        // Очищаем название от дат и лишних слов
        taskTitle = cleanTaskTitle(taskTitle);
        if (!taskTitle) return null;
        
        const day = parseInt(dayStr, 10);
        const monthNames: Record<string, number> = {
          'января': 1, 'февраля': 2, 'марта': 3, 'апреля': 4, 'мая': 5, 'июня': 6,
          'июля': 7, 'августа': 8, 'сентября': 9, 'октября': 10, 'ноября': 11, 'декабря': 12,
        };
        const month = monthNames[monthStr.toLowerCase()];
        if (month && day) {
          const now = new Date();
          const targetDate = new CalendarDate(now.getFullYear(), month, day);
          return { taskTitle, updates: { date: targetDate } };
        }
      }
    }
    
    // Паттерны для изменения статуса
    const statusPatterns = [
      // "отметь задачу X как выполненную"
      /(?:отметь|отметить|пометь|пометить|сделай|сделать|поставь|поставить)\s+(?:задачу|задач|task)?\s*["']?([^"']+?)["']?\s+(?:как|в|на)\s+(?:выполненн?|завершенн?|готов|done|completed|finished)/i,
      // "измени статус задачи X на выполнено" или "на другой"
      /(?:измени|изменить|поменяй|поменять|смени|сменить)\s+статус\s+(?:задачи|задач|task)?\s*["']?([^"']+?)["']?\s+(?:на|в)\s+(?:выполненн?|завершенн?|готов|done|completed|finished|в\s+процессе|in\s+progress|в\s+работе|к\s+выполнению|todo|к\s+делу|другой|следующий)/i,
      // "задача X выполнена"
      /(?:задача|задач|task)\s*["']?([^"']+?)["']?\s+(?:выполненн?|завершенн?|готов|done|completed|finished)/i,
      // "X выполнена"
      /["']?([^"']+?)["']?\s+(?:выполненн?|завершенн?|готов|done|completed|finished)/i,
    ];
    
    // Паттерны для изменения времени
    const timePatterns = [
      // "поставь задаче X время 15:00"
      /(?:поставь|поставить|установи|установить|измени|изменить|поменяй|поменять|смени|сменить)\s+(?:задаче|задач|task)?\s*["']?([^"']+?)["']?\s+(?:время|time)\s+(?:на|в)?\s*(\d{1,2}:\d{2})/i,
      // "перенеси задачу X на 18:00" (только время, не дата)
      /(?:перенеси|перенести|перемести|переместить)\s+(?:задачу|задач|task)?\s*["']?([^"']+?)["']?\s+(?:на|в)\s+(\d{1,2}:\d{2})(?!\s+(?:декабря|января|февраля|марта|апреля|мая|июня|июля|августа|сентября|октября|ноября|декабря|\d{1,2}[./]\d{1,2}))/i,
      // "задача X в 15:00" - только если это НЕ команда создания
      // Этот паттерн будет проверяться только после проверки createTaskKeywordsBeforeTime
      /(?:задача|задач|task)\s*["']?([^"']+?)["']?\s+(?:в|на)\s+(\d{1,2}:\d{2})/i,
    ];
    
    // Проверяем паттерны статуса
    for (const pattern of statusPatterns) {
      const match = text.match(pattern);
      if (match) {
        let taskTitle = match[1]?.trim();
        if (!taskTitle) continue;
        
        // Очищаем название от дат
        taskTitle = cleanTaskTitle(taskTitle);
        if (!taskTitle) continue;
        
        // Определяем статус из текста
        const statusText = match[0].toLowerCase();
        let status: TaskStatus | undefined;
        
        if (statusText.includes('выполнен') || statusText.includes('завершен') || statusText.includes('готов') || 
            statusText.includes('done') || statusText.includes('completed') || statusText.includes('finished')) {
          status = 'completed';
        } else if (statusText.includes('в процессе') || statusText.includes('в работе') || 
                   statusText.includes('in progress')) {
          status = 'in-progress';
        } else if (statusText.includes('к выполнению') || statusText.includes('к делу') || 
                   statusText.includes('todo')) {
          status = 'todo';
        } else if (statusText.includes('другой') || statusText.includes('следующий')) {
          // Для "на другой" или "на следующий" используем специальный маркер
          // Фактическое переключение будет сделано в updateTaskByTitle на основе текущего статуса
          return { taskTitle, updates: { status: 'todo' as TaskStatus } }; // Маркер для переключения
        }
        
        if (status) {
          return { taskTitle, updates: { status } };
        }
      }
    }
    
    // Проверяем паттерны времени
    // ВАЖНО: перед проверкой паттернов времени еще раз проверяем, не является ли это командой создания
    // Это нужно, потому что паттерн времени может сработать раньше проверки createTaskKeywords
    // Учитываем, что перед командой могут быть приветствия: "Привет, сделай задачу"
    const createTaskKeywordsBeforeTime1 = /(?:^|[\s,\.!?])(?:добавь(?:те)?|добавить|создай(?:те)?|создать|запланир(?:уй(?:те)?|овать)?|поставь(?:те)?|поставить|сделай(?:те)?|сделать|необходимо|прошу|пожалуйста)\s+.{0,100}?(?:задачу|задач|task)/i;
    // Также учитываем конструкции, где "задачу" идет первой, а команда в конце: "Задачу на пятницу не забудь поставить"
    const createTaskKeywordsBeforeTime2 = /(?:задачу|задач|task)\s+.{0,100}?(?:не\s+забудь|забудь|поставь(?:те)?|поставить|создай(?:те)?|создать|добавь(?:те)?|добавить|сделай(?:те)?|сделать)/i;
    // Также учитываем конструкции типа "Не забудь про задачу": "Не забудь про задачу на четверг"
    const createTaskKeywordsBeforeTime3 = /(?:не\s+забудь|забудь)\s+(?:про\s+)?(?:задачу|задач|task)/i;
    if (createTaskKeywordsBeforeTime1.test(text) || createTaskKeywordsBeforeTime2.test(text) || createTaskKeywordsBeforeTime3.test(text)) {
      console.log('[parseUpdateCommand] Detected create task command before time patterns, returning null');
      return null;
    }
    
    for (const pattern of timePatterns) {
      const match = text.match(pattern);
      if (match) {
        const taskTitle = match[1]?.trim();
        const time = match[2]?.trim();
        if (taskTitle && time) {
          // Дополнительная проверка: если название задачи содержит слова "на" или "в" с днем недели или датой, это скорее всего команда создания
          if (taskTitle.match(/\b(?:на|в)\s+(?:понедельник|вторник|среду|четверг|пятницу|субботу|воскресенье|\d{1,2}\s+(?:декабря|января|февраля|марта|апреля|мая|июня|июля|августа|сентября|октября|ноября|декабря))/i)) {
            console.log('[parseUpdateCommand] Task title contains date, likely a create command, returning null');
            return null;
          }
          return { taskTitle, updates: { time } };
        }
      }
    }
    
    return null;
  };

  /**
   * Проверяет, связан ли запрос с планированием, задачами и событиями
   * Возвращает true, если запрос разрешён, false - если нужно отклонить
   */
  const isPlanningRelated = (text: string): boolean => {
    const lowerText = text.toLowerCase().trim();
    
    // Разрешаем приветственные и вежливые сообщения
    const greetingPatterns = [
      /^(привет|приветствую|здравствуй|здравствуйте|hi|hello|hey)$/i,
      /^(как\s+дела|как\s+поживаешь|как\s+жизнь|how\s+are\s+you|how\s+is\s+it\s+going)$/i,
      /^(что\s+ты\s+умеешь|что\s+можешь|что\s+ты\s+можешь|what\s+can\s+you\s+do|what\s+do\s+you\s+do)$/i,
      /^(расскажи\s+о\s+себе|tell\s+me\s+about\s+yourself)$/i,
      /^(спасибо|благодарю|thank\s+you|thanks)$/i,
      /^(хорошо|отлично|ok|okay|good|great)$/i,
      /^(помоги|помощь|help)$/i,
    ];
    
    // Проверяем, является ли сообщение приветственным
    for (const pattern of greetingPatterns) {
      if (pattern.test(lowerText)) {
        return true;
      }
    }
    
    // Разрешённые ключевые слова (планирование, задачи, события, продуктивность)
    const allowedKeywords = [
      // Планирование
      'план', 'планир', 'спланир', 'расписан', 'календар', 'неделя', 'день', 'месяц',
      'plan', 'schedule', 'calendar', 'week', 'day', 'month',
      // Задачи
      'задача', 'задач', 'todo', 'task', 'дело', 'дел',
      // События
      'событие', 'событ', 'встреч', 'встреча', 'event', 'meeting',
      // Продуктивность и анализ
      'продуктивн', 'итог', 'итоги', 'анализ', 'проанализ', 'подведи', 'подвести',
      'productivity', 'summary', 'summarize', 'analyze', 'analysis',
      // Цели и приоритеты
      'цель', 'цели', 'приоритет', 'сосредото', 'фокус', 'focus', 'goal', 'priority',
      // Время и даты
      'сегодня', 'завтра', 'послезавтра', 'today', 'tomorrow',
      // Помощь в планировании
      'совет', 'advice', 'рекоменд', 'recommend',
    ];
    
    // Запрещённые ключевые слова (не связанные с планированием)
    const forbiddenKeywords = [
      // Математика и примеры
      'пример', 'решить', 'решение', 'уравнен', 'математик', 'example', 'solve', 'equation', 'math',
      // Написание текстов
      'эссе', 'сочинен', 'напиши', 'написать', 'текст', 'essay', 'write', 'text',
      // Рецепты и кулинария
      'рецепт', 'пирог', 'готов', 'кухн', 'recipe', 'cook', 'baking', 'cake',
      // Программирование
      'код', 'программ', 'алгоритм', 'code', 'program', 'algorithm',
      // Общие вопросы
      'что такое', 'кто такой', 'объясни', 'explain', 'what is', 'who is',
      // Другие нерелевантные темы
      'переведи', 'translate', 'стих', 'poem', 'история', 'history',
    ];
    
    // Проверяем запрещённые ключевые слова
    for (const keyword of forbiddenKeywords) {
      if (lowerText.includes(keyword)) {
        return false;
      }
    }
    
    // Проверяем разрешённые ключевые слова
    for (const keyword of allowedKeywords) {
      if (lowerText.includes(keyword)) {
        return true;
      }
    }
    
    // Если нет явных ключевых слов, но есть упоминания дат/времени - разрешаем
    const hasDateOrTime = /\b(сегодня|завтра|послезавтра|today|tomorrow|\d{1,2}[./]\d{1,2}|в\s+\d+|at\s+\d+)\b/i.test(text);
    if (hasDateOrTime) {
      return true;
    }
    
    // По умолчанию отклоняем, если нет явных признаков связи с планированием
    return false;
  };

  const handleSend = async () => {
    if (!inputValue.trim() || isLoading) return;

    const userInput = inputValue.trim();
    console.log('[AIChatPanel] handleSend called with:', userInput);

    // Guests can view the UI, but any action requires auth
    if (!requireAuth('register')) {
      console.log('[AIChatPanel] Auth check failed');
      return;
    }

    // ВАЖНО: Проверяем лимит модели ПЕРЕД любыми действиями (создание задач, обновление задач, AI запросы)
    const modelLimitCheck = await checkRateLimit(userInput.length, user?.uid, selectedModel, language);
    if (!modelLimitCheck.allowed) {
      // Проверяем, это действительно лимит модели (а не дневной лимит)
      const limitCheckWithoutModel = await checkRateLimit(userInput.length, user?.uid, undefined, language);
      const isModelLimit = modelLimitCheck.reason?.toLowerCase().includes('model') || 
                          modelLimitCheck.reason?.toLowerCase().includes('модел') ||
                          (limitCheckWithoutModel.allowed && !modelLimitCheck.allowed);
      
      if (isModelLimit) {
        // Это лимит модели - показываем сообщение от ассистента
        const userMessage: ChatMessage = {
          id: genId(),
          role: 'user',
          content: userInput,
        };
        setMessages((prev) => [...prev, userMessage]);
        setInputValue('');
        
        const limitMessage: ChatMessage = {
          id: genId(),
          role: 'assistant',
          content: modelLimitCheck.reason || (language === 'ru' 
            ? 'Лимит исчерпан для этой модели (5 запросов всего). Попробуйте другую модель или [перейдите на Plus](#upgrade-to-plus).'
            : 'Limit reached for this model (5 requests total). Try another model or [upgrade to Plus](#upgrade-to-plus).'),
        };
        setMessages((prev) => [...prev, limitMessage]);
        
        // Сохраняем сообщение асинхронно
        const baseMessages = [...messages, userMessage];
        upsertChat({
          title: userInput.slice(0, 30) || 'New chat',
          preview: userInput.slice(0, 50),
          messages: [...baseMessages, limitMessage],
        }).catch(console.error);
        
        return;
      }
      // Если это не лимит модели, продолжаем обычную обработку
    }

    // БЫСТРАЯ ПРОВЕРКА: если в сообщении есть слово "задача" - сразу пытаемся создать задачу без AI
    // Ищем любое из ключевых слов (более гибкий поиск)
    // Расширенный список: задача, запланировать, поставить, напоминание, напоминалка, напомни, запиши, необходимо, прошу, сделай, не забудь
    const hasTaskKeyword = /(задача|task|добавь|создай|добавить|создать|add|create|запланир|планирую|планируешь|планирует|планируют|постав|напоминани|напомни|запиши|записать|необходимо|прошу|пожалуйста|сделай|сделать|не\s+забудь|забудь\s+про|назначена|назначен|назначено|хочу|хотеть)/i.test(userInput);
    console.log('[AIChatPanel] hasTaskKeyword:', hasTaskKeyword, 'for input:', userInput);
    
    // Получаем текущую дату и время для правильной обработки относительных дат
    const currentDate = new Date();
    
    // Проверяем команды обновления задачи
    const updateCommand = parseUpdateCommand(userInput);
    console.log('[AIChatPanel] updateCommand:', updateCommand);
    
    // Проверяем лимиты ПЕРЕД отправкой (кроме команд создания/обновления задач)
    // Парсим задачу один раз, чтобы не делать это дважды
    const parsedTaskBeforeCheck = parseTaskCommand(userInput, currentDate);
    console.log('[AIChatPanel] parsedTaskBeforeCheck:', parsedTaskBeforeCheck);
    
    // Если распознана дата, это тоже задача (даже без ключевых слов)
    const hasDate = parsedTaskBeforeCheck?.date !== undefined && parsedTaskBeforeCheck?.date !== null;
    console.log('[AIChatPanel] hasDate:', hasDate);
    if (!parsedTaskBeforeCheck?.date && !updateCommand) {
      // Только для обычных AI-запросов проверяем лимиты
      // Проверяем дневной лимит и другие ограничения (но не лимит модели - его проверим позже)
      const limitCheckWithoutModel = await checkRateLimit(userInput.length, user?.uid, undefined, language);
      const modelLimitCheck = await checkRateLimit(userInput.length, user?.uid, selectedModel, language);
      
      if (!limitCheckWithoutModel.allowed) {
        // Если проверка без модели не прошла, но проверка с моделью прошла - значит это не лимит модели
        // Блокируем отправку только если это не лимит модели
        if (modelLimitCheck.allowed) {
          toast.error(limitCheckWithoutModel.reason || (language === 'ru' ? 'Лимит превышен' : 'Rate limit exceeded'));
          return;
        }
        // Если обе проверки не прошли, проверяем причину
        // Если причина содержит "model" или "модел" - это лимит модели, разрешаем отправку
        const isModelLimit = modelLimitCheck.reason?.toLowerCase().includes('model') || 
                            modelLimitCheck.reason?.toLowerCase().includes('модел') ||
                            (limitCheckWithoutModel.reason !== modelLimitCheck.reason);
        if (!isModelLimit) {
          // Это не лимит модели, блокируем отправку
          toast.error(limitCheckWithoutModel.reason || (language === 'ru' ? 'Лимит превышен' : 'Rate limit exceeded'));
          return;
        }
        // Если это лимит модели, разрешаем отправку - ответим сообщением о лимите вместо вызова AI
      }
    }

    const userMessage: ChatMessage = {
      id: genId(),
      role: 'user',
      content: userInput,
    };

    const baseMessages = [...messages, userMessage];
    setMessages((prev) => [...prev, userMessage]);
    setInputValue('');
    setIsLoading(true);

    // Обновляем счетчик только для AI-запросов (не для команд создания/обновления задач)
    if (!parsedTaskBeforeCheck?.date && !updateCommand) {
      recordMessage(selectedModel);
      const remaining = await getMessagesRemaining(user?.uid, selectedModel);
      setMessagesRemaining(remaining);
      // Обновляем счетчик для текущей модели в общем объекте
      setModelRemainingCounts(prev => ({
        ...prev,
        [selectedModel]: remaining
      }));
    }

    // Объявляем loadingMessageId здесь, чтобы он был доступен в catch
    let loadingMessageId: string | null = null;

    try {
      // БЫСТРАЯ ОБРАБОТКА: проверяем команды обновления задачи (статус или время)
      if (updateCommand && onUpdateTaskRef?.current) {
        const success = await onUpdateTaskRef.current(updateCommand.taskTitle, updateCommand.updates);
        
        setIsLoading(false);
        const responseMessage = success
          ? (language === 'ru'
              ? `Я ${updateCommand.updates.status 
                  ? `изменил статус задачи "${updateCommand.taskTitle}" на ${updateCommand.updates.status === 'completed' ? 'выполнено' : updateCommand.updates.status === 'in-progress' ? 'в процессе' : 'к выполнению'}`
                  : `установил время для задачи "${updateCommand.taskTitle}" на ${updateCommand.updates.time}`}`
              : `I ${updateCommand.updates.status 
                  ? `changed the status of task "${updateCommand.taskTitle}" to ${updateCommand.updates.status}`
                  : `set the time for task "${updateCommand.taskTitle}" to ${updateCommand.updates.time}`}`)
          : (language === 'ru'
              ? `Не удалось найти задачу "${updateCommand.taskTitle}"`
              : `Could not find task "${updateCommand.taskTitle}"`);
        
        const assistantMessage: ChatMessage = {
          id: genId(),
          role: 'assistant' as const,
          content: responseMessage,
        };
        
        setMessages((prev) => [...prev, assistantMessage]);
        
        // Сохраняем чат асинхронно
        upsertChat({
          title: userInput.slice(0, 30) || 'New chat',
          preview: userInput.slice(0, 50),
          messages: [...baseMessages, assistantMessage],
        }).catch(console.error);
        
        return;
      }
      
      // БЫСТРАЯ ОБРАБОТКА: если в сообщении есть слово "задача" или распознана дата — сразу создаём задачу без AI
      // НО только если это НЕ команда обновления (updateCommand уже обработан выше)
      // Используем уже распарсенную задачу (или парсим снова, если не делали это раньше)
      const parsedTask = parsedTaskBeforeCheck || parseTaskCommand(userInput, currentDate);
      console.log('[AIChatPanel] parsedTask for task creation:', parsedTask);
      // Проверяем, есть ли дата в распарсенной задаче
      const hasDateInParsedTask = parsedTask?.date !== undefined && parsedTask?.date !== null;
      console.log('[AIChatPanel] Will create task?', (parsedTask || hasTaskKeyword || hasDateInParsedTask) && !updateCommand);
      
      // Если распарсили задачу с датой ИЛИ есть ключевое слово "задача" ИЛИ распознана дата — создаём задачу сразу без AI
      // Но только если это не команда обновления
      // ВАЖНО: создаем задачу даже если дата не распознана, но есть ключевое слово "задача"
      // Также создаем задачу если распознана дата, даже без ключевых слов (например, "завтра в 19 00 посмотреть фильм")
      if ((parsedTask || hasTaskKeyword || hasDateInParsedTask) && !updateCommand) {
        console.log('[AIChatPanel] Attempting to create task...');
        if (!onAddTaskRef?.current) {
          console.log('[AIChatPanel] ERROR: onAddTaskRef.current is null!');
          setIsLoading(false);
          setMessages((prev) => [
            ...prev,
            {
              id: genId(),
              role: 'assistant',
              content: language === 'ru' ? 'Не удалось добавить задачу.' : 'Failed to add the task.',
            },
          ]);
          return;
        }

        // Если дата не распознана, но есть ключевое слово - используем null (задача без даты)
        // Если дата распознана - используем её
        const taskDate = parsedTask?.date || null;
        
        // Извлекаем название задачи: сначала из parsedTask, если нет - из userInput
        let taskTitle: string;
        if (parsedTask?.title) {
          taskTitle = parsedTask.title;
        } else {
          // Убираем команды создания задачи из начала текста
          taskTitle = userInput
            .replace(/^(создай(те)?\s+задачу|создать\s+задачу|добавь(те)?\s+задачу|добавь(те)?\s+задача|add\s+task|create\s+task)\s*/i, '')
            .replace(/\b(задача|task)\b/gi, '')
            .replace(/^\s*[-–—:]\s*/, '')
            .trim();
          
          // Если после удаления команд ничего не осталось, но есть дата - используем дефолтное название
          if (!taskTitle) {
            if (taskDate) {
              taskTitle = 'Задача'; // Дефолтное название для задач с датой но без описания
            } else {
              // Если нет даты и нет названия - используем весь текст
              taskTitle = userInput.trim();
            }
          }
        }

        // Вызываем функцию создания задачи
        console.log('[AIChatPanel] Task details:', { taskTitle, taskDate, time: parsedTask?.time });
        if (taskTitle) {
          console.log('[AIChatPanel] Calling onAddTaskRef.current with:', { taskTitle, taskDate, time: parsedTask?.time });
          onAddTaskRef.current(taskTitle, taskDate, parsedTask?.time);
          console.log('[AIChatPanel] onAddTaskRef.current called successfully');
        } else {
          console.log('[AIChatPanel] ERROR: taskTitle is empty!');
          setIsLoading(false);
          setMessages((prev) => [
            ...prev,
            {
              id: genId(),
              role: 'assistant',
              content: language === 'ru' ? 'Не удалось определить название задачи.' : 'Failed to determine task title.',
            },
          ]);
          return;
        }

        // Форматируем дату для ответа
        let responseMessage: string;
        if (taskDate) {
          const formattedDate = language === 'ru' 
            ? `${String(taskDate.day).padStart(2, '0')}.${String(taskDate.month).padStart(2, '0')}.${taskDate.year}`
            : formatDateForResponse(taskDate, locale);
          responseMessage = language === 'ru'
            ? `Я добавил "${taskTitle}" на ${formattedDate}`
            : `I added "${taskTitle}" on ${formattedDate}`;
        } else {
          responseMessage = language === 'ru'
            ? `Я добавил "${taskTitle}"`
            : `I added "${taskTitle}"`;
        }

        setIsLoading(false);
        const assistantMessage = {
          id: genId(),
          role: 'assistant' as const,
          content: responseMessage,
        };
        
        setMessages((prev) => [...prev, assistantMessage]);

        // Сохраняем чат асинхронно, не блокируя UI
        upsertChat({
          title: userInput.slice(0, 30) || 'New chat',
          preview: userInput.slice(0, 50),
          messages: [...baseMessages, assistantMessage],
        }).catch(console.error);

        return;
      }

      // ПРОВЕРКА ПРИВЕТСТВИЯ: если это приветствие, представляемся
      const lowerInput = userInput.toLowerCase().trim();
      const greetingPatterns = [
        /^(привет|приветствую|здравствуй|здравствуйте|hi|hello|hey)$/i,
        /^(как\s+дела|как\s+поживаешь|как\s+жизнь|how\s+are\s+you|how\s+is\s+it\s+going)$/i,
        /^(что\s+ты\s+умеешь|что\s+можешь|что\s+ты\s+можешь|what\s+can\s+you\s+do|what\s+do\s+you\s+do)$/i,
        /^(расскажи\s+о\s+себе|tell\s+me\s+about\s+yourself)$/i,
      ];
      
      const isGreeting = greetingPatterns.some(pattern => pattern.test(lowerInput));
      
      if (isGreeting) {
        setIsLoading(false);
        const greetingResponse: ChatMessage = {
          id: genId(),
          role: 'assistant',
          content: language === 'ru'
            ? `Привет! Я ваш AI-ассистент по планированию и продуктивности. Я помогаю управлять задачами, планировать события и анализировать вашу продуктивность. Чем могу помочь?`
            : `Hello! I'm your AI assistant for planning and productivity. I help manage tasks, schedule events, and analyze your productivity. How can I help you?`,
        };
        setMessages((prev) => [...prev, greetingResponse]);
        
        // Сохраняем приветствие асинхронно
        upsertChat({
          title: userInput.slice(0, 30) || 'New chat',
          preview: userInput.slice(0, 50),
          messages: [...baseMessages, greetingResponse],
        }).catch(console.error);

        return;
      }

      // ПРОВЕРКА ТЕМАТИКИ: отклоняем запросы, не связанные с планированием
      if (!isPlanningRelated(userInput)) {
        setIsLoading(false);
        const rejectionMessage: ChatMessage = {
          id: genId(),
          role: 'assistant',
          content: language === 'ru'
            ? 'Я специализируюсь только на планировании задач, событий и анализе продуктивности. Задайте вопрос о вашем расписании, задачах или планах.'
            : 'I specialize only in task planning, events, and productivity analysis. Please ask about your schedule, tasks, or plans.',
        };
        setMessages((prev) => [...prev, rejectionMessage]);
        
        // Сохраняем отказ асинхронно
        upsertChat({
          title: userInput.slice(0, 30) || 'New chat',
          preview: userInput.slice(0, 50),
          messages: [...baseMessages, rejectionMessage],
        }).catch(console.error);

        return;
      }

      // Создаем временное сообщение с анимацией "обдумывания"
      loadingMessageId = genId();
      const loadingMessage: ChatMessage = {
        id: loadingMessageId,
        role: 'assistant',
        content: 'thinking', // Специальное значение для отображения анимации
      };
      setMessages((prev) => [...prev, loadingMessage]);

      // Отправляем запрос к AI API напрямую
      // Передаем всю историю сообщений для поддержки контекста всего чата
      // Исключаем служебные сообщения типа 'thinking' и сообщения загрузки
      // Используем все сообщения из текущего чата для полного контекста
      const conversationHistory = messages
        .filter((msg) => {
          // Исключаем служебные сообщения
          if (msg.content === 'thinking') return false;
          return true;
        })
        .map((msg) => ({
          role: msg.role,
          content: msg.content,
        }));

      // Проверяем, является ли это специальным запросом (планирование недели, анализ продуктивности, фокус)
      const isProductivityAnalysis = userInput === t('chat.suggestions.summary') || 
                                     /подведи\s+итог|проанализ.*продуктивн|итог.*сегодня/i.test(userInput);
      const isWeekPlanning = userInput === t('chat.suggestions.planWeek') || 
                            /спланир.*недел|планир.*недел|план.*недел/i.test(userInput);
      const isImportantFocus = userInput === t('chat.suggestions.importantFocus') || 
                              /на\s+чем.*сосредото|что.*важн.*сейчас|главн.*приоритет/i.test(userInput);
      
      // Всегда загружаем задачи пользователя для персонализированных ответов
      let tasksContext: Array<{ title: string; status?: string; time?: string; date?: string }> | undefined;
      let enhancedMessage = userInput;
      
      if (user?.uid) {
        try {
          const allTasks = loadTasksFromCache(user.uid) || [];
          const todayDate = today(getLocalTimeZone());
          
          // Если это запрос на планирование недели, используем специальную логику
          if (isWeekPlanning) {
            try {
              const weekStart = startOfWeek(todayDate, locale);
              const weekEnd = weekStart.add({ days: 6 });
              
              const weekTasks = allTasks.filter(task => {
                if (!task.date) return false;
                return task.date.compare(weekStart) >= 0 && task.date.compare(weekEnd) <= 0;
              });
              
              const weekAnalysis = analyzeWeek(weekTasks, weekStart, weekEnd);
              
              const currentTime = new Date().toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
              const todayJsDate = todayDate.toDate(getLocalTimeZone());
              const currentDateFormatted = new Intl.DateTimeFormat(locale, { 
                weekday: 'long', 
                year: 'numeric', 
                month: 'long', 
                day: 'numeric' 
              }).format(todayJsDate);
              
              const weekStartJsDate = weekStart.toDate(getLocalTimeZone());
              const weekEndJsDate = weekEnd.toDate(getLocalTimeZone());
              const weekStartFormatted = new Intl.DateTimeFormat(locale, { 
                weekday: 'long', 
                year: 'numeric', 
                month: 'long', 
                day: 'numeric' 
              }).format(weekStartJsDate);
              const weekEndFormatted = new Intl.DateTimeFormat(locale, { 
                weekday: 'long', 
                year: 'numeric', 
                month: 'long', 
                day: 'numeric' 
              }).format(weekEndJsDate);
              
              const isRussian = language === 'ru';
              const weekPlanningText = isRussian
                ? `Помоги мне спланировать эту неделю (${weekStartFormatted} - ${weekEndFormatted}). Сейчас ${currentDateFormatted}, время ${currentTime}.`
                : `Help me plan this week (${weekStartFormatted} - ${weekEndFormatted}). Today is ${currentDateFormatted}, current time ${currentTime}.`;
              
              const tasksByDayText = weekAnalysis.tasksPerDay
                .map(day => {
                  if (day.tasks === 0) return null;
                  const tasksList = day.tasksList.map(t => {
                    const status = t.status === 'completed' ? '✅' : 
                                   t.status === 'in-progress' ? '🔄' : '📋';
                    const timeInfo = t.time ? ` (${t.time})` : '';
                    return `  ${status} ${t.title}${timeInfo}`;
                  }).join('\n');
                  return `${day.dayName} (${day.dateObj.day}.${day.dateObj.month}.${day.dateObj.year}):\n${tasksList}`;
                })
                .filter(Boolean)
                .join('\n\n');
              
              const statsText = isRussian
                ? `=== СТАТИСТИКА НА НЕДЕЛЮ ===
Всего задач: ${weekAnalysis.totalTasks}
✅ Выполнено: ${weekAnalysis.completedCount}
🔄 В процессе: ${weekAnalysis.inProgressCount}
📋 К выполнению: ${weekAnalysis.todoCount}
⏰ С указанным временем: ${weekAnalysis.tasksWithTimeCount}
📅 Без даты: ${weekAnalysis.tasksWithoutDateCount}`
                : `=== WEEK STATISTICS ===
Total tasks: ${weekAnalysis.totalTasks}
✅ Completed: ${weekAnalysis.completedCount}
🔄 In progress: ${weekAnalysis.inProgressCount}
📋 To do: ${weekAnalysis.todoCount}
⏰ With time: ${weekAnalysis.tasksWithTimeCount}
📅 Without date: ${weekAnalysis.tasksWithoutDateCount}`;
              
              const instructionText = isRussian
                ? `=== ИНСТРУКЦИЯ ===
Проанализируй задачи на эту неделю и создай оптимальный план:

1. ОЦЕНКА НАГРУЗКИ:
   - Проанализируй распределение задач по дням
   - Определи дни с перегрузкой (слишком много задач)
   - Определи свободные дни

2. ПРИОРИТИЗАЦИЯ:
   - Выдели высокоприоритетные задачи (с временем, важные)
   - Определи задачи, которые можно перенести
   - Предложи оптимальное распределение по дням

3. РАСПРЕДЕЛЕНИЕ ЗАДАЧ:
   - Распредели задачи по дням недели с учетом:
     * Приоритета задач
     * Времени выполнения (если указано)
     * Равномерной нагрузки
   - Предложи конкретный план на каждый день

4. РЕКОМЕНДАЦИИ:
   - Укажи дни, когда нужно быть особенно продуктивным
   - Предложи, какие задачи можно объединить или выполнить вместе
   - Предупреди о возможных рисках (перегрузка, конфликты времени)

5. ИТОГОВЫЙ ПЛАН:
   - Создай структурированный план на неделю
   - Для каждого дня укажи ключевые задачи
   - Предложи временные слоты для важных задач

ВАЖНО:
- Учитывай текущую дату: ${currentDateFormatted} (${currentTime})
- Не переноси задачи, которые уже запланированы на конкретные дни
- Предлагай реалистичное распределение нагрузки
- Будь конкретным - указывай названия задач из списка выше`
                : `=== INSTRUCTIONS ===
Analyze tasks for this week and create an optimal plan:

1. LOAD ASSESSMENT:
   - Analyze task distribution by day
   - Identify overloaded days (too many tasks)
   - Identify free days

2. PRIORITIZATION:
   - Highlight high-priority tasks (with time, important)
   - Identify tasks that can be moved
   - Suggest optimal distribution by days

3. TASK DISTRIBUTION:
   - Distribute tasks by day of week considering:
     * Task priority
     * Execution time (if specified)
     * Even workload
   - Suggest a specific plan for each day

4. RECOMMENDATIONS:
   - Indicate days when you need to be especially productive
   - Suggest which tasks can be combined or done together
   - Warn about possible risks (overload, time conflicts)

5. FINAL PLAN:
   - Create a structured weekly plan
   - For each day, indicate key tasks
   - Suggest time slots for important tasks

IMPORTANT:
- Consider current date: ${currentDateFormatted} (${currentTime})
- Don't move tasks that are already scheduled for specific days
- Suggest realistic workload distribution
- Be specific - mention task names from the list above`;
              
              enhancedMessage = `${weekPlanningText}

${statsText}

=== ЗАДАЧИ ПО ДНЯМ НЕДЕЛИ ===
${tasksByDayText || (isRussian ? 'Нет задач на эту неделю' : 'No tasks for this week')}

${instructionText}`;
              
              // Формируем контекст задач на неделю
              tasksContext = weekTasks.map(task => ({
                title: task.title,
                status: task.status,
                time: task.time,
                date: task.date?.toString() || 'без даты',
              }));
              
              const stats = {
                todayCount: weekAnalysis.tasksPerDay.find(d => isSameDay(d.dateObj, todayDate))?.tasks || 0,
                pendingCount: weekAnalysis.tasksWithoutDateCount,
                upcomingCount: weekAnalysis.totalTasks,
                totalCount: allTasks.length,
                completedToday: weekAnalysis.completedCount,
                inProgressToday: weekAnalysis.inProgressCount,
                todoToday: weekAnalysis.todoCount,
              };
              
              (tasksContext as any).stats = stats;
            } catch (weekError) {
              console.error('[Week Planning] Error in handleSend:', weekError);
            }
          }
          // Если это запрос на анализ продуктивности
          else if (isProductivityAnalysis) {
            try {
              const todayTasks = allTasks.filter(task => {
                if (!task.date) return false;
                return isSameDay(task.date, todayDate);
              });
              
              const analysis = analyzeTodayProductivity(todayTasks);
              
              const currentTime = new Date().toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
              const todayJsDate = todayDate.toDate(getLocalTimeZone());
              const currentDateFormatted = new Intl.DateTimeFormat(locale, { 
                weekday: 'long', 
                year: 'numeric', 
                month: 'long', 
                day: 'numeric' 
              }).format(todayJsDate);
              
              const isRussian = language === 'ru';
              const summaryText = isRussian 
                ? `Подведи итоги за сегодня (${currentDateFormatted}, сейчас ${currentTime}) и проанализируй мою продуктивность.`
                : `Summarize today's progress (${currentDateFormatted}, current time ${currentTime}) and analyze my productivity.`;
              
              const statsHeader = isRussian ? '=== СТАТИСТИКА ЗА СЕГОДНЯ ===' : '=== TODAY\'S STATISTICS ===';
              const totalText = isRussian ? 'Всего задач:' : 'Total tasks:';
              const completedText = isRussian ? 'Выполнено:' : 'Completed:';
              const inProgressText = isRussian ? 'В процессе:' : 'In progress:';
              const todoText = isRussian ? 'К выполнению:' : 'To do:';
              const completionRateText = isRussian ? 'Процент выполнения:' : 'Completion rate:';
              const productivityScoreText = isRussian ? 'Оценка продуктивности:' : 'Productivity score:';
              
              // Формируем строку с оценкой продуктивности
              const productivityScoreLine = analysis.productivityScore !== null 
                ? `⭐ ${productivityScoreText} ${analysis.productivityScore}/10`
                : `⭐ ${productivityScoreText} ${isRussian ? 'Нет задач для оценки' : 'No tasks to evaluate'}`;
              
              const completedHeader = isRussian ? '=== ВЫПОЛНЕННЫЕ ЗАДАЧИ ===' : '=== COMPLETED TASKS ===';
              const inProgressHeader = isRussian ? '=== ЗАДАЧИ В ПРОЦЕССЕ ===' : '=== TASKS IN PROGRESS ===';
              const todoHeader = isRussian ? '=== НЕВЫПОЛНЕННЫЕ ЗАДАЧИ ===' : '=== UNCOMPLETED TASKS ===';
              const delayedHeader = isRussian 
                ? '⚠️ ЗАДЕРЖАННЫЕ ЗАДАЧИ (время прошло, но не выполнены):'
                : '⚠️ DELAYED TASKS (time has passed but not completed):';
              const upcomingHeader = isRussian 
                ? '⏰ ЗАДАЧИ, КОТОРЫЕ ЕЩЕ МОЖНО ВЫПОЛНИТЬ СЕГОДНЯ (время еще не наступило):'
                : '⏰ TASKS THAT CAN STILL BE DONE TODAY (time has not come yet):';
              
              const instructionHeader = isRussian ? '=== ИНСТРУКЦИЯ ===' : '=== INSTRUCTIONS ===';
              const instructionText = isRussian
                ? `ВАЖНО: ТЕКУЩЕЕ ВРЕМЯ: ${currentTime}. Учитывай это при анализе!

Проанализируй мою продуктивность за сегодня и дай:
1. Краткую оценку дня (2-3 предложения)
2. Что было сделано хорошо
3. Что можно улучшить
4. Конкретные рекомендации:
   - Для СЕГОДНЯ: укажи задачи из раздела "⏰ ЗАДАЧИ, КОТОРЫЕ ЕЩЕ МОЖНО ВЫПОЛНИТЬ СЕГОДНЯ" - их нужно выполнить СЕГОДНЯ, а не переносить на завтра!
   - Для ЗАВТРА: укажи только задачи из раздела "⚠️ ЗАДЕРЖАННЫЕ ЗАДАЧИ" (время которых уже прошло) или задачи без времени, которые точно не могут быть выполнены сегодня
${analysis.productivityScore !== null ? `5. Оценку продуктивности с комментарием (${analysis.productivityScore}/10)` : '5. Объясни, почему сегодня нет задач и дай рекомендации по планированию'}

КРИТИЧЕСКИ ВАЖНО:
- Задачи с временем, которое ЕЩЕ НЕ НАСТУПИЛО (из раздела "⏰ ЗАДАЧИ, КОТОРЫЕ ЕЩЕ МОЖНО ВЫПОЛНИТЬ СЕГОДНЯ"), должны оставаться на СЕГОДНЯ, а не переноситься на завтра!
- Текущее время: ${currentTime} - используй это для определения, какие задачи еще можно выполнить сегодня
- Рекомендации на завтра должны касаться ТОЛЬКО задач, время которых уже прошло или которые точно не могут быть выполнены сегодня

Будь конкретным, указывай названия задач из списка выше. Будь кратким и по делу (максимум 5-6 предложений).`
                : `IMPORTANT: CURRENT TIME: ${currentTime}. Consider this when analyzing!

Analyze my productivity for today and provide:
1. Brief assessment of the day (2-3 sentences)
2. What was done well
3. What can be improved
4. Specific recommendations:
   - For TODAY: mention tasks from "⏰ TASKS THAT CAN STILL BE DONE TODAY" section - they should be done TODAY, not moved to tomorrow!
   - For TOMORROW: mention only tasks from "⚠️ DELAYED TASKS" section (time has passed) or tasks without time that definitely cannot be done today
${analysis.productivityScore !== null ? `5. Productivity score with comment (${analysis.productivityScore}/10)` : '5. Explain why there are no tasks today and provide planning recommendations'}

CRITICALLY IMPORTANT:
- Tasks with time that HAS NOT YET COME (from "⏰ TASKS THAT CAN STILL BE DONE TODAY" section) should remain for TODAY, not be moved to tomorrow!
- Current time: ${currentTime} - use this to determine which tasks can still be done today
- Recommendations for tomorrow should concern ONLY tasks whose time has already passed or that definitely cannot be done today

Be specific, mention task names from the list above. Be brief and to the point (maximum 5-6 sentences).`;
              
              enhancedMessage = `${summaryText}

${statsHeader}
${totalText} ${analysis.totalTasks}
✅ ${completedText} ${analysis.completedCount}
🔄 ${inProgressText} ${analysis.inProgressCount}
📋 ${todoText} ${analysis.todoCount}
${analysis.totalTasks > 0 ? `📊 ${completionRateText} ${analysis.completionRate}%` : ''}
${productivityScoreLine}

${analysis.completedTasks.length > 0 ? `\n${completedHeader}\n${analysis.completedTasks.map((t, i) => `${i + 1}. ${t.title}${t.time ? ` (${t.time})` : ''}`).join('\n')}` : ''}

${analysis.inProgressTasks.length > 0 ? `\n${inProgressHeader}\n${analysis.inProgressTasks.map((t, i) => `${i + 1}. ${t.title}${t.time ? ` (${t.time})` : ''}`).join('\n')}` : ''}

${analysis.todoTasks.length > 0 ? `\n${todoHeader}\n${analysis.todoTasks.map((t, i) => `${i + 1}. ${t.title}${t.time ? ` (${t.time})` : ''}`).join('\n')}` : ''}

${analysis.delayedTasks.length > 0 ? `\n${delayedHeader}\n${analysis.delayedTasks.map((t, i) => `${i + 1}. ${t.title} (${t.time})`).join('\n')}` : ''}

${analysis.upcomingTasks.length > 0 ? `\n${upcomingHeader}\n${analysis.upcomingTasks.map((t, i) => `${i + 1}. ${t.title} (${t.time})`).join('\n')}` : ''}

${instructionHeader}
${instructionText}`;
              
              tasksContext = todayTasks.map(task => ({
                title: task.title,
                status: task.status,
                time: task.time,
                date: task.date?.toString() || 'без даты',
              }));
              
              const stats = {
                todayCount: todayTasks.length,
                pendingCount: 0,
                upcomingCount: 0,
                totalCount: allTasks.length,
                completedToday: analysis.completedCount,
                inProgressToday: analysis.inProgressCount,
                todoToday: analysis.todoCount,
              };
              
              (tasksContext as any).stats = stats;
            } catch (analysisError) {
              console.error('[Productivity Analysis] Error in handleSend:', analysisError);
            }
          }
          // Если это запрос на определение приоритетов
          else if (isImportantFocus) {
            try {
              const todayTasks = allTasks.filter(task => {
                if (!task.date) return false;
                return isSameDay(task.date, todayDate);
              });
              
              const upcomingTasks = allTasks.filter(task => {
                if (!task.date) return false;
                const taskDate = task.date;
                if (taskDate.year > todayDate.year) return true;
                if (taskDate.year < todayDate.year) return false;
                if (taskDate.month > todayDate.month) return true;
                if (taskDate.month < todayDate.month) return false;
                const daysDiff = taskDate.day - todayDate.day;
                return daysDiff > 0 && daysDiff <= 2;
              });
              
              const focusAnalysis = analyzeFocusPriorities(todayTasks, upcomingTasks);
              
              const currentTime = new Date().toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
              const todayJsDate = todayDate.toDate(getLocalTimeZone());
              const currentDateFormatted = new Intl.DateTimeFormat(locale, { 
                weekday: 'long', 
                year: 'numeric', 
                month: 'long', 
                day: 'numeric' 
              }).format(todayJsDate);
              
              const isRussian = language === 'ru';
              const focusText = isRussian
                ? `Скажи, на чем важнее всего сосредоточиться прямо сейчас (${currentDateFormatted}, время ${currentTime}).`
                : `Tell me what is most important to focus on right now (${currentDateFormatted}, time ${currentTime}).`;
              
              const urgentSection = focusAnalysis.urgentTasks.length > 0
                ? (isRussian ? '🚨 СРОЧНЫЕ ЗАДАЧИ (время прошло, но не выполнены):' : '🚨 URGENT TASKS (time has passed but not completed):') +
                  '\n' + focusAnalysis.urgentTasks.map((item, i) => 
                    `${i + 1}. ${item.task.title}${item.task.time ? ` (${item.task.time})` : ''} - ${item.reason}`
                  ).join('\n')
                : '';
              
              const stuckSection = focusAnalysis.stuckTasks.length > 0
                ? (isRussian ? '⚠️ ЗАВИСШИЕ ЗАДАЧИ (в процессе слишком долго, 3+ часа):' : '⚠️ STUCK TASKS (in progress too long, 3+ hours):') +
                  '\n' + focusAnalysis.stuckTasks.map((item, i) => 
                    `${i + 1}. ${item.task.title}${item.task.time ? ` (${item.task.time})` : ''} - ${item.reason}`
                  ).join('\n')
                : '';
              
              const inProgressSection = focusAnalysis.inProgressTasks.length > 0
                ? (isRussian ? '🔄 ЗАДАЧИ В ПРОЦЕССЕ:' : '🔄 TASKS IN PROGRESS:') +
                  '\n' + focusAnalysis.inProgressTasks.map((item, i) => {
                    const stuckMarker = item.isStuck ? (isRussian ? ' ⚠️ (долго в процессе)' : ' ⚠️ (stuck)') : '';
                    return `${i + 1}. ${item.task.title}${item.task.time ? ` (${item.task.time})` : ''} - ${item.reason}${stuckMarker}`;
                  }).join('\n')
                : '';
              
              const importantSection = focusAnalysis.importantTasks.length > 0
                ? (isRussian ? '⭐ ВАЖНЫЕ ЗАДАЧИ (требуют внимания):' : '⭐ IMPORTANT TASKS (require attention):') +
                  '\n' + focusAnalysis.importantTasks.slice(0, 5).map((item, i) => 
                    `${i + 1}. ${item.task.title}${item.task.time ? ` (${item.task.time})` : ''} - ${item.reason}`
                  ).join('\n')
                : '';
              
              const upcomingSection = focusAnalysis.upcomingImportantTasks.length > 0
                ? (isRussian ? '📅 ВАЖНЫЕ ЗАДАЧИ НА БЛИЖАЙШИЕ ДНИ:' : '📅 IMPORTANT TASKS FOR UPCOMING DAYS:') +
                  '\n' + focusAnalysis.upcomingImportantTasks.slice(0, 3).map((item, i) => 
                    `${i + 1}. ${item.task.title}${item.task.time ? ` (${item.task.time})` : ''} - ${item.reason}`
                  ).join('\n')
                : '';
              
              // Проверяем, есть ли хоть какие-то задачи
              const hasAnyTasks = urgentSection || stuckSection || inProgressSection || importantSection || upcomingSection;
              
              const stuckTasksNote = focusAnalysis.stuckTasks.length > 0
                ? (isRussian 
                    ? '- Обрати внимание на ЗАВИСШИЕ задачи (⚠️) - они в процессе слишком долго и требуют завершения или пересмотра\n   - Если есть зависшие задачи, мягко упомяни их, но не делай их главным приоритетом, если есть более срочные дела\n   - Для зависших задач: предложи либо завершить их, либо отложить на завтра, если они не критичны\n   - Зависшие задачи (⚠️) требуют внимания, но не должны перекрывать более срочные дела'
                    : '- Pay attention to STUCK tasks (⚠️) - they have been in progress too long and need completion or review\n   - If there are stuck tasks, gently mention them, but don\'t make them the main priority if there are more urgent matters\n   - For stuck tasks: suggest either completing them or postponing to tomorrow if they\'re not critical\n   - Stuck tasks (⚠️) require attention but shouldn\'t overshadow more urgent matters')
                : '';
              
              const eveningNote = focusAnalysis.isEvening
                ? (isRussian
                    ? '- Учитывай, что сейчас вечер (после 23:00) - вечерние задачи (сон, отдых) сохраняют приоритет\n   - Вечером сохраняй "человечный" подход: вечерние задачи (сон и т.д.) остаются важными'
                    : '- Consider that it\'s evening (after 23:00) - evening tasks (sleep, rest) maintain priority\n   - In the evening, maintain a "human" approach: evening tasks (sleep, etc.) remain important')
                : '';
              
              // Разные инструкции в зависимости от того, есть ли задачи
              const instructionText = !hasAnyTasks
                ? (isRussian
                    ? `=== У пользователя нет запланированных задач на сегодня ===

ИНСТРУКЦИЯ:
- Сообщи пользователю (${userName || 'Nirayo'}), что на сегодня (${currentDateFormatted}) нет запланированных задач
- Предложи пользователю несколько полезных действий:
  1. Запланировать важные задачи на сегодня
  2. Подумать о целях на ближайшие дни
  3. Просмотреть долгосрочные планы
- Будь МОТИВИРУЮЩИМ и ПОДДЕРЖИВАЮЩИМ
- Используй личное обращение к пользователю по имени
- Предложи конкретные примеры задач, которые можно добавить (работа, здоровье, саморазвитие, личные дела)
- Максимум 4-5 предложений, будь кратким и конкретным`
                    : `=== User has no scheduled tasks for today ===

INSTRUCTIONS:
- Tell the user (${userName || 'Nirayo'}) that there are no scheduled tasks for today (${currentDateFormatted})
- Suggest several useful actions to the user:
  1. Plan important tasks for today
  2. Think about goals for the coming days
  3. Review long-term plans
- Be MOTIVATING and SUPPORTIVE
- Use personal address to the user by name
- Suggest specific examples of tasks that can be added (work, health, self-development, personal matters)
- Maximum 4-5 sentences, be brief and specific`)
                : isRussian
                ? `=== ИНСТРУКЦИЯ ===
Проанализируй приоритеты и скажи, на чем важнее всего сосредоточиться ПРЯМО СЕЙЧАС:

1. ОПРЕДЕЛИ ГЛАВНЫЙ ПРИОРИТЕТ:
   - Выбери 1-2 самые важные задачи, на которых нужно сосредоточиться СЕЙЧАС
   - Учитывай срочность (время прошло или скоро наступит)
   - Учитывай важность (задачи с временем, задачи в процессе)
${stuckTasksNote ? `   ${stuckTasksNote.split('\n   ')[0]}` : ''}
${eveningNote ? `   ${eveningNote.split('\n   ')[0]}` : ''}

2. ОБОСНУЙ ВЫБОР:
   - Объясни, почему именно эти задачи требуют внимания сейчас
   - Укажи конкретные причины (время, дедлайн, важность)
${stuckTasksNote ? `   ${stuckTasksNote.split('\n   ')[1] || ''}` : ''}

3. ДАЙ КОНКРЕТНЫЙ ПЛАН ДЕЙСТВИЙ:
   - Что делать ПРЯМО СЕЙЧАС (первые 1-2 часа)
   - Что делать в ближайшее время (сегодня)
   - На что обратить внимание завтра
${stuckTasksNote ? `   ${stuckTasksNote.split('\n   ')[2] || ''}` : ''}

4. УЧТИ КОНТЕКСТ:
   - Текущее время: ${currentTime}${focusAnalysis.isEvening ? ' (вечер)' : ''}
   - Текущая дата: ${currentDateFormatted}
   - Задачи в процессе требуют завершения
   - Срочные задачи (время прошло) требуют немедленного внимания
${eveningNote ? `   ${eveningNote.split('\n   ')[1] || ''}` : ''}

ВАЖНО:
- Будь КРАТКИМ и КОНКРЕТНЫМ (максимум 4-5 предложений)
- Указывай конкретные названия задач из списка выше
- Фокусируйся на том, что нужно сделать СЕЙЧАС, а не на общих рекомендациях
- Если есть срочные задачи (🚨), они должны быть в приоритете
${stuckTasksNote ? `- ${stuckTasksNote.split('\n   ')[3] || stuckTasksNote.split('\n   ')[stuckTasksNote.split('\n   ').length - 1]}` : ''}`
                : `=== INSTRUCTIONS ===
Analyze priorities and tell me what is most important to focus on RIGHT NOW:

1. IDENTIFY MAIN PRIORITY:
   - Choose 1-2 most important tasks to focus on NOW
   - Consider urgency (time has passed or is coming soon)
   - Consider importance (tasks with time, tasks in progress)
${stuckTasksNote ? `   ${stuckTasksNote.split('\n   ')[0]}` : ''}
${eveningNote ? `   ${eveningNote.split('\n   ')[0]}` : ''}

2. JUSTIFY THE CHOICE:
   - Explain why these tasks require attention now
   - Specify concrete reasons (time, deadline, importance)
${stuckTasksNote ? `   ${stuckTasksNote.split('\n   ')[1] || ''}` : ''}

3. GIVE A CONCRETE ACTION PLAN:
   - What to do RIGHT NOW (next 1-2 hours)
   - What to do soon (today)
   - What to pay attention to tomorrow
${stuckTasksNote ? `   ${stuckTasksNote.split('\n   ')[2] || ''}` : ''}

4. CONSIDER CONTEXT:
   - Current time: ${currentTime}${focusAnalysis.isEvening ? ' (evening)' : ''}
   - Current date: ${currentDateFormatted}
   - Tasks in progress require completion
   - Urgent tasks (time passed) require immediate attention
${eveningNote ? `   ${eveningNote.split('\n   ')[1] || ''}` : ''}

IMPORTANT:
- Be BRIEF and SPECIFIC (maximum 4-5 sentences)
- Mention specific task names from the list above
- Focus on what needs to be done NOW, not general recommendations
- If there are urgent tasks (🚨), they should be prioritized
${stuckTasksNote ? `- ${stuckTasksNote.split('\n   ')[3] || stuckTasksNote.split('\n   ')[stuckTasksNote.split('\n   ').length - 1]}` : ''}`;
              
              // Если нет задач, упрощаем промпт
              if (!hasAnyTasks) {
                enhancedMessage = `${focusText}

${instructionText}`;
              } else {
                enhancedMessage = `${focusText}

${urgentSection ? `\n${urgentSection}\n` : ''}
${stuckSection ? `\n${stuckSection}\n` : ''}
${inProgressSection ? `\n${inProgressSection}\n` : ''}
${importantSection ? `\n${importantSection}\n` : ''}
${upcomingSection ? `\n${upcomingSection}\n` : ''}

${instructionText}`;
              }
              
              tasksContext = [...todayTasks, ...upcomingTasks].map(task => ({
                title: task.title,
                status: task.status,
                time: task.time,
                date: task.date?.toString() || 'без даты',
              }));
              
              const stats = {
                todayCount: todayTasks.length,
                pendingCount: 0,
                upcomingCount: upcomingTasks.length,
                totalCount: allTasks.length,
                completedToday: todayTasks.filter(t => t.status === 'completed').length,
                inProgressToday: todayTasks.filter(t => t.status === 'in-progress').length,
                todoToday: todayTasks.filter(t => !t.status || t.status === 'todo').length,
              };
              
              (tasksContext as any).stats = stats;
            } catch (focusError) {
              console.error('[Focus Priorities] Error in handleSend:', focusError);
            }
          }
          // Стандартная логика для обычных запросов
          else {
            // Получаем задачи за сегодня
            const todayTasks = allTasks.filter(task => {
              if (!task.date) return false;
              return isSameDay(task.date, todayDate);
            });
            
            // Получаем задачи без даты (pending)
            const pendingTasks = allTasks.filter(task => !task.date);
            
            // Получаем задачи на ближайшие дни (сегодня + 7 дней)
            const upcomingTasks = allTasks.filter(task => {
              if (!task.date) return false;
              const taskDate = task.date;
              // Вычисляем разницу в днях через сравнение дат
              if (isSameDay(taskDate, todayDate)) return true;
              // Сравниваем даты: если задача в будущем и не дальше 7 дней
              if (taskDate.year > todayDate.year) return true;
              if (taskDate.year < todayDate.year) return false;
              if (taskDate.month > todayDate.month) return true;
              if (taskDate.month < todayDate.month) return false;
              const daysDiff = taskDate.day - todayDate.day;
              return daysDiff >= 0 && daysDiff <= 7;
            });
            
            // Формируем контекст: сегодняшние задачи + задачи без даты
            const allRelevantTasks = [...todayTasks, ...pendingTasks];
            
            tasksContext = allRelevantTasks.map(task => ({
              title: task.title,
              status: task.status,
              time: task.time,
              date: task.date?.toString() || 'без даты',
            }));
            
            // Добавляем статистику в контекст
            const stats = {
              todayCount: todayTasks.length,
              pendingCount: pendingTasks.length,
              upcomingCount: upcomingTasks.length,
              totalCount: allTasks.length,
              completedToday: todayTasks.filter(t => t.status === 'completed').length,
              inProgressToday: todayTasks.filter(t => t.status === 'in-progress').length,
              todoToday: todayTasks.filter(t => !t.status || t.status === 'todo').length,
            };
            
            // Добавляем статистику как дополнительное поле
            (tasksContext as any).stats = stats;
          }
        } catch (error) {
          console.error('Error loading tasks:', error);
        }
      }

      // Логируем запрос в dev режиме для отладки
      if (import.meta.env.DEV) {
        console.log('[Chat] Sending request:', {
          model: selectedModel,
          messageLength: userInput.length,
          conversationHistoryLength: conversationHistory.length,
          hasTasksContext: !!tasksContext,
          tasksCount: tasksContext?.length || 0,
        });
      }

      const data = await callAI(
        enhancedMessage,
        selectedModel,
        userName,
        conversationHistory,
        tasksContext,
        language
      );

      // Заменяем сообщение загрузки на реальный ответ
      const assistantMessage: ChatMessage = {
        id: genId(),
        role: 'assistant',
        content: data.response || t('chat.errors.cannotProcess'),
      };

      setMessages((prev) => {
        const filtered = prev.filter((msg) => msg.id !== loadingMessageId);
        return [...filtered, assistantMessage];
      });

      // Сохраняем чат асинхронно, не блокируя UI
      upsertChat({
        title: userInput.slice(0, 30) || 'New chat',
        preview: userInput.slice(0, 50),
        messages: [...baseMessages, assistantMessage],
      }).catch(console.error);
    } catch (error) {
      console.error('Error sending message:', error);
      const errorMessage = error instanceof Error ? error.message : t('chat.errors.generic');

      const errorMsg = {
        id: genId(),
        role: 'assistant' as const,
        content:
              errorMessage.includes('VITE_DEEPSEEK_API_KEY') || errorMessage.includes('VITE_OPENROUTER_API_KEY') || errorMessage.includes('VITE_GOOGLE_API_KEY') || errorMessage.includes('is not set')
                ? 'API keys not configured: add VITE_DEEPSEEK_API_KEY, VITE_GOOGLE_API_KEY, or VITE_OPENROUTER_API_KEY to .env file and restart dev server.'
                : errorMessage || t('chat.errors.generic'),
      };
      
      // Удаляем сообщение загрузки и добавляем ошибку
      setMessages((prev) => {
        const filtered = prev.filter((msg) => {
          if (loadingMessageId && msg.id === loadingMessageId) return false;
          if (msg.content === 'thinking') return false;
          return true;
        });
        return [...filtered, errorMsg];
      });

      // Сохраняем ошибку асинхронно, не блокируя UI
      upsertChat({
        title: userInput.slice(0, 30) || 'New chat',
        preview: userInput.slice(0, 50),
        messages: [...baseMessages, errorMsg],
      }).catch(console.error);
    } finally {
      setIsLoading(false);
    }
  };


  // Функция для анализа продуктивности за сегодня
  const analyzeTodayProductivity = (todayTasks: UserTask[]) => {
    console.log('[analyzeTodayProductivity] Input tasks:', todayTasks.map(t => ({
      title: t.title,
      status: t.status || 'todo',
      time: t.time || 'no time',
      date: t.date ? `${t.date.year}-${t.date.month}-${t.date.day}` : 'null'
    })));
    
    const completedTasks = todayTasks.filter(t => t.status === 'completed');
    const inProgressTasks = todayTasks.filter(t => t.status === 'in-progress');
    const todoTasks = todayTasks.filter(t => !t.status || t.status === 'todo');
    const totalTasks = todayTasks.length;
    const completedCount = completedTasks.length;
    const inProgressCount = inProgressTasks.length;
    const todoCount = todoTasks.length;
    
    console.log('[analyzeTodayProductivity] Filtered tasks:', {
      completed: completedTasks.map(t => t.title),
      inProgress: inProgressTasks.map(t => t.title),
      todo: todoTasks.map(t => t.title)
    });
    
    // Вычисляем процент выполнения
    const completionRate = totalTasks > 0 ? Math.round((completedCount / totalTasks) * 100) : 0;
    
    // Оцениваем продуктивность по шкале 1-10
    let productivityScore: number | null = null;
    if (totalTasks === 0) {
      // Если нет задач, не можем оценить продуктивность
      productivityScore = null;
    } else {
      // Базовый балл на основе процента выполнения
      productivityScore = Math.round((completionRate / 100) * 7); // Максимум 7 баллов за выполнение
      
      // Бонус за задачи в процессе (показывает активность)
      if (inProgressCount > 0) {
        productivityScore += Math.min(2, inProgressCount); // До 2 дополнительных баллов
      }
      
      // Штраф за много невыполненных задач
      if (todoCount > completedCount) {
        productivityScore = Math.max(1, productivityScore - 1);
      }
      
      // Ограничиваем от 1 до 10
      productivityScore = Math.max(1, Math.min(10, productivityScore));
    }
    
    // Подсчитываем время (если есть задачи с временем)
    const tasksWithTime = todayTasks.filter(t => t.time);
    const timeSlots = tasksWithTime.map(t => t.time).filter(Boolean) as string[];
    
    // Анализируем задержки (задачи с временем, которые не выполнены и время прошло)
    const now = new Date();
    const delayedTasks = todayTasks.filter(task => {
      if (!task.time || task.status === 'completed') return false;
      const [hours, minutes] = task.time.split(':').map(Number);
      const taskTime = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hours, minutes);
      return taskTime < now;
    });
    
    // Задачи, которые еще можно выполнить сегодня (время еще не наступило)
    const upcomingTasks = todoTasks.filter(task => {
      if (!task.time) return false; // Задачи без времени считаем как "можно выполнить"
      const [hours, minutes] = task.time.split(':').map(Number);
      const taskTime = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hours, minutes);
      return taskTime >= now;
    });
    
    return {
      totalTasks,
      completedCount,
      inProgressCount,
      todoCount,
      completionRate,
      productivityScore,
      timeSlots,
      delayedTasks: delayedTasks.map(t => ({ title: t.title, time: t.time })),
      upcomingTasks: upcomingTasks.map(t => ({ title: t.title, time: t.time })),
      completedTasks: completedTasks.map(t => ({ title: t.title, time: t.time })),
      inProgressTasks: inProgressTasks.map(t => ({ title: t.title, time: t.time })),
      todoTasks: todoTasks.map(t => ({ title: t.title, time: t.time })),
    };
  };

  // Функция для анализа задач на неделю
  const analyzeWeek = (weekTasks: UserTask[], weekStart: CalendarDate, weekEnd: CalendarDate) => {
    console.log('[analyzeWeek] Input tasks:', weekTasks.map(t => ({
      title: t.title,
      status: t.status || 'todo',
      time: t.time || 'no time',
      date: t.date ? `${t.date.year}-${t.date.month}-${t.date.day}` : 'null'
    })));
    
    // Группируем задачи по дням недели
    const tasksByDay: Record<string, UserTask[]> = {};
    const daysOfWeek = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье'];
    const daysOfWeekEn = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
    
    // Инициализируем дни недели
    const dayNames = language === 'ru' ? daysOfWeek : daysOfWeekEn;
    
    // Создаем структуру для всех дней недели
    let currentDate = weekStart;
    let dayIndex = 0;
    while (currentDate.compare(weekEnd) <= 0) {
      const dateKey = `${currentDate.year}-${currentDate.month}-${currentDate.day}`;
      tasksByDay[dateKey] = [];
      currentDate = currentDate.add({ days: 1 });
      dayIndex++;
    }
    
    // Распределяем задачи по дням
    weekTasks.forEach(task => {
      if (!task.date) return;
      const dateKey = `${task.date.year}-${task.date.month}-${task.date.day}`;
      if (tasksByDay[dateKey]) {
        tasksByDay[dateKey].push(task);
      }
    });
    
    // Статистика по неделе
    const totalTasks = weekTasks.length;
    const completedTasks = weekTasks.filter(t => t.status === 'completed');
    const inProgressTasks = weekTasks.filter(t => t.status === 'in-progress');
    const todoTasks = weekTasks.filter(t => !t.status || t.status === 'todo');
    const tasksWithTime = weekTasks.filter(t => t.time);
    const tasksWithoutDate = weekTasks.filter(t => !t.date);
    
              // Подсчитываем задачи по дням
              const tasksPerDay = Object.entries(tasksByDay).map(([dateKey, tasks]) => {
                const [year, month, day] = dateKey.split('-').map(Number);
                const date = new CalendarDate(year, month, day);
                const jsDate = date.toDate(getLocalTimeZone());
                const dayOfWeek = jsDate.getDay();
                // getDay() возвращает 0 (воскресенье) - 6 (суббота), нужно преобразовать в 0 (понедельник) - 6 (воскресенье)
                const dayIndex = (dayOfWeek + 6) % 7; // +6 для начала недели с понедельника
                const dayName = dayNames[dayIndex];
                
                return {
                  date: dateKey,
                  dateObj: date,
                  dayName,
                  tasks: tasks.length,
                  completed: tasks.filter(t => t.status === 'completed').length,
                  inProgress: tasks.filter(t => t.status === 'in-progress').length,
                  todo: tasks.filter(t => !t.status || t.status === 'todo').length,
                  tasksList: tasks
                };
              });
    
    return {
      totalTasks,
      completedCount: completedTasks.length,
      inProgressCount: inProgressTasks.length,
      todoCount: todoTasks.length,
      tasksWithTimeCount: tasksWithTime.length,
      tasksWithoutDateCount: tasksWithoutDate.length,
      tasksByDay,
      tasksPerDay,
      weekStart,
      weekEnd
    };
  };

  // Функция для анализа приоритетных задач (на чем сосредоточиться прямо сейчас)
  const analyzeFocusPriorities = (todayTasks: UserTask[], upcomingTasks: UserTask[]) => {
    console.log('[analyzeFocusPriorities] Input tasks:', {
      today: todayTasks.map(t => ({
        title: t.title,
        status: t.status || 'todo',
        time: t.time || 'no time',
        date: t.date ? `${t.date.year}-${t.date.month}-${t.date.day}` : 'null'
      })),
      upcoming: upcomingTasks.map(t => ({
        title: t.title,
        status: t.status || 'todo',
        time: t.time || 'no time',
        date: t.date ? `${t.date.year}-${t.date.month}-${t.date.day}` : 'null'
      }))
    });
    
    const now = new Date();
    const currentHour = now.getHours();
    const currentMinute = now.getMinutes();
    const currentTimeMinutes = currentHour * 60 + currentMinute;
    
    // Категории задач по приоритету
    const urgentTasks: Array<{ task: UserTask; reason: string; timeUntil?: number }> = [];
    const importantTasks: Array<{ task: UserTask; reason: string; timeUntil?: number }> = [];
    const inProgressTasks: Array<{ task: UserTask; reason: string; isStuck?: boolean }> = [];
    const stuckTasks: Array<{ task: UserTask; reason: string; hoursOverdue: number }> = [];
    const upcomingImportantTasks: Array<{ task: UserTask; reason: string; daysUntil: number }> = [];
    
    // Эвристика для определения "вечерних" задач (сон, отдых и т.д.)
    const isEveningTask = (title: string): boolean => {
      const lowerTitle = title.toLowerCase();
      const eveningKeywords = ['сон', 'спать', 'отдых', 'релакс', 'sleep', 'rest', 'relax'];
      return eveningKeywords.some(keyword => lowerTitle.includes(keyword));
    };
    
    // Проверяем, вечер ли (после 23:00)
    const isEvening = currentHour >= 23;
    
    // Анализируем задачи на сегодня
    todayTasks.forEach(task => {
      // Пропускаем выполненные задачи
      if (task.status === 'completed') return;
      
      // Задачи в процессе - высокий приоритет
      if (task.status === 'in-progress') {
        let reason = task.time 
          ? `В процессе, запланировано на ${task.time}`
          : 'В процессе выполнения';
        
        let isStuck = false;
        
        // Проверяем, не зависла ли задача (3+ часа после запланированного времени)
        if (task.time) {
          const [hours, minutes] = task.time.split(':').map(Number);
          const taskTimeMinutes = hours * 60 + minutes;
          const timePassed = currentTimeMinutes - taskTimeMinutes;
          
          // Если прошло 3+ часа (180 минут) после запланированного времени
          if (timePassed >= 180) {
            const hoursOverdue = Math.floor(timePassed / 60);
            isStuck = true;
            reason = `В процессе уже ${hoursOverdue}+ часа (запланировано на ${task.time})`;
            
            // Добавляем в отдельную категорию зависших задач (если не вечерняя задача)
            if (!isEveningTask(task.title)) {
              stuckTasks.push({
                task,
                reason: `Зависла в процессе: запланировано на ${task.time}, прошло ${hoursOverdue}+ часа`,
                hoursOverdue
              });
            }
          } else if (timePassed > 0) {
            // Мягкий сигнал: прошло меньше 3 часов, но все равно долго
            const hoursPassed = Math.floor(timePassed / 60);
            if (hoursPassed >= 1) {
              reason = `В процессе ${hoursPassed}+ часа (запланировано на ${task.time})`;
            }
          }
        }
        
        inProgressTasks.push({
          task,
          reason,
          isStuck
        });
        return;
      }
      
      if (task.time) {
        const [hours, minutes] = task.time.split(':').map(Number);
        const taskTimeMinutes = hours * 60 + minutes;
        const timeUntil = taskTimeMinutes - currentTimeMinutes;
        
        // Задачи, время которых уже прошло - СРОЧНО
        if (timeUntil < 0) {
          const hoursOverdue = Math.floor(Math.abs(timeUntil) / 60);
          
          // Вечером: вечерние задачи (сон и т.д.) не делаем срочными, но упоминаем
          if (isEvening && isEveningTask(task.title)) {
            importantTasks.push({
              task,
              reason: `Запланировано на ${task.time} (вечерняя задача)`,
              timeUntil: Math.abs(timeUntil)
            });
          } else {
            urgentTasks.push({
              task,
              reason: hoursOverdue > 0
                ? `Время прошло ${hoursOverdue}+ часа назад (${task.time})`
                : `Время прошло (${task.time}), задача не выполнена`,
              timeUntil: Math.abs(timeUntil)
            });
          }
        }
        // Задачи, которые начнутся в ближайшие 2 часа - ВАЖНО
        else if (timeUntil <= 120) {
          importantTasks.push({
            task,
            reason: `Начнется через ${Math.floor(timeUntil / 60)}ч ${timeUntil % 60}мин (${task.time})`,
            timeUntil
          });
        }
        // Задачи с временем в течение дня - тоже важны
        else {
          importantTasks.push({
            task,
            reason: `Запланировано на ${task.time}`,
            timeUntil
          });
        }
      } else {
        // Задачи без времени, но невыполненные - средний приоритет
        importantTasks.push({
          task,
          reason: 'Задача без конкретного времени, но требует внимания'
        });
      }
    });
    
    // Анализируем задачи на ближайшие дни (завтра и послезавтра)
    upcomingTasks.forEach(task => {
      if (task.status === 'completed' || !task.date) return;
      
      const taskDate = task.date;
      const todayDate = today(getLocalTimeZone());
      const daysUntil = (taskDate.year - todayDate.year) * 365 + 
                       (taskDate.month - todayDate.month) * 30 + 
                       (taskDate.day - todayDate.day);
      
      // Задачи на завтра с временем - важно подготовиться
      if (daysUntil <= 2 && task.time) {
        upcomingImportantTasks.push({
          task,
          reason: daysUntil === 1 
            ? `Завтра в ${task.time}`
            : `Через ${daysUntil} дня в ${task.time}`,
          daysUntil
        });
      }
    });
    
    // Сортируем по приоритету
    urgentTasks.sort((a, b) => (a.timeUntil || 0) - (b.timeUntil || 0));
    importantTasks.sort((a, b) => {
      // Вечером: вечерние задачи в приоритете
      if (isEvening) {
        const aIsEvening = isEveningTask(a.task.title);
        const bIsEvening = isEveningTask(b.task.title);
        if (aIsEvening && !bIsEvening) return -1;
        if (!aIsEvening && bIsEvening) return 1;
      }
      return (a.timeUntil || 0) - (b.timeUntil || 0);
    });
    stuckTasks.sort((a, b) => b.hoursOverdue - a.hoursOverdue);
    
    return {
      urgentTasks,
      importantTasks,
      inProgressTasks,
      stuckTasks,
      upcomingImportantTasks,
      currentTime: `${String(currentHour).padStart(2, '0')}:${String(currentMinute).padStart(2, '0')}`,
      isEvening
    };
  };

  // Функция для отправки предложения из приветственного экрана
  const handleSuggestionClick = async (suggestionText: string) => {
    // Guests can view the UI, but any action requires auth
    if (!requireAuth('register')) return;

    // ВАЖНО: Проверяем лимит модели ПЕРЕД любыми действиями
    const modelLimitCheck = await checkRateLimit(suggestionText.length, user?.uid, selectedModel, language);
    if (!modelLimitCheck.allowed) {
      // Проверяем, это действительно лимит модели (а не дневной лимит)
      const limitCheckWithoutModel = await checkRateLimit(suggestionText.length, user?.uid, undefined, language);
      const isModelLimit = modelLimitCheck.reason?.toLowerCase().includes('model') || 
                          modelLimitCheck.reason?.toLowerCase().includes('модел') ||
                          (limitCheckWithoutModel.allowed && !modelLimitCheck.allowed);
      
      if (isModelLimit) {
        // Это лимит модели - показываем сообщение от ассистента
        const userMessage: ChatMessage = {
          id: genId(),
          role: 'user',
          content: suggestionText,
        };
        setMessages((prev) => [...prev, userMessage]);
        setInputValue('');
        
        const limitMessage: ChatMessage = {
          id: genId(),
          role: 'assistant',
          content: modelLimitCheck.reason || (language === 'ru' 
            ? 'Лимит исчерпан для этой модели (5 запросов всего). Попробуйте другую модель или [перейдите на Plus](#upgrade-to-plus).'
            : 'Limit reached for this model (5 requests total). Try another model or [upgrade to Plus](#upgrade-to-plus).'),
        };
        setMessages((prev) => [...prev, limitMessage]);
        
        // Сохраняем сообщение асинхронно
        const baseMessages = [...messages, userMessage];
        upsertChat({
          title: suggestionText.slice(0, 30) || 'New chat',
          preview: suggestionText.slice(0, 50),
          messages: [...baseMessages, limitMessage],
        }).catch(console.error);
        
        return;
      }
      // Если это не лимит модели, проверяем другие лимиты
      if (!limitCheckWithoutModel.allowed) {
        toast.error(limitCheckWithoutModel.reason || (language === 'ru' ? 'Лимит превышен' : 'Rate limit exceeded'));
        return;
      }
    }

    const userMessage: ChatMessage = {
      id: genId(),
      role: 'user',
      content: suggestionText,
    };
    // Добавляем новое сообщение к существующим, сохраняя контекст чата
    setMessages((prev) => [...prev, userMessage]);
    setInputValue('');
    setIsLoading(true);

    // Регистрируем сообщение
    recordMessage(selectedModel);
    const remaining = await getMessagesRemaining(user?.uid, selectedModel);
    setMessagesRemaining(remaining);
    // Обновляем счетчик для текущей модели в общем объекте
    setModelRemainingCounts(prev => ({
      ...prev,
      [selectedModel]: remaining
    }));
    
    // Создаем временное сообщение с анимацией "обдумывания"
    const loadingMessageId = genId();
    const loadingMessage: ChatMessage = {
      id: loadingMessageId,
      role: 'assistant',
      content: 'thinking', // Специальное значение для отображения анимации
    };
    setMessages((prev) => [...prev, loadingMessage]);
    
    try {
      // Проверяем, является ли это запросом на анализ продуктивности, планирование недели или фокус
      const isProductivityAnalysis = suggestionText === t('chat.suggestions.summary');
      const isWeekPlanning = suggestionText === t('chat.suggestions.planWeek');
      const isImportantFocus = suggestionText === t('chat.suggestions.importantFocus');
      
      // Всегда загружаем задачи пользователя для персонализированных ответов
      let tasksContext: Array<{ title: string; status?: string; time?: string; date?: string }> | undefined;
      let enhancedMessage = suggestionText;
      
      if (user?.uid) {
        try {
          const allTasks = loadTasksFromCache(user.uid) || [];
          const todayDate = today(getLocalTimeZone());
          
          // ЛОГИРОВАНИЕ: Все задачи пользователя
          const logPrefix = isWeekPlanning ? '[Week Planning]' : 
                           isImportantFocus ? '[Focus Priorities]' : 
                           '[Productivity Analysis]';
          console.log(`${logPrefix} ===== START ANALYSIS =====`);
          console.log(`${logPrefix} User UID:`, user.uid);
          console.log(`${logPrefix} Today date:`, todayDate.toString(), `(${todayDate.year}-${todayDate.month}-${todayDate.day})`);
          console.log(`${logPrefix} Total tasks loaded from cache:`, allTasks.length);
          console.log(`${logPrefix} All tasks:`, allTasks.map(t => ({
            title: t.title,
            date: t.date ? `${t.date.year}-${t.date.month}-${t.date.day}` : 'null',
            status: t.status || 'todo',
            time: t.time || 'no time'
          })));
          
          // Если это запрос на планирование недели
          if (isWeekPlanning) {
            try {
              // Получаем начало и конец текущей недели
              const weekStart = startOfWeek(todayDate, locale);
              // Вычисляем конец недели (воскресенье) - добавляем 6 дней к началу недели
              const weekEnd = weekStart.add({ days: 6 });
              
              // Получаем задачи на текущую неделю
              const weekTasks = allTasks.filter(task => {
                if (!task.date) return false; // Задачи без даты не учитываем для недельного планирования
                // Проверяем, что задача в пределах недели
                return task.date.compare(weekStart) >= 0 && task.date.compare(weekEnd) <= 0;
              });
              
              console.log('[Week Planning] Week start:', weekStart.toString());
              console.log('[Week Planning] Week end:', weekEnd.toString());
              console.log('[Week Planning] Week tasks count:', weekTasks.length);
              console.log('[Week Planning] Week tasks:', weekTasks.map(t => ({
                title: t.title,
                date: t.date ? `${t.date.year}-${t.date.month}-${t.date.day}` : 'null',
                status: t.status || 'todo',
                time: t.time || 'no time'
              })));
              
              const weekAnalysis = analyzeWeek(weekTasks, weekStart, weekEnd);
              
              // Формируем детальный промпт для планирования недели
              const currentTime = new Date().toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
              const todayJsDate = todayDate.toDate(getLocalTimeZone());
              const currentDateFormatted = new Intl.DateTimeFormat(locale, { 
                weekday: 'long', 
                year: 'numeric', 
                month: 'long', 
                day: 'numeric' 
              }).format(todayJsDate);
              
              const weekStartJsDate = weekStart.toDate(getLocalTimeZone());
              const weekEndJsDate = weekEnd.toDate(getLocalTimeZone());
              const weekStartFormatted = new Intl.DateTimeFormat(locale, { 
                weekday: 'long', 
                year: 'numeric', 
                month: 'long', 
                day: 'numeric' 
              }).format(weekStartJsDate);
              const weekEndFormatted = new Intl.DateTimeFormat(locale, { 
                weekday: 'long', 
                year: 'numeric', 
                month: 'long', 
                day: 'numeric' 
              }).format(weekEndJsDate);
              
              const isRussian = language === 'ru';
              const weekPlanningText = isRussian
                ? `Помоги мне спланировать эту неделю (${weekStartFormatted} - ${weekEndFormatted}). Сейчас ${currentDateFormatted}, время ${currentTime}.`
                : `Help me plan this week (${weekStartFormatted} - ${weekEndFormatted}). Today is ${currentDateFormatted}, current time ${currentTime}.`;
              
              // Формируем список задач по дням
              const tasksByDayText = weekAnalysis.tasksPerDay
                .map(day => {
                  if (day.tasks === 0) return null;
                  const tasksList = day.tasksList.map(t => {
                    const status = t.status === 'completed' ? '✅' : 
                                   t.status === 'in-progress' ? '🔄' : '📋';
                    const timeInfo = t.time ? ` (${t.time})` : '';
                    return `  ${status} ${t.title}${timeInfo}`;
                  }).join('\n');
                  return `${day.dayName} (${day.dateObj.day}.${day.dateObj.month}.${day.dateObj.year}):\n${tasksList}`;
                })
                .filter(Boolean)
                .join('\n\n');
              
              const statsText = isRussian
                ? `=== СТАТИСТИКА НА НЕДЕЛЮ ===
Всего задач: ${weekAnalysis.totalTasks}
✅ Выполнено: ${weekAnalysis.completedCount}
🔄 В процессе: ${weekAnalysis.inProgressCount}
📋 К выполнению: ${weekAnalysis.todoCount}
⏰ С указанным временем: ${weekAnalysis.tasksWithTimeCount}
📅 Без даты: ${weekAnalysis.tasksWithoutDateCount}`
                : `=== WEEK STATISTICS ===
Total tasks: ${weekAnalysis.totalTasks}
✅ Completed: ${weekAnalysis.completedCount}
🔄 In progress: ${weekAnalysis.inProgressCount}
📋 To do: ${weekAnalysis.todoCount}
⏰ With time: ${weekAnalysis.tasksWithTimeCount}
📅 Without date: ${weekAnalysis.tasksWithoutDateCount}`;
              
              const instructionText = isRussian
                ? `=== ИНСТРУКЦИЯ ===
Проанализируй задачи на эту неделю и создай оптимальный план:

1. ОЦЕНКА НАГРУЗКИ:
   - Проанализируй распределение задач по дням
   - Определи дни с перегрузкой (слишком много задач)
   - Определи свободные дни

2. ПРИОРИТИЗАЦИЯ:
   - Выдели высокоприоритетные задачи (с временем, важные)
   - Определи задачи, которые можно перенести
   - Предложи оптимальное распределение по дням

3. РАСПРЕДЕЛЕНИЕ ЗАДАЧ:
   - Распредели задачи по дням недели с учетом:
     * Приоритета задач
     * Времени выполнения (если указано)
     * Равномерной нагрузки
   - Предложи конкретный план на каждый день

4. РЕКОМЕНДАЦИИ:
   - Укажи дни, когда нужно быть особенно продуктивным
   - Предложи, какие задачи можно объединить или выполнить вместе
   - Предупреди о возможных рисках (перегрузка, конфликты времени)

5. ИТОГОВЫЙ ПЛАН:
   - Создай структурированный план на неделю
   - Для каждого дня укажи ключевые задачи
   - Предложи временные слоты для важных задач

ВАЖНО:
- Учитывай текущую дату: ${currentDateFormatted} (${currentTime})
- Не переноси задачи, которые уже запланированы на конкретные дни
- Предлагай реалистичное распределение нагрузки
- Будь конкретным - указывай названия задач из списка выше`
                : `=== INSTRUCTIONS ===
Analyze tasks for this week and create an optimal plan:

1. LOAD ASSESSMENT:
   - Analyze task distribution by day
   - Identify overloaded days (too many tasks)
   - Identify free days

2. PRIORITIZATION:
   - Highlight high-priority tasks (with time, important)
   - Identify tasks that can be moved
   - Suggest optimal distribution by days

3. TASK DISTRIBUTION:
   - Distribute tasks by day of week considering:
     * Task priority
     * Execution time (if specified)
     * Even workload
   - Suggest a specific plan for each day

4. RECOMMENDATIONS:
   - Indicate days when you need to be especially productive
   - Suggest which tasks can be combined or done together
   - Warn about possible risks (overload, time conflicts)

5. FINAL PLAN:
   - Create a structured weekly plan
   - For each day, indicate key tasks
   - Suggest time slots for important tasks

IMPORTANT:
- Consider current date: ${currentDateFormatted} (${currentTime})
- Don't move tasks that are already scheduled for specific days
- Suggest realistic workload distribution
- Be specific - mention task names from the list above`;
              
              enhancedMessage = `${weekPlanningText}

${statsText}

=== ЗАДАЧИ ПО ДНЯМ НЕДЕЛИ ===
${tasksByDayText || (isRussian ? 'Нет задач на эту неделю' : 'No tasks for this week')}

${instructionText}`;
              
              console.log('[Week Planning] Enhanced message (prompt):', enhancedMessage);
            } catch (weekError) {
              console.error('[Week Planning] Error in week planning:', weekError);
              enhancedMessage = suggestionText;
            }
          }
          
          // Если это запрос на определение приоритетов (на чем сосредоточиться)
          if (isImportantFocus) {
            try {
              // Получаем задачи на сегодня
              const todayTasks = allTasks.filter(task => {
                if (!task.date) return false;
                return isSameDay(task.date, todayDate);
              });
              
              // Получаем задачи на ближайшие дни (завтра и послезавтра)
              const upcomingTasks = allTasks.filter(task => {
                if (!task.date) return false;
                const taskDate = task.date;
                // Задачи на завтра и послезавтра (в пределах 2 дней)
                if (taskDate.year > todayDate.year) return true;
                if (taskDate.year < todayDate.year) return false;
                if (taskDate.month > todayDate.month) return true;
                if (taskDate.month < todayDate.month) return false;
                const daysDiff = taskDate.day - todayDate.day;
                return daysDiff > 0 && daysDiff <= 2;
              });
              
              console.log('[Focus Priorities] Today tasks count:', todayTasks.length);
              console.log('[Focus Priorities] Upcoming tasks count:', upcomingTasks.length);
              
              const focusAnalysis = analyzeFocusPriorities(todayTasks, upcomingTasks);
              
              // Формируем детальный промпт для определения приоритетов
              const currentTime = new Date().toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
              const todayJsDate = todayDate.toDate(getLocalTimeZone());
              const currentDateFormatted = new Intl.DateTimeFormat(locale, { 
                weekday: 'long', 
                year: 'numeric', 
                month: 'long', 
                day: 'numeric' 
              }).format(todayJsDate);
              
              const isRussian = language === 'ru';
              const focusText = isRussian
                ? `Скажи, на чем важнее всего сосредоточиться прямо сейчас (${currentDateFormatted}, время ${currentTime}).`
                : `Tell me what is most important to focus on right now (${currentDateFormatted}, time ${currentTime}).`;
              
              // Формируем списки задач по приоритетам
              const urgentSection = focusAnalysis.urgentTasks.length > 0
                ? (isRussian ? '🚨 СРОЧНЫЕ ЗАДАЧИ (время прошло, но не выполнены):' : '🚨 URGENT TASKS (time has passed but not completed):') +
                  '\n' + focusAnalysis.urgentTasks.map((item, i) => 
                    `${i + 1}. ${item.task.title}${item.task.time ? ` (${item.task.time})` : ''} - ${item.reason}`
                  ).join('\n')
                : '';
              
              // Зависшие задачи (в процессе 3+ часа)
              const stuckSection = focusAnalysis.stuckTasks.length > 0
                ? (isRussian ? '⚠️ ЗАВИСШИЕ ЗАДАЧИ (в процессе слишком долго, 3+ часа):' : '⚠️ STUCK TASKS (in progress too long, 3+ hours):') +
                  '\n' + focusAnalysis.stuckTasks.map((item, i) => 
                    `${i + 1}. ${item.task.title}${item.task.time ? ` (${item.task.time})` : ''} - ${item.reason}`
                  ).join('\n')
                : '';
              
              const inProgressSection = focusAnalysis.inProgressTasks.length > 0
                ? (isRussian ? '🔄 ЗАДАЧИ В ПРОЦЕССЕ:' : '🔄 TASKS IN PROGRESS:') +
                  '\n' + focusAnalysis.inProgressTasks.map((item, i) => {
                    const stuckMarker = item.isStuck ? (isRussian ? ' ⚠️ (долго в процессе)' : ' ⚠️ (stuck)') : '';
                    return `${i + 1}. ${item.task.title}${item.task.time ? ` (${item.task.time})` : ''} - ${item.reason}${stuckMarker}`;
                  }).join('\n')
                : '';
              
              const importantSection = focusAnalysis.importantTasks.length > 0
                ? (isRussian ? '⭐ ВАЖНЫЕ ЗАДАЧИ (требуют внимания):' : '⭐ IMPORTANT TASKS (require attention):') +
                  '\n' + focusAnalysis.importantTasks.slice(0, 5).map((item, i) => 
                    `${i + 1}. ${item.task.title}${item.task.time ? ` (${item.task.time})` : ''} - ${item.reason}`
                  ).join('\n')
                : '';
              
              const upcomingSection = focusAnalysis.upcomingImportantTasks.length > 0
                ? (isRussian ? '📅 ВАЖНЫЕ ЗАДАЧИ НА БЛИЖАЙШИЕ ДНИ:' : '📅 IMPORTANT TASKS FOR UPCOMING DAYS:') +
                  '\n' + focusAnalysis.upcomingImportantTasks.slice(0, 3).map((item, i) => 
                    `${i + 1}. ${item.task.title}${item.task.time ? ` (${item.task.time})` : ''} - ${item.reason}`
                  ).join('\n')
                : '';
              
              // Проверяем, есть ли хоть какие-то задачи
              const hasAnyTasks = urgentSection || stuckSection || inProgressSection || importantSection || upcomingSection;
              console.log('[Focus Priorities] Has any tasks to show:', hasAnyTasks ? 'YES' : 'NO');
              console.log('[Focus Priorities] Sections:', {
                urgent: !!urgentSection,
                stuck: !!stuckSection,
                inProgress: !!inProgressSection,
                important: !!importantSection,
                upcoming: !!upcomingSection
              });
              
              // Формируем дополнительные инструкции в зависимости от контекста
              const stuckTasksNote = focusAnalysis.stuckTasks.length > 0
                ? (isRussian 
                    ? '- Обрати внимание на ЗАВИСШИЕ задачи (⚠️) - они в процессе слишком долго и требуют завершения или пересмотра\n   - Если есть зависшие задачи, мягко упомяни их, но не делай их главным приоритетом, если есть более срочные дела\n   - Для зависших задач: предложи либо завершить их, либо отложить на завтра, если они не критичны\n   - Зависшие задачи (⚠️) требуют внимания, но не должны перекрывать более срочные дела'
                    : '- Pay attention to STUCK tasks (⚠️) - they have been in progress too long and need completion or review\n   - If there are stuck tasks, gently mention them, but don\'t make them the main priority if there are more urgent matters\n   - For stuck tasks: suggest either completing them or postponing to tomorrow if they\'re not critical\n   - Stuck tasks (⚠️) require attention but shouldn\'t overshadow more urgent matters')
                : '';
              
              const eveningNote = focusAnalysis.isEvening
                ? (isRussian
                    ? '- Учитывай, что сейчас вечер (после 23:00) - вечерние задачи (сон, отдых) сохраняют приоритет\n   - Вечером сохраняй "человечный" подход: вечерние задачи (сон и т.д.) остаются важными'
                    : '- Consider that it\'s evening (after 23:00) - evening tasks (sleep, rest) maintain priority\n   - In the evening, maintain a "human" approach: evening tasks (sleep, etc.) remain important')
                : '';
              
              // Разные инструкции в зависимости от того, есть ли задачи
              const instructionText = !hasAnyTasks
                ? (isRussian
                    ? `=== У пользователя нет запланированных задач на сегодня ===

ИНСТРУКЦИЯ:
- Сообщи пользователю (${userName || 'Nirayo'}), что на сегодня (${currentDateFormatted}) нет запланированных задач
- Предложи пользователю несколько полезных действий:
  1. Запланировать важные задачи на сегодня
  2. Подумать о целях на ближайшие дни
  3. Просмотреть долгосрочные планы
- Будь МОТИВИРУЮЩИМ и ПОДДЕРЖИВАЮЩИМ
- Используй личное обращение к пользователю по имени
- Предложи конкретные примеры задач, которые можно добавить (работа, здоровье, саморазвитие, личные дела)
- Максимум 4-5 предложений, будь кратким и конкретным`
                    : `=== User has no scheduled tasks for today ===

INSTRUCTIONS:
- Tell the user (${userName || 'Nirayo'}) that there are no scheduled tasks for today (${currentDateFormatted})
- Suggest several useful actions to the user:
  1. Plan important tasks for today
  2. Think about goals for the coming days
  3. Review long-term plans
- Be MOTIVATING and SUPPORTIVE
- Use personal address to the user by name
- Suggest specific examples of tasks that can be added (work, health, self-development, personal matters)
- Maximum 4-5 sentences, be brief and specific`)
                : isRussian
                ? `=== ИНСТРУКЦИЯ ===
Проанализируй приоритеты и скажи, на чем важнее всего сосредоточиться ПРЯМО СЕЙЧАС:

1. ОПРЕДЕЛИ ГЛАВНЫЙ ПРИОРИТЕТ:
   - Выбери 1-2 самые важные задачи, на которых нужно сосредоточиться СЕЙЧАС
   - Учитывай срочность (время прошло или скоро наступит)
   - Учитывай важность (задачи с временем, задачи в процессе)
${stuckTasksNote ? `   ${stuckTasksNote.split('\n   ')[0]}` : ''}
${eveningNote ? `   ${eveningNote.split('\n   ')[0]}` : ''}

2. ОБОСНУЙ ВЫБОР:
   - Объясни, почему именно эти задачи требуют внимания сейчас
   - Укажи конкретные причины (время, дедлайн, важность)
${stuckTasksNote ? `   ${stuckTasksNote.split('\n   ')[1] || ''}` : ''}

3. ДАЙ КОНКРЕТНЫЙ ПЛАН ДЕЙСТВИЙ:
   - Что делать ПРЯМО СЕЙЧАС (первые 1-2 часа)
   - Что делать в ближайшее время (сегодня)
   - На что обратить внимание завтра
${stuckTasksNote ? `   ${stuckTasksNote.split('\n   ')[2] || ''}` : ''}

4. УЧТИ КОНТЕКСТ:
   - Текущее время: ${currentTime}${focusAnalysis.isEvening ? ' (вечер)' : ''}
   - Текущая дата: ${currentDateFormatted}
   - Задачи в процессе требуют завершения
   - Срочные задачи (время прошло) требуют немедленного внимания
${eveningNote ? `   ${eveningNote.split('\n   ')[1] || ''}` : ''}

ВАЖНО:
- Будь КРАТКИМ и КОНКРЕТНЫМ (максимум 4-5 предложений)
- Указывай конкретные названия задач из списка выше
- Фокусируйся на том, что нужно сделать СЕЙЧАС, а не на общих рекомендациях
- Если есть срочные задачи (🚨), они должны быть в приоритете
${stuckTasksNote ? `- ${stuckTasksNote.split('\n   ')[3] || stuckTasksNote.split('\n   ')[stuckTasksNote.split('\n   ').length - 1]}` : ''}`
                : `=== INSTRUCTIONS ===
Analyze priorities and tell me what is most important to focus on RIGHT NOW:

1. IDENTIFY MAIN PRIORITY:
   - Choose 1-2 most important tasks to focus on NOW
   - Consider urgency (time has passed or is coming soon)
   - Consider importance (tasks with time, tasks in progress)
${stuckTasksNote ? `   ${stuckTasksNote.split('\n   ')[0]}` : ''}
${eveningNote ? `   ${eveningNote.split('\n   ')[0]}` : ''}

2. JUSTIFY THE CHOICE:
   - Explain why these tasks require attention now
   - Specify concrete reasons (time, deadline, importance)
${stuckTasksNote ? `   ${stuckTasksNote.split('\n   ')[1] || ''}` : ''}

3. GIVE A CONCRETE ACTION PLAN:
   - What to do RIGHT NOW (next 1-2 hours)
   - What to do soon (today)
   - What to pay attention to tomorrow
${stuckTasksNote ? `   ${stuckTasksNote.split('\n   ')[2] || ''}` : ''}

4. CONSIDER CONTEXT:
   - Current time: ${currentTime}${focusAnalysis.isEvening ? ' (evening)' : ''}
   - Current date: ${currentDateFormatted}
   - Tasks in progress require completion
   - Urgent tasks (time passed) require immediate attention
${eveningNote ? `   ${eveningNote.split('\n   ')[1] || ''}` : ''}

IMPORTANT:
- Be BRIEF and SPECIFIC (maximum 4-5 sentences)
- Mention specific task names from the list above
- Focus on what needs to be done NOW, not general recommendations
- If there are urgent tasks (🚨), they should be prioritized
${stuckTasksNote ? `- ${stuckTasksNote.split('\n   ')[3] || stuckTasksNote.split('\n   ')[stuckTasksNote.split('\n   ').length - 1]}` : ''}`;
              
              // Если нет задач, упрощаем промпт
              if (!hasAnyTasks) {
                enhancedMessage = `${focusText}

${instructionText}`;
              } else {
                enhancedMessage = `${focusText}

${urgentSection ? `\n${urgentSection}\n` : ''}
${stuckSection ? `\n${stuckSection}\n` : ''}
${inProgressSection ? `\n${inProgressSection}\n` : ''}
${importantSection ? `\n${importantSection}\n` : ''}
${upcomingSection ? `\n${upcomingSection}\n` : ''}

${instructionText}`;
              }
              
              console.log('[Focus Priorities] Enhanced message (prompt):', enhancedMessage);
            } catch (focusError) {
              console.error('[Focus Priorities] Error in focus analysis:', focusError);
              enhancedMessage = suggestionText;
            }
          }
          
          // Получаем задачи за сегодня (для анализа продуктивности)
          const todayTasks = allTasks.filter(task => {
            if (!task.date) {
              if (!isProductivityAnalysis) return false;
              console.log('[Productivity Analysis] Task filtered out (no date):', task.title);
              return false;
            }
            const isToday = isSameDay(task.date, todayDate);
            if (!isToday && isProductivityAnalysis) {
              console.log('[Productivity Analysis] Task filtered out (not today):', task.title, `date: ${task.date.year}-${task.date.month}-${task.date.day}`);
            }
            return isToday;
          });
          
          // ЛОГИРОВАНИЕ: Задачи за сегодня
          if (isProductivityAnalysis) {
            console.log('[Productivity Analysis] Today tasks count:', todayTasks.length);
            console.log('[Productivity Analysis] Today tasks:', todayTasks.map(t => ({
              title: t.title,
              date: t.date ? `${t.date.year}-${t.date.month}-${t.date.day}` : 'null',
              status: t.status || 'todo',
              time: t.time || 'no time'
            })));
          }
          
          // Если это запрос на анализ продуктивности, выполняем специальный анализ
          if (isProductivityAnalysis) {
            try {
              const analysis = analyzeTodayProductivity(todayTasks);
              
              // ЛОГИРОВАНИЕ: Результат анализа
              console.log('[Productivity Analysis] Analysis result:', {
                totalTasks: analysis.totalTasks,
                completedCount: analysis.completedCount,
                inProgressCount: analysis.inProgressCount,
                todoCount: analysis.todoCount,
                completionRate: analysis.completionRate,
                productivityScore: analysis.productivityScore,
                completedTasks: analysis.completedTasks,
                inProgressTasks: analysis.inProgressTasks,
                todoTasks: analysis.todoTasks,
                delayedTasks: analysis.delayedTasks,
                upcomingTasks: analysis.upcomingTasks
              });
              
              // Формируем детальный промпт для анализа продуктивности
              const currentTime = new Date().toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
              // Преобразуем CalendarDate в обычный Date для форматирования
              const todayJsDate = todayDate.toDate(getLocalTimeZone());
              const currentDateFormatted = new Intl.DateTimeFormat(locale, { 
                weekday: 'long', 
                year: 'numeric', 
                month: 'long', 
                day: 'numeric' 
              }).format(todayJsDate);
            
            // Мультиязычные тексты
            const isRussian = language === 'ru';
            const summaryText = isRussian 
              ? `Подведи итоги за сегодня (${currentDateFormatted}, сейчас ${currentTime}) и проанализируй мою продуктивность.`
              : `Summarize today's progress (${currentDateFormatted}, current time ${currentTime}) and analyze my productivity.`;
            
            const statsHeader = isRussian ? '=== СТАТИСТИКА ЗА СЕГОДНЯ ===' : '=== TODAY\'S STATISTICS ===';
            const totalText = isRussian ? 'Всего задач:' : 'Total tasks:';
            const completedText = isRussian ? 'Выполнено:' : 'Completed:';
            const inProgressText = isRussian ? 'В процессе:' : 'In progress:';
            const todoText = isRussian ? 'К выполнению:' : 'To do:';
            const completionRateText = isRussian ? 'Процент выполнения:' : 'Completion rate:';
            const productivityScoreText = isRussian ? 'Оценка продуктивности:' : 'Productivity score:';
            
            // Формируем строку с оценкой продуктивности
            const productivityScoreLine = analysis.productivityScore !== null 
              ? `⭐ ${productivityScoreText} ${analysis.productivityScore}/10`
              : `⭐ ${productivityScoreText} ${isRussian ? 'Нет задач для оценки' : 'No tasks to evaluate'}`;
            
            const completedHeader = isRussian ? '=== ВЫПОЛНЕННЫЕ ЗАДАЧИ ===' : '=== COMPLETED TASKS ===';
            const inProgressHeader = isRussian ? '=== ЗАДАЧИ В ПРОЦЕССЕ ===' : '=== TASKS IN PROGRESS ===';
            const todoHeader = isRussian ? '=== НЕВЫПОЛНЕННЫЕ ЗАДАЧИ ===' : '=== UNCOMPLETED TASKS ===';
            const delayedHeader = isRussian 
              ? '⚠️ ЗАДЕРЖАННЫЕ ЗАДАЧИ (время прошло, но не выполнены):'
              : '⚠️ DELAYED TASKS (time has passed but not completed):';
            const upcomingHeader = isRussian 
              ? '⏰ ЗАДАЧИ, КОТОРЫЕ ЕЩЕ МОЖНО ВЫПОЛНИТЬ СЕГОДНЯ (время еще не наступило):'
              : '⏰ TASKS THAT CAN STILL BE DONE TODAY (time has not come yet):';
            
            const instructionHeader = isRussian ? '=== ИНСТРУКЦИЯ ===' : '=== INSTRUCTIONS ===';
            const instructionText = isRussian
              ? `ВАЖНО: ТЕКУЩЕЕ ВРЕМЯ: ${currentTime}. Учитывай это при анализе!

Проанализируй мою продуктивность за сегодня и дай:
1. Краткую оценку дня (2-3 предложения)
2. Что было сделано хорошо
3. Что можно улучшить
4. Конкретные рекомендации:
   - Для СЕГОДНЯ: укажи задачи из раздела "⏰ ЗАДАЧИ, КОТОРЫЕ ЕЩЕ МОЖНО ВЫПОЛНИТЬ СЕГОДНЯ" - их нужно выполнить СЕГОДНЯ, а не переносить на завтра!
   - Для ЗАВТРА: укажи только задачи из раздела "⚠️ ЗАДЕРЖАННЫЕ ЗАДАЧИ" (время которых уже прошло) или задачи без времени, которые точно не могут быть выполнены сегодня
${analysis.productivityScore !== null ? `5. Оценку продуктивности с комментарием (${analysis.productivityScore}/10)` : '5. Объясни, почему сегодня нет задач и дай рекомендации по планированию'}

КРИТИЧЕСКИ ВАЖНО:
- Задачи с временем, которое ЕЩЕ НЕ НАСТУПИЛО (из раздела "⏰ ЗАДАЧИ, КОТОРЫЕ ЕЩЕ МОЖНО ВЫПОЛНИТЬ СЕГОДНЯ"), должны оставаться на СЕГОДНЯ, а не переноситься на завтра!
- Текущее время: ${currentTime} - используй это для определения, какие задачи еще можно выполнить сегодня
- Рекомендации на завтра должны касаться ТОЛЬКО задач, время которых уже прошло или которые точно не могут быть выполнены сегодня

Будь конкретным, указывай названия задач из списка выше. Будь кратким и по делу (максимум 5-6 предложений).`
              : `IMPORTANT: CURRENT TIME: ${currentTime}. Consider this when analyzing!

Analyze my productivity for today and provide:
1. Brief assessment of the day (2-3 sentences)
2. What was done well
3. What can be improved
4. Specific recommendations:
   - For TODAY: mention tasks from "⏰ TASKS THAT CAN STILL BE DONE TODAY" section - they should be done TODAY, not moved to tomorrow!
   - For TOMORROW: mention only tasks from "⚠️ DELAYED TASKS" section (time has passed) or tasks without time that definitely cannot be done today
${analysis.productivityScore !== null ? `5. Productivity score with comment (${analysis.productivityScore}/10)` : '5. Explain why there are no tasks today and provide planning recommendations'}

CRITICALLY IMPORTANT:
- Tasks with time that HAS NOT YET COME (from "⏰ TASKS THAT CAN STILL BE DONE TODAY" section) should remain for TODAY, not be moved to tomorrow!
- Current time: ${currentTime} - use this to determine which tasks can still be done today
- Recommendations for tomorrow should concern ONLY tasks whose time has already passed or that definitely cannot be done today

Be specific, mention task names from the list above. Be brief and to the point (maximum 5-6 sentences).`;
            
            enhancedMessage = `${summaryText}

${statsHeader}
${totalText} ${analysis.totalTasks}
✅ ${completedText} ${analysis.completedCount}
🔄 ${inProgressText} ${analysis.inProgressCount}
📋 ${todoText} ${analysis.todoCount}
${analysis.totalTasks > 0 ? `📊 ${completionRateText} ${analysis.completionRate}%` : ''}
${productivityScoreLine}

${analysis.completedTasks.length > 0 ? `\n${completedHeader}\n${analysis.completedTasks.map((t, i) => `${i + 1}. ${t.title}${t.time ? ` (${t.time})` : ''}`).join('\n')}` : ''}

${analysis.inProgressTasks.length > 0 ? `\n${inProgressHeader}\n${analysis.inProgressTasks.map((t, i) => `${i + 1}. ${t.title}${t.time ? ` (${t.time})` : ''}`).join('\n')}` : ''}

${analysis.todoTasks.length > 0 ? `\n${todoHeader}\n${analysis.todoTasks.map((t, i) => `${i + 1}. ${t.title}${t.time ? ` (${t.time})` : ''}`).join('\n')}` : ''}

${analysis.delayedTasks.length > 0 ? `\n${delayedHeader}\n${analysis.delayedTasks.map((t, i) => `${i + 1}. ${t.title} (${t.time})`).join('\n')}` : ''}

${analysis.upcomingTasks.length > 0 ? `\n${upcomingHeader}\n${analysis.upcomingTasks.map((t, i) => `${i + 1}. ${t.title} (${t.time})`).join('\n')}` : ''}

${instructionHeader}
${instructionText}`;
              
              // ЛОГИРОВАНИЕ: Сформированный промпт
              console.log('[Productivity Analysis] Enhanced message (prompt):', enhancedMessage);
            } catch (analysisError) {
              console.error('[Productivity Analysis] Error in productivity analysis:', analysisError);
              // В случае ошибки используем базовый промпт, но все равно передаем задачи в контексте
              enhancedMessage = suggestionText;
            }
          }
          
          // Получаем задачи без даты (pending)
          const pendingTasks = allTasks.filter(task => !task.date);
          
          // Получаем задачи на ближайшие дни (сегодня + 7 дней)
          const upcomingTasks = allTasks.filter(task => {
            if (!task.date) return false;
            const taskDate = task.date;
            // Вычисляем разницу в днях через сравнение дат
            if (isSameDay(taskDate, todayDate)) return true;
            // Сравниваем даты: если задача в будущем и не дальше 7 дней
            if (taskDate.year > todayDate.year) return true;
            if (taskDate.year < todayDate.year) return false;
            if (taskDate.month > todayDate.month) return true;
            if (taskDate.month < todayDate.month) return false;
            const daysDiff = taskDate.day - todayDate.day;
            return daysDiff >= 0 && daysDiff <= 7;
          });
          
          // Формируем контекст: сегодняшние задачи + задачи без даты
          const allRelevantTasks = [...todayTasks, ...pendingTasks];
          
          tasksContext = allRelevantTasks.map(task => ({
            title: task.title,
            status: task.status,
            time: task.time,
            date: task.date?.toString() || 'без даты',
          }));
          
          // Добавляем статистику в контекст
          const stats = {
            todayCount: todayTasks.length,
            pendingCount: pendingTasks.length,
            upcomingCount: upcomingTasks.length,
            totalCount: allTasks.length,
            completedToday: todayTasks.filter(t => t.status === 'completed').length,
            inProgressToday: todayTasks.filter(t => t.status === 'in-progress').length,
            todoToday: todayTasks.filter(t => !t.status || t.status === 'todo').length,
          };
          
          // Добавляем статистику как дополнительное поле
          (tasksContext as any).stats = stats;
          
          // ЛОГИРОВАНИЕ: Контекст задач для ИИ
          console.log('[Productivity Analysis] Tasks context sent to AI:', tasksContext);
          console.log('[Productivity Analysis] Stats in context:', stats);
          console.log('[Productivity Analysis] ===== END ANALYSIS =====');
        } catch (error) {
          console.error('Error loading tasks:', error);
        }
      }
      
      // Формируем историю сообщений для поддержки контекста всего чата
      // Исключаем служебные сообщения типа 'thinking'
      const conversationHistory = messages
        .filter((msg) => {
          // Исключаем служебные сообщения
          if (msg.content === 'thinking') return false;
          return true;
        })
        .map((msg) => ({
          role: msg.role,
          content: msg.content,
        }));

      // ЛОГИРОВАНИЕ: Перед вызовом ИИ
      console.log('[Productivity Analysis] Calling AI with:');
      console.log('[Productivity Analysis] - Model:', selectedModel);
      console.log('[Productivity Analysis] - Enhanced message length:', enhancedMessage.length);
      console.log('[Productivity Analysis] - Conversation history length:', conversationHistory.length);
      console.log('[Productivity Analysis] - Tasks context:', tasksContext);
      
      const data = await callAI(
        enhancedMessage,
        selectedModel,
        userName,
        conversationHistory,
        tasksContext,
        language
      );
      
      // ЛОГИРОВАНИЕ: Ответ от ИИ
      console.log('[Productivity Analysis] AI response received:', data.response);

      const assistantMessage = {
        id: genId(),
        role: 'assistant' as const,
        content: data.response || t('chat.errors.cannotProcess'),
      };
      
      // Заменяем сообщение загрузки на реальный ответ
      setMessages((prev) => {
        const filtered = prev.filter((msg) => msg.id !== loadingMessageId);
        return [...filtered, assistantMessage];
      });

      // Сохраняем в Firestore асинхронно, не блокируя UI
      // Используем все сообщения для сохранения полного контекста
      const baseMessages = messages.filter((msg) => msg.id !== loadingMessageId && msg.content !== 'thinking');
      upsertChat({
        title: suggestionText.slice(0, 30) || 'New chat',
        preview: suggestionText.slice(0, 50),
        messages: [...baseMessages, assistantMessage],
      }).catch(console.error);
    } catch (error) {
      console.error('Error sending suggestion:', error);
      const errorMessage = error instanceof Error ? error.message : t('chat.errors.generic');
      const errorMsg = {
        id: genId(),
        role: 'assistant' as const,
        content:
              errorMessage.includes('VITE_DEEPSEEK_API_KEY') || errorMessage.includes('VITE_OPENROUTER_API_KEY') || errorMessage.includes('VITE_GOOGLE_API_KEY') || errorMessage.includes('is not set')
                ? 'API keys not configured: add VITE_DEEPSEEK_API_KEY, VITE_GOOGLE_API_KEY, or VITE_OPENROUTER_API_KEY to .env file and restart dev server.'
                : errorMessage || t('chat.errors.generic'),
      };
      
      // Удаляем сообщение загрузки и добавляем ошибку
      setMessages((prev) => {
        const filtered = prev.filter((msg) => {
          if (loadingMessageId && msg.id === loadingMessageId) return false;
          if (msg.content === 'thinking') return false;
          return true;
        });
        return [...filtered, errorMsg];
      });
      
      // Сохраняем в Firestore асинхронно
      const suggestionMsg = { role: 'user' as const, content: suggestionText, id: genId() };
      const newMessages = [suggestionMsg, errorMsg];
      
      upsertChat({
        title: suggestionText.slice(0, 30) || 'New chat',
        preview: suggestionText.slice(0, 50),
        messages: newMessages,
      }).catch(console.error);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="h-full bg-gray-100 dark:bg-gray-900 flex flex-col relative select-none text-gray-900 dark:text-neutral-100 min-h-0 overflow-hidden">
      {/* Header (like the example) */}
      <div className="flex items-center justify-end gap-2 px-3 py-2 bg-gray-100 dark:bg-gray-900 flex-shrink-0">
        <button
          type="button"
          onClick={() => {
            setMessages([]);
            setInputValue('');
            setCurrentChatId(null);
          }}
          className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs text-gray-600 dark:text-neutral-400 hover:text-gray-800 dark:hover:text-neutral-200 hover:bg-gray-200 dark:hover:bg-neutral-800 rounded-lg transition-colors"
        >
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4"></path>
          </svg>
          {t('chat.newChat')}
        </button>
        <button
          type="button"
          onClick={() => setIsHistoryOpen(!isHistoryOpen)}
          className="p-1.5 text-gray-600 dark:text-neutral-400 hover:text-gray-800 dark:hover:text-neutral-200 hover:bg-gray-200 dark:hover:bg-neutral-800 rounded-lg transition-colors"
          title={t('chat.historyTitle')}
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"></path>
          </svg>
        </button>
      </div>

      {/* Messages */}
      <div
        className="flex-1 overflow-y-auto px-4 pt-4 pb-1 custom-scrollbar bg-gray-50 dark:bg-gray-900 min-h-0 overscroll-contain touch-pan-y"
        style={{ WebkitOverflowScrolling: 'touch' }}
        // Ensure the chat always consumes wheel/touch scroll (calendar should not hijack it)
        onWheelCapture={(e) => e.stopPropagation()}
        onTouchMoveCapture={(e) => e.stopPropagation()}
      >
        {showWelcome ? (
          <div className="flex flex-col items-center justify-start py-6">
            <div className="max-w-xl w-full text-center">
              <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-1.5">
                {t('chat.welcome').replace('{{name}}', userName)}
              </h2>
              <p className="text-sm text-gray-600 dark:text-gray-400 mb-6">
                {t('chat.welcomeSubtitle')}
              </p>
              
              <div className="mt-6">
                <h3 className="text-xs font-semibold text-gray-700 dark:text-gray-300 uppercase tracking-wide mb-3">
                  {t('chat.suggested')}
                </h3>
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => handleSuggestionClick(t('chat.suggestions.summary'))}
                    className="text-left px-3 py-2 rounded-lg bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-gray-100 hover:border-gray-300 dark:hover:border-gray-600 transition-colors"
                  >
                    {t('chat.suggestions.summary')}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSuggestionClick(t('chat.suggestions.planWeek'))}
                    className="text-left px-3 py-2 rounded-lg bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-gray-100 hover:border-gray-300 dark:hover:border-gray-600 transition-colors"
                  >
                    {t('chat.suggestions.planWeek')}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSuggestionClick(t('chat.suggestions.importantFocus'))}
                    className="text-left px-3 py-2 rounded-lg bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-gray-100 hover:border-gray-300 dark:hover:border-gray-600 transition-colors"
                  >
                    {t('chat.suggestions.importantFocus')}
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {messages.map((message) => {
              const handleCopy = async () => {
                try {
                  await navigator.clipboard.writeText(message.content);
                  toast.success(language === 'ru' ? 'Скопировано' : 'Copied');
                } catch (error) {
                  // Fallback для старых браузеров
                  const textArea = document.createElement('textarea');
                  textArea.value = message.content;
                  textArea.style.position = 'fixed';
                  textArea.style.opacity = '0';
                  document.body.appendChild(textArea);
                  textArea.select();
                  try {
                    document.execCommand('copy');
                    toast.success(language === 'ru' ? 'Скопировано' : 'Copied');
                  } catch (err) {
                    toast.error(language === 'ru' ? 'Не удалось скопировать' : 'Failed to copy');
                  }
                  document.body.removeChild(textArea);
                }
              };

              return (
                <div
                  key={message.id}
                  className={`flex ${
                    message.role === 'user' ? 'justify-end' : 'justify-start'
                  } group`}
                >
                  <div className="max-w-[85%] relative">
                    {message.role === 'user' ? (
                      <div className={`${getAccentChatMessageClasses(accentColor)} text-white rounded-2xl px-4 py-3 relative`}>
                        <div className="whitespace-pre-wrap text-sm leading-relaxed">{message.content}</div>
                        <button
                          type="button"
                          onClick={handleCopy}
                          className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity p-1.5 rounded hover:bg-white/20"
                          title={language === 'ru' ? 'Копировать' : 'Copy'}
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"></path>
                          </svg>
                        </button>
                      </div>
                    ) : message.content === 'thinking' ? (
                      <div className="flex items-center gap-1.5 py-1">
                        <div className="w-2 h-2 bg-gray-400 dark:bg-gray-500 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></div>
                        <div className="w-2 h-2 bg-gray-400 dark:bg-gray-500 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></div>
                        <div className="w-2 h-2 bg-gray-400 dark:bg-gray-500 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></div>
                      </div>
                    ) : (
                      <div className="text-sm leading-relaxed text-gray-900 dark:text-neutral-100 ai-message relative">
                        <div className="markdown-content">
                          {message.content.includes('[перейдите на Plus](#upgrade-to-plus)') || message.content.includes('[upgrade to Plus](#upgrade-to-plus)') ? (
                            <p>
                              {language === 'ru' 
                                ? (
                                  <>
                                    Лимит исчерпан для этой модели (5 запросов всего). Попробуйте другую модель или{' '}
                                    <button
                                      type="button"
                                      onClick={() => setIsUpgradeModalOpen(true)}
                                      className={`${getAccentTextClasses(accentColor)} underline hover:opacity-80 transition-opacity cursor-pointer`}
                                    >
                                      перейдите на Plus
                                    </button>
                                    .
                                  </>
                                )
                                : (
                                  <>
                                    Limit reached for this model (5 requests total). Try another model or{' '}
                                    <button
                                      type="button"
                                      onClick={() => setIsUpgradeModalOpen(true)}
                                      className={`${getAccentTextClasses(accentColor)} underline hover:opacity-80 transition-opacity cursor-pointer`}
                                    >
                                      upgrade to Plus
                                    </button>
                                    .
                                  </>
                                )
                              }
                            </p>
                          ) : (
                            <ReactMarkdown 
                              remarkPlugins={[remarkGfm]}
                              components={{
                                a: ({ node, ...props }) => {
                                  if (props.href === '#upgrade-to-plus') {
                                    return (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.preventDefault();
                                          setIsUpgradeModalOpen(true);
                                        }}
                                        className={`${getAccentTextClasses(accentColor)} underline hover:opacity-80 transition-opacity cursor-pointer`}
                                      >
                                        {props.children}
                                      </button>
                                    );
                                  }
                                  return <a {...props} target="_blank" rel="noopener noreferrer" className="text-blue-600 dark:text-blue-400 hover:underline" />;
                                },
                              }}
                            >
                              {message.content}
                            </ReactMarkdown>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={handleCopy}
                          className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity p-1.5 rounded bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700"
                          title={language === 'ru' ? 'Копировать' : 'Copy'}
                        >
                          <svg className="w-4 h-4 text-gray-600 dark:text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"></path>
                          </svg>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
            <div ref={messagesEndRef} />
          </div>
        )}
      </div>

      {/* Input Area */}
      <div className="bg-gray-100 dark:bg-gray-900 px-4 pt-3 pb-1 flex-shrink-0">
        <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-neutral-700">
          <textarea
            ref={textareaRef}
            placeholder={t('chat.placeholder')}
            className="w-full px-4 py-3 text-sm text-gray-700 dark:text-neutral-100 placeholder-gray-400 dark:placeholder-gray-500 bg-white dark:bg-gray-800 resize-none focus:outline-none rounded-t-lg border-0 custom-scrollbar"
            style={{ fontSize: '16px', minHeight: '84px', maxHeight: '150px' }}
            rows={3}
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyDown={(e) => {
              // Enter = send, Shift+Enter = newline
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
            disabled={isLoading}
          />

          {/* Controls Section */}
          <div className="flex items-center justify-between px-3 py-2 border-t border-gray-200 dark:border-neutral-700">
            {/* Model Selector - Custom Dropdown */}
            <div className="flex items-center gap-1 relative" ref={modelDropdownRef}>
              <button
                ref={modelButtonRef}
                type="button"
                draggable={false}
                onClick={() => {
                  if (window.innerWidth < 1024) {
                    // На мобильных вычисляем позицию и используем портал
                    if (modelButtonRef.current) {
                      const rect = modelButtonRef.current.getBoundingClientRect();
                      setModelDropdownPosition({
                        top: rect.top - 8, // 8px отступ сверху
                        left: rect.left,
                        width: rect.width,
                      });
                    }
                  }
                  setIsModelDropdownOpen(!isModelDropdownOpen);
                }}
                className="flex items-center gap-1.5 text-xs text-gray-700 dark:text-neutral-300 hover:text-gray-900 dark:hover:text-neutral-100 px-2 py-1 rounded hover:bg-gray-50 dark:hover:bg-neutral-700 transition-colors"
              >
                {/* Provider icon */}
                {selectedModel === 'Google Flash' ? (
                  <img 
                    src="/Google-Logo.svg" 
                    alt="Google" 
                    className="w-4 h-4 flex-shrink-0 object-contain"
                  />
                ) : (
                  <img 
                    src="/DeepSeek-Logo.svg" 
                    alt="DeepSeek" 
                    className="w-4 h-4 flex-shrink-0 object-contain"
                  />
                )}
                <span>{selectedModelLabel}</span>
                {/* Dropdown Arrow */}
                <svg className={`w-3 h-3 transition-transform ${isModelDropdownOpen ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"></path>
                </svg>
              </button>

              {/* Dropdown Menu - Desktop */}
              {isModelDropdownOpen && window.innerWidth >= 1024 && (
                <div className="absolute bottom-full left-0 mb-2 w-full bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-xl z-[9999] overflow-hidden min-w-[280px] py-1">
                  {models.map((model, index) => {
                    const isSelected = selectedModel === model.value;
                    const isGoogle = model.value === 'Google Flash';
                    const isReasoner = model.value === 'DeepSeek Reasoner';
                    
                    // Используем акцентный цвет из темы, если пользователь авторизован, иначе синий
                    const activeColor = user ? accentColor : 'blue';
                    
                    // Функции для получения классов цветов на основе активного цвета
                    const getSelectedBorderClasses = (color: string) => {
                      const borderMap: Record<string, string> = {
                        red: 'border-l-2 border-red-500',
                        orange: 'border-l-2 border-orange-500',
                        green: 'border-l-2 border-green-500',
                        blue: 'border-l-2 border-blue-500',
                        purple: 'border-l-2 border-purple-500',
                        pink: 'border-l-2 border-pink-500',
                        indigo: 'border-l-2 border-indigo-500',
                        cyan: 'border-l-2 border-cyan-500',
                        teal: 'border-l-2 border-teal-500',
                        yellow: 'border-l-2 border-yellow-500',
                      };
                      return borderMap[color] || borderMap.blue;
                    };
                    
                    const getSelectedTextClasses = (color: string) => {
                      const textMap: Record<string, string> = {
                        red: 'text-red-500 dark:text-red-400',
                        orange: 'text-orange-500 dark:text-orange-400',
                        green: 'text-green-500 dark:text-green-400',
                        blue: 'text-blue-500 dark:text-blue-400',
                        purple: 'text-purple-500 dark:text-purple-400',
                        pink: 'text-pink-500 dark:text-pink-400',
                        indigo: 'text-indigo-500 dark:text-indigo-400',
                        cyan: 'text-cyan-500 dark:text-cyan-400',
                        teal: 'text-teal-500 dark:text-teal-400',
                        yellow: 'text-yellow-500 dark:text-yellow-400',
                      };
                      return textMap[color] || textMap.blue;
                    };
                    
                    const getSelectedTextLightClasses = (color: string) => {
                      const textMap: Record<string, string> = {
                        red: 'text-red-400 dark:text-red-300',
                        orange: 'text-orange-400 dark:text-orange-300',
                        green: 'text-green-400 dark:text-green-300',
                        blue: 'text-blue-400 dark:text-blue-300',
                        purple: 'text-purple-400 dark:text-purple-300',
                        pink: 'text-pink-400 dark:text-pink-300',
                        indigo: 'text-indigo-400 dark:text-indigo-300',
                        cyan: 'text-cyan-400 dark:text-cyan-300',
                        teal: 'text-teal-400 dark:text-teal-300',
                        yellow: 'text-yellow-400 dark:text-yellow-300',
                      };
                      return textMap[color] || textMap.blue;
                    };
                    
                    const getSelectedBadgeClasses = (color: string) => {
                      const badgeMap: Record<string, string> = {
                        red: 'bg-red-600 dark:bg-red-500',
                        orange: 'bg-orange-600 dark:bg-orange-500',
                        green: 'bg-green-600 dark:bg-green-500',
                        blue: 'bg-blue-600 dark:bg-blue-500',
                        purple: 'bg-purple-600 dark:bg-purple-500',
                        pink: 'bg-pink-600 dark:bg-pink-500',
                        indigo: 'bg-indigo-600 dark:bg-indigo-500',
                        cyan: 'bg-cyan-600 dark:bg-cyan-500',
                        teal: 'bg-teal-600 dark:bg-teal-500',
                        yellow: 'bg-yellow-600 dark:bg-yellow-500',
                      };
                      return badgeMap[color] || badgeMap.blue;
                    };
                    
                    return (
                    <div key={model.value}>
                      <button
                        type="button"
                        onClick={async () => {
                          setSelectedModel(model.value);
                          setIsModelDropdownOpen(false);
                          // Обновляем счетчик для выбранной модели
                          const remaining = await getMessagesRemaining(user?.uid, model.value);
                          setMessagesRemaining(remaining);
                          setModelRemainingCounts(prev => ({
                            ...prev,
                            [model.value]: remaining
                          }));
                        }}
                        className={`w-full text-left px-4 py-3 transition-colors flex items-center gap-3 ${
                          isSelected
                            ? `${getSelectedBorderClasses(activeColor)}`
                            : ''
                        } ${index > 0 ? 'border-t border-gray-100 dark:border-gray-700' : ''}`}
                      >
                        {/* Provider icon */}
                        {isGoogle ? (
                        <img 
                          src="/Google-Logo.svg" 
                          alt="Google" 
                            className="w-6 h-6 flex-shrink-0 object-contain"
                        />
                      ) : (
                        <img 
                          src="/DeepSeek-Logo.svg" 
                          alt="DeepSeek" 
                            className="w-6 h-6 flex-shrink-0 object-contain"
                        />
                      )}
                        
                        {/* Model info */}
                      <div className="flex flex-col min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className={`font-medium text-sm truncate ${
                              isSelected ? getSelectedTextClasses(activeColor) : 'text-gray-900 dark:text-gray-100'
                            }`}>
                              {model.label}
                            </span>
                            {isReasoner && (
                              <span className={`px-1.5 py-0.5 ${getSelectedBadgeClasses(activeColor)} text-white text-[10px] font-semibold rounded`}>
                                PRO
                              </span>
                            )}
                      </div>
                          <span className={`text-[11px] mt-0.5 truncate ${
                            isSelected ? getSelectedTextLightClasses(activeColor) : 'text-gray-500 dark:text-gray-400'
                          }`}>
                            {model.description}
                          </span>
                        </div>
                        
                        {/* Remaining count */}
                        <span className={`text-[11px] whitespace-nowrap ml-auto ${
                          isSelected ? getSelectedTextLightClasses(activeColor) : 'text-gray-500 dark:text-gray-400'
                        }`}>
                          {(() => {
                            const modelRemaining = modelRemainingCounts[model.value] ?? messagesRemaining;
                            return modelRemaining === Infinity 
                              ? (language === 'ru' ? 'Безлимит' : 'Unlimited')
                              : modelRemaining === 0
                              ? (language === 'ru' ? 'Лимит исчерпан' : 'Limit reached')
                              : `${modelRemaining} ${language === 'ru' ? 'осталось' : 'left'}`
                          })()}
                        </span>
                      </button>
                    </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Mobile Dropdown Portal */}
            {isModelDropdownOpen && modelDropdownPosition && typeof document !== 'undefined' && document.body && window.innerWidth < 1024 && (
              createPortal(
                <>
                  {/* Overlay */}
                  <div
                    className="fixed inset-0 z-[9998] bg-transparent"
                    onMouseDown={(e) => {
                      // Закрываем только если клик был именно на overlay, а не на dropdown
                      const target = e.target as HTMLElement;
                      if (target && !target.closest('[data-dropdown-content]')) {
                        setIsModelDropdownOpen(false);
                        setModelDropdownPosition(null);
                      }
                    }}
                  />
                  {/* Dropdown */}
                  <div
                    data-dropdown-content
                    className="fixed z-[9999] bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg shadow-xl overflow-hidden min-w-[280px] max-h-[calc(100vh-2rem)] overflow-y-auto py-1"
                    style={{
                      bottom: `${window.innerHeight - modelDropdownPosition.top + 8}px`, // Открываем вверх от кнопки
                      left: `${modelDropdownPosition.left}px`,
                      width: `${modelDropdownPosition.width}px`,
                    }}
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={(e) => e.stopPropagation()}
                  >
                    {models.map((model, index) => {
                      const isSelected = selectedModel === model.value;
                      const isGoogle = model.value === 'Google Flash';
                      const isReasoner = model.value === 'DeepSeek Reasoner';
                      
                      const activeColor = user ? accentColor : 'blue';
                      
                      const getSelectedBorderClasses = (color: string) => {
                        const borderMap: Record<string, string> = {
                          red: 'border-l-2 border-red-500',
                          orange: 'border-l-2 border-orange-500',
                          green: 'border-l-2 border-green-500',
                          blue: 'border-l-2 border-blue-500',
                          purple: 'border-l-2 border-purple-500',
                          pink: 'border-l-2 border-pink-500',
                          indigo: 'border-l-2 border-indigo-500',
                          cyan: 'border-l-2 border-cyan-500',
                          teal: 'border-l-2 border-teal-500',
                          yellow: 'border-l-2 border-yellow-500',
                        };
                        return borderMap[color] || borderMap.blue;
                      };
                      
                      const getSelectedTextClasses = (color: string) => {
                        const textMap: Record<string, string> = {
                          red: 'text-red-500 dark:text-red-400',
                          orange: 'text-orange-500 dark:text-orange-400',
                          green: 'text-green-500 dark:text-green-400',
                          blue: 'text-blue-500 dark:text-blue-400',
                          purple: 'text-purple-500 dark:text-purple-400',
                          pink: 'text-pink-500 dark:text-pink-400',
                          indigo: 'text-indigo-500 dark:text-indigo-400',
                          cyan: 'text-cyan-500 dark:text-cyan-400',
                          teal: 'text-teal-500 dark:text-teal-400',
                          yellow: 'text-yellow-500 dark:text-yellow-400',
                        };
                        return textMap[color] || textMap.blue;
                      };
                      
                      const getSelectedTextLightClasses = (color: string) => {
                        const textMap: Record<string, string> = {
                          red: 'text-red-400 dark:text-red-300',
                          orange: 'text-orange-400 dark:text-orange-300',
                          green: 'text-green-400 dark:text-green-300',
                          blue: 'text-blue-400 dark:text-blue-300',
                          purple: 'text-purple-400 dark:text-purple-300',
                          pink: 'text-pink-400 dark:text-pink-300',
                          indigo: 'text-indigo-400 dark:text-indigo-300',
                          cyan: 'text-cyan-400 dark:text-cyan-300',
                          teal: 'text-teal-400 dark:text-teal-300',
                          yellow: 'text-yellow-400 dark:text-yellow-300',
                        };
                        return textMap[color] || textMap.blue;
                      };
                      
                      const getSelectedBadgeClasses = (color: string) => {
                        const badgeMap: Record<string, string> = {
                          red: 'bg-red-600 dark:bg-red-500',
                          orange: 'bg-orange-600 dark:bg-orange-500',
                          green: 'bg-green-600 dark:bg-green-500',
                          blue: 'bg-blue-600 dark:bg-blue-500',
                          purple: 'bg-purple-600 dark:bg-purple-500',
                          pink: 'bg-pink-600 dark:bg-pink-500',
                          indigo: 'bg-indigo-600 dark:bg-indigo-500',
                          cyan: 'bg-cyan-600 dark:bg-cyan-500',
                          teal: 'bg-teal-600 dark:bg-teal-500',
                          yellow: 'bg-yellow-600 dark:bg-yellow-500',
                        };
                        return badgeMap[color] || badgeMap.blue;
                      };
                      
                      return (
                        <div key={model.value}>
                          <button
                            type="button"
                            onClick={async (e) => {
                              e.stopPropagation();
                              setSelectedModel(model.value);
                              setIsModelDropdownOpen(false);
                              setModelDropdownPosition(null);
                              // Обновляем счетчик для выбранной модели
                              const remaining = await getMessagesRemaining(user?.uid, model.value);
                              setMessagesRemaining(remaining);
                              setModelRemainingCounts(prev => ({
                                ...prev,
                                [model.value]: remaining
                              }));
                            }}
                            className={`w-full text-left px-4 py-3 transition-colors flex items-center gap-3 ${
                              isSelected
                                ? `${getSelectedBorderClasses(activeColor)}`
                                : ''
                            } ${index > 0 ? 'border-t border-gray-100 dark:border-gray-700' : ''}`}
                          >
                          {isGoogle ? (
                            <img 
                              src="/Google-Logo.svg" 
                              alt="Google" 
                              className="w-6 h-6 flex-shrink-0 object-contain"
                            />
              ) : (
                            <img 
                              src="/DeepSeek-Logo.svg" 
                              alt="DeepSeek" 
                              className="w-6 h-6 flex-shrink-0 object-contain"
                            />
                          )}
                          
                          <div className="flex flex-col min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className={`font-medium text-sm truncate ${
                                isSelected ? getSelectedTextClasses(activeColor) : 'text-gray-900 dark:text-gray-100'
                              }`}>
                                {model.label}
                              </span>
                              {isReasoner && (
                                <span className={`px-1.5 py-0.5 ${getSelectedBadgeClasses(activeColor)} text-white text-[10px] font-semibold rounded`}>
                                  PRO
                                </span>
                              )}
                            </div>
                            <span className={`text-[11px] mt-0.5 truncate ${
                              isSelected ? getSelectedTextLightClasses(activeColor) : 'text-gray-500 dark:text-gray-400'
                            }`}>
                              {model.description}
                            </span>
            </div>
                          
                          <span className={`text-[11px] whitespace-nowrap ml-auto ${
                            isSelected ? getSelectedTextLightClasses(activeColor) : 'text-gray-500 dark:text-gray-400'
                          }`}>
                            {(() => {
                              const modelRemaining = modelRemainingCounts[model.value] ?? messagesRemaining;
                              return modelRemaining === Infinity 
                                ? (language === 'ru' ? 'Безлимит' : 'Unlimited')
                                : modelRemaining === 0
                                ? (language === 'ru' ? 'Лимит исчерпан' : 'Limit reached')
                                : `${modelRemaining} ${language === 'ru' ? 'осталось' : 'left'}`
                            })()}
                          </span>
                        </button>
                      </div>
                      );
                    })}
                  </div>
                </>,
                document.body
              )
            )}

            {/* Send Button */}
            <button
              type="button"
              draggable={false}
              onClick={handleSend}
              disabled={!inputValue.trim() || isLoading}
              className="px-4 py-1.5 text-sm text-gray-600 dark:text-neutral-400 hover:text-gray-800 dark:hover:text-neutral-200 hover:bg-gray-50 dark:hover:bg-neutral-700 rounded transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isLoading ? t('chat.sending') : t('chat.send')}
            </button>
          </div>
        </div>
      </div>

      {/* Chat History Modal */}
      {isHistoryOpen && typeof document !== 'undefined' && document.body && (
        <>
          {createPortal(
            <div
              className="fixed inset-0 z-[60]"
              onClick={() => setIsHistoryOpen(false)}
            >
              <div
                className="absolute top-16 right-4 w-80 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-xl max-h-[calc(100vh-5rem)] overflow-hidden flex flex-col"
                onClick={(e) => e.stopPropagation()}
              >
                {/* Header */}
                <div className="p-4 border-b border-gray-200 dark:border-gray-700">
                  <h3 className="text-lg font-semibold text-gray-900 dark:text-white">{t('chat.historyTitle')}</h3>
                </div>

                {/* Chat List */}
                <div className="flex-1 overflow-y-auto custom-scrollbar p-2">
                  {chatHistory.length === 0 ? (
                    <div className="text-center py-8 text-gray-500 dark:text-gray-400 text-sm">
                      {t('chat.noHistory')}
                    </div>
                  ) : (
                    <div className="space-y-1">
                      {chatHistory.map((chat) => (
                        <div
                          key={chat.id}
                          className={`group flex items-center gap-2 p-3 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors ${
                            currentChatId === chat.id ? 'bg-gray-50 dark:bg-gray-700' : ''
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              // Загружаем сообщения выбранного чата
                              setMessages(chat.messages);
                              setCurrentChatId(chat.id);
                              setIsHistoryOpen(false);
                            }}
                            className="flex-1 text-left min-w-0"
                          >
                            <div className="flex items-start justify-between mb-1">
                              <h4 className={`text-sm font-medium text-gray-900 dark:text-white transition-colors ${getAccentGroupHoverClasses(accentColor)}`}>
                                {chat.title}
                              </h4>
                              <span className="text-xs text-gray-400 dark:text-gray-500 ml-2 whitespace-nowrap">
                                {formatTimestamp(chat.timestamp)}
                              </span>
                            </div>
                            <p className="text-xs text-gray-500 dark:text-gray-400 line-clamp-2">
                              {chat.preview}
                            </p>
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              // Проверяем, нужно ли показывать подтверждение
                              const skipConfirm = localStorage.getItem('skipDeleteChatConfirm') === 'true';
                              if (skipConfirm) {
                                // Удаляем сразу, если пользователь выбрал "больше не показывать"
                                handleDeleteChat(chat.id);
                              } else {
                                // Показываем модальное окно подтверждения
                                setChatToDelete(chat.id);
                                setIsDeleteConfirmOpen(true);
                              }
                            }}
                            className="opacity-0 group-hover:opacity-100 p-1.5 text-gray-400 dark:text-gray-500 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 rounded transition-all"
                            title="Delete chat"
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path>
                            </svg>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>,
            document.body
          )}
        </>
      )}

      {/* Модальное окно подтверждения удаления чата */}
      {isDeleteConfirmOpen && createPortal(
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black bg-opacity-50 dark:bg-opacity-70"
          onClick={handleCancelDelete}
        >
          <div
            className="bg-white dark:bg-gray-800 rounded-lg shadow-xl p-6 w-full max-w-md mx-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-xl font-semibold text-gray-900 dark:text-white mb-4">
              {language === 'ru' ? 'Удалить чат?' : 'Delete chat?'}
            </h3>
            <p className="text-gray-700 dark:text-gray-300 mb-6">
              {language === 'ru' 
                ? 'Вы уверены, что хотите удалить этот чат? Это действие нельзя отменить.'
                : 'Are you sure you want to delete this chat? This action cannot be undone.'}
            </p>
            <div className="flex items-center mb-6">
              <input
                type="checkbox"
                id="dontShowAgainChat"
                checked={dontShowAgain}
                onChange={(e) => setDontShowAgain(e.target.checked)}
                className={`w-4 h-4 ${getAccentTextBaseClasses(accentColor)} bg-gray-100 border-gray-300 rounded ${getAccentFocusRingClasses(accentColor)} dark:ring-offset-gray-800 focus:ring-2 dark:bg-gray-700 dark:border-gray-600`}
              />
              <label
                htmlFor="dontShowAgainChat"
                className="ml-2 text-sm font-medium text-gray-700 dark:text-gray-300 cursor-pointer"
              >
                {language === 'ru' ? 'Больше не показывать' : "Don't show again"}
              </label>
            </div>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={handleCancelDelete}
                className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-700 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors"
              >
                {language === 'ru' ? 'Отмена' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-4 py-2 text-sm font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 transition-colors"
              >
                {language === 'ru' ? 'Удалить' : 'Delete'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Upgrade Modal */}
      <UpgradeModal isOpen={isUpgradeModalOpen} onClose={() => setIsUpgradeModalOpen(false)} />
    </div>
  );
};

const formatTimestamp = (date: Date): string => {
  const now = new Date();
  const diff = now.getTime() - date.getTime();
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);

  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  if (hours < 24) return `${hours}h ago`;
  if (days < 7) return `${days}d ago`;
  return date.toLocaleDateString();
};

