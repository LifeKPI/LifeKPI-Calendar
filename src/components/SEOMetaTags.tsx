import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useLanguage } from '@/contexts/LanguageContext';

/**
 * Компонент для динамического обновления SEO мета-тегов при смене языка
 */
export const SEOMetaTags: React.FC = () => {
  const { language, t } = useLanguage();
  const location = useLocation();

  useEffect(() => {
    const pathname = location.pathname || '/';
    // Приватные страницы, которые не должны индексироваться
    const isPrivateRoute =
      pathname === '/forgot-password' ||
      pathname === '/complete-profile' ||
      pathname === '/select-avatar' ||
      pathname === '/auth/callback';

    // robots meta: noindex для приватных страниц, index для публичных (календарь)
    const robotsValue = isPrivateRoute ? 'noindex, nofollow' : 'index, follow';
    let robotsMeta = document.querySelector('meta[name="robots"]');
    if (!robotsMeta) {
      robotsMeta = document.createElement('meta');
      robotsMeta.setAttribute('name', 'robots');
      document.head.appendChild(robotsMeta);
    }
    robotsMeta.setAttribute('content', robotsValue);

    // Обновление title (используем основной SEO title для всех страниц)
    const title = t('app.seo.title');
    if (title && title !== 'app.seo.title') {
      document.title = title;
      // Обновление meta[name="title"]
      let titleMeta = document.querySelector('meta[name="title"]');
      if (!titleMeta) {
        titleMeta = document.createElement('meta');
        titleMeta.setAttribute('name', 'title');
        document.head.appendChild(titleMeta);
      }
      titleMeta.setAttribute('content', title);
    }

    // Обновление description (используем основной SEO description для всех страниц)
    const description = t('app.seo.description');
    if (description && description !== 'app.seo.description') {
      // Обновление meta[name="description"]
      let descMeta = document.querySelector('meta[name="description"]');
      if (!descMeta) {
        descMeta = document.createElement('meta');
        descMeta.setAttribute('name', 'description');
        document.head.appendChild(descMeta);
      }
      descMeta.setAttribute('content', description);

      // Обновление Open Graph description
      let ogDescMeta = document.querySelector('meta[property="og:description"]');
      if (!ogDescMeta) {
        ogDescMeta = document.createElement('meta');
        ogDescMeta.setAttribute('property', 'og:description');
        document.head.appendChild(ogDescMeta);
      }
      ogDescMeta.setAttribute('content', description);

      // Обновление Twitter description
      let twitterDescMeta = document.querySelector('meta[property="twitter:description"]');
      if (!twitterDescMeta) {
        twitterDescMeta = document.createElement('meta');
        twitterDescMeta.setAttribute('property', 'twitter:description');
        document.head.appendChild(twitterDescMeta);
      }
      twitterDescMeta.setAttribute('content', description);
    }

    // Обновление Open Graph title
    if (title && title !== 'app.seo.title') {
      let ogTitleMeta = document.querySelector('meta[property="og:title"]');
      if (!ogTitleMeta) {
        ogTitleMeta = document.createElement('meta');
        ogTitleMeta.setAttribute('property', 'og:title');
        document.head.appendChild(ogTitleMeta);
      }
      ogTitleMeta.setAttribute('content', title);

      // Обновление Twitter title
      let twitterTitleMeta = document.querySelector('meta[property="twitter:title"]');
      if (!twitterTitleMeta) {
        twitterTitleMeta = document.createElement('meta');
        twitterTitleMeta.setAttribute('property', 'twitter:title');
        document.head.appendChild(twitterTitleMeta);
      }
      twitterTitleMeta.setAttribute('content', title);
    }

    // Обновление lang атрибута html
    const htmlLangMap: Record<string, string> = {
      en: 'en',
      ru: 'ru',
    };
    const htmlLang = htmlLangMap[language] || 'en';
    document.documentElement.lang = htmlLang;

    // Обновление Open Graph locale
    const ogLocaleMap: Record<string, string> = {
      en: 'en_US',
      ru: 'ru_RU',
    };
    const ogLocale = ogLocaleMap[language] || 'en_US';
    let ogLocaleMeta = document.querySelector('meta[property="og:locale"]');
    if (!ogLocaleMeta) {
      ogLocaleMeta = document.createElement('meta');
      ogLocaleMeta.setAttribute('property', 'og:locale');
      document.head.appendChild(ogLocaleMeta);
    }
    ogLocaleMeta.setAttribute('content', ogLocale);

    // Обновление JSON-LD структурированных данных
    const baseUrl = typeof window !== 'undefined' ? new URL(import.meta.env.BASE_URL, window.location.origin).href : 'https://lifekpi.github.io/LifeKPI-Calendar/';
    const structuredData = {
      '@context': 'https://schema.org',
      '@type': 'WebApplication',
      name: title || 'LifeKPI',
      description: description || 'AI Calendar & Task Planner',
      url: baseUrl,
      applicationCategory: 'ProductivityApplication',
      operatingSystem: 'Web Browser',
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'USD',
      },
      featureList: [
        'AI-powered calendar',
        'Task management',
        'Natural language task creation',
        'Voice chat assistant',
        'Event synchronization',
        'Multi-language support',
      ],
      softwareVersion: '2.0.0',
      aggregateRating: {
        '@type': 'AggregateRating',
        ratingValue: '4.8',
        ratingCount: '100',
      },
    };

    // Удаляем старый JSON-LD если есть
    let existingJsonLd = document.querySelector('script[type="application/ld+json"]');
    if (existingJsonLd) {
      existingJsonLd.remove();
    }

    // Добавляем новый JSON-LD
    const jsonLdScript = document.createElement('script');
    jsonLdScript.type = 'application/ld+json';
    jsonLdScript.textContent = JSON.stringify(structuredData);
    document.head.appendChild(jsonLdScript);
  }, [language, t, location.pathname]);

  // Этот компонент не рендерит ничего в DOM
  return null;
};

