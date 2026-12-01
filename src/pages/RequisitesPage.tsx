import { LegalPageShell } from '@/components/layout/LegalPageShell';
import { useLanguage } from '@/contexts/LanguageContext';
import { LEGAL } from '@/config/legal';

export function RequisitesPage() {
  const { language } = useLanguage();
  const isRu = language === 'ru';

  return (
    <LegalPageShell title={isRu ? 'Реквизиты' : 'Company Details'}>
      <p>
        <b>{LEGAL.seller.entityType}</b>
      </p>
      <ul className="list-disc pl-5">
        <li>
          {isRu ? 'ИНН' : 'INN'}: <b>{LEGAL.seller.inn}</b>
        </li>
        <li>
          {isRu ? 'ОГРН/ОГРНИП' : 'OGRN/OGRNIP'}: <b>{LEGAL.seller.ogrnOrOgrnip}</b>
        </li>
        <li>
          {isRu ? 'Адрес' : 'Address'}: {LEGAL.seller.address}
        </li>
        <li>
          {isRu ? 'Контакт' : 'Contact'}: {LEGAL.contacts.email}
        </li>
      </ul>
      <p className="text-xs text-gray-500 dark:text-gray-400">
        {isRu
          ? 'Эта страница предназначена для предоставления реквизитов платежным системам и клиентам.'
          : 'This page is provided for payment provider verification and customers.'}
      </p>
    </LegalPageShell>
  );
}



