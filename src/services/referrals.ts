import { doc, getDoc, setDoc, increment, serverTimestamp, type Timestamp as FirestoreTimestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase';

const REFERRAL_STORAGE_KEY = 'referral_code';
const REFERRAL_PROCESSED_KEY = 'referral_processed';
const TRAFFIC_SOURCE_STORAGE_KEY = 'traffic_source';

export interface ReferralStats {
  code: string;
  clicks: number;
  registrations: number;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface TrafficSource {
  source: string; // "producthunt", "productradar", "direct"
  medium: string; // "referral", "cpc", "organic"
  campaign?: string; // utm_campaign
  term?: string; // utm_term
  content?: string; // utm_content
  url?: string; // Полный URL входа
  timestamp?: Date;
}

interface ReferralStatsDoc {
  code: string;
  clicks: number;
  registrations: number;
  createdAt?: FirestoreTimestamp;
  updatedAt?: FirestoreTimestamp;
}

function tsToDate(ts?: FirestoreTimestamp): Date | undefined {
  try {
    return ts ? (ts as any).toDate?.() : undefined;
  } catch {
    return undefined;
  }
}

function fromDoc(docData: ReferralStatsDoc): ReferralStats {
  return {
    code: docData.code,
    clicks: docData.clicks,
    registrations: docData.registrations,
    createdAt: tsToDate(docData.createdAt),
    updatedAt: tsToDate(docData.updatedAt),
  };
}

/**
 * Сохраняет реферальный код и UTM-параметры из URL в localStorage
 * Вызывается при загрузке приложения
 */
export function captureReferralFromURL(): void {
  if (typeof window === 'undefined') return;

  try {
    const urlParams = new URLSearchParams(window.location.search);
    
    // Обработка реферального кода ?ref=
    const refCode = urlParams.get('ref');
    if (refCode && refCode.trim()) {
      const cleanedCode = refCode.trim();
      // Сохраняем код в localStorage
      localStorage.setItem(REFERRAL_STORAGE_KEY, cleanedCode);
      // Увеличиваем счетчик кликов
      incrementReferralClicks(cleanedCode).catch((error) => {
        console.warn('[referrals] Failed to increment clicks:', error);
      });
    }

    // Обработка UTM-параметров для отслеживания источников трафика
    const utmSource = urlParams.get('utm_source');
    const utmMedium = urlParams.get('utm_medium');
    const utmCampaign = urlParams.get('utm_campaign');
    const utmTerm = urlParams.get('utm_term');
    const utmContent = urlParams.get('utm_content');

    // Определяем source (приоритет: ref > utm_source > 'direct')
    const source = refCode?.trim() || utmSource?.trim() || 'direct';
    // Определяем medium (приоритет: utm_medium > 'organic' для прямого трафика, 'referral' для ref)
    const medium = utmMedium?.trim() || (refCode ? 'referral' : 'organic');

    // Сохраняем данные о трафике только если есть хотя бы один параметр
    if (refCode || utmSource || utmMedium || utmCampaign || utmTerm || utmContent) {
      const trafficData: TrafficSource = {
        source,
        medium,
        campaign: utmCampaign?.trim() || undefined,
        term: utmTerm?.trim() || undefined,
        content: utmContent?.trim() || undefined,
        url: window.location.href,
        timestamp: new Date(),
      };

      localStorage.setItem(TRAFFIC_SOURCE_STORAGE_KEY, JSON.stringify(trafficData));
    }

    // Убираем параметры из URL чтобы не было видно в адресной строке
    const paramsToRemove = ['ref', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'];
    paramsToRemove.forEach(param => urlParams.delete(param));
    
    const newUrl = `${window.location.pathname}${urlParams.toString() ? `?${urlParams.toString()}` : ''}`;
    window.history.replaceState({}, '', newUrl);
  } catch (error) {
    console.warn('[referrals] Failed to capture referral from URL:', error);
  }
}

/**
 * Получает сохраненный реферальный код из localStorage
 */
export function getStoredReferralCode(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return localStorage.getItem(REFERRAL_STORAGE_KEY);
  } catch {
    return null;
  }
}

/**
 * Получает сохраненные данные об источнике трафика из localStorage
 */
export function getStoredTrafficSource(): TrafficSource | null {
  if (typeof window === 'undefined') return null;
  try {
    const stored = localStorage.getItem(TRAFFIC_SOURCE_STORAGE_KEY);
    if (!stored) return null;
    const data = JSON.parse(stored) as TrafficSource;
    // Преобразуем timestamp строку обратно в Date
    if (data.timestamp && typeof data.timestamp === 'string') {
      data.timestamp = new Date(data.timestamp);
    }
    return data;
  } catch {
    return null;
  }
}

/**
 * Проверяет, был ли реферальный код уже обработан (привязан к пользователю)
 */
function isReferralProcessed(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(REFERRAL_PROCESSED_KEY) === 'true';
  } catch {
    return false;
  }
}

/**
 * Помечает реферальный код как обработанный
 */
function markReferralProcessed(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(REFERRAL_PROCESSED_KEY, 'true');
  } catch {
    // Ignore
  }
}

