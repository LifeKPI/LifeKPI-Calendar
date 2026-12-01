import React from 'react';
import { createPortal } from 'react-dom';
import { UnifiedAuthForm } from '@/components/auth/UnifiedAuthForm';

export type AuthModalMode = 'login' | 'register';

interface AuthModalProps {
  isOpen: boolean;
  mode?: AuthModalMode; // Опционально для обратной совместимости
  onClose: () => void;
  onSwitchMode?: (mode: AuthModalMode) => void; // Опционально для обратной совместимости
}

export const AuthModal: React.FC<AuthModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;
  if (typeof document === 'undefined' || !document.body) return null;

  const content = (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/50 px-4" onMouseDown={onClose}>
      <div
        className="w-full max-w-md bg-white dark:bg-gray-900 rounded-2xl shadow-xl border border-gray-200 dark:border-gray-800 overflow-hidden"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <UnifiedAuthForm
          onAuthed={onClose}
          variant="modal"
        />
      </div>
    </div>
  );

  return createPortal(content, document.body);
};


