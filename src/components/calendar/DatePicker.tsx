import React from 'react';
import ReactDatePicker from 'react-datepicker';
import { registerLocale, setDefaultLocale } from 'react-datepicker';
import { ru } from 'date-fns/locale/ru';
import { enUS } from 'date-fns/locale/en-US';
import { CalendarDate } from '@internationalized/date';
import { useLanguage } from '@/contexts/LanguageContext';
import { useTheme } from '@/contexts/ThemeContext';
import { getAccentFocusRingClasses } from '@/utils/theme';

interface DatePickerProps {
  label?: string;
  value: CalendarDate | null;
  onChange: (date: CalendarDate | null) => void;
  minValue?: CalendarDate;
  maxValue?: CalendarDate;
}

// Регистрируем локали
registerLocale('ru', ru);
registerLocale('en', enUS);
setDefaultLocale('en');

function calendarDateToJsDate(date: CalendarDate): Date {
  return new Date(date.year, date.month - 1, date.day);
}

function jsDateToCalendarDate(date: Date | null): CalendarDate | null {
  if (!date) return null;
  return new CalendarDate(date.getFullYear(), date.getMonth() + 1, date.getDate());
}

export const DatePicker: React.FC<DatePickerProps> = ({ label, value, onChange, minValue, maxValue }) => {
  const { language } = useLanguage();
  const { accentColor } = useTheme();
  const locale = language === 'ru' ? 'ru' : 'en';

  const selectedDate = value ? calendarDateToJsDate(value) : null;
  const minDate = minValue ? calendarDateToJsDate(minValue) : undefined;
  const maxDate = maxValue ? calendarDateToJsDate(maxValue) : undefined;

  const handleDateChange = (date: Date | null) => {
    onChange(jsDateToCalendarDate(date));
  };

  const dateFormat = language === 'ru' ? 'd MMMM yyyy' : 'MMMM d, yyyy';
  const placeholder = language === 'ru' ? 'Выберите дату' : 'Select Date';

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
          placeholderText={placeholder}
          locale={locale}
          minDate={minDate}
          maxDate={maxDate}
          className={`w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none ${getAccentFocusRingClasses(accentColor)}`}
          wrapperClassName="w-full"
          showMonthDropdown={false}
          showYearDropdown={false}
          showPopperArrow={false}
          calendarStartDay={1}
          formatWeekDay={(nameOfDay: string) => nameOfDay.substring(0, 2)}
        />
      </div>
    </div>
  );
};

