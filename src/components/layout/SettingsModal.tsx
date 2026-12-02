import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Eye, EyeOff, KeyRound, X } from 'lucide-react';
import { useLanguage } from '@/contexts/LanguageContext';
import { useTheme } from '@/contexts/ThemeContext';
import { useDeadline } from '@/contexts/DeadlineContext';
import { usePwaInstall } from '@/contexts/PwaInstallContext';
import { getAiKeys, saveAiKeys, type AiKeys, type Provider } from '@/services/aiKeys';
import type { AccentColor } from '@/types';
import toast from 'react-hot-toast';

const providers: { id: Provider; label: string }[] = [
  { id: 'deepseek', label: 'DeepSeek' }, { id: 'google', label: 'Google Gemini' },
  { id: 'openrouter', label: 'OpenRouter' },
];

export function SettingsModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const { language, setLanguage } = useLanguage();
  const { theme, toggleTheme, accentColor, setAccentColor } = useTheme();
  const { requestNotificationPermission } = useDeadline();
  const { canPromptInstall, promptInstall } = usePwaInstall();
  const ru = language === 'ru';
  const [keys, setKeys] = useState<AiKeys>(() => getAiKeys());
  const [visible, setVisible] = useState<Partial<Record<Provider, boolean>>>({});
  const [reminders, setReminders] = useState(() => {
    try {
      const stored = JSON.parse(localStorage.getItem('deadlineNotificationMethods') || '{}');
      return { toast: stored.toast !== false, browser: stored.browser !== false };
    } catch { return { toast: true, browser: true }; }
  });
  const [timing, setTiming] = useState(() => localStorage.getItem('deadlineNotificationTiming') || '1hour');
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setKeys(getAiKeys());
    setVisible({});
    const previous = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); previous?.focus(); };
  }, [isOpen, onClose]);

  if (!isOpen) return null;
  const save = () => {
    try {
      saveAiKeys(keys);
      localStorage.setItem('deadlineNotificationMethods', JSON.stringify(reminders));
      localStorage.setItem('deadlineNotificationTiming', timing);
      window.dispatchEvent(new Event('storage'));
      toast.success(ru ? 'Ключи сохранены в этом браузере' : 'Keys saved in this browser');
      onClose();
    } catch {
      toast.error(ru ? 'Не удалось сохранить ключи. Проверьте настройки браузера.' : 'Could not save keys. Check browser storage settings.');
    }
  };
  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 p-3 sm:p-6"
      onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="local-settings-title"
        className="flex max-h-[min(90vh,760px)] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-gray-200 bg-white text-gray-900 shadow-xl dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100">
        <header className="flex items-start justify-between gap-4 border-b border-gray-200 px-5 py-4 dark:border-gray-700 sm:px-6">
          <div><h2 id="local-settings-title" className="text-xl font-semibold">{ru ? 'Настройки' : 'Settings'}</h2>
            <p className="mt-1 text-sm text-gray-600 dark:text-gray-300">{ru ? 'Все настройки сохраняются в этом браузере.' : 'Your settings stay in this browser.'}</p></div>
          <button ref={closeRef} type="button" onClick={onClose} aria-label={ru ? 'Закрыть' : 'Close'}
            className="rounded-lg p-2 text-gray-600 hover:bg-gray-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600 dark:text-gray-300 dark:hover:bg-gray-700"><X className="h-5 w-5" /></button>
        </header>
        <div className="space-y-7 overflow-y-auto px-5 py-5 sm:px-6">
          <div>
            <div className="flex items-center gap-2"><KeyRound className="h-5 w-5 text-gray-600 dark:text-gray-300" aria-hidden="true" />
              <h3 className="text-base font-semibold">{ru ? 'Ключи для ИИ' : 'AI API keys'}</h3></div>
            <p className="mt-2 text-sm leading-6 text-gray-600 dark:text-gray-300">
              {ru ? 'Добавьте ключ нужного сервиса. Если для выбранной модели нет своего ключа, используется OpenRouter, если он указан.' : 'Add a key for your provider. If the selected model has no direct key, the app uses OpenRouter when configured.'}
            </p>
            <div className="mt-4 space-y-4">
              {providers.map(provider => <div key={provider.id}>
                <label htmlFor={'ai-key-' + provider.id} className="block text-sm font-medium">{provider.label}</label>
                <div className="relative mt-1.5">
                  <input id={'ai-key-' + provider.id} type={visible[provider.id] ? 'text' : 'password'}
                    autoComplete="off" spellCheck={false} value={keys[provider.id]}
                    onChange={event => setKeys(previous => ({ ...previous, [provider.id]: event.target.value }))}
                    className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 pr-12 text-sm text-gray-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-200 dark:border-gray-600 dark:bg-gray-900 dark:text-white dark:focus:ring-blue-900"
                    placeholder={ru ? 'Вставьте ключ API' : 'Paste API key'} />
                  <button type="button" onClick={() => setVisible(previous => ({ ...previous, [provider.id]: !previous[provider.id] }))}
                    aria-label={(visible[provider.id] ? (ru ? 'Скрыть ключ ' : 'Hide key ') : (ru ? 'Показать ключ ' : 'Show key ')) + provider.label}
                    className="absolute inset-y-0 right-1 flex items-center rounded-md px-2.5 text-gray-600 hover:text-gray-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600 dark:text-gray-300 dark:hover:text-white">
                    {visible[provider.id] ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>)}
            </div>
            <p className="mt-4 text-sm leading-6 text-gray-600 dark:text-gray-300">
              {ru ? 'Ключи хранятся здесь без шифрования и могут быть доступны расширениям браузера. При запросе сообщение и контекст задач отправляются выбранному ИИ-сервису; запросы могут оплачиваться по его тарифу.' : 'Keys are stored here without encryption and may be accessible to browser extensions. When you use AI, your message and task context are sent to the chosen provider; their charges may apply.'}
            </p>
          </div>
          <div className="border-t border-gray-200 pt-5 dark:border-gray-700">
            <h3 className="text-base font-semibold">{ru ? 'Внешний вид' : 'Appearance'}</h3>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <label className="text-sm font-medium">{ru ? 'Язык' : 'Language'}
                <select value={language} onChange={event => setLanguage(event.target.value as 'ru' | 'en')}
                  className="mt-1.5 w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm dark:border-gray-600 dark:bg-gray-900">
                  <option value="ru">Русский</option><option value="en">English</option>
                </select>
              </label>
              <label className="text-sm font-medium">{ru ? 'Цвет' : 'Accent color'}
                <select value={accentColor} onChange={event => setAccentColor(event.target.value as AccentColor)}
                  className="mt-1.5 w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm dark:border-gray-600 dark:bg-gray-900">
                  {(['blue','red','orange','green','purple','pink','indigo','cyan','teal','yellow'] as const).map(color => <option key={color} value={color}>{color}</option>)}
                </select>
              </label>
            </div>
            <button type="button" onClick={toggleTheme} className="mt-4 rounded-lg border border-gray-300 px-3 py-2 text-sm hover:bg-gray-100 dark:border-gray-600 dark:hover:bg-gray-700">
              {theme === 'dark' ? (ru ? 'Светлая тема' : 'Light theme') : (ru ? 'Тёмная тема' : 'Dark theme')}
            </button>
          </div>
          <div className="border-t border-gray-200 pt-5 dark:border-gray-700">
            <h3 className="text-base font-semibold">{ru ? 'Напоминания' : 'Reminders'}</h3>
            <div className="mt-4 space-y-3 text-sm">
              <label className="flex items-center gap-2"><input type="checkbox" checked={reminders.toast}
                onChange={event => setReminders(previous => ({ ...previous, toast: event.target.checked }))} />
                {ru ? 'Показывать в приложении' : 'Show in the app'}</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={reminders.browser}
                onChange={async event => { const checked = event.target.checked;
                  if (checked && !(await requestNotificationPermission())) {
                    toast.error(ru ? 'Разрешите уведомления в настройках браузера.' : 'Allow notifications in your browser settings.');
                    return;
                  }
                  setReminders(previous => ({ ...previous, browser: checked }));
                }} />{ru ? 'Уведомления браузера' : 'Browser notifications'}</label>
              <label className="block font-medium">{ru ? 'Напоминать заранее' : 'Remind me before'}
                <select value={timing} onChange={event => setTiming(event.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm dark:border-gray-600 dark:bg-gray-900">
                  <option value="15min">{ru ? 'За 15 минут' : '15 minutes'}</option>
                  <option value="1hour">{ru ? 'За 1 час' : '1 hour'}</option>
                  <option value="1day">{ru ? 'За 1 день' : '1 day'}</option>
                </select>
              </label>
            </div>
            {canPromptInstall && <button type="button" onClick={() => void promptInstall()} className="mt-5 rounded-lg border border-gray-300 px-3 py-2 text-sm hover:bg-gray-100 dark:border-gray-600 dark:hover:bg-gray-700">{ru ? 'Установить приложение' : 'Install app'}</button>}
          </div>
          <p className="border-t border-gray-200 pt-5 text-sm leading-6 text-gray-600 dark:border-gray-700 dark:text-gray-300">
            {ru ? 'Задачи и чаты хранятся только в этом браузере. Очистка данных сайта удалит их; между устройствами синхронизации нет.' : 'Tasks and chats stay in this browser. Clearing site data removes them; they are not synced across devices.'}
          </p>
        </div>
        <footer className="flex justify-end gap-3 border-t border-gray-200 px-5 py-4 dark:border-gray-700 sm:px-6">
          <button type="button" onClick={onClose} className="rounded-lg px-4 py-2 text-sm font-medium hover:bg-gray-100 dark:hover:bg-gray-700">{ru ? 'Отмена' : 'Cancel'}</button>
          <button type="button" onClick={save} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">{ru ? 'Сохранить' : 'Save'}</button>
        </footer>
      </section>
    </div>, document.body);
}
