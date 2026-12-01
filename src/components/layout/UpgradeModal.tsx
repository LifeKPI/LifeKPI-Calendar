import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useTheme } from '@/contexts/ThemeContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { getAccentButtonClasses, getAccentIconClasses } from '@/utils/theme';
import { useAuth } from '@/contexts/AuthContext';
import toast from 'react-hot-toast';
import { BOOSTY_LINKS } from '@/constants';

interface UpgradeModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const UpgradeModal: React.FC<UpgradeModalProps> = ({ isOpen, onClose }) => {
  const { accentColor } = useTheme();
  const { t, language } = useLanguage();
  const { user } = useAuth();
  const [selectedPlan, setSelectedPlan] = useState<null | 'monthly' | 'forever' | 'support'>(null);
  const [showPaymentButton, setShowPaymentButton] = useState(false);
  const [isActivating, setIsActivating] = useState(false);
  const [userPlan, setUserPlan] = useState<'free' | 'plus'>('free');
  const [activeSubscriptionType, setActiveSubscriptionType] = useState<'monthly' | 'forever' | null>(null);
  const [subscriptionExpiresAt, setSubscriptionExpiresAt] = useState<Date | null>(null);
  
  // Currency conversion: USD to RUB (approximately 95 RUB per USD)
  // Оптимизированные цены для unit-экономики и максимальной конверсии:
  // 
  // Unit-экономика:
  // - Средний запрос: ~300 input + 600 output tokens = ~$0.0002 (0.02 ₽)
  // - При 1000 запросов/месяц: ~20 ₽ стоимость API
  // - При 2000 запросов/месяц: ~40 ₽ стоимость API
  // - Маржа 5-10x покрывает инфраструктуру и развитие
  //
  // Цены оптимизированы для:
  // - Высокой конверсии (психологический порог <200 ₽/месяц)
  // - Покрытия расходов на API даже при активном использовании
  // - Привлекательного lifetime предложения (скидка 50%+)
  const getPrice = (usdPrice: number) => {
    if (language === 'ru') {
      const rubPrice = Math.round(usdPrice * 95);
      return `${rubPrice.toLocaleString('ru-RU')} ₽`;
    }
    return `$${usdPrice.toFixed(2)}`;
  };

  // Оптимизированные цены для максимальной конверсии и unit-экономики
  // Ежемесячно: 149 ₽ - психологически привлекательная цена, покрывает до 2000 запросов/месяц
  // Навсегда: 1990 ₽ - эквивалент 13+ месяцев подписки, максимальная скидка для импульсных покупок
  // Поддержать проект: 99 ₽ - минимальная сумма для поддержки проекта
  const monthlyPrice = getPrice(1.57); // 149 ₽ (было 285 ₽) - снижение 48%
  const foreverPrice = getPrice(20.95); // 1990 ₽ (было 9405 ₽) - снижение 79%, эквивалент 13+ месяцев

  const handlePlanSelect = (plan: 'monthly' | 'forever' | 'support') => {
    setSelectedPlan(plan);
  };

  const handleBoostyPayment = () => {
    if (!selectedPlan) return;
    const boostyUrl = BOOSTY_LINKS[selectedPlan as keyof typeof BOOSTY_LINKS] || BOOSTY_LINKS.monthly;
    window.open(boostyUrl, '_blank', 'noopener,noreferrer');
  };

  const handleCancelPayment = () => {
    setSelectedPlan(null);
    setShowPaymentButton(false);
  };