/**
 * Увеличивает счетчик кликов по реферальной ссылке
 */
async function incrementReferralClicks(code: string): Promise<void> {
  try {
    const ref = doc(db, 'referrals', code);
    const snap = await getDoc(ref);
    
    if (snap.exists()) {
      // Документ существует - обновляем только clicks
      await setDoc(
        ref,
        {
          clicks: increment(1),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    } else {
      // Документ не существует - создаем новый
      await setDoc(
        ref,
        {
          code,
          clicks: 1,
          registrations: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }
      );
    }
  } catch (error) {
    console.error('[referrals] Failed to increment clicks:', error);
    throw error;
  }
}

/**
 * Сохраняет реферальный код в профиль пользователя при регистрации
 * Увеличивает счетчик регистраций по этой ссылке
 */
export async function attachReferralToUser(uid: string, referralCode: string | null): Promise<void> {
  if (!referralCode || isReferralProcessed()) {
    return;
  }

  try {
    // Проверяем, есть ли у пользователя уже реферальный код
    const userRef = doc(db, 'users', uid);
    const userSnap = await getDoc(userRef);
    
    if (userSnap.exists()) {
      const userData = userSnap.data();
      // Если у пользователя уже есть referralCode или referredBy, не применяем новый
      if (userData.referralCode || userData.referredBy) {
        markReferralProcessed();
        return;
      }
    }

    // Обновляем профиль пользователя
    await setDoc(
      userRef,
      {
        referralCode,
        referredBy: referralCode,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );

    // Увеличиваем счетчик регистраций
    const referralRef = doc(db, 'referrals', referralCode);
    const referralSnap = await getDoc(referralRef);
    
    if (referralSnap.exists()) {
      // Документ существует - обновляем только registrations
      await setDoc(
        referralRef,
        {
          registrations: increment(1),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    } else {
      // Документ не существует - создаем новый с начальными значениями
      await setDoc(
        referralRef,
        {
          code: referralCode,
          clicks: 0,
          registrations: 1,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }
      );
    }

    // Помечаем как обработанный
    markReferralProcessed();
    
    // Очищаем сохраненный код после успешного сохранения
    if (typeof window !== 'undefined') {
      localStorage.removeItem(REFERRAL_STORAGE_KEY);
    }
  } catch (error) {
    console.error('[referrals] Failed to attach referral to user:', error);
    throw error;
  }
}

/**
 * Получает статистику по конкретной реферальной ссылке
 */
export async function getReferralStats(code: string): Promise<ReferralStats | null> {
  try {
    const ref = doc(db, 'referrals', code);
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    const data = snap.data() as ReferralStatsDoc;
    return fromDoc(data);
  } catch (error) {
    console.error('[referrals] Failed to get referral stats:', error);
    throw error;
  }
}

/**
 * Получает все реферальные ссылки пользователя
 * (находит все реферальные коды, созданные этим пользователем)
 */
export async function getUserReferralCodes(_uid: string): Promise<string[]> {
  try {
    // Ищем в коллекции referrals все документы, где создатель - этот пользователь
    // Для этого нужно хранить creatorId в документе referrals
    // Пока что возвращаем пустой массив, так как мы еще не реализовали создание реферальных ссылок пользователями
    
    // В будущем можно добавить логику:
    // const q = query(collection(db, 'referrals'), where('creatorId', '==', uid));
    // const snap = await getDocs(q);
    // return snap.docs.map(doc => doc.id);
    
    return [];
  } catch (error) {
    console.error('[referrals] Failed to get user referral codes:', error);
    throw error;
  }
}

/**
 * Получает статистику по всем реферальным ссылкам пользователя
 */
export async function getUserReferralStats(uid: string): Promise<ReferralStats[]> {
  try {
    const codes = await getUserReferralCodes(uid);
    const statsPromises = codes.map(code => getReferralStats(code));
    const stats = await Promise.all(statsPromises);
    return stats.filter((s): s is ReferralStats => s !== null);
  } catch (error) {
    console.error('[referrals] Failed to get user referral stats:', error);
    throw error;
  }
}

/**
 * Получает реферальный код пользователя (если он был приглашен по реферальной ссылке)
 */
export async function getUserReferralCode(uid: string): Promise<string | null> {
  try {
    const userRef = doc(db, 'users', uid);
    const snap = await getDoc(userRef);
    if (!snap.exists()) return null;
    const data = snap.data();
    return data.referralCode || data.referredBy || null;
  } catch (error) {
    console.error('[referrals] Failed to get user referral code:', error);
    return null;
  }
}

/**
 * Сохраняет данные об источнике трафика в профиль пользователя
 */
export async function attachTrafficSourceToUser(uid: string, trafficSource: TrafficSource | null): Promise<void> {
  if (!trafficSource) return;

  try {
    // Проверяем, есть ли у пользователя уже данные о трафике
    const userRef = doc(db, 'users', uid);
    const userSnap = await getDoc(userRef);
    
    if (userSnap.exists()) {
      const userData = userSnap.data();
      // Если у пользователя уже есть trafficSource, не перезаписываем (первый источник приоритетен)
      if (userData.trafficSource) {
        return;
      }
    }

    await setDoc(
      userRef,
      {
        trafficSource: {
          source: trafficSource.source,
          medium: trafficSource.medium,
          campaign: trafficSource.campaign || null,
          term: trafficSource.term || null,
          content: trafficSource.content || null,
          url: trafficSource.url || null,
          timestamp: serverTimestamp(),
        },
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );

    // Очищаем сохраненные данные после успешного сохранения
    if (typeof window !== 'undefined') {
      localStorage.removeItem(TRAFFIC_SOURCE_STORAGE_KEY);
    }
  } catch (error) {
    console.error('[referrals] Failed to attach traffic source to user:', error);
    throw error;
  }
}

/**
 * Сохраняет данные об источнике трафика в отдельную коллекцию для аналитики
 */
export async function saveTrafficSourceAnalytics(uid: string | null, trafficSource: TrafficSource): Promise<void> {
  try {
    const docId = uid ? `${uid}_${Date.now()}` : `anonymous_${Date.now()}`;
    const analyticsRef = doc(db, 'traffic_sources', docId);
    
    await setDoc(analyticsRef, {
      uid: uid || null,
      source: trafficSource.source,
      medium: trafficSource.medium,
      campaign: trafficSource.campaign || null,
      term: trafficSource.term || null,
      content: trafficSource.content || null,
      url: trafficSource.url || null,
      timestamp: serverTimestamp(),
    });
  } catch (error) {
    console.error('[referrals] Failed to save traffic source analytics:', error);
    // Не пробрасываем ошибку, чтобы не блокировать процесс регистрации
  }
}

