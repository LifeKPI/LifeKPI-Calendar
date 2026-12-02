import { Link } from 'react-router-dom';
import { useLanguage } from '@/contexts/LanguageContext';
export function PrivacyPolicyPage() {
  const { language } = useLanguage();
  const ru = language === 'ru';
  return <main className="mx-auto max-w-2xl p-6 text-gray-900 dark:text-gray-100">
    <Link to="/" className="text-blue-600 underline">{ru ? 'Вернуться к календарю' : 'Back to calendar'}</Link>
    <h1 className="mt-8 text-3xl font-semibold">{ru ? 'Данные и конфиденциальность' : 'Data and privacy'}</h1>
    <p className="mt-5">{ru ? 'Задачи, чаты, настройки и ключи API хранятся в этом браузере. При очистке данных сайта они могут быть удалены; между устройствами данные не синхронизируются.' : 'Tasks, chats, settings and API keys are stored in this browser. Clearing site data can delete them; they are not synced across devices.'}</p>
    <p className="mt-4">{ru ? 'При использовании ИИ сообщение и необходимый контекст задач отправляются выбранному провайдеру. Ключ хранится в браузере без шифрования и доступен скриптам сайта и расширениям, имеющим доступ к странице.' : 'When you use AI, your message and relevant task context are sent to the selected provider. Your key is stored unencrypted in the browser and can be accessed by site scripts and extensions with page access.'}</p>
  </main>;
}
