import { LegalPageShell } from '@/components/layout/LegalPageShell';
import { useLanguage } from '@/contexts/LanguageContext';
import { LEGAL } from '@/config/legal';

export function ContactsPage() {
  const { language } = useLanguage();
  const isRu = language === 'ru';

  return (
    <LegalPageShell title={isRu ? 'Контакты' : 'Contacts'}>
      <p>
        <b>{LEGAL.seller.displayName}</b>
      </p>
      <ul className="list-disc pl-5">
        <li>
          {isRu ? 'Email поддержки' : 'Support email'}: <a className="underline" href={`mailto:${LEGAL.contacts.email}`}>{LEGAL.contacts.email}</a>
        </li>
        <li>
          {isRu ? 'Телефон' : 'Phone'}: {LEGAL.contacts.phone}
        </li>
        <li>
          Telegram: {LEGAL.contacts.telegram}
        </li>
      </ul>
    </LegalPageShell>
  );
}



