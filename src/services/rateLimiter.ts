/**
 * Rate Limiter Service
 * Ограничивает использование AI-чата для предотвращения злоупотреблений
 */

export interface RateLimitState {
  messagesToday: number;
  messagesByModel: Record<string, number>; // Количество запросов по каждой модели (постоянный счетчик, не сбрасывается)
  lastMessageTime: number;
  dailyResetTime: number;
}

/**
 * Проверяет, есть ли у пользователя активный план PLUS
 */
async function isPlusUser(uid: string | null | undefined): Promise<boolean> {
  if (!uid) return false;
  try {
    const { getUserProfile } = await import('@/services/profile');
    const profile = await getUserProfile(uid);
    
    if (profile?.plan !== 'plus') {
      return false;
    }

    // Если подписка навсегда - всегда активна
    if (profile?.subscriptionType === 'forever') {
      return true;
    }

    // Если подписка ежемесячная - проверяем срок действия
    if (profile?.subscriptionType === 'monthly' && profile?.subscriptionExpiresAt) {
      const expiresAt = profile.subscriptionExpiresAt;
      let expiresDate: Date;
      
      // Обрабатываем разные форматы даты (Timestamp, Date, string)
      if (expiresAt instanceof Date) {
        expiresDate = expiresAt;
      } else if (typeof expiresAt === 'string') {
        expiresDate = new Date(expiresAt);
      } else if (expiresAt && typeof expiresAt === 'object' && 'toDate' in expiresAt) {
        // Firestore Timestamp
        expiresDate = (expiresAt as any).toDate();
      } else if (expiresAt && typeof expiresAt === 'object' && 'seconds' in expiresAt) {
        // Firestore Timestamp в формате {seconds, nanoseconds}
        expiresDate = new Date((expiresAt as any).seconds * 1000);
      } else {
        // Если не можем определить формат, считаем что подписка активна
        console.warn('Unknown subscriptionExpiresAt format:', expiresAt);
        return true;
      }

      const now = new Date();
      const isActive = expiresDate > now;
      
      // Если подписка истекла, автоматически сбрасываем на free
      if (!isActive) {
        try {
          const { updateUserPlan } = await import('@/services/profile');
          await updateUserPlan(uid, 'free');
        } catch (error) {
          console.error('Error resetting expired subscription:', error);
        }
        return false;
      }
      
      return true;
    }

    // Если тип подписки не указан, но plan === 'plus', считаем что это forever (для обратной совместимости)
    return true;
  } catch (error) {
    console.error('Error checking user plan:', error);
    return false;
  }
}

// Конфигурация лимитов
const RATE_LIMITS = {
  // Максимальное количество сообщений в день для бесплатных пользователей
  MAX_MESSAGES_PER_DAY: 30,
  // Максимальное количество запросов на каждую модель для бесплатных пользователей
  MAX_MESSAGES_PER_MODEL: 5,
  // Минимальная задержка между сообщениями (в миллисекундах)
  MIN_MESSAGE_INTERVAL: 3000, // 3 секунды
  // Максимальная длина сообщения (в символах)
  MAX_MESSAGE_LENGTH: 500,
  // Ключ для localStorage
  STORAGE_KEY: 'ai_chat_rate_limit',
} as const;

/**
 * Получает текущее состояние лимитов из localStorage
 */
export function getRateLimitState(): RateLimitState {
  try {
    const stored = localStorage.getItem(RATE_LIMITS.STORAGE_KEY);
    if (stored) {
      const state = JSON.parse(stored) as RateLimitState;
      // Проверяем, не нужно ли сбросить дневной лимит
      const now = Date.now();
      if (now >= state.dailyResetTime) {
        // Сброс только дневного лимита, НЕ сбрасываем счетчики по моделям (они постоянные)
        return {
          messagesToday: 0,
          messagesByModel: state.messagesByModel || {}, // Сохраняем счетчики по моделям
          lastMessageTime: state.lastMessageTime,
          dailyResetTime: getNextResetTime(),
        };
      }
      // Убеждаемся, что messagesByModel существует
      if (!state.messagesByModel) {
        state.messagesByModel = {};
      }
      return state;
    }
  } catch (error) {
    console.error('Error reading rate limit state:', error);
  }
  
  // Возвращаем начальное состояние
  return {
    messagesToday: 0,
    messagesByModel: {},
    lastMessageTime: 0,
    dailyResetTime: getNextResetTime(),
  };
}

