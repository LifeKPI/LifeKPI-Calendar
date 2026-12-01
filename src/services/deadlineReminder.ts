import { type UserTask } from './tasks';
import { CalendarDate } from '@internationalized/date';

export interface DeadlineInfo {
  task: UserTask;
  deadlineTime: Date;
  timeUntil: {
    days: number;
    hours: number;
    minutes: number;
    totalMinutes: number;
  };
  reminderType: '1day' | '1hour' | '15min' | 'overdue';
}

/**
 * Парсит время из строки (формат "HH:mm") и возвращает часы и минуты
 */
function parseTime(timeString: string): { hours: number; minutes: number } | null {
  const match = timeString.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  
  const hours = parseInt(match[1], 10);
  const minutes = parseInt(match[2], 10);
  
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) {
    return null;
  }
  
  return { hours, minutes };
}

/**
 * Создает Date объект из CalendarDate и времени
 */
function createDeadlineDate(date: CalendarDate, time: string): Date | null {
  const parsedTime = parseTime(time);
  if (!parsedTime) return null;
  
  try {
    // Создаем дату в локальной временной зоне
    const jsDate = new Date(
      date.year,
      date.month - 1, // JavaScript месяцы начинаются с 0
      date.day,
      parsedTime.hours,
      parsedTime.minutes
    );
    
    return jsDate;
  } catch (error) {
    console.error('Error creating deadline date:', error);
    return null;
  }
}

/**
 * Вычисляет время до дедлайна
 */
function calculateTimeUntil(deadline: Date): {
  days: number;
  hours: number;
  minutes: number;
  totalMinutes: number;
} {
  const now = new Date();
  const diff = deadline.getTime() - now.getTime();
  
  if (diff < 0) {
    // Просрочено
    return {
      days: 0,
      hours: 0,
      minutes: 0,
      totalMinutes: Math.floor(diff / (1000 * 60)),
    };
  }
  
  const totalMinutes = Math.floor(diff / (1000 * 60));
  const days = Math.floor(totalMinutes / (24 * 60));
  const hours = Math.floor((totalMinutes % (24 * 60)) / 60);
  const minutes = totalMinutes % 60;
  
  return { days, hours, minutes, totalMinutes };
}

/**
 * Определяет тип напоминания на основе времени до дедлайна
 * @param timeUntil - время до дедлайна
 * @param userTiming - выбранное пользователем время уведомления ('15min', '1hour', '1day')
 */
function getReminderType(timeUntil: { totalMinutes: number }, userTiming: '15min' | '1hour' | '1day' = '1hour'): '1day' | '1hour' | '15min' | 'overdue' | null {
  if (timeUntil.totalMinutes < 0) {
    return 'overdue';
  }
  
  // Проверяем в зависимости от выбранного пользователем времени
  if (userTiming === '1day') {
    // За 1 день (1440 минут) ± 30 минут
    if (timeUntil.totalMinutes >= 1410 && timeUntil.totalMinutes <= 1470) {
      return '1day';
    }
  } else if (userTiming === '1hour') {
    // За 1 час (60 минут) ± 5 минут
    if (timeUntil.totalMinutes >= 55 && timeUntil.totalMinutes <= 65) {
      return '1hour';
    }
  } else if (userTiming === '15min') {
    // За 15 минут ± 2 минуты
    if (timeUntil.totalMinutes >= 13 && timeUntil.totalMinutes <= 17) {
      return '15min';
    }
  }
  
  return null;
}

/**
 * Проверяет задачи на наличие дедлайнов и возвращает информацию о них
 * Учитывает только задачи с временем (time) и невыполненные (status !== 'completed')
 * @param tasks - список задач
 * @param userTiming - выбранное пользователем время уведомления
 */
