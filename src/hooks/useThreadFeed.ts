import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { readView, saveView } from '../services/viewState';
import type { Thread } from '../services/ngaApi';

interface Snapshot {
  query: string;
  rows: Thread[];
  page: number;
  more: boolean;
  top: number;
  time: number;
}

interface FeedOptions {
  query: string;
  cacheKey: string;
  enabled: boolean;
  fetchPage: (page: number, force: boolean) => Promise<Thread[]>;
}

// Key the consuming component by query, so results cannot leak into the next search.
export function useThreadFeed({ query, cacheKey, enabled, fetchPage }: FeedOptions) {
  const [initial] = useState(() => {
    if (!enabled) return null;
    const saved = readView<Snapshot>(cacheKey);
    return saved?.query === query && Array.isArray(saved.rows) && Date.now() - saved.time < 300_000 ? saved : null;
  });
  const [feed, setFeed] = useState<Snapshot>(() => initial || { query, rows: [], page: 0, more: true, top: 0, time: 0 });
  const [loading, setLoading] = useState(enabled && !initial);
  const [error, setError] = useState('');
  const root = useRef<HTMLDivElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const busy = useRef(false);
  const refreshing = useRef(false);
  const seq = useRef(0);
  const current = useRef(feed);
  const fetchRef = useRef(fetchPage);
  fetchRef.current = fetchPage;

  const load = useCallback(async (refresh = false) => {
    const previous = current.current;
    if (busy.current || !enabled || (!refresh && !previous.more)) return;
    const request = ++seq.current;
    busy.current = true;
    refreshing.current = refresh;
    setLoading(true);
    setError('');
    const page = refresh ? 1 : previous.page + 1;
    try {
      const result = await fetchRef.current(page, refresh);
      if (request !== seq.current) return;
      const rows = refresh ? [] : [...previous.rows];
      const seen = new Set(rows.map(row => row.id));
      const count = rows.length;
      for (const thread of result) {
        if (seen.has(thread.id)) continue;
        seen.add(thread.id);
        rows.push(thread);
      }
      current.current = { query, rows, page, more: rows.length > count, top: 0, time: Date.now() };
      setFeed(current.current);
      if (refresh && root.current) root.current.scrollTop = 0;
    } catch (err) {
      if (request === seq.current) setError(err instanceof Error ? err.message : '加载失败');
    } finally {
      if (request === seq.current) { busy.current = false; setLoading(false); }
    }
  }, [enabled, query]);

  useEffect(() => {
    const timer = enabled && !initial ? setTimeout(() => void load(), 0) : undefined;
    return () => { clearTimeout(timer); seq.current++; busy.current = false; };
  }, [enabled, initial, load]);

  const save = useCallback(() => {
    if (current.current.page) saveView(cacheKey, { ...current.current, top: root.current?.scrollTop || 0 });
  }, [cacheKey]);
  useLayoutEffect(() => {
    if (initial && root.current) root.current.scrollTop = initial.top;
    return save;
  }, [initial, save]);
  useEffect(() => {
    if (loading || error || !feed.more || !feed.page || !end.current || !window.IntersectionObserver) return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) void load();
    }, { root: root.current, rootMargin: '160px' });
    observer.observe(end.current);
    return () => observer.disconnect();
  }, [loading, error, feed, load]);

  return { root, end, loading, error, feed, load, save, retry: () => load(refreshing.current) };
}
