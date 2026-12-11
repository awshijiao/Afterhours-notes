import type { Backup, Entry } from './types';

export function buildBackup(entries: Entry[]): Backup {
  return {
    app: 'afterhours-notes',
    version: 1,
    exportedAt: new Date().toISOString(),
    entries,
  };
}

export function downloadJson(entries: Entry[]): void {
  const payload = JSON.stringify(buildBackup(entries), null, 2);
  const blob = new Blob([payload], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  const stamp = new Date().toISOString().slice(0, 10);
  anchor.href = url;
  anchor.download = `下班后手记-${stamp}.json`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function isEntry(value: unknown): value is Entry {
  if (!value || typeof value !== 'object') return false;
  const entry = value as Record<string, unknown>;
  return (
    typeof entry.id === 'string' &&
    typeof entry.created === 'string' &&
    typeof entry.what === 'string' &&
    typeof entry.feeling === 'string' &&
    typeof entry.next === 'string' &&
    Array.isArray(entry.tags) &&
    entry.tags.every((tag) => typeof tag === 'string')
  );
}

export function parseBackup(text: string): Entry[] {
  const data: unknown = JSON.parse(text);
  if (!data || typeof data !== 'object') throw new Error('JSON 格式不正确');
  const backup = data as Partial<Backup>;
  if (backup.app !== 'afterhours-notes' || backup.version !== 1 || !Array.isArray(backup.entries)) {
    throw new Error('不是下班后手记导出的备份文件');
  }
  if (!backup.entries.every(isEntry)) throw new Error('备份文件中有记录字段缺失');
  return backup.entries;
}
