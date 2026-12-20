import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { getPostsByThread, type Post } from '../services/ngaApi';
import { appendPosts, readPosition, type ReaderPage, type ReadingPosition } from '../services/readerState';
import { saveView } from '../services/viewState';

type LoadMode = 'initial' | 'more' | 'jump';
interface Options {
  id: string;
  uid: string;
  entryKey: string;
  initialPage: number;
  target: string | null;
  fallback: (page: number) => Promise<void>;
}

export function useThreadReader({ id, uid, entryKey, initialPage, target, fallback }: Options) {
  const cacheKey = `nreader_thread_view_${uid || 'guest'}_${id}_${entryKey}`;
  const [saved] = useState(() => readPosition(cacheKey));
  const restore = useRef<ReadingPosition | null>(saved);
  const scroll = useRef<HTMLDivElement>(null);
  const seq = useRef(0);
  const pending = useRef(false);
  const [pages, setPages] = useState<ReaderPage[]>([]);
  const [author, setAuthor] = useState(saved?.owner || '');
  const [owner, setOwner] = useState(saved?.owner || '');
  const [visible, setVisible] = useState(saved?.page || initialPage);
  const [loading, setLoading] = useState<LoadMode | null>('initial');
  const [error, setError] = useState('');
  const last = pages[pages.length - 1];
  const first = pages[0];
  const originalPosition = useRef<ReadingPosition | null>(null);
  const requested = useRef<{ page: number; mode: LoadMode; bottom: boolean }>({ page: initialPage, mode: 'initial', bottom: false });
  const anchor = useRef<{ pid?: string; offset?: number; bottom?: boolean } | null>(null);

  const position = (): ReadingPosition | null => {
    const node = scroll.current;
    if (!node) return null;
    const top = node.getBoundingClientRect().top;
    const rows = node.querySelectorAll<HTMLElement>('[data-floor-page]');
    for (const row of rows) {
      const bounds = row.getBoundingClientRect();
      if (bounds.bottom > top) {
        return { page: Number(row.dataset.floorPage), pid: row.id.slice(5), offset: bounds.top - top, time: Date.now(), owner };
      }
    }
    return null;
  };

  const load = async (page: number, mode: LoadMode, bottom = false) => {
    if (mode === 'more' && (pending.current || !last?.hasMore)) return;
    const request = ++seq.current;
    pending.current = true;
    setLoading(mode);
    setError('');
    requested.current = { page, mode, bottom };
    try {
      let data;
      try {
        data = await getPostsByThread(id, page, false, owner || undefined);
        if (!data.posts.length && !owner && mode === 'initial') throw new Error('该帖暂无可见内容');
      } catch (err) {
        if (!uid || request !== seq.current) throw err;
        data = await getPostsByThread(id, page, true, owner || undefined);
      }
      if (request !== seq.current) return;
      if (!data.posts.length && !owner && mode !== 'more') throw new Error('该页暂无可见内容');
      if (data.authorId) setAuthor(data.authorId);
      if (mode !== 'more') {
        const previous = restore.current;
        anchor.current = previous || { pid: mode === 'initial' && !owner ? target || undefined : undefined, bottom };
        restore.current = null;
        setVisible(page);
      }
      setPages(previous => appendPosts(mode === 'more' ? previous : [], { ...data, page }));
    } catch (err) {
      if (request !== seq.current) return;
      if (mode === 'initial' && !owner && !restore.current) {
        try { await fallback(page); return; } catch { /* Keep retry controls if the browser is unavailable. */ }
      }
      setError(err instanceof Error ? err.message : '帖子加载失败');
    } finally {
      if (request === seq.current) { pending.current = false; setLoading(null); }
    }
  };

  useEffect(() => {
    const page = restore.current?.page || (owner ? 1 : initialPage);
    void load(page, 'initial');
    return () => { seq.current++; };
  }, [id, owner, initialPage]);

  useLayoutEffect(() => {
    const node = scroll.current;
    const next = anchor.current;
    if (!node || !next) return;
    anchor.current = null;
    const row = next.pid ? document.getElementById('post-' + next.pid) : null;
    if (row && next.offset !== undefined) {
      node.scrollTop += row.getBoundingClientRect().top - node.getBoundingClientRect().top - next.offset;
    } else if (row) row.scrollIntoView({ block: 'center' });
    else node.scrollTop = next.bottom ? node.scrollHeight : 0;
  }, [pages]);

  useLayoutEffect(() => () => {
    const pos = position();
    if (pos) saveView(cacheKey, pos);
  }, [cacheKey, owner]);

  const toggleOwner = () => {
    if (!owner) originalPosition.current = position();
    restore.current = owner ? originalPosition.current : null;
    seq.current++;
    setPages([]);
    setLoading('initial');
    setError('');
    setOwner(owner ? '' : author);
  };
  const onScroll = () => {
    const node = scroll.current;
    if (!node) return;
    const top = node.getBoundingClientRect().top;
    for (const section of node.querySelectorAll<HTMLElement>('[data-reader-page]')) {
      if (section.getBoundingClientRect().bottom > top + 4) {
        const current = Number(section.dataset.readerPage);
        if (current !== visible) setVisible(current);
        break;
      }
    }
    if (last?.hasMore && !error && !loading && node.scrollHeight - node.scrollTop <= node.clientHeight * 1.5) void load(last.page + 1, 'more');
  };
  const retry = () => {
    const { page, mode, bottom } = requested.current;
    return load(page, mode, bottom);
  };
  const jumpFailed = !!error && requested.current.mode === 'jump';
  const vote = useCallback((post: Post, value: number) => setPages(previous => previous.map(page => {
    const index = page.posts.findIndex(item => item.id === post.id);
    if (index < 0) return page;
    const posts = [...page.posts];
    posts[index] = { ...posts[index], likes: posts[index].likes + value };
    return { ...page, posts };
  })), []);

  const afterReply = async () => {
    if (!last || loading || owner) return;
    const request = ++seq.current;
    const fresh = await getPostsByThread(id, last.page);
    if (request !== seq.current || !fresh.posts.length) return;
    setPages(previous => appendPosts(previous.slice(0, -1), { ...fresh, page: last.page }));
  };

  return { scroll, pages, first, last, visible, author, owner, error, jumpFailed, loading, load, retry, toggleOwner, onScroll, vote, afterReply };
}
