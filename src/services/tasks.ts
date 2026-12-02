import { parseDate, type CalendarDate } from '@internationalized/date';
export type TaskStatus = 'todo' | 'in-progress' | 'completed';
export interface UserTask {
  id: string; title: string; date: CalendarDate | null; time?: string;
  status?: TaskStatus; order?: number; createdAt?: Date; updatedAt?: Date;
}
const KEY = 'lifekpi.calendar.tasks.v1';
const EVENT = 'lifekpi:tasks-changed';
type StoredTask = Omit<UserTask, 'date' | 'createdAt' | 'updatedAt'> & {
  date: string | null; createdAt?: string; updatedAt?: string;
};
export function loadTasksFromCache(_uid: string): UserTask[] {
  const raw = localStorage.getItem(KEY);
  if (!raw) return [];
  const stored = JSON.parse(raw) as StoredTask[];
  if (!Array.isArray(stored)) throw new Error('Invalid local task data');
  return stored.map(task => ({
    ...task, date: task.date ? parseDate(task.date) : null,
    createdAt: task.createdAt ? new Date(task.createdAt) : undefined,
    updatedAt: task.updatedAt ? new Date(task.updatedAt) : undefined,
  }));
}
function save(tasks: UserTask[]) {
  localStorage.setItem(KEY, JSON.stringify(tasks.map(task => ({
    ...task, date: task.date?.toString() ?? null,
  }))));
  window.dispatchEvent(new Event(EVENT));
}
export function listenUserTasks(uid: string, onTasks: (tasks: UserTask[]) => void,
  onError?: (error: unknown) => void): () => void {
  const refresh = () => { try { onTasks(loadTasksFromCache(uid)); } catch (error) { onError?.(error); } };
  const onStorage = (event: StorageEvent) => { if (event.key === KEY || event.key === null) refresh(); };
  window.addEventListener(EVENT, refresh);
  window.addEventListener('storage', onStorage);
  refresh();
  return () => { window.removeEventListener(EVENT, refresh); window.removeEventListener('storage', onStorage); };
}
export async function upsertTask(uid: string, task: UserTask): Promise<void> {
  const tasks = loadTasksFromCache(uid);
  const old = tasks.find(item => item.id === task.id);
  const next = { ...old, ...task, createdAt: old?.createdAt ?? new Date(), updatedAt: new Date() };
  save([...tasks.filter(item => item.id !== task.id), next]);
}
export async function patchTask(uid: string, id: string,
  patch: Partial<Omit<UserTask, 'id' | 'createdAt' | 'updatedAt'>>): Promise<void> {
  const tasks = loadTasksFromCache(uid);
  if (!tasks.some(item => item.id === id)) return;
  save(tasks.map(item => item.id === id ? { ...item, ...patch, updatedAt: new Date() } : item));
}
export async function removeTask(uid: string, id: string): Promise<void> {
  save(loadTasksFromCache(uid).filter(item => item.id !== id));
}
