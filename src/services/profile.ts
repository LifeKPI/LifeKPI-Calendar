import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { updateProfile } from 'firebase/auth';
import { auth, db, storage } from '@/lib/firebase';
import { optimizeImage } from '@/utils/imageOptimizer';

export type UserProfileDoc = {
  uid: string;
  email: string | null;
  displayName: string | null;
  username?: string | null;
  photoURL: string | null;
  avatarBase64?: string | null; // Fallback для base64 если Storage недоступен
  plan?: 'free' | 'plus'; // План подписки пользователя
  subscriptionType?: 'monthly' | 'forever'; // Тип подписки: ежемесячная или навсегда
  subscriptionExpiresAt?: unknown; // Дата окончания подписки (для monthly), null для forever
  referralCode?: string | null; // Реферальный код, по которому пользователь зарегистрировался
  referredBy?: string | null; // Алиас для referralCode для обратной совместимости
  trafficSource?: {
    source: string;
    medium: string;
    campaign?: string | null;
    term?: string | null;
    content?: string | null;
    url?: string | null;
    timestamp?: unknown;
  } | null;
  updatedAt?: unknown;
};

export async function getUserProfile(uid: string): Promise<UserProfileDoc | null> {
  const snap = await getDoc(doc(db, 'users', uid));
  if (!snap.exists()) return null;
  return snap.data() as UserProfileDoc;
}

export async function upsertUserProfileDoc(params: {
  uid: string;
  email: string | null;
  displayName: string | null;
  username?: string | null;
  photoURL: string | null;
  avatarBase64?: string | null;
  plan?: 'free' | 'plus';
}): Promise<void> {
  // Проверяем, существует ли уже профиль пользователя
  const userRef = doc(db, 'users', params.uid);
  const userSnap = await getDoc(userRef);
  const profileExists = userSnap.exists();
  
  // Создаем объект обновления
  const updateData: any = {
    uid: params.uid,
    email: params.email ?? null,
    displayName: params.displayName ?? null,
    username: params.username ?? null,
    photoURL: params.photoURL ?? null,
    avatarBase64: params.avatarBase64 ?? null,
    updatedAt: serverTimestamp(),
  };

  // Логика для plan:
  // 1. Если plan явно передан - используем его
  // 2. Если план не передан и профиль новый - устанавливаем 'free' по умолчанию
  // 3. Если план не передан и профиль существует - не трогаем существующий план
  if (params.plan !== undefined) {
    updateData.plan = params.plan;
  } else if (!profileExists) {
    // При создании нового профиля устанавливаем 'free' по умолчанию
    updateData.plan = 'free';
  }
  // Если profileExists и plan не передан - не обновляем план (сохраняем существующий)

  await setDoc(
    userRef,
    updateData,
    { merge: true },
  );
}

/**
 * Обновляет план подписки пользователя
 * @param uid - ID пользователя
 * @param plan - План подписки ('free' | 'plus')
 * @param subscriptionType - Тип подписки ('monthly' | 'forever')
 */
export async function updateUserPlan(
  uid: string, 
  plan: 'free' | 'plus',
  subscriptionType?: 'monthly' | 'forever'
): Promise<void> {
  const updateData: any = {
    plan,
    updatedAt: serverTimestamp(),
  };

  if (plan === 'plus' && subscriptionType) {
    updateData.subscriptionType = subscriptionType;
    
    if (subscriptionType === 'monthly') {
      // Устанавливаем дату окончания через 30 дней
      const expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + 30);
      updateData.subscriptionExpiresAt = expiresAt;
    } else if (subscriptionType === 'forever') {
      // Для forever подписки дата окончания не устанавливается (null)
      updateData.subscriptionExpiresAt = null;
    }
  } else if (plan === 'free') {
    // При сбросе на free очищаем данные подписки
    updateData.subscriptionType = null;
    updateData.subscriptionExpiresAt = null;
  }

  await setDoc(
    doc(db, 'users', uid),
    updateData,
    { merge: true },
  );
}

/**
 * Проверяет, активна ли подписка PLUS у пользователя
 * Учитывает срок действия для ежемесячных подписок
 */
export function isPlusActive(profile: UserProfileDoc | null): boolean {
  if (!profile || profile.plan !== 'plus') {
    return false;
  }

  // Если подписка навсегда - всегда активна
  if (profile.subscriptionType === 'forever') {
    return true;
  }

  // Если подписка ежемесячная - проверяем срок действия
  if (profile.subscriptionType === 'monthly' && profile.subscriptionExpiresAt) {
    const expiresAt = profile.subscriptionExpiresAt;
    let expiresDate: Date;
    
    // Обрабатываем разные форматы даты (Timestamp, Date, string)
    if (expiresAt instanceof Date) {
      expiresDate = expiresAt;
    } else if (typeof expiresAt === 'string') {
      expiresDate = new Date(expiresAt);
    } else if (expiresAt && typeof expiresAt === 'object' && 'toDate' in expiresAt) {
      // Firestore Timestamp
      expiresDate = (expiresAt as any).toDate();
    } else if (expiresAt && typeof expiresAt === 'object' && 'seconds' in expiresAt) {
      // Firestore Timestamp в формате {seconds, nanoseconds}
      expiresDate = new Date((expiresAt as any).seconds * 1000);
    } else {
      // Если не можем определить формат, считаем что подписка активна
      console.warn('Unknown subscriptionExpiresAt format:', expiresAt);
      return true;
    }

    return expiresDate > new Date();
  }

  // Если тип подписки не указан, но plan === 'plus', считаем что это forever (для обратной совместимости)
  return true;
}

