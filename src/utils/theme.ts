import { AccentColor } from '@/types';

export const getAccentButtonClasses = (accentColor: AccentColor): string => {
  const colorMap: Record<AccentColor, string> = {
    red: 'bg-red-600 hover:bg-red-700',
    orange: 'bg-orange-500 hover:bg-orange-600',
    green: 'bg-green-600 hover:bg-green-700',
    blue: 'bg-blue-600 hover:bg-blue-700',
    purple: 'bg-purple-600 hover:bg-purple-700',
    pink: 'bg-pink-600 hover:bg-pink-700',
    indigo: 'bg-indigo-600 hover:bg-indigo-700',
    cyan: 'bg-cyan-500 hover:bg-cyan-600',
    teal: 'bg-teal-600 hover:bg-teal-700',
    yellow: 'bg-yellow-500 hover:bg-yellow-600',
  };
  return colorMap[accentColor] || colorMap.blue;
};

export const getAccentTextClasses = (accentColor: AccentColor): string => {
  const colorMap: Record<AccentColor, string> = {
    red: 'text-red-600 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300',
    orange: 'text-orange-500 dark:text-orange-400 hover:text-orange-600 dark:hover:text-orange-300',
    green: 'text-green-600 dark:text-green-400 hover:text-green-700 dark:hover:text-green-300',
    blue: 'text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300',
    purple: 'text-purple-600 dark:text-purple-400 hover:text-purple-700 dark:hover:text-purple-300',
    pink: 'text-pink-600 dark:text-pink-400 hover:text-pink-700 dark:hover:text-pink-300',
    indigo: 'text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300',
    cyan: 'text-cyan-500 dark:text-cyan-400 hover:text-cyan-600 dark:hover:text-cyan-300',
    teal: 'text-teal-600 dark:text-teal-400 hover:text-teal-700 dark:hover:text-teal-300',
    yellow: 'text-yellow-600 dark:text-yellow-400 hover:text-yellow-700 dark:hover:text-yellow-300',
  };
  return colorMap[accentColor] || colorMap.blue;
};

export const getAccentBorderClasses = (accentColor: AccentColor): string => {
  const colorMap: Record<AccentColor, string> = {
    red: 'border-red-500 hover:border-red-600 dark:hover:border-red-500',
    orange: 'border-orange-500 hover:border-orange-600 dark:hover:border-orange-500',
    green: 'border-green-500 hover:border-green-600 dark:hover:border-green-500',
    blue: 'border-blue-500 hover:border-blue-600 dark:hover:border-blue-500',
    purple: 'border-purple-500 hover:border-purple-600 dark:hover:border-purple-500',
    pink: 'border-pink-500 hover:border-pink-600 dark:hover:border-pink-500',
    indigo: 'border-indigo-500 hover:border-indigo-600 dark:hover:border-indigo-500',
    cyan: 'border-cyan-500 hover:border-cyan-600 dark:hover:border-cyan-500',
    teal: 'border-teal-500 hover:border-teal-600 dark:hover:border-teal-500',
    yellow: 'border-yellow-500 hover:border-yellow-600 dark:hover:border-yellow-500',
  };
  return colorMap[accentColor] || colorMap.blue;
};

export const getAccentIconClasses = (accentColor: AccentColor): string => {
  const colorMap: Record<AccentColor, string> = {
    red: 'text-red-600 dark:text-red-400',
    orange: 'text-orange-500 dark:text-orange-400',
    green: 'text-green-600 dark:text-green-400',
    blue: 'text-blue-600 dark:text-blue-400',
    purple: 'text-purple-600 dark:text-purple-400',
    pink: 'text-pink-600 dark:text-pink-400',
    indigo: 'text-indigo-600 dark:text-indigo-400',
    cyan: 'text-cyan-500 dark:text-cyan-400',
    teal: 'text-teal-600 dark:text-teal-400',
    yellow: 'text-yellow-600 dark:text-yellow-400',
  };
  return colorMap[accentColor] || colorMap.blue;
};

export const getAccentGroupHoverClasses = (accentColor: AccentColor): string => {
  const colorMap: Record<AccentColor, string> = {
    red: 'group-hover:text-red-600 dark:group-hover:text-red-400',
    orange: 'group-hover:text-orange-500 dark:group-hover:text-orange-400',
    green: 'group-hover:text-green-600 dark:group-hover:text-green-400',
    blue: 'group-hover:text-blue-600 dark:group-hover:text-blue-400',
    purple: 'group-hover:text-purple-600 dark:group-hover:text-purple-400',
    pink: 'group-hover:text-pink-600 dark:group-hover:text-pink-400',
    indigo: 'group-hover:text-indigo-600 dark:group-hover:text-indigo-400',
    cyan: 'group-hover:text-cyan-500 dark:group-hover:text-cyan-400',
    teal: 'group-hover:text-teal-600 dark:group-hover:text-teal-400',
    yellow: 'group-hover:text-yellow-600 dark:group-hover:text-yellow-400',
  };
  return colorMap[accentColor] || colorMap.blue;
};