  // Слушаем изменения плана пользователя в Firestore
  useEffect(() => {
    if (!user?.uid) {
      setUserPlan('free');
      return;
    }

    const unsubscribe = onSnapshot(
      doc(db, 'users', user.uid),
      async (snapshot) => {
        if (snapshot.exists()) {
          const data = snapshot.data();
          const { isPlusActive } = await import('@/services/profile');
          // Проверяем активность подписки с учетом срока действия
          const isActive = isPlusActive(data as any);
          setUserPlan(isActive ? 'plus' : 'free');
          // Сохраняем тип активной подписки и дату окончания
          if (isActive && data?.subscriptionType) {
            setActiveSubscriptionType(data.subscriptionType as 'monthly' | 'forever');
            // Сохраняем дату окончания для ежемесячной подписки
            if (data.subscriptionType === 'monthly' && data.subscriptionExpiresAt) {
              const expiresAt = data.subscriptionExpiresAt;
              let expiresDate: Date;
              
              if (expiresAt instanceof Date) {
                expiresDate = expiresAt;
              } else if (typeof expiresAt === 'string') {
                expiresDate = new Date(expiresAt);
              } else if (expiresAt && typeof expiresAt === 'object' && 'toDate' in expiresAt) {
                expiresDate = (expiresAt as any).toDate();
              } else if (expiresAt && typeof expiresAt === 'object' && 'seconds' in expiresAt) {
                expiresDate = new Date((expiresAt as any).seconds * 1000);
              } else {
                expiresDate = new Date();
              }
              
              setSubscriptionExpiresAt(expiresDate);
            } else {
              setSubscriptionExpiresAt(null);
            }
          } else {
            setActiveSubscriptionType(null);
            setSubscriptionExpiresAt(null);
          }
        }
      },
      (error) => {
        console.error('Error listening to user plan:', error);
      }
    );

    return () => unsubscribe();
  }, [user?.uid]);

  // Таймер для показа кнопки "Я оплатил"
  // Для тарифа "Навсегда" - 2 минуты, для остальных - 1 минута
  React.useEffect(() => {
    if (selectedPlan) {
      setShowPaymentButton(false);
      const delay = selectedPlan === 'forever' ? 120000 : 60000; // 2 минуты для forever, 1 минута для остальных
      const timer = setTimeout(() => {
        setShowPaymentButton(true);
      }, delay);

      return () => clearTimeout(timer);
    }
  }, [selectedPlan]);

  const handleConfirmPayment = async () => {
    if (!user?.uid) {
      toast.error(language === 'ru' ? 'Пользователь не авторизован' : 'User not authenticated');
      return;
    }

    // Для тарифа "Поддержать проект" не активируем PLUS
    if (selectedPlan === 'support') {
      toast.success(language === 'ru' ? 'Спасибо за поддержку проекта!' : 'Thank you for supporting the project!');
      setSelectedPlan(null);
      setShowPaymentButton(false);
      onClose();
      return;
    }

    setIsActivating(true);
    try {
      const { updateUserPlan } = await import('@/services/profile');
      // Определяем тип подписки на основе выбранного плана
      const subscriptionType = selectedPlan === 'monthly' ? 'monthly' : 'forever';
      await updateUserPlan(user.uid, 'plus', subscriptionType);
      toast.success(
        language === 'ru' 
          ? `Тариф PLUS активирован${subscriptionType === 'monthly' ? ' на 30 дней' : ' навсегда'}!` 
          : `Plus plan activated${subscriptionType === 'monthly' ? ' for 30 days' : ' forever'}!`
      );
      setSelectedPlan(null);
      setShowPaymentButton(false);
      onClose();
      // Перезагружаем страницу для обновления состояния
      window.location.reload();
    } catch (error) {
      console.error('Error activating plan:', error);
      toast.error(language === 'ru' ? 'Ошибка активации тарифа' : 'Error activating plan');
    } finally {
      setIsActivating(false);
    }
  };
  
  if (!isOpen) return null;

  if (typeof document === 'undefined' || !document.body) return null;