/**
 * Таймаут для операций загрузки (2 секунды)
 */
function withTimeout<T>(promise: Promise<T>, timeoutMs: number = 2000): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new Error('Operation timeout')), timeoutMs)
    ),
  ]);
}

export async function uploadAvatarAndSetProfile(file: File): Promise<string> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Not authenticated. Please sign in again.');
  }

  // Validate file
  if (!file || file.size === 0) {
    throw new Error('Invalid file');
  }

  // Validate file type
  if (!file.type.startsWith('image/')) {
    throw new Error('File must be an image');
  }

  const startTime = Date.now();
  const TOTAL_TIMEOUT = 2000; // Максимум 2 секунды на всю операцию
  
  // Оптимизируем изображение перед загрузкой (быстрое сжатие)
  let optimizedFile: File;
  try {
    optimizedFile = await withTimeout(
      optimizeImage(file, 512, 512, 0.85, 200),
      800 // 0.8 секунды на оптимизацию
    );
    console.log(`Image optimized: ${file.size} -> ${optimizedFile.size} bytes in ${Date.now() - startTime}ms`);
  } catch (error) {
    console.warn('Image optimization failed, using original:', error);
    optimizedFile = file; // Используем оригинал если оптимизация не удалась
  }

  const remainingTime = TOTAL_TIMEOUT - (Date.now() - startTime);
  if (remainingTime < 500) {
    // Если оптимизация заняла слишком много времени, сразу используем base64
    console.warn('Optimization took too long, using base64 directly');
    const base64String = await withTimeout(
      new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = () => reject(new Error('Failed to convert to base64'));
        reader.readAsDataURL(optimizedFile);
      }),
      remainingTime
    );
    await updateProfile(user, { photoURL: base64String });
    await upsertUserProfileDoc({
      uid: user.uid,
      email: user.email ?? null,
      displayName: user.displayName ?? null,
      photoURL: base64String,
      avatarBase64: base64String,
    });
    return base64String;
  }

  // Try to upload to Storage first (with timeout)
  try {
    const uploadPromise = (async () => {
      // Get fresh token to ensure authentication
      const token = await user.getIdToken(true);
      if (!token) {
        throw new Error('Failed to get authentication token');
      }

      // Verify user is still authenticated
      if (!auth.currentUser) {
        throw new Error('User session expired. Please sign in again.');
      }

      const safeName = (file.name || 'avatar').replace(/[^\w.\-]+/g, '_');
      const objectRef = ref(storage, `avatars/${user.uid}/${Date.now()}-${safeName}`);
      
      // Upload optimized file with explicit metadata
      const metadata = {
        contentType: 'image/jpeg', // Всегда JPEG после оптимизации
        customMetadata: {
          uploadedBy: user.uid,
          uploadedAt: new Date().toISOString(),
        },
      };
      
      await uploadBytes(objectRef, optimizedFile, metadata);
      const url = await getDownloadURL(objectRef);

      await updateProfile(user, { photoURL: url });
      await upsertUserProfileDoc({
        uid: user.uid,
        email: user.email ?? null,
        displayName: user.displayName ?? null,
        photoURL: url,
        avatarBase64: null, // Очищаем base64 если Storage работает
      });

      return url;
    })();

    const url = await withTimeout(uploadPromise, remainingTime - 100); // Оставляем 100ms запас
    console.log(`Avatar uploaded to Storage in ${Date.now() - startTime}ms`);
    return url;
  } catch (error: any) {
    console.warn('Storage upload failed or timeout, falling back to base64:', error);
    
    // Fallback to base64 if Storage is unavailable or timeout
    const remainingTimeForBase64 = TOTAL_TIMEOUT - (Date.now() - startTime);
    if (remainingTimeForBase64 < 200) {
      throw new Error('Upload timeout. Please try again with a smaller image.');
    }

    try {
      // Конвертируем уже оптимизированное изображение в base64
      const base64String = await withTimeout(
        new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as string);
          reader.onerror = () => reject(new Error('Failed to convert to base64'));
          reader.readAsDataURL(optimizedFile);
        }),
        remainingTimeForBase64
      );
      
      // Use base64 as photoURL (data URL)
      await updateProfile(user, { photoURL: base64String });
      await upsertUserProfileDoc({
        uid: user.uid,
        email: user.email ?? null,
        displayName: user.displayName ?? null,
        photoURL: base64String,
        avatarBase64: base64String, // Сохраняем также в отдельное поле для совместимости
      });

      console.log(`Avatar saved as base64 in ${Date.now() - startTime}ms (Storage unavailable)`);
      return base64String;
    } catch (base64Error) {
      console.error('Base64 conversion error:', base64Error);
      throw new Error('Failed to save avatar. Please try again or use a smaller image.');
    }
  }
}