export const getAccentIconBgClasses = (accentColor: AccentColor): string => {
  const colorMap: Record<AccentColor, string> = {
    red: 'bg-red-100 dark:bg-red-900/30',
    orange: 'bg-orange-100 dark:bg-orange-900/30',
    green: 'bg-green-100 dark:bg-green-900/30',
    blue: 'bg-blue-100 dark:bg-blue-900/30',
    purple: 'bg-purple-100 dark:bg-purple-900/30',
    pink: 'bg-pink-100 dark:bg-pink-900/30',
    indigo: 'bg-indigo-100 dark:bg-indigo-900/30',
    cyan: 'bg-cyan-100 dark:bg-cyan-900/30',
    teal: 'bg-teal-100 dark:bg-teal-900/30',
    yellow: 'bg-yellow-100 dark:bg-yellow-900/30',
  };
  return colorMap[accentColor] || colorMap.blue;
};

export const getAccentTextBaseClasses = (accentColor: AccentColor): string => {
  const colorMap: Record<AccentColor, string> = {
    red: 'text-red-600 dark:text-red-400',
    orange: 'text-orange-500 dark:text-orange-400',
    green: 'text-green-600 dark:text-green-400',
    blue: 'text-blue-600 dark:text-blue-400',
    purple: 'text-purple-600 dark:text-purple-400',
    pink: 'text-pink-600 dark:text-pink-400',
    indigo: 'text-indigo-600 dark:text-indigo-400',
    cyan: 'text-cyan-500 dark:text-cyan-400',
    teal: 'text-teal-600 dark:text-teal-400',
    yellow: 'text-yellow-600 dark:text-yellow-400',
  };
  return colorMap[accentColor] || colorMap.blue;
};

export const getAccentChatMessageClasses = (accentColor: AccentColor): string => {
  const colorMap: Record<AccentColor, string> = {
    red: 'bg-red-500 dark:bg-red-600',
    orange: 'bg-orange-500 dark:bg-orange-600',
    green: 'bg-green-500 dark:bg-green-600',
    blue: 'bg-blue-500 dark:bg-blue-600',
    purple: 'bg-purple-500 dark:bg-purple-600',
    pink: 'bg-pink-500 dark:bg-pink-600',
    indigo: 'bg-indigo-500 dark:bg-indigo-600',
    cyan: 'bg-cyan-500 dark:bg-cyan-600',
    teal: 'bg-teal-500 dark:bg-teal-600',
    yellow: 'bg-yellow-500 dark:bg-yellow-600',
  };
  return colorMap[accentColor] || colorMap.blue;
};

export const getAccentFocusRingClasses = (accentColor: AccentColor): string => {
  const colorMap: Record<AccentColor, string> = {
    red: 'focus:ring-red-500',
    orange: 'focus:ring-orange-500',
    green: 'focus:ring-green-500',
    blue: 'focus:ring-blue-500',
    purple: 'focus:ring-purple-500',
    pink: 'focus:ring-pink-500',
    indigo: 'focus:ring-indigo-500',
    cyan: 'focus:ring-cyan-500',
    teal: 'focus:ring-teal-500',
    yellow: 'focus:ring-yellow-500',
  };
  return colorMap[accentColor] || colorMap.blue;
};

export const getAccentBorderBaseClasses = (accentColor: AccentColor): string => {
  const colorMap: Record<AccentColor, string> = {
    red: 'border-red-500',
    orange: 'border-orange-500',
    green: 'border-green-500',
    blue: 'border-blue-500',
    purple: 'border-purple-500',
    pink: 'border-pink-500',
    indigo: 'border-indigo-500',
    cyan: 'border-cyan-500',
    teal: 'border-teal-500',
    yellow: 'border-yellow-500',
  };
  return colorMap[accentColor] || colorMap.blue;
};

export const getAccentDashedBorderClasses = (accentColor: AccentColor): string => {
  const colorMap: Record<AccentColor, string> = {
    red: 'border-red-500 border-dashed',
    orange: 'border-orange-500 border-dashed',
    green: 'border-green-500 border-dashed',
    blue: 'border-blue-500 border-dashed',
    purple: 'border-purple-500 border-dashed',
    pink: 'border-pink-500 border-dashed',
    indigo: 'border-indigo-500 border-dashed',
    cyan: 'border-cyan-500 border-dashed',
    teal: 'border-teal-500 border-dashed',
    yellow: 'border-yellow-500 border-dashed',
  };
  return colorMap[accentColor] || colorMap.blue;
};

