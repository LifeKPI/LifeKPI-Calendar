import { LegalPageShell } from '@/components/layout/LegalPageShell';
import { useLanguage } from '@/contexts/LanguageContext';
import { LEGAL } from '@/config/legal';

export function OfferPage() {
  const { language } = useLanguage();
  const isRu = language === 'ru';

  return (
    <LegalPageShell title={isRu ? 'Публичная оферта / Пользовательское соглашение' : 'Offer / Terms of Service'}>
      <p>
        {isRu
          ? 'Ниже — шаблон. Обязательно адаптируйте под ваш бизнес и требования юриста/платежного провайдера.'
          : 'Template text. Please adapt it to your business and legal requirements.'}
      </p>

      <h2 className="text-lg font-semibold text-gray-900 dark:text-white mt-8">
        {isRu ? '1. Предмет' : '1. Subject'}
      </h2>
      <p>
        {isRu
          ? `${LEGAL.seller.entityType} предоставляет цифровую услугу: ${LEGAL.product.name}.`
          : `${LEGAL.seller.entityType} provides a digital service: ${LEGAL.product.name}.`}
      </p>

      <h2 className="text-lg font-semibold text-gray-900 dark:text-white mt-8">
        {isRu ? '2. Оплата' : '2. Payment'}
      </h2>
      <p>
        {isRu
          ? 'Оплата производится через платежного провайдера. Стоимость тарифов указана на странице “Тарифы”.'
          : 'Payment is processed by a payment provider. Pricing is listed on the “Pricing” page.'}
      </p>

      <h2 className="text-lg font-semibold text-gray-900 dark:text-white mt-8">
        {isRu ? '3. Предоставление доступа (доставка)' : '3. Delivery / Access'}
      </h2>
      <p>{isRu ? LEGAL.product.deliveryRu : LEGAL.product.deliveryEn}</p>

      <h2 className="text-lg font-semibold text-gray-900 dark:text-white mt-8">
        {isRu ? '4. Поддержка' : '4. Support'}
      </h2>
      <p>
        {isRu
          ? `Обращайтесь в поддержку: ${LEGAL.contacts.email}`
          : `Support email: ${LEGAL.contacts.email}`}
      </p>

      <h2 className="text-lg font-semibold text-gray-900 dark:text-white mt-8">
        {isRu ? '5. Реквизиты' : '5. Seller details'}
      </h2>
      <p>
        {LEGAL.seller.entityType}
        <br />
        {isRu ? 'ИНН' : 'INN'}: {LEGAL.seller.inn}
        <br />
        {isRu ? 'ОГРН/ОГРНИП' : 'OGRN/OGRNIP'}: {LEGAL.seller.ogrnOrOgrnip}
        <br />
        {isRu ? 'Адрес' : 'Address'}: {LEGAL.seller.address}
      </p>
    </LegalPageShell>
  );
}



