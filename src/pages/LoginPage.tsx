import React from 'react';
import { LoginForm } from '@/components/auth/LoginForm';
import { CalendarView } from '@/components/calendar/CalendarView';

export const LoginPage: React.FC = () => {
  return (
    <div className="relative min-h-screen bg-gray-50 dark:bg-gray-900 overflow-hidden">
      {/* Calendar Background */}
      <div className="absolute inset-0 opacity-50 pointer-events-none">
        <CalendarView variant="background" onToggleChat={() => {}} isChatVisible={false} />
      </div>

      {/* Overlay for better modal visibility */}
      <div className="absolute inset-0 bg-gray-50/10 dark:bg-gray-900/10" />

      {/* Form Content */}
      <div className="relative z-10 flex items-center justify-center min-h-screen">
        <LoginForm />
      </div>
    </div>
  );
};





