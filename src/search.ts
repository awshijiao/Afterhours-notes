import type { Entry } from './types';

export function searchEntries(entries: Entry[], query: string): Entry[] {
  const terms = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return entries;
  return entries.filter((entry) => {
    const haystack = [
      entry.what,
      entry.feeling,
      entry.next,
      ...entry.tags,
      entry.created,
    ]
      .join('\n')
      .toLocaleLowerCase();
    return terms.every((term) => haystack.includes(term));
  });
}
