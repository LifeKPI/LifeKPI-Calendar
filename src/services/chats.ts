export interface ChatMessage { id: string; role: 'user' | 'assistant'; content: string }
export interface ChatHistory { id: string; title: string; preview: string; timestamp: Date; messages: ChatMessage[] }
const KEY = 'lifekpi.calendar.chats.v1';
function read(): ChatHistory[] {
  const raw = localStorage.getItem(KEY);
  if (!raw) return [];
  const chats = JSON.parse(raw) as Array<Omit<ChatHistory, 'timestamp'> & { timestamp: string }>;
  if (!Array.isArray(chats)) throw new Error('Invalid local chat data');
  return chats.map(chat => ({ ...chat, timestamp: new Date(chat.timestamp) }))
    .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
}
function write(chats: ChatHistory[]) { localStorage.setItem(KEY, JSON.stringify(chats)); }
export async function getUserChats(_uid: string): Promise<ChatHistory[]> { return read(); }
export async function saveChat(_uid: string, chat: Omit<ChatHistory, 'timestamp'> & { timestamp?: Date }): Promise<void> {
  write([{ ...chat, timestamp: chat.timestamp ?? new Date() }, ...read().filter(item => item.id !== chat.id)]);
}
export async function updateChat(uid: string, chatId: string, updates: Partial<Pick<ChatHistory, 'title' | 'preview' | 'messages'>>): Promise<void> {
  const chat = await getChat(uid, chatId);
  if (chat) await saveChat(uid, { ...chat, ...updates });
}
export async function deleteChat(_uid: string, chatId: string): Promise<void> { write(read().filter(chat => chat.id !== chatId)); }
export async function getChat(_uid: string, chatId: string): Promise<ChatHistory | null> { return read().find(chat => chat.id === chatId) ?? null; }