export function checkDeadlines(tasks: UserTask[], userTiming: '15min' | '1hour' | '1day' = '1hour'): DeadlineInfo[] {
  const deadlines: DeadlineInfo[] = [];
  
  for (const task of tasks) {
    // Пропускаем выполненные задачи
    if (task.status === 'completed') continue;
    
    // Пропускаем задачи без времени (не считаются дедлайнами)
    if (!task.time) continue;
    
    // Пропускаем задачи без даты
    if (!task.date) continue;
    
    // Создаем дату дедлайна
    const deadlineDate = createDeadlineDate(task.date, task.time);
    if (!deadlineDate) continue;
    
    // Вычисляем время до дедлайна
    const timeUntil = calculateTimeUntil(deadlineDate);
    
    // Определяем тип напоминания
    const reminderType = getReminderType(timeUntil, userTiming);
    
    // Добавляем в список, если это актуальное напоминание или просроченная задача
    if (reminderType || timeUntil.totalMinutes < 0) {
      deadlines.push({
        task,
        deadlineTime: deadlineDate,
        timeUntil,
        reminderType: reminderType || 'overdue',
      });
    }
  }
  
  // Сортируем по времени дедлайна (ближайшие первыми)
  return deadlines.sort((a, b) => a.deadlineTime.getTime() - b.deadlineTime.getTime());
}

/**
 * Форматирует время до дедлайна в читаемый формат
 */
export function formatTimeUntil(timeUntil: { days: number; hours: number; minutes: number; totalMinutes: number }): string {
  if (timeUntil.totalMinutes < 0) {
    const overdueMinutes = Math.abs(timeUntil.totalMinutes);
    if (overdueMinutes < 60) {
      return `просрочено на ${overdueMinutes} ${overdueMinutes === 1 ? 'минуту' : overdueMinutes < 5 ? 'минуты' : 'минут'}`;
    }
    const overdueHours = Math.floor(overdueMinutes / 60);
    if (overdueHours < 24) {
      return `просрочено на ${overdueHours} ${overdueHours === 1 ? 'час' : overdueHours < 5 ? 'часа' : 'часов'}`;
    }
    const overdueDays = Math.floor(overdueHours / 24);
    return `просрочено на ${overdueDays} ${overdueDays === 1 ? 'день' : overdueDays < 5 ? 'дня' : 'дней'}`;
  }
  
  if (timeUntil.days > 0) {
    return `через ${timeUntil.days} ${timeUntil.days === 1 ? 'день' : timeUntil.days < 5 ? 'дня' : 'дней'}`;
  }
  
  if (timeUntil.hours > 0) {
    const minutesText = timeUntil.minutes > 0 ? ` ${timeUntil.minutes} ${timeUntil.minutes === 1 ? 'минуту' : timeUntil.minutes < 5 ? 'минуты' : 'минут'}` : '';
    return `через ${timeUntil.hours} ${timeUntil.hours === 1 ? 'час' : timeUntil.hours < 5 ? 'часа' : 'часов'}${minutesText}`;
  }
  
  return `через ${timeUntil.minutes} ${timeUntil.minutes === 1 ? 'минуту' : timeUntil.minutes < 5 ? 'минуты' : 'минут'}`;
}

/**
 * Проверяет, было ли уже показано напоминание для задачи
 */
export function wasReminderShown(taskId: string, reminderType: string): boolean {
  if (typeof window === 'undefined') return false;
  
  try {
    const key = `deadline_reminder_${taskId}_${reminderType}`;
    return localStorage.getItem(key) === 'shown';
  } catch {
    return false;
  }
}

/**
 * Помечает напоминание как показанное
 */
export function markReminderAsShown(taskId: string, reminderType: string): void {
  if (typeof window === 'undefined') return;
  
  try {
    const key = `deadline_reminder_${taskId}_${reminderType}`;
    localStorage.setItem(key, 'shown');
    
    // Удаляем старые отметки через 24 часа
    setTimeout(() => {
      localStorage.removeItem(key);
    }, 24 * 60 * 60 * 1000);
  } catch (error) {
    console.warn('Failed to mark reminder as shown:', error);
  }
}

