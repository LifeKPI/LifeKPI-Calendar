import { CalendarDate, getLocalTimeZone } from '@internationalized/date';

export interface ParsedTask {
  title: string;
  date: CalendarDate | null;
  time?: string;
}

/**
 * Парсит время из текста
 * Поддерживает форматы: "через N минут", "через N часов", "в HH:MM", "на HH:MM", "в N:MM", "в 11 утра", "в 11 вечера"
 */
function parseTime(text: string, currentDate: Date = new Date()): string | undefined {
  const cleanText = text.toLowerCase().trim();
  
  // Специальная обработка: "в час дня" = 13:00, "в час ночи" = 01:00
  const hourWordPattern = /(?:в|на)\s+час\s+(дня|ночи|утра|вечера)/i;
  const hourWordMatch = cleanText.match(hourWordPattern);
  if (hourWordMatch) {
    const period = hourWordMatch[1]?.toLowerCase();
    if (period?.includes('дня')) {
      return '13:00'; // "в час дня" = 13:00
    } else if (period?.includes('ночи')) {
      return '01:00'; // "в час ночи" = 01:00
    } else if (period?.includes('утра')) {
      return '01:00'; // "в час утра" = 01:00
    } else if (period?.includes('вечера')) {
      return '13:00'; // "в час вечера" = 13:00 (реже используется)
    }
  }
  
  // Формат "в 2 часа дня" или "в 3 часа утра" (проверяем перед общим паттерном)
  const hoursDayPattern = /(?:в|на)\s+(\d{1,2})\s+час(?:а|ов)?\s+(дня|ночи|утра|вечера)/i;
  const hoursDayMatch = cleanText.match(hoursDayPattern);
  if (hoursDayMatch) {
    let hours = parseInt(hoursDayMatch[1], 10);
    const period = hoursDayMatch[2]?.toLowerCase();
    
    if (!Number.isNaN(hours) && hours >= 1 && hours <= 12) {
      if (period?.includes('дня')) {
        // "в 2 часа дня" = 14:00
        if (hours !== 12) {
          hours += 12;
        }
      } else if (period?.includes('ночи')) {
        // "в 2 часа ночи" = 02:00
        // Оставляем как есть
      } else if (period?.includes('утра')) {
        // "в 2 часа утра" = 02:00
        // Оставляем как есть
      } else if (period?.includes('вечера')) {
        // "в 2 часа вечера" = 14:00
        if (hours !== 12) {
          hours += 12;
        }
      }
      
      if (hours >= 0 && hours < 24) {
        return `${String(hours).padStart(2, '0')}:00`;
      }
    }
  }
  
  // Формат "в 11 утра" или "в 11 вечера" (самый специфичный, проверяем первым)
  const morningEveningPattern = /(?:в|на)\s+(\d{1,2})\s+(утра|вечера|дня|ночи|am|pm|a\.m\.|p\.m\.)/i;
  const morningEveningMatch = cleanText.match(morningEveningPattern);
  if (morningEveningMatch) {
    let hours = parseInt(morningEveningMatch[1], 10);
    const period = morningEveningMatch[2]?.toLowerCase();
    
    if (!Number.isNaN(hours) && hours >= 1 && hours <= 12) {
      // Обработка формата 12-часового времени
      if (period?.includes('вечер') || period?.includes('pm') || period?.includes('p.m.')) {
        // После полудня: если не 12, добавляем 12
        if (hours !== 12) {
          hours += 12;
        }
      } else if (period?.includes('утро') || period?.includes('am') || period?.includes('a.m.')) {
        // До полудня: если 12, делаем 0
        if (hours === 12) {
          hours = 0;
        }
      } else if (period?.includes('дня')) {
        // "дня" обычно означает после полудня
        if (hours !== 12) {
          hours += 12;
        }
      } else if (period?.includes('ночи')) {
        // "ночи" обычно означает после полуночи, но может быть и поздно вечером
        // Если час >= 10, это скорее всего поздно вечером
        if (hours < 10) {
          // Раннее утро
        } else {
          // Поздно вечером/ночью
          if (hours !== 12) {
            hours += 12;
          }
        }
      }
      
      if (hours >= 0 && hours < 24) {
        return `${String(hours).padStart(2, '0')}:00`;
      }
    }
  }
  
  // Структурированный формат: "Время: через 14–16 минут" или "Время: через 14 минут"
  const structuredTimePattern = /время\s*:?\s*(?:через|в|на)\s*(\d{1,2})[–-]?(\d{1,2})?\s*(?:минут|минуты|минуту|час|часа|часов|hours?|minutes?)/i;
  const structuredMatch = cleanText.match(structuredTimePattern);
  if (structuredMatch) {
    const minutes = parseInt(structuredMatch[1], 10);
    if (!Number.isNaN(minutes)) {
      const targetTime = new Date(currentDate);
      targetTime.setMinutes(targetTime.getMinutes() + minutes);
      const hours = String(targetTime.getHours()).padStart(2, '0');
      const mins = String(targetTime.getMinutes()).padStart(2, '0');
      return `${hours}:${mins}`;
    }
  }
  
  // "через N минут" или "через N часов"
  const relativeTimePattern = /через\s+(\d{1,2})[–-]?(\d{1,2})?\s*(минут|минуты|минуту|час|часа|часов|hours?|minutes?)/i;
  const relativeMatch = cleanText.match(relativeTimePattern);
  if (relativeMatch) {
    const value = parseInt(relativeMatch[1], 10);
    const unit = relativeMatch[3]?.toLowerCase();
    if (!Number.isNaN(value)) {
      const targetTime = new Date(currentDate);
      if (unit?.startsWith('час') || unit === 'hour' || unit === 'hours') {
        targetTime.setHours(targetTime.getHours() + value);
      } else {
        targetTime.setMinutes(targetTime.getMinutes() + value);
      }
      const hours = String(targetTime.getHours()).padStart(2, '0');
      const mins = String(targetTime.getMinutes()).padStart(2, '0');
      return `${hours}:${mins}`;
    }
  }
  
  // Формат "на 15 00" или "в 15 00" или "к 10 10" (без двоеточия, с пробелом) - проверяем ПЕРВЫМ, так как более специфичный
  const timePatternSpace = /(?:в|на|к)\s+(\d{1,2})\s+(\d{2})(?:\s|$)/i;
  const timeMatchSpace = cleanText.match(timePatternSpace);
  if (timeMatchSpace) {
    const hours = parseInt(timeMatchSpace[1], 10);
    const minutes = parseInt(timeMatchSpace[2], 10);
    if (!Number.isNaN(hours) && !Number.isNaN(minutes) && hours >= 0 && hours < 24 && minutes >= 0 && minutes < 60) {
      return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
    }
  }
  
  // Формат "в 12" или "на 12" или "к 12" (только часы, без минут) - интерпретируем как HH:00
  // Проверяем после "в 12 00", чтобы не перехватить его
  const hourOnlyPattern = /(?:в|на|к)\s+(\d{1,2})(?:\s|$)/i;
  const hourOnlyMatch = cleanText.match(hourOnlyPattern);
  if (hourOnlyMatch) {
    const hours = parseInt(hourOnlyMatch[1], 10);
    // Проверяем, что после "в 12" не идет еще одно число (например, "в 12 00")
    const matchIndex = hourOnlyMatch.index!;
    const afterMatch = cleanText.substring(matchIndex + hourOnlyMatch[0].length);
    // Если после "в 12" идет сразу еще число (например, "в 12 00"), это не наш случай
    if (!/^\s*\d/.test(afterMatch)) {
      if (!Number.isNaN(hours) && hours >= 0 && hours < 24) {
        return `${String(hours).padStart(2, '0')}:00`;
      }
    }
  }
  
  // Формат "в HH:MM" или "на HH:MM" или "к HH:MM"
  const timePattern = /(?:в|на|к)\s+(\d{1,2}):(\d{2})/i;
  const timeMatch = cleanText.match(timePattern);
  if (timeMatch) {
    const hours = parseInt(timeMatch[1], 10);
    const minutes = parseInt(timeMatch[2], 10);
    if (!Number.isNaN(hours) && !Number.isNaN(minutes) && hours >= 0 && hours < 24 && minutes >= 0 && minutes < 60) {
      return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
    }
  }
  
  // Формат "HH:MM" (просто время без предлога)
  const directTimePattern = /\b(\d{1,2}):(\d{2})\b/;
  const directTimeMatch = cleanText.match(directTimePattern);
  if (directTimeMatch) {
    const hours = parseInt(directTimeMatch[1], 10);
    const minutes = parseInt(directTimeMatch[2], 10);
    if (!Number.isNaN(hours) && !Number.isNaN(minutes) && hours >= 0 && hours < 24 && minutes >= 0 && minutes < 60) {
      return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
    }
  }
  
  // Формат "15 00" (без двоеточия и предлога, но в контексте времени)
  const directTimePatternSpace = /\b(\d{1,2})\s+(\d{2})\b/;
  const directTimeMatchSpace = cleanText.match(directTimePatternSpace);
  if (directTimeMatchSpace) {
    const hours = parseInt(directTimeMatchSpace[1], 10);
    const minutes = parseInt(directTimeMatchSpace[2], 10);
    // Проверяем, что это похоже на время (часы < 24, минуты < 60)
    if (!Number.isNaN(hours) && !Number.isNaN(minutes) && hours >= 0 && hours < 24 && minutes >= 0 && minutes < 60) {
      return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
    }
  }
  
  return undefined;
}

