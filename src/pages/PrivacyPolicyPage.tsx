import { LegalPageShell } from '@/components/layout/LegalPageShell';
import { useLanguage } from '@/contexts/LanguageContext';
import { LEGAL } from '@/config/legal';

export function PrivacyPolicyPage() {
  const { language } = useLanguage();
  const isRu = language === 'ru';

  return (
    <LegalPageShell title={isRu ? 'Политика конфиденциальности' : 'Privacy Policy'}>
      <p>
        {isRu
          ? 'Шаблон политики. Уточните у юриста, какие данные вы обрабатываете (email, имя, платежи, cookies и т.д.).'
          : 'Template policy. Please review with a lawyer and list the actual data you process.'}
      </p>

      <h2 className="text-lg font-semibold text-gray-900 dark:text-white mt-8">
        {isRu ? 'Оператор' : 'Controller'}
      </h2>
      <p>
        {LEGAL.seller.entityType}
        <br />
        {isRu ? 'Контакт' : 'Contact'}: {LEGAL.contacts.email}
      </p>

      <h2 className="text-lg font-semibold text-gray-900 dark:text-white mt-8">
        {isRu ? 'Какие данные собираем' : 'What data we collect'}
      </h2>
      <ul className="list-disc pl-5">
        <li>{isRu ? 'Данные аккаунта (email/имя).' : 'Account data (email/name).'}</li>
        <li>{isRu ? 'Технические данные (IP, cookies, device).' : 'Technical data (IP, cookies, device).'}</li>
        <li>{isRu ? 'Платежные данные обрабатывает платежный провайдер.' : 'Payment data is processed by the payment provider.'}</li>
      </ul>

      <h2 className="text-lg font-semibold text-gray-900 dark:text-white mt-8">
        {isRu ? 'Цели обработки' : 'Purposes'}
      </h2>
      <ul className="list-disc pl-5">
        <li>{isRu ? 'Предоставление доступа к сервису.' : 'Providing access to the service.'}</li>
        <li>{isRu ? 'Поддержка пользователей.' : 'User support.'}</li>
        <li>{isRu ? 'Безопасность и предотвращение злоупотреблений.' : 'Security and abuse prevention.'}</li>
      </ul>
    </LegalPageShell>
  );
}



