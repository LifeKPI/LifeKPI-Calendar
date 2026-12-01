import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  orderBy,
  setDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
  Timestamp,
  type Timestamp as FirestoreTimestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
}

export interface ChatHistoryDoc {
  id: string;
  title: string;
  preview: string;
  timestamp: FirestoreTimestamp;
  messages: ChatMessage[];
  updatedAt?: FirestoreTimestamp;
}

export interface ChatHistory {
  id: string;
  title: string;
  preview: string;
  timestamp: Date;
  messages: ChatMessage[];
}

/**
 * Конвертирует Firestore Timestamp в JavaScript Date
 */
function timestampToDate(timestamp: FirestoreTimestamp | Date | null | undefined): Date {
  if (!timestamp) return new Date();
  if (timestamp instanceof Date) return timestamp;
  return (timestamp as FirestoreTimestamp).toDate();
}

/**
 * Конвертирует JavaScript Date в Firestore Timestamp
 */
/**
 * Получает все чаты пользователя из Firestore
 */
export async function getUserChats(uid: string): Promise<ChatHistory[]> {
  try {
    const chatsRef = collection(db, 'users', uid, 'chats');
    const q = query(chatsRef, orderBy('timestamp', 'desc'));
    const snapshot = await getDocs(q);

    return snapshot.docs.map((docSnap) => {
      const data = docSnap.data() as ChatHistoryDoc;
      return {
        id: docSnap.id,
        title: data.title || 'Untitled',
        preview: data.preview || '',
        timestamp: timestampToDate(data.timestamp),
        messages: data.messages || [],
      };
    });
  } catch (error) {
    const code = (error as any)?.code;
    if (code === 'permission-denied') {
      // Most common during setup when Firestore rules are not configured yet.
      // Avoid noisy console errors; UI can still work locally.
      // eslint-disable-next-line no-console
      console.warn('Firestore permission denied for chats. Configure rules for users/{uid}/chats.');
      return [];
    }
    console.error('Error fetching user chats:', error);
    return [];
  }
}

/**
 * Сохраняет чат в Firestore
 */
export async function saveChat(
  uid: string,
  chat: Omit<ChatHistory, 'timestamp'> & { timestamp?: Date }
): Promise<void> {
  try {
    const chatRef = doc(db, 'users', uid, 'chats', chat.id);
    
    await setDoc(
      chatRef,
      {
        title: chat.title,
        preview: chat.preview,
        timestamp: chat.timestamp ? Timestamp.fromDate(chat.timestamp) : serverTimestamp(),
        messages: chat.messages,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    const code = (error as any)?.code;
    if (code === 'permission-denied') {
      // eslint-disable-next-line no-console
      console.warn('Firestore permission denied for saving chats. Configure rules for users/{uid}/chats.');
      return;
    }
    console.error('Error saving chat:', error);
    throw error;
  }
}

/**
 * Обновляет существующий чат в Firestore
 */
export async function updateChat(
  uid: string,
  chatId: string,
  updates: {
    title?: string;
    preview?: string;
    messages?: ChatMessage[];
  }
): Promise<void> {
  try {
    const chatRef = doc(db, 'users', uid, 'chats', chatId);
    
    await updateDoc(chatRef, {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    const code = (error as any)?.code;
    if (code === 'permission-denied') {
      // eslint-disable-next-line no-console
      console.warn('Firestore permission denied for updating chats. Configure rules for users/{uid}/chats.');
      return;
    }
    console.error('Error updating chat:', error);
    throw error;
  }
}

/**
 * Удаляет чат из Firestore
 */
export async function deleteChat(uid: string, chatId: string): Promise<void> {
  try {
    const chatRef = doc(db, 'users', uid, 'chats', chatId);
    await deleteDoc(chatRef);
  } catch (error) {
    console.error('Error deleting chat:', error);
    throw error;
  }
}

/**
 * Получает один чат по ID
 */
export async function getChat(uid: string, chatId: string): Promise<ChatHistory | null> {
  try {
    const chatRef = doc(db, 'users', uid, 'chats', chatId);
    const snapshot = await getDoc(chatRef);
    
    if (!snapshot.exists()) return null;
    
    const data = snapshot.data() as ChatHistoryDoc;
    return {
      id: snapshot.id,
      title: data.title || 'Untitled',
      preview: data.preview || '',
      timestamp: timestampToDate(data.timestamp),
      messages: data.messages || [],
    };
  } catch (error) {
    console.error('Error fetching chat:', error);
    return null;
  }
}

