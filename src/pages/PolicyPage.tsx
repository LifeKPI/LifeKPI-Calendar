import { Link } from 'react-router-dom';
import { LegalPageShell } from '@/components/layout/LegalPageShell';
import { useLanguage } from '@/contexts/LanguageContext';
import { LEGAL } from '@/config/legal';
import { ROUTES } from '@/constants';

export function PolicyPage() {
  const { language } = useLanguage();
  const isRu = language === 'ru';

  return (
    <LegalPageShell title={isRu ? 'Правовая информация' : 'Legal Information'}>
      {/* Product/Service Information */}
      <section className="mb-8">
        <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-4">
          {isRu ? 'Информация о товаре/услуге' : 'Product / Service Information'}
        </h2>
        <div className="bg-gray-50 dark:bg-gray-800 rounded-lg p-4">
          <p className="text-gray-700 dark:text-gray-300">
            <b>{LEGAL.product.name}</b> — {isRu ? LEGAL.product.descriptionRu : LEGAL.product.descriptionEn}
          </p>
        </div>
      </section>

      {/* Delivery */}
      <section className="mb-8">
        <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-4">
          {isRu ? 'Получение / доставка' : 'Delivery / Access'}
        </h2>
        <div className="bg-gray-50 dark:bg-gray-800 rounded-lg p-4">
          <p className="text-gray-700 dark:text-gray-300">
            {isRu ? LEGAL.product.deliveryRu : LEGAL.product.deliveryEn}
          </p>
          <Link
            to={ROUTES.DELIVERY}
            className="text-blue-600 dark:text-blue-400 hover:underline mt-2 inline-block"
          >
            {isRu ? 'Подробнее' : 'Read more'}
          </Link>
        </div>
      </section>

      {/* Contacts & Requisites */}
      <section className="mb-8">
        <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-4">
          {isRu ? 'Контакты и реквизиты' : 'Contacts & Company Details'}
        </h2>
        <div className="bg-gray-50 dark:bg-gray-800 rounded-lg p-4 space-y-2">
          <div>
            <span className="font-medium">{isRu ? 'Поддержка' : 'Support'}: </span>
            <a href={`mailto:${LEGAL.contacts.email}`} className="text-blue-600 dark:text-blue-400 hover:underline">
              {LEGAL.contacts.email}
            </a>
          </div>
          <div>
            <span className="font-medium">{isRu ? 'Телефон' : 'Phone'}: </span>
            {LEGAL.contacts.phone}
          </div>
          {LEGAL.contacts.telegram && (
            <div>
              <span className="font-medium">{isRu ? 'Telegram' : 'Telegram'}: </span>
              <a
                href={`https://t.me/${LEGAL.contacts.telegram.replace('@', '')}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-600 dark:text-blue-400 hover:underline"
              >
                {LEGAL.contacts.telegram}
              </a>
            </div>
          )}
          <div className="mt-4 pt-4 border-t border-gray-300 dark:border-gray-600">
            <div>
              <span className="font-medium">{isRu ? 'ИНН' : 'INN'}: </span>
              <span className="font-mono">{LEGAL.seller.inn}</span>
            </div>
            <div className="mt-2">
              <span className="font-medium">{isRu ? 'ОГРН/ОГРНИП' : 'OGRN/OGRNIP'}: </span>
              <span className="font-mono">{LEGAL.seller.ogrnOrOgrnip}</span>
            </div>
            <div className="mt-2">
              <span className="font-medium">{isRu ? 'Тип организации' : 'Entity Type'}: </span>
              {LEGAL.seller.entityType}
            </div>
            <div className="mt-2">
              <span className="font-medium">{isRu ? 'Адрес' : 'Address'}: </span>
              {LEGAL.seller.address}
            </div>
          </div>
          <div className="mt-4 flex gap-4 flex-wrap">
            <Link
              to={ROUTES.CONTACTS}
              className="text-blue-600 dark:text-blue-400 hover:underline"
            >
              {isRu ? 'Контакты' : 'Contacts'}
            </Link>
            <Link
              to={ROUTES.REQUISITES}
              className="text-blue-600 dark:text-blue-400 hover:underline"
            >
              {isRu ? 'Реквизиты' : 'Requisites'}
            </Link>
          </div>
        </div>
      </section>

      {/* Documents & Agreements */}
      <section className="mb-8">
        <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-4">
          {isRu ? 'Согласия и документы' : 'Agreements & Documents'}
        </h2>
        <div className="bg-gray-50 dark:bg-gray-800 rounded-lg p-4">
          <ul className="space-y-2">
            <li>
              <Link
                to={ROUTES.PRICING}
                className="text-blue-600 dark:text-blue-400 hover:underline"
              >
                {isRu ? 'Тарифы и описание' : 'Pricing & Description'}
              </Link>
            </li>
            <li>
              <Link
                to={ROUTES.OFFER}
                className="text-blue-600 dark:text-blue-400 hover:underline"
              >
                {isRu ? 'Оферта / Соглашение' : 'Offer / Terms of Service'}
              </Link>
            </li>
            <li>
              <Link
                to={ROUTES.PRIVACY}
                className="text-blue-600 dark:text-blue-400 hover:underline"
              >
                {isRu ? 'Политика конфиденциальности' : 'Privacy Policy'}
              </Link>
            </li>
            <li>
              <Link
                to={ROUTES.DELIVERY}
                className="text-blue-600 dark:text-blue-400 hover:underline"
              >
                {isRu ? 'Условия доставки' : 'Delivery Terms'}
              </Link>
            </li>
          </ul>
        </div>
      </section>

      {/* Important Note */}
      {(LEGAL.seller.inn.includes('УКАЖИТЕ') || LEGAL.contacts.email.includes('example.com')) && (
        <div className="mt-8 p-4 bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg">
          <p className="text-sm text-yellow-800 dark:text-yellow-200">
            {isRu
              ? '⚠️ Важно: заполните ИНН/ОГРН(ИП) и контакты в src/config/legal.ts — эти данные требуются модерацией платёжного провайдера.'
              : '⚠️ Important: fill INN/OGRN(OGRNIP) and contacts in src/config/legal.ts — required for payment provider verification.'}
          </p>
        </div>
      )}
    </LegalPageShell>
  );
}


