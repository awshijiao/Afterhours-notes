import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import type { Entry } from './types';
import { PRESET_TAGS } from './types';
import { downloadJson, parseBackup } from './backup';
import {
  clearHandle,
  hasPermission,
  isFsaSupported,
  loadHandle,
  pickDirectory,
  readAllEntries,
  requestPermission,
  saveHandle,
  writeEntry,
} from './fsa';
import { localIso, newId } from './markdown';
import { findRelated } from './related';
import { searchEntries } from './search';
import './styles.css';

type FeedbackKind = 'want-ask' | 'other';

const FEEDBACK_MARK: Record<FeedbackKind, string> = {
  'want-ask': 'AHN-FEEDBACK:WANT-ASK',
  other: 'AHN-FEEDBACK:OTHER',
};

export default function App() {
  const [handle, setHandle] = useState<FileSystemDirectoryHandle | null>(null);
  const [granted, setGranted] = useState(false);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [query, setQuery] = useState('');
  const [what, setWhat] = useState('');
  const [feeling, setFeeling] = useState('');
  const [next, setNext] = useState('');
  const [tagInput, setTagInput] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [feedbackKind, setFeedbackKind] = useState<FeedbackKind>('want-ask');
  const [feedbackText, setFeedbackText] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);

  const supported = isFsaSupported();

  const refresh = useCallback(async (dir: FileSystemDirectoryHandle) => {
    setEntries(await readAllEntries(dir));
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const stored = await loadHandle();
        if (!stored || cancelled) return;
        const ok = await hasPermission(stored);
        if (cancelled) return;
        setHandle(stored);
        setGranted(ok);
        if (ok) await refresh(stored);
      } catch {
        // 恢复失败时保持未连接状态，让用户重新选文件夹
      }
    })();
    return () => { cancelled = true; };
  }, [refresh]);

  const onChoose = async () => {
    setBusy(true);
    try {
      const dir = await pickDirectory();
      await saveHandle(dir);
      setHandle(dir);
      setGranted(true);
      await refresh(dir);
      setMessage('已连接文件夹');
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) {
        setMessage(`授权失败：${(error as Error).message}`);
      }
    } finally {
      setBusy(false);
    }
  };

  const onReconnect = async () => {
    if (!handle) return;
    setBusy(true);
    try {
      const ok = await requestPermission(handle);
      setGranted(ok);
      if (ok) await refresh(handle);
      else setMessage('未获得写入权限');
    } finally {
      setBusy(false);
    }
  };

  const onDisconnect = async () => {
    await clearHandle();
    setHandle(null);
    setGranted(false);
    setEntries([]);
    setMessage('已断开，本地文件未删除');
  };

  const onSave = async (event: FormEvent) => {
    event.preventDefault();
    if (!handle || !granted) return;
    if (!what.trim() || !feeling.trim() || !next.trim()) {
      setMessage('三问都要填');
      return;
    }
    setBusy(true);
    try {
      const tags = tagInput
        .split(/[,，\s]+/)
        .map((tag) => tag.trim().replace(/^#/, ''))
        .filter(Boolean);
      const entry: Entry = {
        id: newId(),
        created: localIso(new Date()),
        what: what.trim(),
        feeling: feeling.trim(),
        next: next.trim(),
        tags,
      };
      await writeEntry(handle, entry);
      await refresh(handle);
      setWhat('');
      setFeeling('');
      setNext('');
      setTagInput('');
      setMessage('已保存到你选的文件夹');
    } catch (error) {
      setMessage(`保存失败：${(error as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const onImport = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !handle || !granted) return;
    setBusy(true);
    try {
      const incoming = parseBackup(await file.text());
      for (const entry of incoming) await writeEntry(handle, entry);
      await refresh(handle);
      setMessage(`已导入 ${incoming.length} 条，同名记录已覆盖`);
    } catch (error) {
      setMessage(`导入失败：${(error as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const copyFeedback = async () => {
    const label = feedbackKind === 'want-ask' ? '想直接问我的记录' : '其他反馈';
    const text = [
      FEEDBACK_MARK[feedbackKind],
      label,
      '',
      feedbackText.trim() || '（未填写文字）',
      '',
      '由下班后手记自愿反馈入口生成。粘贴到议题或社区即可。',
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setFeedbackOpen(false);
      setFeedbackText('');
      setMessage('反馈已复制，粘贴到议题或社区即可');
    } catch {
      setMessage('复制失败，请检查浏览器剪贴板权限');
    }
  };

  const filtered = useMemo(() => searchEntries(entries, query), [entries, query]);
  const active = useMemo(() => entries.find((entry) => entry.id === activeId) ?? null, [entries, activeId]);
  const related = useMemo(() => (active ? findRelated(entries, active) : []), [entries, active]);

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">手记</span>
          <div>
            <h1>下班后手记</h1>
            <p>一个只存在你电脑里的职场情绪与复盘笔记本</p>
          </div>
        </div>
        <div className="folder-status">
          <span className={`dot ${granted ? 'ok' : ''}`} />
          <span>{granted ? '已连接本地文件夹' : handle ? '需要重新授权' : '未连接文件夹'}</span>
          {!handle && (
            <button className="btn primary" onClick={onChoose} disabled={busy || !supported}>
              选择文件夹
            </button>
          )}
          {handle && !granted && (
            <button className="btn primary" onClick={onReconnect} disabled={busy}>
              重新授权
            </button>
          )}
          {handle && (
            <button className="btn ghost" onClick={onDisconnect}>
              断开
            </button>
          )}
        </div>
      </header>

      {!supported && (
        <div className="banner warn">
          当前浏览器不支持本地文件夹授权。请用桌面版 Chrome 或 Edge 浏览器。你仍可使用导入导出备份。
        </div>
      )}

      <main className="layout">
        <section className="panel composer">
          <h2>写一条</h2>
          <p className="hint">只回答三问。没有评分，没有量表。</p>
          <form onSubmit={onSave}>
            <label>
              <span className="q-label">1 · 发生了什么</span>
              <textarea
                value={what}
                onChange={(event) => setWhat(event.target.value)}
                placeholder="一句话，只写事实"
                rows={2}
                maxLength={500}
              />
            </label>
            <label>
              <span className="q-label">2 · 我当时的感觉</span>
              <textarea
                value={feeling}
                onChange={(event) => setFeeling(event.target.value)}
                placeholder="一句话，写你真实的感受"
                rows={2}
                maxLength={500}
              />
            </label>
            <div className="feel-chips">
              {PRESET_TAGS.slice(3, 8).map((tag) => (
                <button
                  key={tag}
                  type="button"
                  className="chip"
                  onClick={() => setFeeling((prev) => (prev ? `${prev}，${tag}` : tag))}
                >
                  {tag}
                </button>
              ))}
            </div>
            <label>
              <span className="q-label">3 · 下次我想怎么做</span>
              <textarea
                value={next}
                onChange={(event) => setNext(event.target.value)}
                placeholder="一句话，写给下一次的自己"
                rows={2}
                maxLength={500}
              />
            </label>
            <label>
              <span className="q-label">标签（可选，逗号分隔）</span>
              <input
                value={tagInput}
                onChange={(event) => setTagInput(event.target.value)}
                placeholder="加班, 绩效"
                maxLength={120}
              />
            </label>
            <div className="tag-chips">
              {PRESET_TAGS.slice(0, 4).map((tag) => (
                <button
                  key={tag}
                  type="button"
                  className="chip"
                  onClick={() => setTagInput((prev) => (prev ? `${prev}, ${tag}` : tag))}
                >
                  #{tag}
                </button>
              ))}
            </div>
            <button className="btn primary wide" type="submit" disabled={busy || !granted}>
              保存到本地文件夹
            </button>
          </form>
        </section>

        <section className="panel records">
          <div className="records-head">
            <h2>找回来</h2>
            <span className="count">{entries.length} 条</span>
          </div>
          <input
            className="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="输入关键词，向自己的记录提问"
            maxLength={120}
          />
          <p className="hint">检索只在你已授权的文件夹里进行，不上传任何内容。</p>
          <div className="record-list">
            {filtered.length === 0 && (
              <div className="empty">
                {entries.length === 0 ? '还没有记录。写下第一条。' : '没有匹配的记录。'}
              </div>
            )}
            {filtered.map((entry) => (
              <button key={entry.id} className="record" onClick={() => setActiveId(entry.id)}>
                <div className="record-top">
                  <time>{entry.created.slice(0, 16).replace('T', ' ')}</time>
                  {entry.tags.length > 0 && (
                    <span className="record-tags">{entry.tags.map((tag) => `#${tag}`).join(' ')}</span>
                  )}
                </div>
                <p className="record-what">{entry.what}</p>
                <p className="record-feeling">{entry.feeling}</p>
              </button>
            ))}
          </div>
        </section>
      </main>

      <footer className="footer">
        <div className="footer-line">
          <button className="btn ghost" onClick={() => downloadJson(entries)} disabled={entries.length === 0}>
            导出 JSON
          </button>
          <button className="btn ghost" onClick={() => fileInput.current?.click()} disabled={!granted}>
            导入 JSON
          </button>
          <input
            ref={fileInput}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={onImport}
          />
          <button className="btn ghost" onClick={() => setFeedbackOpen((value) => !value)}>
            给开发者一句话
          </button>
          {message && <span className="message">{message}</span>}
        </div>
        {feedbackOpen && (
          <div className="feedback">
            <div className="feedback-options">
              <button
                className={`chip ${feedbackKind === 'want-ask' ? 'active' : ''}`}
                onClick={() => setFeedbackKind('want-ask')}
              >
                想直接问我的记录
              </button>
              <button
                className={`chip ${feedbackKind === 'other' ? 'active' : ''}`}
                onClick={() => setFeedbackKind('other')}
              >
                其他反馈
              </button>
            </div>
            <textarea
              value={feedbackText}
              onChange={(event) => setFeedbackText(event.target.value)}
              placeholder="可选。内容会被复制，不会自动发送。"
              rows={3}
              maxLength={500}
            />
            <button className="btn primary" onClick={copyFeedback}>
              复制反馈文本
            </button>
          </div>
        )}
        <p className="disclaimer">
          本工具不提供诊断、评估、疗愈建议。AI 输出仅供自我回顾参考。数据只存在你授权的本地文件夹。
        </p>
      </footer>

      {active && (
        <div className="modal-backdrop" onClick={() => setActiveId(null)}>
          <div className="modal" onClick={(event) => event.stopPropagation()}>
            <button className="modal-close" onClick={() => setActiveId(null)} aria-label="关闭">
              ×
            </button>
            <time>{active.created.slice(0, 16).replace('T', ' ')}</time>
            {active.tags.length > 0 && <p className="modal-tags">{active.tags.map((tag) => `#${tag}`).join(' ')}</p>}
            <h3>发生了什么</h3>
            <p>{active.what}</p>
            <h3>我当时的感觉</h3>
            <p>{active.feeling}</p>
            <h3>下次我想怎么做</h3>
            <p>{active.next}</p>
            {related.length > 0 && (
              <div className="related">
                <h3>同样的时刻 · 你以前写过</h3>
                <p className="related-hint">以下是共享标签的旧记录，点开可回看当时怎么想。没有建议，只有你自己。</p>
                <div className="related-list">
                  {related.map((item) => (
                    <button key={item.id} className="related-item" onClick={() => setActiveId(item.id)}>
                      <time>{item.created.slice(0, 16).replace('T', ' ')}</time>
                      <span>{item.what}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
