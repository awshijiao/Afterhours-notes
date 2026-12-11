import type { Entry } from './types';
import { fileNameFor, fromMarkdown, toMarkdown } from './markdown';

const DB_NAME = 'afterhours-notes';
const STORE_NAME = 'meta';
const HANDLE_KEY = 'directory';

type PickerWindow = Window & {
  showDirectoryPicker?: (options?: { mode: 'read' | 'readwrite' }) => Promise<FileSystemDirectoryHandle>;
};

function fsaWindow(): PickerWindow {
  return window as PickerWindow;
}

export function isFsaSupported(): boolean {
  return typeof fsaWindow().showDirectoryPicker === 'function';
}

export async function pickDirectory(): Promise<FileSystemDirectoryHandle> {
  const picker = fsaWindow().showDirectoryPicker;
  if (!picker) throw new Error('当前浏览器不支持本地文件夹授权');
  return picker.call(window, { mode: 'readwrite' });
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('无法打开本地存储'));
  });
}

export async function saveHandle(handle: FileSystemDirectoryHandle): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(handle, HANDLE_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('无法保存文件夹授权'));
  });
}

export async function clearHandle(): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(HANDLE_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('无法清除文件夹授权'));
  });
}

export async function loadHandle(): Promise<FileSystemDirectoryHandle | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const request = tx.objectStore(STORE_NAME).get(HANDLE_KEY);
    request.onsuccess = () => resolve((request.result as FileSystemDirectoryHandle) ?? null);
    request.onerror = () => reject(request.error ?? new Error('无法读取文件夹授权'));
  });
}

export async function hasPermission(handle: FileSystemDirectoryHandle): Promise<boolean> {
  try {
    return (await handle.queryPermission({ mode: 'readwrite' })) === 'granted';
  } catch {
    return false;
  }
}

export async function requestPermission(handle: FileSystemDirectoryHandle): Promise<boolean> {
  try {
    return (await handle.requestPermission({ mode: 'readwrite' })) === 'granted';
  } catch {
    return false;
  }
}

export async function writeEntry(handle: FileSystemDirectoryHandle, entry: Entry): Promise<void> {
  const fileHandle = await handle.getFileHandle(fileNameFor(entry), { create: true });
  const writable = await fileHandle.createWritable();
  try {
    await writable.write(toMarkdown(entry));
  } finally {
    await writable.close();
  }
}

export async function deleteEntry(handle: FileSystemDirectoryHandle, entry: Entry): Promise<void> {
  try {
    await handle.removeEntry(fileNameFor(entry));
  } catch {
    // 文件已被手动删除，视为已删除
  }
}

export async function readAllEntries(handle: FileSystemDirectoryHandle): Promise<Entry[]> {
  const entries: Entry[] = [];
  for await (const [name, item] of handle.entries()) {
    if (item.kind !== 'file' || !name.toLowerCase().endsWith('.md')) continue;
    const file = await (item as FileSystemFileHandle).getFile();
    const text = await file.text();
    const parsed = fromMarkdown(text, name.replace(/\.md$/i, ''));
    if (parsed) entries.push(parsed);
  }
  return entries.sort((a, b) => b.created.localeCompare(a.created));
}

export function safeFileName(name: string): boolean {
  return !/[\\/:*?"<>|]/.test(name) && name.length > 0 && name.length < 80;
}