/**
 * Преобразует текст в именительный падеж (существительное)
 * Примеры:
 * - "купить продукты" → "Покупка продуктов"
 * - "проверить сервер" → "Проверка сервера"
 * - "встречу с врачом" → "Встреча с врачом"
 * - "написать отчет" → "Написание отчета"
 */
function convertToNominativeNoun(text: string): string {
  let result = text.trim();
  
  // Словарь преобразований глаголов в существительные (инфинитив → существительное)
  const verbToNoun: Record<string, string> = {
    'купить': 'покупка',
    'купи': 'покупка',
    'проверить': 'проверка',
    'проверь': 'проверка',
    'написать': 'написание',
    'напиши': 'написание',
    'позвонить': 'звонок',
    'позвони': 'звонок',
    'встретить': 'встреча',
    'встретиться': 'встреча',
    'встреть': 'встреча',
    'подготовить': 'подготовка',
    'подготовь': 'подготовка',
    'отправить': 'отправка',
    'отправь': 'отправка',
    'получить': 'получение',
    'получи': 'получение',
    'создать': 'создание',
    'создай': 'создание',
    'обновить': 'обновление',
    'обнови': 'обновление',
    'завершить': 'завершение',
    'заверши': 'завершение',
    'запланировать': 'планирование',
    'запланируй': 'планирование',
    'провести': 'проведение',
    'проведи': 'проведение',
    'обсудить': 'обсуждение',
    'обсуди': 'обсуждение',
    'изучить': 'изучение',
    'изучи': 'изучение',
    'прочитать': 'прочтение',
    'прочитай': 'прочтение',
    'просмотреть': 'просмотр',
    'просмотри': 'просмотр',
    'заполнить': 'заполнение',
    'заполни': 'заполнение',
    'выполнить': 'выполнение',
    'выполни': 'выполнение',
    'обработать': 'обработка',
    'обработай': 'обработка',
    'проанализировать': 'анализ',
    'проанализируй': 'анализ',
    'составить': 'составление',
    'составь': 'составление',
    'организовать': 'организация',
    'организуй': 'организация',
    'сделать': 'выполнение',
    'сделай': 'выполнение',
    'поужинать': 'ужин',
    'пообедать': 'обед',
    'позавтракать': 'завтрак',
    'попить': 'напиток',
    'попить чай': 'чай',
    'попить кофе': 'кофе',
  };
  
  // Преобразование винительного падежа в именительный (словарь для частых случаев)
  const accusativeToNominative: Record<string, string> = {
    'встречу': 'встреча',
    'встречой': 'встреча',
    'беседу': 'беседа',
    'беседой': 'беседа',
    'отчет': 'отчет', // уже в именительном
    'отчетом': 'отчет',
    'продукты': 'продукты', // уже в именительном
    'продуктами': 'продукты',
    'сервер': 'сервер', // уже в именительном
    'сервером': 'сервер',
    'врачом': 'врач',
    'документы': 'документы',
    'документами': 'документы',
    'презентацию': 'презентация',
    'презентацией': 'презентация',
  };
  
  // Если текст начинается с глагола, преобразуем его в существительное
  for (const [verb, noun] of Object.entries(verbToNoun)) {
    const verbPattern = new RegExp(`^${verb}\\s+`, 'i');
    if (verbPattern.test(result)) {
      result = result.replace(verbPattern, `${noun} `);
      break; // Преобразуем только первый найденный глагол
    }
  }
  
  // Автоматическое преобразование винительного падежа в именительный по правилам русского языка
  // Окончания винительного падежа: -у, -ю → -а, -я (для женского рода)
  // Примеры: "встречу" → "встреча", "беседу" → "беседа", "презентацию" → "презентация"
  result = result.replace(/\b([а-яё]+)(у|ю)(\s+|$)/gi, (match, stem, ending, space) => {
    // Проверяем, что это не уже в словаре
    const lowerMatch = match.trim().toLowerCase();
    if (accusativeToNominative[lowerMatch]) {
      return accusativeToNominative[lowerMatch] + space;
    }
    
    // Преобразуем -у → -а, -ю → -я
    if (ending === 'у') {
      return stem + 'а' + space;
    } else if (ending === 'ю') {
      return stem + 'я' + space;
    }
    return match;
  });
  
  // Преобразуем винительный падеж в именительный в начале фразы (из словаря)
  for (const [accusative, nominative] of Object.entries(accusativeToNominative)) {
    const accusativePattern = new RegExp(`^${accusative}(\\s+|$)`, 'i');
    if (accusativePattern.test(result)) {
      result = result.replace(accusativePattern, `${nominative}$1`);
      break;
    }
  }
  
  // Также обрабатываем конструкции типа "встречу с врачом" → "встреча с врачом"
  for (const [accusative, nominative] of Object.entries(accusativeToNominative)) {
    const accusativePattern = new RegExp(`\\b${accusative}(\\s+с|\\s+для|\\s+от|\\s+в|\\s+на|$)`, 'i');
    if (accusativePattern.test(result)) {
      result = result.replace(accusativePattern, `${nominative}$1`);
      break;
    }
  }
  
  // Дополнительная обработка: если слово заканчивается на -у или -ю в начале фразы
  // и не было обработано ранее, применяем правило
  result = result.replace(/^([а-яё]+)(у|ю)(\s+)/i, (match, stem, ending, space) => {
    if (ending === 'у') {
      return stem + 'а' + space;
    } else if (ending === 'ю') {
      return stem + 'я' + space;
    }
    return match;
  });
  
  return result.trim();
}

/**
 * Извлекает и очищает название задачи из текста
 * Алгоритм:
 * 1. Если есть тире/дефис (—, -, –), извлекает текст после него
 * 2. Удаляет команды создания задач (включая длинные: "Создайте напоминание о задаче")
 * 3. Удаляет приветствия ("Привет", "Здравствуй" и т.д.)
 * 4. Удаляет служебные слова и конструкции
 * 5. Удаляет даты и время (если они еще остались)
 * 6. Преобразует в именительный падеж (существительное)
 */
