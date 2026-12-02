export type Provider = 'deepseek' | 'google' | 'openrouter';
export type AiKeys = Record<Provider, string>;
const KEY = 'lifekpi.calendar.ai-keys.v1';
export function getAiKeys(): AiKeys {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) || '{}') as Partial<AiKeys>;
    return { deepseek: value.deepseek || '', google: value.google || '', openrouter: value.openrouter || '' };
  } catch { return { deepseek: '', google: '', openrouter: '' }; }
}
export function saveAiKeys(keys: AiKeys): void {
  localStorage.setItem(KEY, JSON.stringify({
    deepseek: keys.deepseek.trim(), google: keys.google.trim(), openrouter: keys.openrouter.trim(),
  }));
}
