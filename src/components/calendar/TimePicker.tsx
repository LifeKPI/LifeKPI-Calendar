import React, { useMemo } from 'react';
import ReactDatePicker from 'react-datepicker';
import { registerLocale, setDefaultLocale } from 'react-datepicker';
import { ru } from 'date-fns/locale/ru';
import { enUS } from 'date-fns/locale/en-US';
import { useLanguage } from '@/contexts/LanguageContext';
import { useTheme } from '@/contexts/ThemeContext';
import { getAccentFocusRingClasses } from '@/utils/theme';

interface TimePickerProps {
  label?: string;
  value: string; // "HH:MM" or ""
  onChange: (value: string) => void;
  stepMinutes?: number; // default 5
}

// Регистрируем локали
registerLocale('ru', ru);
registerLocale('en', enUS);
setDefaultLocale('en');

function timeStringToDate(timeStr: string): Date | null {
  if (!timeStr || !timeStr.match(/^\d{1,2}:\d{2}$/)) return null;
  const [hours, minutes] = timeStr.split(':').map(Number);
  if (isNaN(hours) || isNaN(minutes) || hours < 0 || hours > 23 || minutes < 0 || minutes > 59) {
    return null;
  }
  const date = new Date();
  date.setHours(hours, minutes, 0, 0);
  return date;
}

function dateToTimeString(date: Date | null): string {
  if (!date) return '';
  const hours = date.getHours().toString().padStart(2, '0');
  const minutes = date.getMinutes().toString().padStart(2, '0');
  return `${hours}:${minutes}`;
}

export const TimePicker: React.FC<TimePickerProps> = ({ label, value, onChange, stepMinutes = 5 }) => {
  const { language } = useLanguage();
  const { accentColor } = useTheme();
  const locale = language === 'ru' ? 'ru' : 'en';

  const selectedTime = useMemo(() => {
    return timeStringToDate(value);
  }, [value]);

  const handleTimeChange = (date: Date | null) => {
    if (date) {
      onChange(dateToTimeString(date));
    } else {
      onChange('');
    }
  };

  const dateFormat = language === 'ru' ? 'HH:mm' : 'h:mm aa';
  const placeholder = language === 'ru' ? 'Выберите время' : 'Select Time';

  return (
    <div>
      {label && (
        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
          {label}
        </label>
      )}
      <div className="react-datepicker-wrapper">
        <ReactDatePicker
          selected={selectedTime}
          onChange={handleTimeChange}
          dateFormat={dateFormat}
          placeholderText={placeholder}
          showTimeSelect
          showTimeSelectOnly
          timeIntervals={stepMinutes}
          timeCaption={language === 'ru' ? 'Время' : 'Time'}
          locale={locale}
          className={`w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none ${getAccentFocusRingClasses(accentColor)}`}
          wrapperClassName="w-full"
        />
      </div>
    </div>
  );
};












