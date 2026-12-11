import type { Entry } from './types';

/**
 * 找出与当前记录共享至少一个标签的历史记录。
 * 只做集合交集，不做语义相似度，不调用 AI，不发网络请求。
 * 按时间倒序，最多返回 limit 条，排除自身。
 */
export function findRelated(entries: Entry[], current: Entry, limit = 5): Entry[] {
  if (current.tags.length === 0) return [];
  const tags = new Set(current.tags);
  return entries
    .filter((entry) => entry.id !== current.id && entry.tags.some((tag) => tags.has(tag)))
    .sort((a, b) => b.created.localeCompare(a.created))
    .slice(0, limit);
}
