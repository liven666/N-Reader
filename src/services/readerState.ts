import type { Post, PostPage } from './ngaApi';
import { getCachedFavorThreads } from './ngaApi';
import { readStringList, readView, saveView } from './viewState';

export interface ReaderPage extends PostPage { page: number }
export interface ReadingPosition {
  page: number;
  pid: string;
  offset: number;
  time: number;
  owner: string;
}

export function readPosition(key: string) {
  const pos = readView<ReadingPosition>(key);
  return pos && Number.isFinite(pos.time) && pos.time <= Date.now() && Date.now() - pos.time < 1_800_000
    && Number.isSafeInteger(pos.page) && pos.page > 0 && Number.isFinite(pos.offset)
    && typeof pos.pid === 'string' && /^\d+$/.test(pos.pid)
    && typeof pos.owner === 'string' && /^\d*$/.test(pos.owner) ? pos : null;
}

export function appendPosts(pages: ReaderPage[], next: ReaderPage) {
  const seen = new Set(pages.flatMap(page => page.posts.map(post => post.id)));
  const posts = next.posts.filter(post => {
    if (seen.has(post.id)) return false;
    seen.add(post.id);
    return true;
  });
  if (!posts.length && pages.length) {
    const last = pages[pages.length - 1];
    return [...pages.slice(0, -1), { ...last, hasMore: false }];
  }
  return [...pages, { ...next, posts }];
}

export function bookmarkKnown(uid: string, id: string) {
  if (!uid) return false;
  return Boolean(getCachedFavorThreads()?.some(thread => thread.id === id))
    || readStringList('nreader_bookmarks_' + uid).includes(id)
    || Boolean(readView<{ rows: { id: string }[] }>('nreader_following_' + uid)?.rows?.some(row => row.id === id));
}

export function updateBookmark(uid: string, id: string, saved: boolean) {
  saveView('nreader_following_' + uid, null);
  const key = 'nreader_bookmarks_' + uid;
  const ids = new Set(readStringList(key));
  if (saved) ids.add(id); else ids.delete(id);
  try { localStorage.setItem(key, JSON.stringify([...ids])); } catch { /* NGA already confirmed the change. */ }
}

export function draftKey(uid: string, thread: string, target?: Pick<Post, 'id'>) {
  return `nreader_reply_${uid}_${thread}_${target?.id ?? 'thread'}`;
}
