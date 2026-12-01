import {
  collection,
  doc,
  onSnapshot,
  setDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
  type Unsubscribe,
  type Timestamp as FirestoreTimestamp,
} from 'firebase/firestore';
import { parseDate, type CalendarDate } from '@internationalized/date';
import { db } from '@/lib/firebase';

export type TaskStatus = 'todo' | 'in-progress' | 'completed';

export interface UserTask {
  id: string;
  title: string;
  date: CalendarDate | null;
  time?: string;
  status?: TaskStatus;
  order?: number;
  createdAt?: Date;
  updatedAt?: Date;
}

interface UserTaskDoc {
  title: string;
  date: string | null; // YYYY-MM-DD
  time?: string | null;
  status?: TaskStatus;
  order?: number;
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

function toDoc(task: Omit<UserTask, 'id' | 'createdAt' | 'updatedAt'>): Omit<UserTaskDoc, 'createdAt' | 'updatedAt'> {
  return {
    title: task.title,
    date: task.date ? task.date.toString() : null,
    time: task.time?.trim() || null,
    status: task.status,
    order: task.order,
  };
}

function fromDoc(id: string, docData: UserTaskDoc): UserTask {
  return {
    id,
    title: docData.title || '',
    date: docData.date ? parseDate(docData.date) : null,
    time: docData.time || undefined,
    status: docData.status,
    order: docData.order,
    createdAt: tsToDate(docData.createdAt),
    updatedAt: tsToDate(docData.updatedAt),
  };
}

// LocalStorage cache helpers
const CACHE_KEY_PREFIX = 'tasks_cache_';

function getCacheKey(uid: string): string {
  return `${CACHE_KEY_PREFIX}${uid}`;
}

function saveTasksToCache(uid: string, tasks: UserTask[]): void {
  if (typeof window === 'undefined') return;
  try {
    // Serialize tasks for localStorage (convert CalendarDate to string)
    const serialized = tasks.map(task => ({
      ...task,
      date: task.date ? task.date.toString() : null,
    }));
    localStorage.setItem(getCacheKey(uid), JSON.stringify(serialized));
  } catch (error) {
    console.warn('[tasks] Failed to save to cache:', error);
  }
}

export function loadTasksFromCache(uid: string): UserTask[] | null {
  if (typeof window === 'undefined') return null;
  try {
    const cached = localStorage.getItem(getCacheKey(uid));
    if (!cached) return null;

    const serialized = JSON.parse(cached) as Array<Omit<UserTask, 'date'> & { date: string | null }>;
    // Deserialize: convert date strings back to CalendarDate
    const tasks: UserTask[] = serialized.map(task => ({
      ...task,
      date: task.date ? parseDate(task.date) : null,
    }));
    return tasks;
  } catch (error) {
    console.warn('[tasks] Failed to load from cache:', error);
    return null;
  }
}

export function listenUserTasks(
  uid: string,
  onTasks: (tasks: UserTask[]) => void,
  onError?: (error: unknown) => void,
): Unsubscribe {
  const ref = collection(db, 'users', uid, 'tasks');
  
  // Try to load from cache first (for offline support)
  const cachedTasks = loadTasksFromCache(uid);
  if (cachedTasks && cachedTasks.length > 0) {
    // Load from cache immediately for instant UI update
    onTasks(cachedTasks);
  }
  
  return onSnapshot(
    ref,
    // Include metadataChanges to get updates even when offline
    { includeMetadataChanges: true },
    (snap: any) => {
      const tasks = snap.docs.map((d: any) => fromDoc(d.id, d.data() as UserTaskDoc));
      // Save to cache for offline access
      saveTasksToCache(uid, tasks);
      onTasks(tasks);
    },
    (err: any) => {
      const code = err?.code;
      if (code === 'permission-denied') {
        // eslint-disable-next-line no-console
        console.warn('Firestore permission denied for tasks. Configure rules for users/{uid}/tasks.');
        // Try to load from cache on permission error
        const cachedTasks = loadTasksFromCache(uid);
        if (cachedTasks) {
          onTasks(cachedTasks);
        }
        onError?.(err);
        return;
      }

      // On network error, try to use cache
      if (code === 'unavailable' || code === 'deadline-exceeded') {
        const cachedTasks = loadTasksFromCache(uid);
        if (cachedTasks) {
          console.log('[tasks] Using cached tasks due to network error');
          onTasks(cachedTasks);
        }
      }

      onError?.(err);
      // eslint-disable-next-line no-console
      console.error('Error listening tasks:', err);
    },
  );
}


export async function upsertTask(
  uid: string,
  task: UserTask,
): Promise<void> {
  const ref = doc(db, 'users', uid, 'tasks', task.id);
  try {
    await setDoc(
      ref,
      {
        ...toDoc(task),
        updatedAt: serverTimestamp(),
        createdAt: serverTimestamp(),
      },
      { merge: true },
    );
    // Update cache after successful save
    const cachedTasks = loadTasksFromCache(uid) || [];
    const existingIndex = cachedTasks.findIndex(t => t.id === task.id);
    if (existingIndex >= 0) {
      cachedTasks[existingIndex] = task;
    } else {
      cachedTasks.push(task);
    }
    saveTasksToCache(uid, cachedTasks);
  } catch (error) {
    // Even if Firestore fails, update cache for offline support
    const cachedTasks = loadTasksFromCache(uid) || [];
    const existingIndex = cachedTasks.findIndex(t => t.id === task.id);
    if (existingIndex >= 0) {
      cachedTasks[existingIndex] = task;
    } else {
      cachedTasks.push(task);
    }
    saveTasksToCache(uid, cachedTasks);
    throw error;
  }
}

export async function patchTask(
  uid: string,
  taskId: string,
  patch: Partial<Omit<UserTask, 'id' | 'createdAt' | 'updatedAt'>>,
): Promise<void> {
  const ref = doc(db, 'users', uid, 'tasks', taskId);
  const update: any = { updatedAt: serverTimestamp() };
  if (patch.title !== undefined) update.title = patch.title;
  if (patch.date !== undefined) update.date = patch.date ? patch.date.toString() : null;
  if (patch.time !== undefined) update.time = patch.time?.trim() || null;
  if (patch.status !== undefined) update.status = patch.status;
  if (patch.order !== undefined) update.order = patch.order;
  
  try {
    await updateDoc(ref, update);
    // Update cache after successful update
    const cachedTasks = loadTasksFromCache(uid) || [];
    const taskIndex = cachedTasks.findIndex(t => t.id === taskId);
    if (taskIndex >= 0) {
      cachedTasks[taskIndex] = { ...cachedTasks[taskIndex], ...patch };
      saveTasksToCache(uid, cachedTasks);
    }
  } catch (error) {
    // Even if Firestore fails, update cache for offline support
    const cachedTasks = loadTasksFromCache(uid) || [];
    const taskIndex = cachedTasks.findIndex(t => t.id === taskId);
    if (taskIndex >= 0) {
      cachedTasks[taskIndex] = { ...cachedTasks[taskIndex], ...patch };
      saveTasksToCache(uid, cachedTasks);
    }
    throw error;
  }
}

export async function removeTask(uid: string, taskId: string): Promise<void> {
  const ref = doc(db, 'users', uid, 'tasks', taskId);
  try {
    await deleteDoc(ref);
    // Update cache after successful delete
    const cachedTasks = loadTasksFromCache(uid) || [];
    const filtered = cachedTasks.filter(t => t.id !== taskId);
    saveTasksToCache(uid, filtered);
  } catch (error) {
    // Even if Firestore fails, update cache for offline support
    const cachedTasks = loadTasksFromCache(uid) || [];
    const filtered = cachedTasks.filter(t => t.id !== taskId);
    saveTasksToCache(uid, filtered);
    throw error;
  }
}


