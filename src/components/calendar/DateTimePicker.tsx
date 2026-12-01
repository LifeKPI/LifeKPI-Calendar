import React, { useState, useEffect } from 'react';
import ReactDatePicker from 'react-datepicker';
import { registerLocale, setDefaultLocale } from 'react-datepicker';
import { ru } from 'date-fns/locale/ru';
import { enUS } from 'date-fns/locale/en-US';
import 'react-datepicker/dist/react-datepicker.css';
import { CalendarDate } from '@internationalized/date';
import { useLanguage } from '@/contexts/LanguageContext';
import { useTheme } from '@/contexts/ThemeContext';
import { getAccentFocusRingClasses } from '@/utils/theme';

interface DateTimePickerProps {
  label?: string;
  value: CalendarDate | null;
  time?: string;
  onChange: (date: CalendarDate | null, time?: string) => void;
  placeholder?: string;
}

// Регистрируем локали
registerLocale('ru', ru);
registerLocale('en', enUS);
setDefaultLocale('en');

function calendarDateToJsDate(date: CalendarDate, time?: string): Date {
  const jsDate = new Date(date.year, date.month - 1, date.day);
  if (time) {
    const [hours, minutes] = time.split(':').map(Number);
    jsDate.setHours(hours || 0, minutes || 0, 0, 0);
  }
  return jsDate;
}

function jsDateToCalendarDate(date: Date): CalendarDate {
  return new CalendarDate(date.getFullYear(), date.getMonth() + 1, date.getDate());
}

function formatTime(date: Date): string {
  const hours = date.getHours().toString().padStart(2, '0');
  const minutes = date.getMinutes().toString().padStart(2, '0');
  return `${hours}:${minutes}`;
}

export const DateTimePicker: React.FC<DateTimePickerProps> = ({
  label,
  value,
  time,
  onChange,
  placeholder,
}) => {
  const { language } = useLanguage();
  const { accentColor } = useTheme();
  const locale = language === 'ru' ? 'ru' : 'en';

  const [selectedDate, setSelectedDate] = useState<Date | null>(
    value ? calendarDateToJsDate(value, time) : null
  );

  const handleDateChange = (date: Date | null) => {
    setSelectedDate(date);
    if (date) {
      const calendarDate = jsDateToCalendarDate(date);
      const timeStr = formatTime(date);
      onChange(calendarDate, timeStr);
    } else {
      onChange(null);
    }
  };

  // Обновляем состояние при изменении value извне
  useEffect(() => {
    if (value) {
      const newDate = calendarDateToJsDate(value, time);
      setSelectedDate(newDate);
    } else {
      setSelectedDate(null);
    }
  }, [value, time]);

  const dateFormat = language === 'ru' ? 'd MMMM yyyy, HH:mm' : 'MMMM d, yyyy, h:mm aa';

  return (
    <div>
      {label && (
        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
          {label}
        </label>
      )}
      <div className="react-datepicker-wrapper">
        <ReactDatePicker
          selected={selectedDate}
          onChange={handleDateChange}
          dateFormat={dateFormat}
          placeholderText={placeholder || (language === 'ru' ? 'Выберите дату и время' : 'Select Date & Time')}
          showTimeSelect
          timeIntervals={5}
          timeCaption={language === 'ru' ? 'Время' : 'Time'}
          locale={locale}
          className={`w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none ${getAccentFocusRingClasses(accentColor)}`}
          wrapperClassName="w-full"
        />
      </div>
    </div>
  );
};

