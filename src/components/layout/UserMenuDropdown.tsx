import { useCallback, useState } from 'react';
import { Settings } from 'lucide-react';
import { useLanguage } from '@/contexts/LanguageContext';
import { SettingsModal } from './SettingsModal';

export function UserMenuDropdown() {
  const [open, setOpen] = useState(false);
  const { language } = useLanguage();
  const close = useCallback(() => setOpen(false), []);
  const label = language === 'ru' ? 'Настройки' : 'Settings';
  return <>
    <button type="button" onClick={() => setOpen(true)} aria-label={label} title={label}
      className="w-10 h-10 rounded-full flex items-center justify-center bg-gray-200 text-gray-700 hover:bg-gray-300 dark:bg-gray-700 dark:text-gray-200 dark:hover:bg-gray-600 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
      <Settings className="w-5 h-5" aria-hidden="true" />
    </button>
    <SettingsModal isOpen={open} onClose={close} />
  </>;
}
