import type { BoardPage } from './ngaApi';

export const boardKeys = (uid: string, id: string) => ({
  list: `board_state_v3_${uid || 'guest'}_${id}`,
  info: `board_info_${uid || 'guest'}_${id}`,
});

export function readView<T>(key: string): T | null {
  try { return JSON.parse(sessionStorage.getItem(key) || 'null'); } catch { return null; }
}

export function readBoardView<T extends { data: BoardPage; updatedAt: number }>(key: string): T | null {
  const saved = readView<T>(key);
  return saved?.data?.board && Array.isArray(saved.data.subBoards) && Array.isArray(saved.data.threads)
    && Date.now() - saved.updatedAt < 300_000 ? saved : null;
}

export function saveView(key: string, value: unknown) {
  try {
    if (value == null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, JSON.stringify(value));
  } catch { /* Storage limits must not block navigation. */ }
}

export function clearReaderViews({ includeDrafts = false } = {}) {
  try {
    for (const key of Object.keys(sessionStorage)) {
      if (/^(board_state_v\d+_|board_info_|nreader_(?:search_state|forum_view_|saved_view|following_|thread_view_))/.test(key)
        || (includeDrafts && key.startsWith('nreader_reply_'))) {
        sessionStorage.removeItem(key);
      }
    }
  } catch { /* Best effort for browsers with restricted storage. */ }
}

export function readStringList(key: string): string[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(parsed) ? parsed.filter(item => typeof item === 'string') : [];
  } catch { return []; }
}
