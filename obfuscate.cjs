const JavaScriptObfuscator = require('javascript-obfuscator');
const fs = require('fs');
const path = require('path');

// Vite создает файлы в dist/assets/
const buildDir = path.join(__dirname, 'dist/assets');
const distDir = path.join(__dirname, 'dist');

if (!fs.existsSync(buildDir)) {
  console.error('Build directory not found. Please run "npm run build" first.');
  process.exit(1);
}

console.log('Starting JavaScript obfuscation...');

// Функция для рекурсивного поиска всех JS файлов
function findJSFiles(dir, fileList = []) {
  const files = fs.readdirSync(dir);
  
  files.forEach(file => {
    const filePath = path.join(dir, file);
    const stat = fs.statSync(filePath);
    
    if (stat.isDirectory()) {
      findJSFiles(filePath, fileList);
    } else if (file.endsWith('.js') && !file.endsWith('.map')) {
      fileList.push(filePath);
    }
  });
  
  return fileList;
}

// Находим все JS файлы в dist
const jsFiles = findJSFiles(distDir);

if (jsFiles.length === 0) {
  console.warn('No JavaScript files found to obfuscate.');
  process.exit(0);
}

console.log(`Found ${jsFiles.length} JavaScript file(s) to obfuscate.`);

let obfuscatedCount = 0;
let errorCount = 0;

jsFiles.forEach(filePath => {
  try {
    const fileName = path.basename(filePath);
    console.log(`Obfuscating: ${fileName}...`);
    
    const code = fs.readFileSync(filePath, 'utf8');
    
    const obfuscated = JavaScriptObfuscator.obfuscate(code, {
      compact: true,
      controlFlowFlattening: true,
      controlFlowFlatteningThreshold: 0.75,
      deadCodeInjection: true,
      deadCodeInjectionThreshold: 0.4,
      debugProtection: false, // Отключаем для production, может вызывать проблемы
      debugProtectionInterval: 0,
      disableConsoleOutput: false, // Оставляем console для отладки
      identifierNamesGenerator: 'hexadecimal',
      log: false,
      numbersToExpressions: true,
      renameGlobals: false,
      selfDefending: false, // Может вызывать проблемы с некоторыми браузерами
      simplify: true,
      splitStrings: true,
      splitStringsChunkLength: 10,
      stringArray: true,
      stringArrayCallsTransform: true,
      stringArrayEncoding: ['base64'],
      stringArrayIndexShift: true,
      stringArrayRotate: true,
      stringArrayShuffle: true,
      stringArrayWrappersCount: 2,
      stringArrayWrappersChainedCalls: true,
      stringArrayWrappersParametersMaxCount: 4,
      stringArrayWrappersType: 'function',
      stringArrayThreshold: 0.75,
      transformObjectKeys: true,
      unicodeEscapeSequence: false
    }).getObfuscatedCode();
    
    fs.writeFileSync(filePath, obfuscated);
    obfuscatedCount++;
    console.log(`✓ Obfuscated: ${fileName}`);
  } catch (error) {
    errorCount++;
    console.error(`✗ Error obfuscating ${path.basename(filePath)}:`, error.message);
  }
});

console.log(`\nObfuscation complete!`);
console.log(`Successfully obfuscated: ${obfuscatedCount} file(s)`);
if (errorCount > 0) {
  console.log(`Errors: ${errorCount} file(s)`);
}















