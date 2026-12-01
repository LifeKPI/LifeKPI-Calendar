export const LEGAL = {
  // Fill these with your real details for payment provider moderation:
  // - For ИП (Individual Entrepreneur): INN + OGRNIP
  seller: {
    displayName: 'LifeKPI',
    entityType: 'ИП', // Индивидуальный предприниматель
    inn: 'УКАЖИТЕ_ИНН',
    ogrnOrOgrnip: 'УКАЖИТЕ_ОГРНИП', // Для ИП нужен ОГРНИП
    address: 'УКАЖИТЕ_ЮР_АДРЕС_ИЛИ_АДРЕС_РЕГИСТРАЦИИ',
  },
  contacts: {
    email: 'support@example.com',
    phone: '+7 (___) ___-__-__',
    telegram: '@your_support',
  },
  product: {
    name: 'LIFEKPI Plus',
    descriptionRu:
      'LifeKPI — умный AI-календарь и планировщик задач. Управляй расписанием через чат, создавай задачи естественным языком, синхронизируй события. Бесплатный органайзер с искусственным интеллектом.',
    descriptionEn:
      'LifeKPI — smart AI calendar and task planner. Manage your schedule through chat, create tasks in natural language, sync events. Free organizer with artificial intelligence.',
    deliveryRu:
      'Цифровая услуга. Доступ предоставляется в личном кабинете автоматически после успешной оплаты. Срок активации — обычно сразу, но может занять до 10 минут.',
    deliveryEn:
      'Digital service. Access is granted in your account automatically after successful payment. Activation is usually instant, but may take up to 10 minutes.',
  },
} as const;