function extractAndCleanTaskTitle(text: string, time?: string): string {
  let title = text.trim();
  
  // 1. ПРИОРИТЕТ: Если есть тире/дефис (—, -, –), извлекаем текст после него
  // Это важно, потому что часто пользователи пишут: "Создайте задачу на вторник — проверка отчетности"
  const dashPattern = /[—–-]\s*(.+?)$/;
  const dashMatch = title.match(dashPattern);
  if (dashMatch && dashMatch[1]) {
    title = dashMatch[1].trim();
    console.log('[extractAndCleanTaskTitle] Extracted text after dash:', title);
  }
  
  // 2. Удаляем приветствия в начале ("Привет", "Здравствуй", "Привет," и т.д.)
  title = title
    .replace(/^(привет|здравствуй|здравствуйте|добрый\s+(?:день|вечер|утро)|hi|hello)\s*,?\s*/i, '')
    .trim();
  
  // 3. Удаляем длинные команды создания задач (включая "Создайте напоминание о задаче")
  // Важно: делаем это ПЕРЕД удалением простых команд
  title = title
    .replace(/^(?:создай(?:те)?|создать)\s+напоминани(?:е|я)?\s+(?:о|об)?\s*задаче?\s+/i, '')
    .replace(/^(?:добавь(?:те)?|добавить)\s+напоминани(?:е|я)?\s+(?:о|об)?\s*задаче?\s+/i, '')
    .replace(/^напоминани(?:е|я)?\s+(?:о|об)?\s*задаче?\s+/i, '')
    .replace(/^напомни(?:те)?\s+(?:о|об)?\s*задаче?\s+/i, '')
    .replace(/^(?:создай(?:те)?|создать)\s+задач(?:у|ку|и)?\s+/i, '')
    .replace(/^(?:добавь(?:те)?|добавить)\s+задач(?:у|ку|и)?\s+/i, '')
    .replace(/^(?:запланир(?:уй(?:те)?|овать))\s+(?:выполнение\s+)?задач(?:и|е|у)?\s+/i, '')
    .replace(/^(?:поставь(?:те)?|поставить)\s+задач(?:у|ку|и)?\s+/i, '')
    .replace(/^(?:сделай(?:те)?|сделать)\s+задач(?:у|ку|и)?\s+/i, '')
    .replace(/^(?:прошу|пожалуйста)\s*,?\s*(?:создать|добавить|поставить|сделать)\s+задач(?:у|ку|и)?\s+/i, '')
    .replace(/^(?:необходимо|нужно)\s+создать\s+задач(?:у|ку|и)?\s+/i, '')
    .trim();
  
  // 4. Удаляем стандартные команды создания задач (короткие)
  title = title
    .replace(/^(?:создай(?:те)?|создать|добавь(?:те)?|добавить|поставь(?:те)?|поставить|сделай(?:те)?|сделать|запланир(?:уй(?:те)?|овать)|планирую|планируешь|планирует|планируют|планируя)\s+/i, '')
    .replace(/\s+(?:создай(?:те)?|создать|добавь(?:те)?|добавить|поставь(?:те)?|поставить|сделай(?:те)?|сделать|запланир(?:уй(?:те)?|овать)|планирую|планируешь|планирует|планируют|планируя)\s+/gi, ' ')
    .replace(/\s+(?:создай(?:те)?|создать|добавь(?:те)?|добавить|поставь(?:те)?|поставить|сделай(?:те)?|сделать|запланир(?:уй(?:те)?|овать)|планирую|планируешь|планирует|планируют|планируя)$/i, '')
    .trim();
  
  // 5. Удаляем слово "задачу"/"задач" в любом месте
  title = title
    .replace(/^задач(?:у|ку|и)?\s+/i, '')
    .replace(/\s+задач(?:у|ку|и)?\s+/gi, ' ')
    .replace(/\s+задач(?:у|ку|и)?$/i, '')
    .trim();
  
  // 6. Удаляем формальные фразы в начале и конце
  title = title
    .replace(/^(?:пожалуйста\s*,?\s*|прошу\s+вас\s*,?\s*|прошу\s+)?/i, '')
    .replace(/\s*(?:пожалуйста|прошу\s+вас|прошу)\s*$/i, '')
    .replace(/^(?:для\s+меня\s+)?/i, '')
    .replace(/\s+для\s+меня\s+/gi, ' ')
    .replace(/\s+для\s+меня$/i, '')
    .trim();
  
  // 7. Обрабатываем фразы "чтобы", "по", "о" - извлекаем описание задачи
  const чтобыPattern = /\b(?:чтобы|чтобы\s+было|чтобы\s+я)\s+(.+?)$/i;
  const чтобыMatch = title.match(чтобыPattern);
  if (чтобыMatch && чтобыMatch[1]) {
    title = чтобыMatch[1].trim();
  }
  
  const поPattern = /\bпо\s+(.+?)$/i;
  const поMatch = title.match(поPattern);
  if (поMatch && поMatch[1] && !поMatch[1].match(/\b(?:задач|task|создай|добавь)\b/i)) {
    title = поMatch[1].trim();
  }
  
  const оPattern = /\b(?:о|об)\s+(.+?)$/i;
  const оMatch = title.match(оPattern);
  if (оMatch && оMatch[1] && !оMatch[1].match(/\b(?:задач|task|создай|добавь)\b/i)) {
    title = оMatch[1].trim();
  }
  
  // 8. Удаляем конструкции "мне нужно", "нужно", "необходимо", "хочу" и т.д.
  title = title
    .replace(/^(?:мне\s+)?(?:нужно|надо|необходимо|должен|должна|должно|придется|придётся|стоит|стоило\s+бы|хорошо\s+бы|желательно|хочу|хотеть)(?:\s+будет)?\s+/i, '')
    .replace(/\s+(?:мне\s+)?(?:нужно|надо|необходимо|должен|должна|должно|придется|придётся|стоит|стоило\s+бы|хорошо\s+бы|желательно|хочу|хотеть)(?:\s+будет)?\s*$/i, '')
    .replace(/\b(?:хочу|хотеть)\s+/gi, ' ') // Удаляем "хочу" в любом месте
    .trim();
  
  // 8.5. Удаляем глаголы прошедшего времени типа "назначена", "запланировано", "назначен"
  title = title
    .replace(/^(?:назначена|назначен|назначено|запланирована|запланирован|запланировано)\s+/i, '')
    .replace(/\s+(?:назначена|назначен|назначено|запланирована|запланирован|запланировано)\s+/gi, ' ')
    .replace(/\s+(?:назначена|назначен|назначено|запланирована|запланирован|запланировано)$/i, '')
    .trim();
  
  // 8.6. Удаляем формы глагола "планировать": "планирую", "планируешь", "планирует", "планируют", "планируя"
  title = title
    .replace(/^(?:планирую|планируешь|планирует|планируют|планируя)\s+/i, '')
    .replace(/\s+(?:планирую|планируешь|планирует|планируют|планируя)\s+/gi, ' ')
    .replace(/\s+(?:планирую|планируешь|планирует|планируют|планируя)$/i, '')
    .trim();
  
  // 9. Удаляем конструкции типа "в 2 дня", "в 2 часа", "в N дней" и т.д. (это не время, а относительные даты)
  title = title
    .replace(/(?:в|на|к)\s+\d+\s+(?:дня|дней|день|часа|часов|час|минут|минуты|минуту|week|weeks|day|days|hour|hours|minute|minutes)/gi, '')
    .trim();
  
  // 10. Удаляем частицы и местоимения
  // Сначала удаляем одиночные буквы/слова в начале (типа "а", "о", "у", "ааа")
  title = title
    .replace(/^[а-яё]{1,3}\s+/i, '') // Убираем короткие восклицания/частицы (1-3 буквы)
    .trim();
  
  // Затем удаляем остальные частицы и местоимения
  title = title
    .replace(/^(?:ка|же|то|мне|я|меня|ка\s+мне)\s+/i, '')
    .replace(/\s+(?:ка|же|то)\s+/gi, ' ')
    .replace(/\s+ка\s+мне\s+/gi, ' ')
    .replace(/\b(?:мне|я|меня)\s+/gi, ' ') // Удаляем "мне", "я", "меня" в любом месте
    .replace(/\s+(?:ка|же|то|мне|я|меня)$/i, '')
    .trim();
  
  // 11. Удаляем предлоги в начале и конце
  title = title
    .replace(/^(?:на|в|во|к|для|от|с|по|о|об|про)\s+/i, '')
    .replace(/\s+(?:на|в|во|к|для|от|с|по|о|об|про)$/i, '')
    .trim();
  
  // 12. Удаляем информацию о времени, если она осталась (только если передано time)
  if (time) {
    title = title
      .replace(/(?:в|на|к)\s+час\s+(?:дня|ночи|утра|вечера)/i, '') // Удаляем "в час дня", "в час ночи"
      .replace(/(?:в|на|к)\s+\d{1,2}\s+час(?:а|ов)?\s+(?:дня|ночи|утра|вечера)/i, '') // Удаляем "в 2 часа дня", "в 3 часа утра"
      .replace(/(?:в|на|к)\s+\d{1,2}\s+(?:утра|вечера|дня|ночи|am|pm|a\.m\.|p\.m\.)/i, '')
      .replace(/(?:в|на|к)\s+\d{1,2}:\d{2}/i, '')
      .replace(/(?:в|на|к)\s+\d{1,2}\s+\d{2}/i, '')
      .replace(/(?:в|на|к)\s+\d{1,2}(?:\s|$)/i, '') // Удаляем "в 2", "на 3" и т.д. (часы без минут)
      .replace(/\b\d{1,2}:\d{2}\b/i, '')
      // Удаляем время без предлога: "12 00", "15 30" и т.д. (только если это похоже на время)
      .replace(/\b(\d{1,2})\s+(\d{2})\b/g, (match, hours, minutes) => {
        const h = parseInt(hours, 10);
        const m = parseInt(minutes, 10);
        // Если это похоже на время (часы < 24, минуты < 60), удаляем
        if (h >= 0 && h < 24 && m >= 0 && m < 60) {
          return '';
        }
        return match;
      })
      .replace(/\s+(?:дня|ночи|утра|вечера)\s*/gi, ' ') // Удаляем оставшиеся "дня", "ночи" и т.д.
      .trim();
  }
  
  // 13. Удаляем двойные пробелы и нормализуем
  title = title.replace(/\s+/g, ' ').trim();
  
  // 14. Повторно удаляем одиночные буквы в начале после всех предыдущих операций
  // Это важно на случай, если после удаления других элементов осталась одиночная буква
  title = title.replace(/^[а-яё]{1}\s+/i, '').trim();
  
  // 15. Повторно удаляем "мне" в начале (на случай, если оно осталось)
  title = title.replace(/^мне\s+/i, '').trim();
  
  // 16. Удаляем оставшиеся знаки препинания в начале и конце
  title = title.replace(/^[,.\-–—:;!?]+|[,.\-–—:;!?]+$/g, '').trim();
  
  // 17. Удаляем кавычки
  title = title.replace(/^["'«»]+|["'«»]+$/g, '').trim();
  
  // 18. Преобразуем в именительный падеж (существительное)
  // Это важно для правильного формирования названия задачи
  title = convertToNominativeNoun(title);
  
  console.log('[extractAndCleanTaskTitle] Final cleaned title:', title);
  return title;
}

/**
 * Парсит текст и извлекает название задачи и дату
 * Пример: "решить тест по информатике 15 декабря" -> { title: "Решить тест по информатике", date: CalendarDate(2025, 12, 15) }
 */
export function parseTaskCommand(text: string, currentDate: Date = new Date()): ParsedTask | null {
  console.log('[parseTaskCommand] Input:', text);
  // Удаляем знаки препинания в конце, которые могут мешать
  const cleanText = text.replace(/[.,;:!?]+$/, '').trim();
  console.log('[parseTaskCommand] Cleaned text:', cleanText);

  // Сначала проверяем структурированный формат:
  // "Создайте задачу:
  //  Название: "Тест дедлайна"
  //  Дата: сегодня
  //  Время: через 14–16 минут"
  const structuredPattern = /(?:создай(?:те)?|создать|добавь(?:те)?|добавить)\s+задачу\s*:?\s*(?:название|title)\s*:?\s*["']?([^"'\n]+)["']?\s*(?:дата|date)\s*:?\s*([^\n]+?)(?:\s+время|time)\s*:?\s*([^\n]+)/is;
  const structuredMatch = text.match(structuredPattern);
  if (structuredMatch) {
    const title = structuredMatch[1]?.trim().replace(/^["']+|["']+$/g, '') || '';
    const dateText = structuredMatch[2]?.trim() || '';
    const timeText = structuredMatch[3]?.trim() || '';
    
    if (title) {
      let date: CalendarDate | null = null;
      let time: string | undefined = undefined;
      
      // Парсим дату
      const relMap: Array<{ re: RegExp; offsetDays: number }> = [
        { re: /\bсегодня\b/i, offsetDays: 0 },
        { re: /\bзавтра\b/i, offsetDays: 1 },
        { re: /\bпослезавтра\b/i, offsetDays: 2 },
        { re: /\btoday\b/i, offsetDays: 0 },
        { re: /\btomorrow\b/i, offsetDays: 1 },
      ];
      
      for (const { re, offsetDays } of relMap) {
        if (re.test(dateText)) {
          const d = new Date(currentDate);
          d.setDate(d.getDate() + offsetDays);
          date = new CalendarDate(d.getFullYear(), d.getMonth() + 1, d.getDate());
          break;
        }
      }
      
      // Если дата не найдена, пробуем парсить как обычную дату
      if (!date) {
        const parsed = parseTaskCommand(dateText, currentDate);
        if (parsed?.date) {
          date = parsed.date;
        }
      }
      
      // Парсим время
      if (timeText) {
        time = parseTime(timeText, currentDate);
      }
      
      // Если дата не указана, используем сегодня
      if (!date) {
        const d = new Date(currentDate);
        date = new CalendarDate(d.getFullYear(), d.getMonth() + 1, d.getDate());
      }
      
      return { title: title.charAt(0).toUpperCase() + title.slice(1), date, time };
    }
  }

  // Быстрые относительные даты
  const rel = cleanText.toLowerCase();
  
  // Проверяем "через неделю", "через 2 недели", "через недельку", "на следующей неделе"
  // Поддерживаем неформальные варианты: "недельку", "недельки", "неделе" и т.д.
  const weekPatterns = [
    { re: /через\s+(\d+)\s+(?:недел[июя]|недели|неделю|недельку|недельки|неделе|week|weeks)/i, multiplier: 7 },
    { re: /через\s+(?:недел[июя]|неделю|недельку|недельки|неделе|in\s+a\s+week|in\s+week)/i, days: 7 },
    { re: /(?:на|в)\s+следующей\s+недел[еи]|(?:на|в)\s+следующую\s+неделю|next\s+week/i, days: 7 }, // Следующий понедельник или просто +7 дней
  ];
  
  for (const pattern of weekPatterns) {
    const match = cleanText.match(pattern.re);
    if (match) {
      let days: number;
      if ('multiplier' in pattern && pattern.multiplier) {
        const weeks = parseInt(match[1], 10);
        days = weeks * pattern.multiplier;
      } else if ('days' in pattern && typeof pattern.days === 'number') {
        days = pattern.days;
      } else {
        continue;
      }
      
      if (days > 0) {
        const d = new Date(currentDate);
        d.setDate(d.getDate() + days);
        const date = new CalendarDate(d.getFullYear(), d.getMonth() + 1, d.getDate());
        
        // Сначала парсим время из всего исходного текста (до очистки)
        const time = parseTime(cleanText, currentDate);
        
        // Убираем паттерн "через неделю" из исходного текста перед очисткой названия
        let textForTitle = cleanText.replace(pattern.re, ' ').trim();
        
        // Используем централизованную функцию для извлечения и очистки названия
        let title = extractAndCleanTaskTitle(textForTitle, time);
        
        if (!title || title.trim().length === 0) {
          console.log('[parseTaskCommand] Title is empty after cleaning (через неделю)');
          return null;
        }
        title = title.charAt(0).toUpperCase() + title.slice(1);
        const result = { title, date, time };
        console.log('[parseTaskCommand] Returning result (через неделю):', result);
        return result;
      }
    }
  }
  
  // Проверяем "через месяц", "через 2 месяца", "в следующем месяце"
  // Поддерживаем неформальные варианты: "месячишку", "месячико" и т.д.
  const monthPatterns = [
    { re: /через\s+(\d+)\s+(?:месяц[аев]|месяцы|месяц|месячишку|месячико|month|months)/i, multiplier: 30 },
    { re: /через\s+(?:месяц|месячишку|месячико|in\s+a\s+month|in\s+month)/i, days: 30 },
    { re: /(?:в|на)\s+следующем\s+месяце|(?:в|на)\s+следующий\s+месяц|next\s+month/i, days: 0 }, // Первый день следующего месяца
  ];
  
  for (const pattern of monthPatterns) {
    const match = cleanText.match(pattern.re);
    if (match) {
      const d = new Date(currentDate);
      if ('multiplier' in pattern && pattern.multiplier) {
        const months = parseInt(match[1], 10);
        d.setMonth(d.getMonth() + months);
      } else if ('days' in pattern && typeof pattern.days === 'number' && pattern.days === 0) {
        // Следующий месяц - первый день следующего месяца
        d.setMonth(d.getMonth() + 1, 1);
      } else if ('days' in pattern && typeof pattern.days === 'number') {
        d.setDate(d.getDate() + pattern.days);
      } else {
        continue;
      }
      const date = new CalendarDate(d.getFullYear(), d.getMonth() + 1, d.getDate());
      
      // Сначала парсим время из всего исходного текста (до очистки)
      const time = parseTime(cleanText, currentDate);
      
      // Убираем паттерн "через месяц" из исходного текста перед очисткой названия
      let textForTitle = cleanText.replace(pattern.re, ' ').trim();
      
      // Используем централизованную функцию для извлечения и очистки названия
      let title = extractAndCleanTaskTitle(textForTitle, time);
      
      if (!title || title.trim().length === 0) {
        console.log('[parseTaskCommand] Title is empty after cleaning (через месяц)');
        return null;
      }
      title = title.charAt(0).toUpperCase() + title.slice(1);
      return { title, date, time };
    }
  }
  
  // Сначала проверяем "через N дней" (более специфичный паттерн)
  const daysAheadPattern = /через\s+(\d+)\s+(?:день|дня|дней)/i;
  const daysAheadMatch = cleanText.match(daysAheadPattern);
  if (daysAheadMatch) {
    const days = parseInt(daysAheadMatch[1], 10);
    if (!Number.isNaN(days) && days >= 0) {
      console.log('[parseTaskCommand] Matched "через N дней" pattern, days:', days);
      const d = new Date(currentDate);
      d.setDate(d.getDate() + days);
      const date = new CalendarDate(d.getFullYear(), d.getMonth() + 1, d.getDate());
      console.log('[parseTaskCommand] Calculated date (через N дней):', date.toString());
      
      // Сначала парсим время из всего исходного текста (до очистки)
      const time = parseTime(cleanText, currentDate);
      console.log('[parseTaskCommand] Parsed time (через N дней):', time);
      
      // Убираем "через N дней" из исходного текста перед очисткой названия
      let textForTitle = cleanText.replace(daysAheadPattern, ' ').trim();
      
      // Используем централизованную функцию для извлечения и очистки названия
      let title = extractAndCleanTaskTitle(textForTitle, time);
      
      if (!title || title.trim().length === 0) {
        console.log('[parseTaskCommand] Title is empty after cleaning (через N дней)');
        return null;
      }
      title = title.charAt(0).toUpperCase() + title.slice(1);
      const result = { title, date, time };
      console.log('[parseTaskCommand] Returning result (через N дней):', result);
      return result;
    }
  }
  
  // Также проверяем английский вариант "in N days"
  const daysAheadPatternEn = /\bin\s+(\d+)\s+days?\b/i;
  const daysAheadMatchEn = cleanText.match(daysAheadPatternEn);
  if (daysAheadMatchEn) {
    const days = parseInt(daysAheadMatchEn[1], 10);
    if (!Number.isNaN(days) && days >= 0) {
      const d = new Date(currentDate);
      d.setDate(d.getDate() + days);
      const date = new CalendarDate(d.getFullYear(), d.getMonth() + 1, d.getDate());
      let title = cleanText.replace(daysAheadPatternEn, '').trim();
      title = title
        .replace(/^(create|add)\s+(?:a\s+)?task\s*/i, '')
        .replace(/^\s*on\s+/i, '')
        .replace(/^\s*[-–—:]+\s*/, '')
        .trim()
        .replace(/^["'«]+|["'»]+$/g, '')
        .trim();
      if (!title) return null;
      title = title.charAt(0).toUpperCase() + title.slice(1);
      return { title, date };
    }
  }
  
  // Расширенный словарь относительных дат с поддержкой предлогов
  const relMap: Array<{ re: RegExp; offsetDays: number; matchText?: string }> = [
    { re: /\bсегодня\b/i, offsetDays: 0 },
    { re: /\bзавтра\b/i, offsetDays: 1 },
    { re: /\bпослезавтра\b/i, offsetDays: 2 },
    { re: /\btoday\b/i, offsetDays: 0 },
    { re: /\btomorrow\b/i, offsetDays: 1 },
    { re: /\bday after tomorrow\b/i, offsetDays: 2 },
  ];
  
  // Проверяем "на завтра", "на послезавтра" и другие конструкции с предлогами
  // Также проверяем "завтра", "послезавтра", "сегодня" без предлогов (если они в начале или после пробела)
  // Используем более гибкие паттерны, которые ищут эти слова в любом месте текста
  const prepositionPatterns: Array<{ re: RegExp; offsetDays: number; removePattern: RegExp }> = [
    // С предлогами (более специфичные, проверяем первыми)
    { re: /(?:^|\s)(?:на|к)\s+завтра(?:\s|$)/i, offsetDays: 1, removePattern: /(?:^|\s)(?:на|к)\s+завтра(?:\s|$)/i },
    { re: /(?:^|\s)(?:на|к)\s+послезавтра(?:\s|$)/i, offsetDays: 2, removePattern: /(?:^|\s)(?:на|к)\s+послезавтра(?:\s|$)/i },
    { re: /(?:^|\s)(?:на|к)\s+сегодня(?:\s|$)/i, offsetDays: 0, removePattern: /(?:^|\s)(?:на|к)\s+сегодня(?:\s|$)/i },
    // Без предлогов (если слово в начале строки или после пробела)
    { re: /(?:^|\s)завтра(?:\s|$)/i, offsetDays: 1, removePattern: /(?:^|\s)завтра(?:\s|$)/i },
    { re: /(?:^|\s)послезавтра(?:\s|$)/i, offsetDays: 2, removePattern: /(?:^|\s)послезавтра(?:\s|$)/i },
    { re: /(?:^|\s)сегодня(?:\s|$)/i, offsetDays: 0, removePattern: /(?:^|\s)сегодня(?:\s|$)/i },
  ];
  
  // Сначала проверяем конструкции с предлогами
  for (const { re, offsetDays, removePattern } of prepositionPatterns) {
    const match = cleanText.match(re);
    if (match) {
      console.log('[parseTaskCommand] Matched preposition pattern:', re.source, 'match:', match[0], 'offsetDays:', offsetDays);
      const d = new Date(currentDate);
      d.setDate(d.getDate() + offsetDays);
      const date = new CalendarDate(d.getFullYear(), d.getMonth() + 1, d.getDate());
      console.log('[parseTaskCommand] Calculated date (preposition):', date.toString());
      // Сначала парсим время из всего исходного текста
      const time = parseTime(cleanText, currentDate);
      console.log('[parseTaskCommand] Parsed time (preposition patterns):', time);
      
      // Убираем конструкцию с предлогом из исходного текста перед очисткой названия
      let textForTitle = cleanText.replace(removePattern, ' ').trim();
      
      // Используем централизованную функцию для извлечения и очистки названия
      let title = extractAndCleanTaskTitle(textForTitle, time);
      
      // Если после очистки ничего не осталось, но дата была распознана, используем дефолтное название
      if (!title || title.trim().length === 0) {
        console.log('[parseTaskCommand] Title is empty after cleaning (preposition patterns), using default title');
        title = 'Задача'; // Дефолтное название для задач без описания
      } else {
        // Капитализируем первую букву
        title = title.charAt(0).toUpperCase() + title.slice(1);
      }
      const result = { title, date, time };
      console.log('[parseTaskCommand] Returning result (preposition patterns):', result);
      return result;
    }
  }
  
  // Проверяем дни недели: "на понедельник", "во вторник", "в среду", "понедельник" и т.д.
  // Внимание: перед "вторник", "четверг" обычно используется "во", перед остальными - "в" или "на"
  // Учитываем запятую после дня недели: "на понедельник, чтобы..."
  const dayOfWeekPatterns: Array<{ re: RegExp; dayOfWeek: number; removePattern: RegExp; isNext?: boolean }> = [
    // Слово "следующий" перед днем недели (самые специфичные, проверяем первыми)
    // "следующий четверг", "в следующий четверг", "на следующий четверг"
    { re: /(?:^|\s)(?:в|на|во)\s+следующий\s+четверг(?:\s|$|,)/i, dayOfWeek: 4, removePattern: /(?:^|\s)(?:в|на|во)\s+следующий\s+четверг(?:\s|$|,)/i, isNext: true },
    { re: /(?:^|\s)(?:в|на|во)\s+следующий\s+понедельник(?:\s|$|,)/i, dayOfWeek: 1, removePattern: /(?:^|\s)(?:в|на|во)\s+следующий\s+понедельник(?:\s|$|,)/i, isNext: true },
    { re: /(?:^|\s)(?:в|на|во)\s+следующий\s+вторник(?:\s|$|,)/i, dayOfWeek: 2, removePattern: /(?:^|\s)(?:в|на|во)\s+следующий\s+вторник(?:\s|$|,)/i, isNext: true },
    { re: /(?:^|\s)(?:в|на|во)\s+следующий\s+среду(?:\s|$|,)/i, dayOfWeek: 3, removePattern: /(?:^|\s)(?:в|на|во)\s+следующий\s+среду(?:\s|$|,)/i, isNext: true },
    { re: /(?:^|\s)(?:в|на|во)\s+следующий\s+пятницу(?:\s|$|,)/i, dayOfWeek: 5, removePattern: /(?:^|\s)(?:в|на|во)\s+следующий\s+пятницу(?:\s|$|,)/i, isNext: true },
    { re: /(?:^|\s)(?:в|на|во)\s+следующий\s+субботу(?:\s|$|,)/i, dayOfWeek: 6, removePattern: /(?:^|\s)(?:в|на|во)\s+следующий\s+субботу(?:\s|$|,)/i, isNext: true },
    { re: /(?:^|\s)(?:в|на|во)\s+следующий\s+воскресенье(?:\s|$|,)/i, dayOfWeek: 0, removePattern: /(?:^|\s)(?:в|на|во)\s+следующий\s+воскресенье(?:\s|$|,)/i, isNext: true },
    { re: /(?:^|\s)следующий\s+четверг(?:\s|$|,)/i, dayOfWeek: 4, removePattern: /(?:^|\s)следующий\s+четверг(?:\s|$|,)/i, isNext: true },
    { re: /(?:^|\s)следующий\s+понедельник(?:\s|$|,)/i, dayOfWeek: 1, removePattern: /(?:^|\s)следующий\s+понедельник(?:\s|$|,)/i, isNext: true },
    { re: /(?:^|\s)следующий\s+вторник(?:\s|$|,)/i, dayOfWeek: 2, removePattern: /(?:^|\s)следующий\s+вторник(?:\s|$|,)/i, isNext: true },
    { re: /(?:^|\s)следующий\s+среду(?:\s|$|,)/i, dayOfWeek: 3, removePattern: /(?:^|\s)следующий\s+среду(?:\s|$|,)/i, isNext: true },
    { re: /(?:^|\s)следующий\s+пятницу(?:\s|$|,)/i, dayOfWeek: 5, removePattern: /(?:^|\s)следующий\s+пятницу(?:\s|$|,)/i, isNext: true },
    { re: /(?:^|\s)следующий\s+субботу(?:\s|$|,)/i, dayOfWeek: 6, removePattern: /(?:^|\s)следующий\s+субботу(?:\s|$|,)/i, isNext: true },
    { re: /(?:^|\s)следующий\s+воскресенье(?:\s|$|,)/i, dayOfWeek: 0, removePattern: /(?:^|\s)следующий\s+воскресенье(?:\s|$|,)/i, isNext: true },
    // С предлогами (более специфичные, проверяем первыми)
    // "во вторник", "во четверг" - используем "во"
    { re: /(?:^|\s)во\s+вторник(?:\s|$|,)/i, dayOfWeek: 2, removePattern: /(?:^|\s)во\s+вторник(?:\s|$|,)/i },
    { re: /(?:^|\s)во\s+четверг(?:\s|$|,)/i, dayOfWeek: 4, removePattern: /(?:^|\s)во\s+четверг(?:\s|$|,)/i },
    // "в среду", "в пятницу", "в субботу", "в понедельник", "в воскресенье"
    { re: /(?:^|\s)(?:на|в)\s+понедельник(?:\s|$|,)/i, dayOfWeek: 1, removePattern: /(?:^|\s)(?:на|в)\s+понедельник(?:\s|$|,)/i },
    { re: /(?:^|\s)(?:на|в)\s+вторник(?:\s|$|,)/i, dayOfWeek: 2, removePattern: /(?:^|\s)(?:на|в)\s+вторник(?:\s|$|,)/i },
    { re: /(?:^|\s)(?:на|в)\s+среду(?:\s|$|,)/i, dayOfWeek: 3, removePattern: /(?:^|\s)(?:на|в)\s+среду(?:\s|$|,)/i },
    { re: /(?:^|\s)(?:на|в)\s+четверг(?:\s|$|,)/i, dayOfWeek: 4, removePattern: /(?:^|\s)(?:на|в)\s+четверг(?:\s|$|,)/i },
    { re: /(?:^|\s)(?:на|в)\s+пятницу(?:\s|$|,)/i, dayOfWeek: 5, removePattern: /(?:^|\s)(?:на|в)\s+пятницу(?:\s|$|,)/i },
    { re: /(?:^|\s)(?:на|в)\s+субботу(?:\s|$|,)/i, dayOfWeek: 6, removePattern: /(?:^|\s)(?:на|в)\s+субботу(?:\s|$|,)/i },
    { re: /(?:^|\s)(?:на|в)\s+воскресенье(?:\s|$|,)/i, dayOfWeek: 0, removePattern: /(?:^|\s)(?:на|в)\s+воскресенье(?:\s|$|,)/i },
    { re: /(?:^|\s)(?:на|в)\s+воскресенья(?:\s|$|,)/i, dayOfWeek: 0, removePattern: /(?:^|\s)(?:на|в)\s+воскресенья(?:\s|$|,)/i },
    // Без предлогов
    { re: /(?:^|\s)понедельник(?:\s|$|,)/i, dayOfWeek: 1, removePattern: /(?:^|\s)понедельник(?:\s|$|,)/i },
    { re: /(?:^|\s)вторник(?:\s|$|,)/i, dayOfWeek: 2, removePattern: /(?:^|\s)вторник(?:\s|$|,)/i },
    { re: /(?:^|\s)среду(?:\s|$|,)/i, dayOfWeek: 3, removePattern: /(?:^|\s)среду(?:\s|$|,)/i },
    { re: /(?:^|\s)четверг(?:\s|$|,)/i, dayOfWeek: 4, removePattern: /(?:^|\s)четверг(?:\s|$|,)/i },
    { re: /(?:^|\s)пятницу(?:\s|$|,)/i, dayOfWeek: 5, removePattern: /(?:^|\s)пятницу(?:\s|$|,)/i },
    { re: /(?:^|\s)субботу(?:\s|$|,)/i, dayOfWeek: 6, removePattern: /(?:^|\s)субботу(?:\s|$|,)/i },
    { re: /(?:^|\s)воскресенье(?:\s|$|,)/i, dayOfWeek: 0, removePattern: /(?:^|\s)воскресенье(?:\s|$|,)/i },
    { re: /(?:^|\s)воскресенья(?:\s|$|,)/i, dayOfWeek: 0, removePattern: /(?:^|\s)воскресенья(?:\s|$|,)/i },
    // English
    { re: /(?:^|\s)(?:on|in)\s+monday(?:\s|$|,)/i, dayOfWeek: 1, removePattern: /(?:^|\s)(?:on|in)\s+monday(?:\s|$|,)/i },
    { re: /(?:^|\s)(?:on|in)\s+tuesday(?:\s|$|,)/i, dayOfWeek: 2, removePattern: /(?:^|\s)(?:on|in)\s+tuesday(?:\s|$|,)/i },
    { re: /(?:^|\s)(?:on|in)\s+wednesday(?:\s|$|,)/i, dayOfWeek: 3, removePattern: /(?:^|\s)(?:on|in)\s+wednesday(?:\s|$|,)/i },
    { re: /(?:^|\s)(?:on|in)\s+thursday(?:\s|$|,)/i, dayOfWeek: 4, removePattern: /(?:^|\s)(?:on|in)\s+thursday(?:\s|$|,)/i },
    { re: /(?:^|\s)(?:on|in)\s+friday(?:\s|$|,)/i, dayOfWeek: 5, removePattern: /(?:^|\s)(?:on|in)\s+friday(?:\s|$|,)/i },
    { re: /(?:^|\s)(?:on|in)\s+saturday(?:\s|$|,)/i, dayOfWeek: 6, removePattern: /(?:^|\s)(?:on|in)\s+saturday(?:\s|$|,)/i },
    { re: /(?:^|\s)(?:on|in)\s+sunday(?:\s|$|,)/i, dayOfWeek: 0, removePattern: /(?:^|\s)(?:on|in)\s+sunday(?:\s|$|,)/i },
  ];
  
  for (const { re, dayOfWeek, removePattern, isNext } of dayOfWeekPatterns) {
    const match = cleanText.match(re);
    if (match) {
      console.log('[parseTaskCommand] Matched day of week pattern:', re.source, 'match:', match[0], 'dayOfWeek:', dayOfWeek, 'isNext:', isNext);
      // Вычисляем дату следующего указанного дня недели
      const currentDayOfWeek = currentDate.getDay(); // 0 = воскресенье, 1 = понедельник, ..., 6 = суббота
      let daysToAdd = dayOfWeek - currentDayOfWeek;
      // Если указан "следующий [день недели]" или указанный день недели уже прошел на этой неделе (или сегодня), добавляем 7 дней
      if (isNext || daysToAdd <= 0) {
        daysToAdd += 7;
      }
      const d = new Date(currentDate);
      d.setDate(d.getDate() + daysToAdd);
      const date = new CalendarDate(d.getFullYear(), d.getMonth() + 1, d.getDate());
      console.log('[parseTaskCommand] Calculated date (day of week):', date.toString());
      
      // Сначала парсим время из всего исходного текста
      const time = parseTime(cleanText, currentDate);
      console.log('[parseTaskCommand] Parsed time (day of week):', time);
      
      // Убираем конструкцию с днем недели из исходного текста перед очисткой названия
      let textForTitle = cleanText.replace(removePattern, ' ').trim();
      
      // Используем централизованную функцию для извлечения и очистки названия
      let title = extractAndCleanTaskTitle(textForTitle, time);
      
      // Если после очистки ничего не осталось, но дата была распознана, используем дефолтное название
      if (!title || title.trim().length === 0) {
        console.log('[parseTaskCommand] Title is empty after cleaning (day of week), using default title');
        title = 'Задача'; // Дефолтное название для задач без описания
      } else {
        // Капитализируем первую букву
        title = title.charAt(0).toUpperCase() + title.slice(1);
      }
      const result = { title, date, time };
      console.log('[parseTaskCommand] Returning result (day of week):', result);
      return result;
    }
  }
  
  // Затем проверяем обычные относительные даты без предлогов
  for (const { re, offsetDays } of relMap) {
    const match = rel.match(re);
    if (match) {
      // Проверяем, нет ли перед словом предлога "на" или "к"
      const matchIndex = match.index!;
      const beforeMatch = rel.substring(Math.max(0, matchIndex - 3), matchIndex);
      // Пропускаем если перед словом есть "на " или "к " (это уже обработано паттернами с предлогами)
      if (/(?:^|\s)(?:на|к)\s*$/i.test(beforeMatch)) {
        console.log('[parseTaskCommand] Skipping relative date', match[0], 'because it has preposition before (already processed)');
        continue;
      }
      
      console.log('[parseTaskCommand] Matched relative date pattern (without preposition):', re.source, 'offsetDays:', offsetDays);
      const d = new Date(currentDate);
      d.setDate(d.getDate() + offsetDays);
      const date = new CalendarDate(d.getFullYear(), d.getMonth() + 1, d.getDate());
      console.log('[parseTaskCommand] Calculated date (relative):', date.toString());
      // убираем слово даты из названия (включая возможные предлоги вокруг него)
      let title = cleanText.replace(re, ' ').trim();
      // Убираем лишние предлоги "на" которые могли остаться после удаления даты
      title = title.replace(/\s+на\s+/i, ' ').replace(/^\s*на\s+/i, '').replace(/\s+на\s*$/i, '').trim();
      // Убираем двойные пробелы
      title = title.replace(/\s+/g, ' ').trim();
      
      // Сначала парсим время из всего исходного текста
      const time = parseTime(cleanText, currentDate);
      
      // Убираем часто встречающиеся префиксы команд
      title = title
        .replace(/^(создай(те)?\s+задачу|создать\s+задачу|добавь(те)?\s+задачу|добавь(те)?\s+задача)\s*/i, '')
        .replace(/^\s*на\s+/i, '')
        .replace(/^\s*[-–—:]+\s*/, '')
        .trim()
        .replace(/^["'«]+|["'»]+$/g, '')
        .trim();
      
      // Убираем информацию о времени из названия (все возможные форматы)
      if (time) {
        // Убираем относительное время
        title = title.replace(/через\s+\d{1,2}[–-]?\d{0,2}\s*(?:минут|минуты|минуту|час|часа|часов|hours?|minutes?)/i, '').trim();
        // Убираем время с указанием периода: "в 11 утра", "в 11 вечера", "в 11 дня", "в 11 ночи"
        title = title.replace(/(?:в|на)\s+\d{1,2}\s+(?:утра|вечера|дня|ночи|am|pm|a\.m\.|p\.m\.)/i, '').trim();
        // Убираем время с двоеточием: "в 15:00", "на 15:00", "к 15:00"
        title = title.replace(/(?:в|на|к)\s+\d{1,2}:\d{2}/i, '').trim();
        // Убираем время с пробелом: "на 15 00", "в 15 00", "к 10 10"
        title = title.replace(/(?:в|на|к)\s+\d{1,2}\s+\d{2}/i, '').trim();
        // Убираем время только с часами: "в 12", "на 12", "к 12" (НО не "в 12 00" - это уже обработано выше)
        title = title.replace(/(?:в|на|к)\s+(\d{1,2})(?:\s|$)/i, (match, hours) => {
          const h = parseInt(hours, 10);
          // Проверяем, что это похоже на время (часы < 24)
          if (h >= 0 && h < 24) {
            // Проверяем, что после этого не идет еще одно число (например, "в 12 00")
            const matchIndex = title.indexOf(match);
            if (matchIndex >= 0) {
              const afterMatch = title.substring(matchIndex + match.length);
              if (!/^\s*\d/.test(afterMatch)) {
                return '';
              }
            }
          }
          return match;
        }).trim();
        // Убираем время без предлога: "15:00"
        title = title.replace(/\b\d{1,2}:\d{2}\b/i, '').trim();
        // Убираем время без предлога и двоеточия: "15 00" (только если это выглядит как время)
        title = title.replace(/\b(\d{1,2})\s+(\d{2})\b/g, (match, hours, minutes) => {
          const h = parseInt(hours, 10);
          const m = parseInt(minutes, 10);
          // Если это похоже на время (часы < 24, минуты < 60), удаляем
          if (h >= 0 && h < 24 && m >= 0 && m < 60) {
            return '';
          }
          return match;
        }).trim();
      }
      
      // Убираем лишние слова и конструкции, которые не являются частью названия задачи
      // Удаляем конструкции типа "мне нужно", "нужно", "я должен", "должен", "придется", "придётся"
      // Важно: делаем это ПОСЛЕ удаления времени, чтобы не мешать парсингу времени
      title = title
        .replace(/^(?:мне\s+)?(?:нужно|надо|необходимо|должен|должна|должно|придется|придётся|стоит|стоило\s+бы|хорошо\s+бы|желательно)\s+/i, '')
        .replace(/\s+(?:мне\s+)?(?:нужно|надо|необходимо|должен|должна|должно|придется|придётся|стоит|стоило\s+бы|хорошо\s+бы|желательно)\s*$/i, '')
        .trim();
      
      // Убираем лишние предлоги и частицы в начале (включая "ка", "же", "то", "мне")
      title = title
        .replace(/^(?:я\s+|меня\s+|мне\s+|для\s+меня\s+|ка\s+|же\s+|то\s+|как\s+|ка\s+мне\s+)/i, '')
        .trim();
      
      // Убираем частицы "ка", "же", "то" из середины текста (включая "ка мне")
      title = title.replace(/\s+(ка|же|то)\s+/gi, ' ').trim();
      title = title.replace(/\s+ка\s+мне\s+/gi, ' ').trim();
      
      // Убираем лишние слова "задачу", "задачку", "создай", "на" если они остались в начале или конце
      title = title
        .replace(/^(задач(?:у|ку|и)?|task|создай|создать|добавь|добавить|add|create)\s+/i, '')
        .replace(/\s+(задач(?:у|ку|и)?|task|создай|создать|добавь|добавить|add|create)$/i, '')
        .replace(/^\s*(на|в|ка|же|то|мне)\s+/i, '')
        .replace(/\s+(на|в|ка|же|то)\s*$/i, '')
        .replace(/\s+/g, ' ')
        .trim();
      
      if (!title) return null;
      title = title.charAt(0).toUpperCase() + title.slice(1);
      return { title, date, time };
    }
  }
  
  // Паттерны для русской локали
  const ruDatePatterns = [
    // "15 декабря", "15 декабря 2025", "15 дек", "15 дек 2025"
    /(\d{1,2})\s+(января|февраля|марта|апреля|мая|июня|июля|августа|сентября|октября|ноября|декабря|янв|фев|мар|апр|май|июн|июл|авг|сен|окт|ноя|дек)(?:\s+(\d{4}))?/i,
    // "на 26 число", "26 число", "26-е число", "29 числа", "на 29 числа" - число текущего месяца
    // Поддерживаем как именительный падеж (число), так и родительный (числа)
    /(?:на\s+)?(\d{1,2})(?:-?(?:е|ое|ое))?\s+числ(?:а|о)/i,
    // "15.12", "15.12.2025", "15.12.25" (дд.мм.гггг)
    /(\d{1,2})\.(\d{1,2})(?:\.(\d{2,4}))?/,
    // "15/12", "15/12/2025"
    /(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/,
  ];
  
  // Расширенный словарь месяцев с сокращениями
  const monthNamesRuExtended: Record<string, number> = {
    'января': 1, 'янв': 1,
    'февраля': 2, 'фев': 2,
    'марта': 3, 'мар': 3,
    'апреля': 4, 'апр': 4,
    'мая': 5, 'май': 5,
    'июня': 6, 'июн': 6,
    'июля': 7, 'июл': 7,
    'августа': 8, 'авг': 8,
    'сентября': 9, 'сен': 9,
    'октября': 10, 'окт': 10,
    'ноября': 11, 'ноя': 11,
    'декабря': 12, 'дек': 12,
  };
  
  // Паттерны для английской локали
  const enDatePatterns = [
    // "December 15", "December 15, 2025"
    /(january|february|march|april|may|june|july|august|september|october|november|december)\s+(\d{1,2})(?:,\s+(\d{4}))?/i,
    // "15 December", "15 December 2025"
    /(\d{1,2})\s+(january|february|march|april|may|june|july|august|september|october|november|december)(?:\s+(\d{4}))?/i,
    // "12/15", "12/15/2025" (MM/DD)
    /(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/,
  ];
  
  
  const monthNamesEn: Record<string, number> = {
    'january': 1, 'february': 2, 'march': 3, 'april': 4, 'may': 5, 'june': 6,
    'july': 7, 'august': 8, 'september': 9, 'october': 10, 'november': 11, 'december': 12,
  };
  
  let matchedDate: { day: number; month: number; year: number } | null = null;
  let dateMatch: RegExpMatchArray | null = null;
  
  // Пробуем найти дату в русском формате
  for (const pattern of ruDatePatterns) {
    const match = cleanText.match(pattern);
    if (match) {
      // Специальная обработка для "26 число" или "29 числа" (текущий месяц)
      if (pattern.source.includes('числ')) {
        const day = parseInt(match[1], 10);
        const currentMonth = currentDate.getMonth() + 1;
        const currentYear = currentDate.getFullYear();
        matchedDate = { day, month: currentMonth, year: currentYear };
        dateMatch = match;
        break;
      }
      
      const day = parseInt(match[1], 10);
      const rawMonth = String(match[2] ?? '').toLowerCase();

      // Month as word: "декабря" / "дек"
      if (monthNamesRuExtended[rawMonth]) {
        const month = monthNamesRuExtended[rawMonth];
        const year = match[3] ? parseInt(match[3], 10) : currentDate.getFullYear();
        matchedDate = { day, month, year };
        dateMatch = match;
        break;
      }

      // Month as number: "15.12" / "15/12"
      const monthNum = parseInt(rawMonth, 10);
      if (!Number.isFinite(monthNum)) continue;
      const year = match[3]
        ? parseInt(match[3], 10) < 100
          ? 2000 + parseInt(match[3], 10)
          : parseInt(match[3], 10)
        : currentDate.getFullYear();
      matchedDate = { day, month: monthNum, year };
      dateMatch = match;
      break;
    }
  }
  
  // Если не нашли в русском, пробуем английский
  if (!matchedDate) {
    for (const pattern of enDatePatterns) {
      const match = cleanText.match(pattern);
      if (match) {
        if (pattern.source.includes('january|february')) {
          // "December 15" или "15 December"
          const isMonthFirst = /^[a-z]+/i.test(match[0]);
          if (isMonthFirst) {
            const monthStr = match[1].toLowerCase();
            const month = monthNamesEn[monthStr];
            const day = parseInt(match[2], 10);
            const year = match[3] ? parseInt(match[3], 10) : currentDate.getFullYear();
            matchedDate = { day, month, year };
          } else {
            const day = parseInt(match[1], 10);
            const monthStr = match[2].toLowerCase();
            const month = monthNamesEn[monthStr];
            const year = match[3] ? parseInt(match[3], 10) : currentDate.getFullYear();
            matchedDate = { day, month, year };
          }
          dateMatch = match;
          break;
        } else {
          // "12/15" или "12/15/2025" (MM/DD для английского)
          const month = parseInt(match[1], 10);
          const day = parseInt(match[2], 10);
          const year = match[3]
            ? parseInt(match[3], 10) < 100
              ? 2000 + parseInt(match[3], 10)
              : parseInt(match[3], 10)
            : currentDate.getFullYear();
          matchedDate = { day, month, year };
          dateMatch = match;
          break;
        }
      }
    }
  }
  
  if (!matchedDate || !dateMatch) {
    return null;
  }

  // Если год не указан явно и дата уже прошла — переносим на следующий год
  // (пример: "15 января" в феврале => 15 января следующего года)
  // Для формата "26 число" или "29 числа" также проверяем, не прошла ли дата
  const yearWasExplicit = Boolean(dateMatch[3]);
  const isNumberFormat = dateMatch[0].toLowerCase().includes('числ');
  
  if (!yearWasExplicit || isNumberFormat) {
    const candidate = new Date(matchedDate.year, matchedDate.month - 1, matchedDate.day, 12, 0, 0);
    const nowMidday = new Date(currentDate.getFullYear(), currentDate.getMonth(), currentDate.getDate(), 12, 0, 0);
    if (candidate.getTime() < nowMidday.getTime()) {
      // Если дата в текущем месяце уже прошла, переносим на следующий месяц
      if (isNumberFormat) {
        matchedDate = { ...matchedDate, month: matchedDate.month + 1 };
        if (matchedDate.month > 12) {
          matchedDate = { ...matchedDate, month: 1, year: matchedDate.year + 1 };
        }
      } else {
        matchedDate = { ...matchedDate, year: matchedDate.year + 1 };
      }
    }
  }
  
  // Извлекаем название задачи (всё, кроме даты)
  const dateIndex = dateMatch.index!;
  const dateLength = dateMatch[0].length;
  
  // Убираем дату из текста
  let title = cleanText.slice(0, dateIndex) + cleanText.slice(dateIndex + dateLength);
  title = title.trim().replace(/\s+/g, ' ');

  // Убираем часто встречающиеся префиксы команд (включая неформальные варианты)
  title = title
    .replace(/^(создай(те)?\s+задач(?:у|ку|и)?|создать\s+задач(?:у|ку|и)?|добавь(те)?\s+задач(?:у|ку|и)?|добавь(те)?\s+задача)\s*/i, '')
    .replace(/^\s*на\s+/i, '')
    .replace(/^\s*[-–—:]+\s*/, '')
    .trim();
  
  // Убираем частицы "ка", "же", "то" и местоимения из начала
  title = title
    .replace(/^\s*(ка|же|то|мне|я|меня)\s+/i, '')
    .replace(/\s+(ка|же|то)\s+/gi, ' ')
    .trim();
  
  // Парсим время из всего исходного текста (для абсолютных дат тоже)
  const time = parseTime(cleanText, currentDate);
  
  // Убираем информацию о времени из названия (все возможные форматы)
  if (time) {
    // Убираем относительное время
    title = title.replace(/через\s+\d{1,2}[–-]?\d{0,2}\s*(?:минут|минуты|минуту|час|часа|часов|hours?|minutes?)/i, '').trim();
    // Убираем "в час дня", "в час ночи" и т.д.
    title = title.replace(/(?:в|на)\s+час\s+(?:дня|ночи|утра|вечера)/i, '').trim();
    // Убираем время с указанием периода: "в 11 утра", "в 11 вечера", "в 11 дня", "в 11 ночи"
    title = title.replace(/(?:в|на)\s+\d{1,2}\s+(?:утра|вечера|дня|ночи|am|pm|a\.m\.|p\.m\.)/i, '').trim();
    // Убираем время с двоеточием: "в 15:00", "на 15:00"
    title = title.replace(/(?:в|на)\s+\d{1,2}:\d{2}/i, '').trim();
    // Убираем время с пробелом: "на 15 00", "в 15 00"
    title = title.replace(/(?:в|на)\s+\d{1,2}\s+\d{2}/i, '').trim();
    // Убираем время без предлога: "15:00"
    title = title.replace(/\b\d{1,2}:\d{2}\b/i, '').trim();
    // Убираем время без предлога и двоеточия: "15 00" (только если это выглядит как время)
    title = title.replace(/\b(\d{1,2})\s+(\d{2})\b/g, (match, hours, minutes) => {
      const h = parseInt(hours, 10);
      const m = parseInt(minutes, 10);
      // Если это похоже на время (часы < 24, минуты < 60), удаляем
      if (h >= 0 && h < 24 && m >= 0 && m < 60) {
        return '';
      }
      return match;
    }).trim();
  }
  
  // Убираем лишние слова и конструкции, которые не являются частью названия задачи
  // Удаляем конструкции типа "мне нужно", "нужно", "нужно будет", "я должен", "должен", "придется", "придётся"
  // Важно: делаем это ПОСЛЕ удаления времени, чтобы не мешать парсингу времени
  
  // Удаляем фразы типа "у меня запланировано", "запланировано", "у меня будет"
  title = title
    .replace(/^(?:у\s+меня\s+)?(?:запланировано|запланирован|назначено|назначен|будет|есть)\s+/i, '')
    .replace(/\s+(?:у\s+меня\s+)?(?:запланировано|запланирован|назначено|назначен)\s*$/i, '')
    .replace(/\bу\s+меня\s+(?:запланировано|запланирован|назначено|назначен|будет|есть)\s+/gi, ' ')
    .trim();
  
  // Удаляем "у меня" в начале и конце
  title = title
    .replace(/^у\s+меня\s+/i, '')
    .replace(/\s+у\s+меня\s*$/i, '')
    .trim();
  
  // Сначала обрабатываем фразы типа "чтобы [описание]", "по [описание]", "о [описание]"
  // Извлекаем описание после этих слов
  const чтобыPattern = /\b(?:чтобы|чтобы\s+было|чтобы\s+я)\s+(.+?)(?:\s+на\s+|\s+в\s+|\s+во\s+|$)/i;
  const чтобыMatch = title.match(чтобыPattern);
  if (чтобыMatch && чтобыMatch[1]) {
    title = чтобыMatch[1].trim();
  }
  
  // Обрабатываем "по [описание действия]"
  const поPattern = /\bпо\s+([^навво]+?)(?:\s+на\s+|\s+в\s+|\s+во\s+|$)/i;
  const поMatch = title.match(поPattern);
  if (поMatch && поMatch[1] && !поMatch[1].match(/\b(?:задач|task|создай|добавь)\b/i)) {
    title = поMatch[1].trim();
  }
  
  // Обрабатываем "о [описание]"
  const оPattern = /\b(?:о|об)\s+([^навво]+?)(?:\s+на\s+|\s+в\s+|\s+во\s+|$)/i;
  const оMatch = title.match(оPattern);
  if (оMatch && оMatch[1] && !оMatch[1].match(/\b(?:задач|task|создай|добавь)\b/i)) {
    title = оMatch[1].trim();
  }
  
  // Удаляем формальные фразы
  title = title
    .replace(/^(?:пожалуйста\s*,?\s*|прошу\s+вас\s*,?\s*|прошу\s+)?/i, '')
    .replace(/\s*(?:пожалуйста|прошу\s+вас|прошу)\s*$/i, '')
    .trim();
  
  // Удаляем "для меня"
  title = title
    .replace(/\s+для\s+меня\s+/gi, ' ')
    .replace(/^для\s+меня\s+/i, '')
    .replace(/\s+для\s+меня\s*$/i, '')
    .trim();
  
  // Удаляем "у меня" в начале и конце
  title = title
    .replace(/^у\s+меня\s+/i, '')
    .replace(/\s+у\s+меня\s*$/i, '')
    .trim();
  
  title = title
    .replace(/^(?:мне\s+)?(?:нужно|надо|необходимо|должен|должна|должно|придется|придётся|стоит|стоило\s+бы|хорошо\s+бы|желательно)(?:\s+будет)?\s+/i, '')
    .replace(/\s+(?:мне\s+)?(?:нужно|надо|необходимо|должен|должна|должно|придется|придётся|стоит|стоило\s+бы|хорошо\s+бы|желательно)(?:\s+будет)?\s*$/i, '')
    .replace(/\s+(?:нужно|надо|необходимо)\s+будет\s+/gi, ' ')
    .trim();
  
  // Убираем лишние предлоги и частицы в начале (включая "ка", "же", "то", "мне", а также восклицания типа "ааа")
  title = title
    .replace(/^[а-яё]{1,3}\s+/i, '') // Убираем короткие восклицания типа "ааа", "ооо" и т.д. (1-3 буквы)
    .replace(/^(?:я\s+|меня\s+|мне\s+|для\s+меня\s+|ка\s+|же\s+|то\s+|как\s+)/i, '')
    .trim();
  
  // Убираем частицы "ка", "же", "то" из середины текста
  title = title.replace(/\s+(ка|же|то)\s+/gi, ' ').trim();
  
  // Убираем команды создания задачи и формальные фразы
  title = title
    .replace(/^(?:запланир(?:уй(?:те)?|овать)|постав|напоминани|напомни|запиши|записать|создай|создать|добавь|добавить|add|create|задач(?:у|ку|и)?|task)\s+/i, '')
    .replace(/\s+(?:запланир(?:уй(?:те)?|овать)|постав|напоминани|напомни|запиши|записать|создай|создать|добавь|добавить|add|create|задач(?:у|ку|и)?|task)$/i, '')
    .replace(/^\s*(на|в|ка|же|то|мне)\s+/i, '')
    .replace(/\s+(на|в|ка|же|то)\s*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  
  // Если название пустое, возвращаем null
  if (!title) {
    console.log('[parseTaskCommand] Title is empty after cleaning (absolute dates)');
    return null;
  }
  
  // Капитализируем первую букву
  title = title.charAt(0).toUpperCase() + title.slice(1);
  console.log('[parseTaskCommand] Final title for absolute dates:', title);
  
  try {
    const calendarDate = new CalendarDate(matchedDate.year, matchedDate.month, matchedDate.day);
    return {
      title,
      date: calendarDate,
      time, // Возвращаем время, если оно было распознано
    };
  } catch (error) {
    console.error('Invalid date:', matchedDate, error);
    return null;
  }
  
  // Если мы дошли сюда, значит дата не была распознана ни в одном из паттернов выше
  // Проверяем, есть ли ключевые слова задачи, и если есть - создаем задачу на сегодня
  const hasTaskKeyword = /(?:запланир|постав|напоминани|напомни|запиши|записать|создай|создать|добавь|добавить|add|create|задач|task|необходимо|прошу|пожалуйста)/i.test(cleanText);
  
  if (hasTaskKeyword) {
    // Парсим время, если оно есть
    const parsedTime = parseTime(cleanText, currentDate);
    
    // Используем централизованную функцию для извлечения и очистки названия
    let finalTitle = extractAndCleanTaskTitle(cleanText, parsedTime);
    
    // Если название не пустое, создаем задачу на сегодня
    if (finalTitle && finalTitle.trim().length > 0) {
      const d = new Date(currentDate);
      const date = new CalendarDate(d.getFullYear(), d.getMonth() + 1, d.getDate());
      finalTitle = finalTitle.charAt(0).toUpperCase() + finalTitle.slice(1);
      console.log('[parseTaskCommand] Creating task without date (defaulting to today):', finalTitle);
      return {
        title: finalTitle,
        date,
        time: parsedTime,
      };
    }
  }
  
  return null;
}

/**
 * Форматирует дату для ответа пользователю
 * Для русского языка всегда возвращает формат дд.мм.гггг
 */
export function formatDateForResponse(date: CalendarDate, locale: string = 'ru-RU'): string {
  // Для русского языка всегда используем формат дд.мм.гггг
  if (locale.startsWith('ru')) {
    const dd = String(date.day).padStart(2, '0');
    const mm = String(date.month).padStart(2, '0');
    const yyyy = String(date.year);
    return `${dd}.${mm}.${yyyy}`;
  }
  
  // Для других языков используем стандартное форматирование
  const jsDate = date.toDate(getLocalTimeZone());
  if (!(jsDate instanceof Date) || Number.isNaN(jsDate.getTime())) {
    // Fallback: avoid "Invalid time value" if something unexpected slips through.
    const dd = String(date.day).padStart(2, '0');
    const mm = String(date.month).padStart(2, '0');
    const yyyy = String(date.year);
    return `${dd}.${mm}.${yyyy}`;
  }
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'numeric',
    year: 'numeric',
  }).format(jsDate);
}

