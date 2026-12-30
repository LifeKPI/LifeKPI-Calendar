import { useEffect, useState } from 'react';
import { Bot, CheckSquare, Menu, Notebook, Smile, Timer } from 'lucide-react';
import { useLanguage } from '@/contexts/LanguageContext';

const products = [
  { path: 'Assistant', ru: 'Ассистент', en: 'Assistant', Icon: Bot },
  { path: 'Habits', ru: 'Привычки', en: 'Habits', Icon: CheckSquare },
  { path: 'Notes', ru: 'Заметки', en: 'Notes', Icon: Notebook },
  { path: 'Mood', ru: 'Настроение', en: 'Mood', Icon: Smile },
  { path: 'Pomodoro-Timer', ru: 'Помодоро', en: 'Pomodoro', Icon: Timer },
];

export function ProductsHeader() {
  const { language } = useLanguage();
  const [open, setOpen] = useState(false);
  const ru = language === 'ru';

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  return (
    <header className="relative z-[60] flex h-[53px] shrink-0 items-center justify-between border-b border-slate-200 bg-white px-3 dark:border-slate-700 dark:bg-gray-900 sm:px-4">
      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">{ru ? 'LifeKPI Календарь' : 'LifeKPI Calendar'}</span>
      <div className="relative">
        <button type="button" onClick={() => setOpen(value => !value)} aria-label={ru ? 'Другие инструменты' : 'Other tools'} aria-haspopup="menu" aria-expanded={open} className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-300 bg-slate-100 text-slate-600 shadow-sm transition-colors hover:bg-slate-200 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700">
          <Menu className="h-4 w-4" />
        </button>
        {open && <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div role="menu" className="absolute right-0 top-full z-50 mt-2 max-h-[calc(100dvh-4rem)] w-52 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
            {products.map(({ path, ru: labelRu, en, Icon }) => (
              <a key={path} role="menuitem" href={`https://lifekpi.github.io/LifeKPI-${path}/`} className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800">
                <Icon className="h-4 w-4 text-slate-400" />{ru ? labelRu : en}
              </a>
            ))}
          </div>
        </>}
      </div>
    </header>
  );
}
