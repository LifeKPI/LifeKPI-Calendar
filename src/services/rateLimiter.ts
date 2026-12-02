export interface RateLimitState { messagesToday: number; messagesByModel: Record<string, number>; lastMessageTime: number; dailyResetTime: number }
export function getRateLimitState(): RateLimitState { return { messagesToday: 0, messagesByModel: {}, lastMessageTime: 0, dailyResetTime: 0 }; }
export async function checkRateLimit(_length: number, _uid?: string | null, _model?: string, _language?: 'ru' | 'en'): Promise<{ allowed: boolean; reason?: string; timeUntilNext?: number; messagesRemaining?: number }> {
  return { allowed: true, messagesRemaining: Infinity };
}
export function recordMessage(_model?: string): void {}
export async function getMessagesRemaining(_uid?: string | null, _model?: string): Promise<number> { return Infinity; }
export function getTimeUntilNextMessage(): number { return 0; }
