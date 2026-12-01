/**
 * Оптимизирует изображение для быстрой загрузки
 * @param file - Исходный файл изображения
 * @param maxWidth - Максимальная ширина (по умолчанию 512px для аватара)
 * @param maxHeight - Максимальная высота (по умолчанию 512px для аватара)
 * @param quality - Качество JPEG (0-1, по умолчанию 0.85)
 * @param maxSizeKB - Максимальный размер в KB (по умолчанию 200KB)
 * @returns Оптимизированный файл
 */
export async function optimizeImage(
  file: File,
  maxWidth: number = 512,
  maxHeight: number = 512,
  quality: number = 0.85,
  maxSizeKB: number = 200
): Promise<File> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');

    if (!ctx) {
      reject(new Error('Canvas context not available'));
      return;
    }

    img.onload = () => {
      // Вычисляем новые размеры с сохранением пропорций
      let width = img.width;
      let height = img.height;

      if (width > maxWidth || height > maxHeight) {
        const ratio = Math.min(maxWidth / width, maxHeight / height);
        width = Math.floor(width * ratio);
        height = Math.floor(height * ratio);
      }

      // Устанавливаем размеры canvas
      canvas.width = width;
      canvas.height = height;

      // Рисуем изображение на canvas
      ctx.drawImage(img, 0, 0, width, height);

      // Конвертируем в blob с сжатием
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            reject(new Error('Failed to create blob'));
            return;
          }

          // Если размер все еще слишком большой, уменьшаем качество
          const sizeKB = blob.size / 1024;
          if (sizeKB > maxSizeKB) {
            // Рекурсивно уменьшаем качество до достижения нужного размера
            const newQuality = Math.max(0.5, quality - 0.1);
            canvas.toBlob(
              (compressedBlob) => {
                if (!compressedBlob) {
                  reject(new Error('Failed to compress image'));
                  return;
                }
                const optimizedFile = new File(
                  [compressedBlob],
                  file.name,
                  { type: 'image/jpeg' }
                );
                resolve(optimizedFile);
              },
              'image/jpeg',
              newQuality
            );
          } else {
            const optimizedFile = new File(
              [blob],
              file.name,
              { type: 'image/jpeg' }
            );
            resolve(optimizedFile);
          }
        },
        'image/jpeg',
        quality
      );
    };

    img.onerror = () => {
      reject(new Error('Failed to load image'));
    };

    // Загружаем изображение
    const reader = new FileReader();
    reader.onload = (e) => {
      if (e.target?.result) {
        img.src = e.target.result as string;
      }
    };
    reader.onerror = () => {
      reject(new Error('Failed to read file'));
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Быстрая конвертация файла в base64 с оптимизацией
 */
export async function fileToBase64Optimized(file: File): Promise<string> {
  // Сначала оптимизируем изображение
  const optimizedFile = await optimizeImage(file, 512, 512, 0.85, 200);
  
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      resolve(result);
    };
    reader.onerror = () => {
      reject(new Error('Failed to convert file to base64'));
    };
    reader.readAsDataURL(optimizedFile);
  });
}