/**
 * Сохраняет состояние лимитов в localStorage
 */
function saveRateLimitState(state: RateLimitState): void {
  try {
    localStorage.setItem(RATE_LIMITS.STORAGE_KEY, JSON.stringify(state));
  } catch (error) {
    console.error('Error saving rate limit state:', error);
  }
}

/**
 * Вычисляет время следующего сброса (полночь следующего дня)
 */
function getNextResetTime(): number {
  const now = new Date();
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(0, 0, 0, 0);
  return tomorrow.getTime();
}

/**
 * Проверяет, можно ли отправить сообщение
 * @param messageLength - длина сообщения
 * @param uid - ID пользователя
 * @param model - название модели AI
 * @param language - язык интерфейса ('ru' | 'en')
 * @returns {object} { allowed: boolean, reason?: string, timeUntilNext?: number, messagesRemaining?: number }
 */
export async function checkRateLimit(messageLength: number, uid?: string | null, model?: string, language: 'ru' | 'en' = 'en'): Promise<{
  allowed: boolean;
  reason?: string;
  timeUntilNext?: number;
  messagesRemaining?: number;
}> {
  // Проверка длины сообщения (применяется ко всем)
  if (messageLength > RATE_LIMITS.MAX_MESSAGE_LENGTH) {
    return {
      allowed: false,
      reason: language === 'ru'
        ? `Сообщение слишком длинное. Максимальная длина ${RATE_LIMITS.MAX_MESSAGE_LENGTH} символов.`
        : `Message is too long. Maximum length is ${RATE_LIMITS.MAX_MESSAGE_LENGTH} characters.`,
    };
  }

  // Если у пользователя план PLUS, пропускаем лимиты
  const isPlus = await isPlusUser(uid);
  if (isPlus) {
    return {
      allowed: true,
      messagesRemaining: Infinity,
    };
  }

  const state = getRateLimitState();
  const now = Date.now();

  // Проверка лимита на модель (5 запросов на модель всего, не в день)
  if (model) {
    const modelMessages = state.messagesByModel?.[model] || 0;
    if (modelMessages >= RATE_LIMITS.MAX_MESSAGES_PER_MODEL) {
      return {
        allowed: false,
        reason: language === 'ru'
          ? `Лимит исчерпан для этой модели (${RATE_LIMITS.MAX_MESSAGES_PER_MODEL} запросов всего). Попробуйте другую модель или перейдите на Plus.`
          : `Limit reached for this model (${RATE_LIMITS.MAX_MESSAGES_PER_MODEL} requests total). Try another model or upgrade to Plus.`,
        messagesRemaining: 0,
      };
    }
  }

  // Проверка дневного лимита
  if (state.messagesToday >= RATE_LIMITS.MAX_MESSAGES_PER_DAY) {
    const timeUntilReset = state.dailyResetTime - now;
    const hoursUntilReset = Math.ceil(timeUntilReset / (1000 * 60 * 60));
    const hoursText = language === 'ru' 
      ? hoursUntilReset === 1 ? 'час' : hoursUntilReset < 5 ? 'часа' : 'часов'
      : hoursUntilReset === 1 ? 'hour' : 'hours';
    return {
      allowed: false,
      reason: language === 'ru'
        ? `Дневной лимит сообщений исчерпан (${RATE_LIMITS.MAX_MESSAGES_PER_DAY} сообщений). Сброс через ${hoursUntilReset} ${hoursText}.`
        : `Daily message limit reached (${RATE_LIMITS.MAX_MESSAGES_PER_DAY} messages). Reset in ${hoursUntilReset} ${hoursText}.`,
      timeUntilNext: timeUntilReset,
    };
  }

  // Проверка минимальной задержки между сообщениями
  const timeSinceLastMessage = now - state.lastMessageTime;
  if (state.lastMessageTime > 0 && timeSinceLastMessage < RATE_LIMITS.MIN_MESSAGE_INTERVAL) {
    const timeUntilNext = RATE_LIMITS.MIN_MESSAGE_INTERVAL - timeSinceLastMessage;
    const seconds = Math.ceil(timeUntilNext / 1000);
    const secondsText = language === 'ru'
      ? seconds === 1 ? 'секунду' : seconds < 5 ? 'секунды' : 'секунд'
      : seconds === 1 ? 'second' : 'seconds';
    return {
      allowed: false,
      reason: language === 'ru'
        ? `Пожалуйста, подождите ${seconds} ${secondsText} перед отправкой следующего сообщения.`
        : `Please wait ${seconds} ${secondsText} before sending another message.`,
      timeUntilNext,
    };
  }

  // Вычисляем оставшиеся запросы для текущей модели
  let messagesRemaining = RATE_LIMITS.MAX_MESSAGES_PER_DAY - state.messagesToday - 1;
  if (model) {
    const modelMessages = state.messagesByModel?.[model] || 0;
    const modelRemaining = RATE_LIMITS.MAX_MESSAGES_PER_MODEL - modelMessages - 1;
    messagesRemaining = Math.min(messagesRemaining, modelRemaining);
  }

  // Всё в порядке
  return {
    allowed: true,
    messagesRemaining,
  };
}

