import { createPortal } from 'react-dom';
import { useLanguage } from '@/contexts/LanguageContext';
export function UpgradeModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const { language } = useLanguage();
  if (!isOpen) return null;
  return createPortal(<div className="fixed inset-0 z-[9999] grid place-items-center bg-black/50 p-4" onClick={onClose}>
    <div role="dialog" aria-modal="true" className="w-full max-w-sm rounded-xl bg-white dark:bg-gray-800 p-6 text-gray-900 dark:text-gray-100" onClick={e => e.stopPropagation()}>
      <p>{language === 'ru' ? 'В этой версии используется ваш собственный ключ API. Добавьте его в настройках.' : 'This version uses your own API key. Add it in Settings.'}</p>
      <button type="button" onClick={onClose} className="mt-4 rounded-lg bg-blue-600 px-4 py-2 text-white">{language === 'ru' ? 'Понятно' : 'OK'}</button>
    </div>
  </div>, document.body);
}
