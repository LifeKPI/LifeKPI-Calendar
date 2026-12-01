import { createContext, useContext, useState, ReactNode } from 'react';

interface CalendarContextType {
  onAddTask: (() => void) | null;
  setOnAddTask: (fn: (() => void) | null) => void;
  onToggleTasks: (() => void) | null;
  setOnToggleTasks: (fn: (() => void) | null) => void;
  isTasksHidden: boolean;
  setIsTasksHidden: (hidden: boolean) => void;
}

const CalendarContext = createContext<CalendarContextType | undefined>(undefined);

export const useCalendar = () => {
  const context = useContext(CalendarContext);
  if (context === undefined) {
    throw new Error('useCalendar must be used within a CalendarProvider');
  }
  return context;
};

interface CalendarProviderProps {
  children: ReactNode;
}

export const CalendarProvider = ({ children }: CalendarProviderProps) => {
  const [onAddTask, setOnAddTask] = useState<(() => void) | null>(null);
  const [onToggleTasks, setOnToggleTasks] = useState<(() => void) | null>(null);
  const [isTasksHidden, setIsTasksHidden] = useState(false);

  return (
    <CalendarContext.Provider value={{ 
      onAddTask, 
      setOnAddTask, 
      onToggleTasks, 
      setOnToggleTasks,
      isTasksHidden,
      setIsTasksHidden,
    }}>
      {children}
    </CalendarContext.Provider>
  );
};

