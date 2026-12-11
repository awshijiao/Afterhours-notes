import type { Entry } from './types';

const H_WHAT = '# 发生了什么';
const H_FEEL = '# 我当时的感觉';
const H_NEXT = '# 下次我想怎么做';

function escapeYaml(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n');
}

function unescapeYaml(value: string): string {
  return value.replace(/\\n/g, '\n').replace(/\\"/g, '"').replace(/\\\\/g, '\\');
}

function parseYamlString(raw: string): string | null {
  const trimmed = raw.trim();
  if (trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2) {
    return unescapeYaml(trimmed.slice(1, -1));
  }
  return trimmed || null;
}

function parseTags(raw: string): string[] {
  const inner = raw.trim().replace(/^\[/, '').replace(/\]$/, '').trim();
  if (!inner) return [];
  const parts: string[] = [];
  let buffer = '';
  let quoted = false;
  for (let i = 0; i < inner.length; i += 1) {
    const char = inner[i];
    if (char === '"' && inner[i - 1] !== '\\') {
      quoted = !quoted;
      buffer += char;
    } else if (char === ',' && !quoted) {
      parts.push(buffer);
      buffer = '';
    } else {
      buffer += char;
    }
  }
  parts.push(buffer);
  return parts
    .map((part) => parseYamlString(part) ?? part.trim())
    .filter((tag) => tag.length > 0);
}

export function toMarkdown(entry: Entry): string {
  const tags = entry.tags.map((tag) => `"${escapeYaml(tag)}"`).join(', ');
  return [
    '---',
    `id: "${escapeYaml(entry.id)}"`,
    `created: "${escapeYaml(entry.created)}"`,
    `tags: [${tags}]`,
    '---',
    '',
    H_WHAT,
    entry.what.trim(),
    '',
    H_FEEL,
    entry.feeling.trim(),
    '',
    H_NEXT,
    entry.next.trim(),
    '',
  ].join('\n');
}

function extractSections(lines: string[]): { what: string; feeling: string; next: string } | null {
  const i1 = lines.findIndex((line) => line.trim() === H_WHAT);
  const i2 = lines.findIndex((line) => line.trim() === H_FEEL);
  const i3 = lines.findIndex((line) => line.trim() === H_NEXT);
  if (i1 < 0 || i2 <= i1 || i3 <= i2) return null;
  const between = (start: number, end: number) => lines.slice(start + 1, end).join('\n').trim();
  return {
    what: between(i1, i2),
    feeling: between(i2, i3),
    next: between(i3, lines.length),
  };
}

export function fromMarkdown(text: string, fallbackId: string): Entry | null {
  const lines = text.split(/\r?\n/);
  let cursor = 0;
  let id = fallbackId;
  let created = '';
  let tags: string[] = [];

  if (lines[0]?.trim() === '---') {
    cursor = 1;
    while (cursor < lines.length && lines[cursor].trim() !== '---') {
      const line = lines[cursor];
      if (line.startsWith('id:')) id = parseYamlString(line.slice(3)) ?? id;
      else if (line.startsWith('created:')) created = parseYamlString(line.slice(8)) ?? '';
      else if (line.startsWith('tags:')) tags = parseTags(line.slice(5));
      cursor += 1;
    }
    cursor += 1;
  }

  const sections = extractSections(lines.slice(cursor));
  if (!sections) return null;
  if (!created) created = `${fallbackId.slice(0, 10)}T00:00:00`;

  return { id, created, ...sections, tags };
}

export function fileNameFor(entry: Entry): string {
  const stamp = entry.id.replace(/[\\/:*?"<>|\r\n]/g, '');
  const label = entry.what.replace(/[\\/:*?"<>|\r\n]/g, '').trim().slice(0, 20) || '记录';
  return `${stamp}-${label}.md`;
}

export function newId(): string {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, '0');
  const stamp = [
    now.getFullYear(),
    pad(now.getMonth() + 1),
    pad(now.getDate()),
  ].join('-') + `T${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`;
  const random = Math.random().toString(36).slice(2, 8);
  return `${stamp}-${random}`;
}

export function localIso(now: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  const offset = -now.getTimezoneOffset();
  const sign = offset >= 0 ? '+' : '-';
  const zone = `${sign}${pad(Math.floor(Math.abs(offset) / 60))}:${pad(Math.abs(offset) % 60)}`;
  return [
    now.getFullYear(),
    pad(now.getMonth() + 1),
    pad(now.getDate()),
  ].join('-') + `T${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}${zone}`;
}
