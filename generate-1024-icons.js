import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Проверяем, есть ли sharp для работы с изображениями
let sharp;
try {
  sharp = (await import('sharp')).default;
} catch (e) {
  console.error('Sharp не установлен. Устанавливаю...');
  console.log('Пожалуйста, выполните: npm install sharp --save-dev');
  process.exit(1);
}

const publicDir = path.join(__dirname, 'public');

// Функция для создания иконки 1024x1024 из SVG
async function createIcon1024() {
  const svgPath = path.join(publicDir, 'pwa-icon.svg');
  const outputPath = path.join(publicDir, 'pwa-1024x1024.png');
  
  if (!fs.existsSync(svgPath)) {
    console.error(`SVG файл не найден: ${svgPath}`);
    return;
  }

  try {
    await sharp(svgPath)
      .resize(1024, 1024, {
        fit: 'contain',
        background: { r: 255, g: 255, b: 255, alpha: 0 }
      })
      .png()
      .toFile(outputPath);
    
    console.log(`✓ Создана иконка: ${outputPath}`);
  } catch (error) {
    console.error('Ошибка при создании иконки:', error);
  }
}

// Функция для создания maskable иконки 1024x1024
// Maskable иконка должна иметь безопасную зону (80% от размера)
async function createMaskableIcon1024() {
  const svgPath = path.join(publicDir, 'pwa-icon.svg');
  const outputPath = path.join(publicDir, 'maskable-icon-1024x1024.png');
  
  if (!fs.existsSync(svgPath)) {
    console.error(`SVG файл не найден: ${svgPath}`);
    return;
  }

  try {
    // Создаем иконку с белым фоном для maskable
    await sharp({
      create: {
        width: 1024,
        height: 1024,
        channels: 4,
        background: { r: 255, g: 255, b: 255, alpha: 1 }
      }
    })
      .composite([
        {
          input: await sharp(svgPath)
            .resize(820, 820, { // 80% от 1024 для безопасной зоны
              fit: 'contain',
              background: { r: 255, g: 255, b: 255, alpha: 0 }
            })
            .toBuffer(),
          left: 102, // (1024 - 820) / 2 = 102
          top: 102
        }
      ])
      .png()
      .toFile(outputPath);
    
    console.log(`✓ Создана maskable иконка: ${outputPath}`);
  } catch (error) {
    console.error('Ошибка при создании maskable иконки:', error);
  }
}

// Основная функция
async function main() {
  console.log('Генерация иконок 1024x1024...\n');
  
  await createIcon1024();
  await createMaskableIcon1024();
  
  console.log('\n✓ Готово! Иконки созданы в папке public/');
}

main().catch(console.error);






