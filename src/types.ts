export type Entry = {
  id: string;
  created: string;
  what: string;
  feeling: string;
  next: string;
  tags: string[];
};

export type Backup = {
  app: 'afterhours-notes';
  version: 1;
  exportedAt: string;
  entries: Entry[];
};

export const PRESET_TAGS = [
  '被批评',
  '加班',
  '绩效',
  '离职念头',
  '晋升',
  '协作',
  '客户',
  '自我怀疑',
] as const;
