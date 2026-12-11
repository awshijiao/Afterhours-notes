import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

// 用 esbuild（vite 传递依赖，仅验证时使用，不进运行时）打包纯逻辑模块。
const result = await build({
  stdin: {
    contents: [
      "export * from './src/markdown';",
      "export * from './src/backup';",
      "export * from './src/search';",
      "export * from './src/related';",
    ].join('\n'),
    resolveDir: ROOT,
    loader: 'ts',
  },
  bundle: true,
  format: 'esm',
  platform: 'node',
  write: false,
});
const code = result.outputFiles[0].text;
const mod = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);

const { toMarkdown, fromMarkdown, fileNameFor, buildBackup, parseBackup, searchEntries, findRelated } = mod;

const sample = {
  id: '2026-12-11T23-47-00-a1b2c3',
  created: '2026-12-11T23:47:00+08:00',
  what: '被当众否掉了方案。',
  feeling: '憋屈，也有点松了口气。',
  next: '先私下问清楚标准再改。',
  tags: ['加班', '绩效'],
};

// A4 Markdown 结构往返
const md = toMarkdown(sample);
assert.ok(md.startsWith('---'), 'frontmatter 起始');
assert.ok(md.includes('# 发生了什么') && md.includes('# 我当时的感觉') && md.includes('# 下次我想怎么做'), '三问标题齐全');
const parsed = fromMarkdown(md, sample.id);
assert.deepEqual(parsed, sample, 'Markdown 往返逐字段一致');

// 特殊字符往返
const tricky = { ...sample, id: 'x1', feeling: '含 "引号" 与 \\ 反斜杠\n换行', tags: ['a,b', '含空格'] };
assert.deepEqual(fromMarkdown(toMarkdown(tricky), 'x1'), tricky, '特殊字符往返一致');

// 文件名安全
assert.ok(!/[\\/:*?"<>|]/.test(fileNameFor(sample)), '文件名无非法字符');

// A6 导出导入闭环
const entries = Array.from({ length: 100 }, (_, i) => ({ ...sample, id: `id-${i}`, what: `第${i}条` }));
const json = JSON.stringify(buildBackup(entries));
assert.deepEqual(parseBackup(json), entries, '100 条导出导入逐条一致');
assert.throws(() => parseBackup('{"app":"other","version":1,"entries":[]}'), '拒绝非本工具备份');

// A5 检索正确性与性能
const found = searchEntries(entries, '第5条');
assert.equal(found.length, 1, '精确关键词命中');
assert.equal(searchEntries(entries, '第5条 不存在的词').length, 0, '多关键词 AND');
assert.equal(searchEntries(entries, '#加班').length, 0, '标签需输入原文而非 # 前缀');
assert.equal(searchEntries([{ ...sample, tags: ['加班'] }], '加班').length, 1, '标签可命中');

const big = Array.from({ length: 1000 }, (_, i) => ({ ...sample, id: `b-${i}`, what: `记录 ${i} 绩效` }));
const times = [];
for (let i = 0; i < 50; i++) {
  const t0 = performance.now();
  searchEntries(big, `记录 ${i} 绩效`);
  times.push(performance.now() - t0);
}
times.sort((a, b) => a - b);
const p95 = times[Math.floor(times.length * 0.95)];
assert.ok(p95 < 500, `1000 条检索 P95 < 500ms（实测 ${p95.toFixed(2)}ms）`);

// 自我对照：共享标签、排除自身、时间倒序、限量
const now = '2026-12-11T00:00:00+08:00';
const root = { ...sample, id: 'root', created: now, tags: ['加班'] };
const pool = [
  { ...sample, id: 'self', created: now, tags: ['加班'] },
  { ...sample, id: 'old1', created: '2026-12-01T00:00:00+08:00', tags: ['加班', '绩效'] },
  { ...sample, id: 'old2', created: '2026-12-05T00:00:00+08:00', tags: ['加班'] },
  { ...sample, id: 'other', created: '2026-12-09T00:00:00+08:00', tags: ['晋升'] },
  { ...sample, id: 'none', created: '2026-12-08T00:00:00+08:00', tags: [] },
];
const current = pool.find((entry) => entry.id === 'self');
const related = findRelated(pool, current);
assert.deepEqual(related.map((entry) => entry.id), ['old2', 'old1'], '自我对照按时间倒序且排除自身');
assert.equal(findRelated(pool, { ...current, tags: [] }).length, 0, '无标签不联想');
assert.equal(findRelated(pool, current, 1).length, 1, '限量生效');

console.log('核心逻辑验证通过。');
console.log(`  100 条导出导入逐条一致；1000 条检索 P95 = ${p95.toFixed(2)}ms`);