  const modalContent = (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black bg-opacity-50"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-gray-900 rounded-lg shadow-xl w-full max-w-4xl mx-4 h-[90vh] overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between p-6 border-b border-gray-200 dark:border-gray-700">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-full bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center">
              <svg
                width="24"
                height="24"
                viewBox="0 0 16 16"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                className={`w-6 h-6 ${getAccentIconClasses(accentColor)}`}
              >
                <path
                  d="M8 1L10.4721 5.76393L15.7082 6.52786L12 9.97214L12.9443 15.2361L8 12.7639L3.05573 15.2361L4 9.97214L0.291796 6.52786L5.52786 5.76393L8 1Z"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  fill="none"
                />
              </svg>
            </div>
            <div>
              <h2 className="text-2xl font-semibold text-gray-900 dark:text-white">{t('upgrade.title')}</h2>
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">{t('upgrade.subtitle')}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors"
          >
            <svg
              className="w-6 h-6"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-6 pt-6 pb-0 custom-scrollbar flex flex-col items-center">
          {/* Pricing Plans */}
          <div className="mt-8 mb-6 flex justify-center w-full">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 max-w-fit">
              {/* Support Project Plan */}
              <div className="border-2 border-gray-200 dark:border-gray-700 rounded-lg p-6 hover:border-green-500 dark:hover:border-green-500 transition-colors cursor-pointer w-[280px]">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-semibold text-gray-900 dark:text-white">{t('upgrade.support')}</h3>
                </div>
                <div className="mb-4">
                  <span className="text-2xl font-bold text-gray-900 dark:text-white">{t('upgrade.anyAmount')}</span>
                </div>
                <ul className="space-y-2 mb-4">
                  <li className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400">
                    <svg className="w-5 h-5 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                    </svg>
                    {language === 'ru' ? 'Поддержка развития проекта' : 'Support project development'}
                  </li>
                  <li className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400">
                    <svg className="w-5 h-5 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                    </svg>
                    {language === 'ru' ? 'Благодарность от команды' : 'Team appreciation'}
                  </li>
                  <li className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400">
                    <svg className="w-5 h-5 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                    </svg>
                    {language === 'ru' ? 'Участие в развитии LifeKPI' : 'Contribute to LifeKPI growth'}
                  </li>
                </ul>
                <button
                  type="button"
                  className="w-full px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg transition-colors text-sm font-medium"
                  onClick={() => handlePlanSelect('support')}
                >
                  {language === 'ru' ? 'Поддержать' : 'Support'}
                </button>
              </div>

              {/* Monthly Plan */}
              <div className={`border-2 rounded-lg p-6 transition-colors cursor-pointer w-[280px] relative ${
                userPlan === 'plus' && activeSubscriptionType === 'monthly'
                  ? 'border-blue-500 dark:border-blue-500 bg-blue-50 dark:bg-blue-900/20' 
                  : 'border-gray-200 dark:border-gray-700 hover:border-blue-500 dark:hover:border-blue-500'
              }`}>
                {userPlan === 'plus' && activeSubscriptionType === 'monthly' && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                    <span className="px-3 py-1 bg-blue-600 text-white text-xs font-semibold rounded-full whitespace-nowrap">
                      {language === 'ru' ? 'Активен' : 'Active'}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-semibold text-gray-900 dark:text-white">{t('upgrade.monthly')}</h3>
                </div>
                <div className="mb-4">
                  <span className="text-3xl font-bold text-gray-900 dark:text-white">{monthlyPrice}</span>
                  <span className="text-gray-500 dark:text-gray-400 text-sm">{t('upgrade.perMonth')}</span>
                  {userPlan === 'plus' && activeSubscriptionType === 'monthly' && subscriptionExpiresAt && (
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                      {t('upgrade.expiresOn')}: {subscriptionExpiresAt.toLocaleDateString(language === 'ru' ? 'ru-RU' : 'en-US')}
                    </p>
                  )}
                </div>
                <ul className="space-y-2 mb-4">
                  <li className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400">
                    <svg className="w-5 h-5 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                    </svg>
                    {t('upgrade.features.unlimitedAI.title')}
                  </li>
                  <li className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400">
                    <svg className="w-5 h-5 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                    </svg>
                    {t('upgrade.features.prioritySupport.title')}
                  </li>
                  <li className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400">
                    <svg className="w-5 h-5 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                    </svg>
                    {t('upgrade.features.integrations.title')}
                  </li>
                </ul>
                {userPlan === 'plus' && activeSubscriptionType === 'monthly' ? (
                  <div className="space-y-2">
                    <button
                      type="button"
                      className="w-full px-4 py-2 bg-gray-300 dark:bg-gray-600 text-gray-600 dark:text-gray-300 cursor-not-allowed rounded-lg text-sm font-medium"
                      disabled
                    >
                      {t('upgrade.active')}
                    </button>
                    <button
                      type="button"
                      className="w-full px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg transition-colors text-sm font-medium"
                      onClick={async () => {
                        if (!user?.uid) return;
                        try {
                          const { updateUserPlan } = await import('@/services/profile');
                          await updateUserPlan(user.uid, 'free');
                          toast.success(language === 'ru' ? 'Подписка отменена' : 'Subscription cancelled');
                          onClose();
                          window.location.reload();
                        } catch (error) {
                          console.error('Error cancelling subscription:', error);
                          toast.error(language === 'ru' ? 'Ошибка отмены подписки' : 'Error cancelling subscription');
                        }
                      }}
                    >
                      {t('upgrade.cancelSubscription')}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    className={`w-full px-4 py-2 ${getAccentButtonClasses(accentColor)} text-white rounded-lg transition-colors text-sm font-medium`}
                    onClick={() => handlePlanSelect('monthly')}
                  >
                    {t('upgrade.subscribe')}
                  </button>
                )}
              </div>

              {/* Forever Plan */}
              <div className={`border-2 rounded-lg p-6 transition-colors cursor-pointer relative w-[280px] ${
                userPlan === 'plus' && activeSubscriptionType === 'forever'
                  ? 'border-blue-500 dark:border-blue-500 bg-blue-50 dark:bg-blue-900/20' 
                  : 'border-gray-200 dark:border-gray-700 hover:border-blue-500 dark:hover:border-blue-500'
              }`}>
                <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                  {userPlan === 'plus' && activeSubscriptionType === 'forever' ? (
                    <span className="px-3 py-1 bg-blue-600 text-white text-xs font-semibold rounded-full whitespace-nowrap">
                      {language === 'ru' ? 'Активен' : 'Active'}
                    </span>
                  ) : (
                    <span className="px-3 py-1 bg-gradient-to-r from-blue-600 to-purple-600 text-white text-xs font-semibold rounded-full whitespace-nowrap">
                      {t('upgrade.bestValue')}
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between mb-4 mt-2">
                  <h3 className="text-lg font-semibold text-gray-900 dark:text-white">{t('upgrade.forever')}</h3>
                </div>
                <div className="mb-4">
                  <div className="flex items-baseline gap-2">
                    <span className="text-3xl font-bold text-gray-900 dark:text-white">{foreverPrice}</span>
                    <span className="text-gray-500 dark:text-gray-400 text-sm">{t('upgrade.oneTime')}</span>
                  </div>
                  {userPlan === 'plus' && activeSubscriptionType === 'forever' ? (
                    <p className="text-sm text-blue-600 dark:text-blue-400 mt-1">
                      {language === 'ru' ? 'Активна навсегда' : 'Active forever'}
                    </p>
                  ) : (
                    <p className="text-sm text-green-600 dark:text-green-400 mt-1">{t('upgrade.payOnce')}</p>
                  )}
                </div>
                <ul className="space-y-2 mb-4">
                  <li className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400">
                    <svg className="w-5 h-5 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                    </svg>
                    {t('upgrade.features.unlimitedAI.title')}
                  </li>
                  <li className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400">
                    <svg className="w-5 h-5 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                    </svg>
                    {t('upgrade.features.prioritySupport.title')}
                  </li>
                  <li className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400">
                    <svg className="w-5 h-5 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                    </svg>
                    {t('upgrade.features.integrations.title')}
                  </li>
                  <li className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400">
                    <svg className="w-5 h-5 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                    </svg>
                    {t('upgrade.features.lifetimeUpdates')}
                  </li>
                </ul>
                {userPlan === 'plus' && activeSubscriptionType === 'forever' ? (
                  <button
                    type="button"
                    className="w-full px-4 py-2 bg-gray-300 dark:bg-gray-600 text-gray-600 dark:text-gray-300 cursor-not-allowed rounded-lg text-sm font-medium"
                    disabled
                  >
                    {t('upgrade.active')}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="w-full px-4 py-2 bg-gradient-to-r from-blue-600 to-purple-600 text-white rounded-lg hover:from-blue-700 hover:to-purple-700 transition-colors text-sm font-medium"
                    onClick={() => handlePlanSelect('forever')}
                  >
                    {t('upgrade.getLifetime')}
                  </button>
                )}
              </div>

            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {createPortal(modalContent, document.body)}
      {selectedPlan && createPortal(
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center bg-black bg-opacity-50"
          onClick={handleCancelPayment}
        >
          <div
            className="bg-white dark:bg-gray-800 rounded-lg shadow-xl w-full max-w-md mx-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-6">
              <h3 className="text-xl font-semibold text-gray-900 dark:text-white mb-2">
                {language === 'ru' ? 'Оплата через Boosty' : 'Payment via Boosty'}
              </h3>
              
              <div className="mb-6">
                <p className="text-sm text-gray-600 dark:text-gray-400 mb-2">
                  {language === 'ru' ? 'Выбранный тариф:' : 'Selected plan:'}
                </p>
                <p className="text-lg font-medium text-gray-900 dark:text-white">
                  {selectedPlan === 'monthly' 
                    ? `${t('upgrade.monthly')} - ${monthlyPrice}${t('upgrade.perMonth')}`
                    : selectedPlan === 'forever'
                    ? `${t('upgrade.forever')} - ${foreverPrice}`
                    : `${t('upgrade.support')} - ${t('upgrade.anyAmount')}`
                  }
                </p>
              </div>

              {/* QR код для оплаты */}
              <div className="mb-6">
                <p className="text-sm font-medium text-gray-900 dark:text-white mb-3 text-center">
                  {language === 'ru' ? 'QR для оплаты в Boosty' : 'QR Code for Boosty Payment'}
                </p>
                <div className="flex justify-center mb-3">
                  <div className="p-4 bg-white rounded-lg border-2 border-gray-200 dark:border-gray-700">
                    <img
                      src={selectedPlan === 'monthly' 
                        ? '/Subscription 1 Month QR.png' 
                        : selectedPlan === 'forever'
                        ? '/Subscription Forever QR.png'
                        : '/Donate.png'}
                      alt={language === 'ru' ? 'QR код для оплаты' : 'Payment QR code'}
                      className="w-[200px] h-[200px]"
                    />
                  </div>
                </div>
                <p className="text-xs text-gray-500 dark:text-gray-400 text-center">
                  {language === 'ru' 
                    ? 'Отсканируйте QR‑код камерой телефона, чтобы быстро перейти в Boosty и оформить подписку Plus.'
                    : 'Scan the QR code with your phone camera to quickly go to Boosty and subscribe to Plus.'
                  }
                </p>
              </div>

              <div className="space-y-3">
                <button
                  type="button"
                  onClick={handleBoostyPayment}
                  className={`w-full px-4 py-3 rounded-lg transition-colors text-sm font-medium hover:opacity-90 ${
                    selectedPlan === 'support'
                      ? 'bg-green-600 hover:bg-green-700 text-white'
                      : `${getAccentButtonClasses(accentColor)} text-white`
                  }`}
                >
                  {selectedPlan === 'support'
                    ? (language === 'ru' ? 'Поддержать через сайт Boosty' : 'Support via Boosty')
                    : (language === 'ru' ? 'Оплатить через сайт Boosty' : 'Pay via Boosty')
                  }
                </button>

                {showPaymentButton && (
                  <button
                    type="button"
                    onClick={handleConfirmPayment}
                    disabled={isActivating}
                    className="w-full px-4 py-3 bg-green-600 hover:bg-green-700 text-white rounded-lg transition-colors text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isActivating 
                      ? (language === 'ru' ? 'Активация...' : 'Activating...')
                      : (language === 'ru' ? 'Я оплатил' : 'I paid')
                    }
                  </button>
                )}
                
                <button
                  type="button"
                  onClick={handleCancelPayment}
                  className="w-full px-4 py-3 bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-lg hover:bg-gray-300 dark:hover:bg-gray-600 transition-colors text-sm font-medium"
                >
                  {t('common.cancel')}
                </button>
              </div>

              <p className="text-xs text-gray-500 dark:text-gray-400 mt-4 text-center">
                {language === 'ru' ? 'Безопасная оплата через Boosty' : 'Secure payment via Boosty'}
              </p>
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
};