/**
 * Регистрирует отправленное сообщение
 * @param model - название модели AI (опционально)
 */
export function recordMessage(model?: string): void {
  const state = getRateLimitState();
  const now = Date.now();

  const messagesByModel = { ...(state.messagesByModel || {}) };
  if (model) {
    messagesByModel[model] = (messagesByModel[model] || 0) + 1;
  }

  const newState: RateLimitState = {
    messagesToday: state.messagesToday + 1,
    messagesByModel,
    lastMessageTime: now,
    dailyResetTime: state.dailyResetTime,
  };

  saveRateLimitState(newState);
}

/**
 * Получает количество оставшихся сообщений на сегодня
 * @param uid - ID пользователя
 * @param model - название модели AI (опционально)
 */
export async function getMessagesRemaining(uid?: string | null, model?: string): Promise<number> {
  const isPlus = await isPlusUser(uid);
  if (isPlus) {
    return Infinity;
  }
  const state = getRateLimitState();
  let remaining = Math.max(0, RATE_LIMITS.MAX_MESSAGES_PER_DAY - state.messagesToday);
  
  // Если указана модель, учитываем лимит на модель
  if (model && state.messagesByModel) {
    const modelMessages = state.messagesByModel[model] || 0;
    const modelRemaining = Math.max(0, RATE_LIMITS.MAX_MESSAGES_PER_MODEL - modelMessages);
    remaining = Math.min(remaining, modelRemaining);
  }
  
  return remaining;
}

/**
 * Получает время до следующего возможного сообщения (в миллисекундах)
 * Возвращает 0, если сообщение можно отправить сейчас
 */
export function getTimeUntilNextMessage(): number {
  const state = getRateLimitState();
  const now = Date.now();

  // Проверяем дневной лимит
  if (state.messagesToday >= RATE_LIMITS.MAX_MESSAGES_PER_DAY) {
    return state.dailyResetTime - now;
  }

  // Проверяем минимальную задержку
  const timeSinceLastMessage = now - state.lastMessageTime;
  if (state.lastMessageTime > 0 && timeSinceLastMessage < RATE_LIMITS.MIN_MESSAGE_INTERVAL) {
    return RATE_LIMITS.MIN_MESSAGE_INTERVAL - timeSinceLastMessage;
  }

  return 0;
}



