export const getAccentResizeHandleClasses = (accentColor: AccentColor): string => {
  const colorMap: Record<AccentColor, string> = {
    red: 'hover:bg-red-500 dark:hover:bg-red-500',
    orange: 'hover:bg-orange-500 dark:hover:bg-orange-500',
    green: 'hover:bg-green-500 dark:hover:bg-green-500',
    blue: 'hover:bg-blue-400 dark:hover:bg-blue-400',
    purple: 'hover:bg-purple-500 dark:hover:bg-purple-500',
    pink: 'hover:bg-pink-500 dark:hover:bg-pink-500',
    indigo: 'hover:bg-indigo-500 dark:hover:bg-indigo-500',
    cyan: 'hover:bg-cyan-500 dark:hover:bg-cyan-500',
    teal: 'hover:bg-teal-500 dark:hover:bg-teal-500',
    yellow: 'hover:bg-yellow-500 dark:hover:bg-yellow-500',
  };
  return colorMap[accentColor] || colorMap.blue;
};

export const getAccentButtonActiveClasses = (accentColor: AccentColor): string => {
  const colorMap: Record<AccentColor, string> = {
    red: 'bg-red-100 text-red-700 hover:bg-red-200 dark:bg-red-900/30 dark:text-red-300 dark:hover:bg-red-800',
    orange: 'bg-orange-100 text-orange-700 hover:bg-orange-200 dark:bg-orange-900/30 dark:text-orange-300 dark:hover:bg-orange-800',
    green: 'bg-green-100 text-green-700 hover:bg-green-200 dark:bg-green-900/30 dark:text-green-300 dark:hover:bg-green-800',
    blue: 'bg-blue-100 text-blue-700 hover:bg-blue-200 dark:bg-blue-900/30 dark:text-blue-300 dark:hover:bg-blue-800',
    purple: 'bg-purple-100 text-purple-700 hover:bg-purple-200 dark:bg-purple-900/30 dark:text-purple-300 dark:hover:bg-purple-800',
    pink: 'bg-pink-100 text-pink-700 hover:bg-pink-200 dark:bg-pink-900/30 dark:text-pink-300 dark:hover:bg-pink-800',
    indigo: 'bg-indigo-100 text-indigo-700 hover:bg-indigo-200 dark:bg-indigo-900/30 dark:text-indigo-300 dark:hover:bg-indigo-800',
    cyan: 'bg-cyan-100 text-cyan-700 hover:bg-cyan-200 dark:bg-cyan-900/30 dark:text-cyan-300 dark:hover:bg-cyan-800',
    teal: 'bg-teal-100 text-teal-700 hover:bg-teal-200 dark:bg-teal-900/30 dark:text-teal-300 dark:hover:bg-teal-800',
    yellow: 'bg-yellow-100 text-yellow-700 hover:bg-yellow-200 dark:bg-yellow-900/30 dark:text-yellow-300 dark:hover:bg-yellow-800',
  };
  return colorMap[accentColor] || colorMap.blue;
};

export const getAccentCellHoverClasses = (accentColor: AccentColor): string => {
  const colorMap: Record<AccentColor, string> = {
    red: 'dark:hover:bg-red-900/20',
    orange: 'dark:hover:bg-orange-900/20',
    green: 'dark:hover:bg-green-900/20',
    blue: 'dark:hover:bg-blue-900/20',
    purple: 'dark:hover:bg-purple-900/20',
    pink: 'dark:hover:bg-pink-900/20',
    indigo: 'dark:hover:bg-indigo-900/20',
    cyan: 'dark:hover:bg-cyan-900/20',
    teal: 'dark:hover:bg-teal-900/20',
    yellow: 'dark:hover:bg-yellow-900/20',
  };
  return colorMap[accentColor] || colorMap.blue;
};

export const getAccentCheckboxClasses = (accentColor: AccentColor): string => {
  const colorMap: Record<AccentColor, string> = {
    red: 'text-red-600 hover:text-red-600 dark:text-red-400 dark:hover:text-red-400',
    orange: 'text-orange-500 hover:text-orange-500 dark:text-orange-400 dark:hover:text-orange-400',
    green: 'text-green-600 hover:text-green-600 dark:text-green-400 dark:hover:text-green-400',
    blue: 'text-blue-600 hover:text-blue-600 dark:text-blue-400 dark:hover:text-blue-400',
    purple: 'text-purple-600 hover:text-purple-600 dark:text-purple-400 dark:hover:text-purple-400',
    pink: 'text-pink-600 hover:text-pink-600 dark:text-pink-400 dark:hover:text-pink-400',
    indigo: 'text-indigo-600 hover:text-indigo-600 dark:text-indigo-400 dark:hover:text-indigo-400',
    cyan: 'text-cyan-500 hover:text-cyan-500 dark:text-cyan-400 dark:hover:text-cyan-400',
    teal: 'text-teal-600 hover:text-teal-600 dark:text-teal-400 dark:hover:text-teal-400',
    yellow: 'text-yellow-600 hover:text-yellow-600 dark:text-yellow-400 dark:hover:text-yellow-400',
  };
  return colorMap[accentColor] || colorMap.blue;
};

