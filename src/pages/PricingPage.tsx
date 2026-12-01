import { LegalPageShell } from '@/components/layout/LegalPageShell';
import { useLanguage } from '@/contexts/LanguageContext';
import { LEGAL } from '@/config/legal';

export function PricingPage() {
  const { language } = useLanguage();

  return (
    <LegalPageShell title={language === 'ru' ? 'Тарифы и описание' : 'Pricing & Description'}>
      <p>
        <b>{LEGAL.product.name}</b>
      </p>
      <p>{language === 'ru' ? LEGAL.product.descriptionRu : LEGAL.product.descriptionEn}</p>

      <h2 className="text-lg font-semibold text-gray-900 dark:text-white mt-8">
        {language === 'ru' ? 'Цены' : 'Prices'}
      </h2>
      <ul className="list-disc pl-5">
        <li>{language === 'ru' ? 'Подписка на 1 месяц — 3 USD' : 'Monthly subscription — 3 USD'}</li>
        <li>{language === 'ru' ? 'Подписка на 1 год — 24 USD' : 'Annual subscription — 24 USD'}</li>
        <li>{language === 'ru' ? 'Пожизненный доступ — 99 USD' : 'Lifetime access — 99 USD'}</li>
      </ul>

      <p className="text-xs text-gray-500 dark:text-gray-400">
        {language === 'ru'
          ? 'Итоговая сумма зависит от валюты и курса платежного провайдера.'
          : 'Final amount depends on currency and the payment provider exchange rate.'}
      </p>
    </LegalPageShell>
  );
}



