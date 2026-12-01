import { LegalPageShell } from '@/components/layout/LegalPageShell';
import { useLanguage } from '@/contexts/LanguageContext';
import { LEGAL } from '@/config/legal';

export function DeliveryPage() {
  const { language } = useLanguage();
  return (
    <LegalPageShell title={language === 'ru' ? 'Получение услуги / Доставка' : 'Delivery / Access'}>
      <p>{language === 'ru' ? LEGAL.product.deliveryRu : LEGAL.product.deliveryEn}</p>

      <h2 className="text-lg font-semibold text-gray-900 dark:text-white mt-8">
        {language === 'ru' ? 'Как получить доступ' : 'How to get access'}
      </h2>
      <ul className="list-disc pl-5">
        <li>
          {language === 'ru'
            ? 'Оплатите подписку в форме оплаты.'
            : 'Complete the payment in the checkout form.'}
        </li>
        <li>
          {language === 'ru'
            ? 'После оплаты доступ активируется автоматически в аккаунте.'
            : 'After payment, access is activated automatically in your account.'}
        </li>
        <li>
          {language === 'ru'
            ? 'Если доступ не активировался в течение 10 минут — напишите в поддержку.'
            : 'If access is not active within 10 minutes, contact support.'}
        </li>
      </ul>
    </LegalPageShell>
  );
}



