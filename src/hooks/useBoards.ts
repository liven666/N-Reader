import { useI18n } from '../i18n';
import { useEffect, useMemo, useRef, useState } from 'react';
import { getCachedFavorBoards, getFavorBoards, toggleFavorBoard, type Board } from '../services/ngaApi';
import { readHotBoards, saveHotBoards, setHotBoardPinned } from '../services/hotBoards';
import { activeNgaUser } from '../services/ngaCredentials';
import { readStringList } from '../services/viewState';

const ORDER_KEY = 'nreader_favor_board_order';

export function useBoards(notify: (message: string, error?: boolean) => void) {
  const { t } = useI18n();
  const [uid] = useState(activeNgaUser);
  const [hot, setHot] = useState(readHotBoards);
  const [favorites, setFavorites] = useState(() => uid ? getCachedFavorBoards() : null);
  const [order, setOrder] = useState(() => readStringList(ORDER_KEY));
  const [loading, setLoading] = useState(Boolean(uid && !favorites));
  const [error, setError] = useState('');
  const [pending, setPending] = useState('');
  const busy = useRef(false);
  const seq = useRef(0);
  const sorted = useMemo(() => {
    const positions = new Map(order.map((id, index) => [id, index]));
    return [...(favorites || [])].sort((a, b) => (positions.get(a.id) ?? order.length) - (positions.get(b.id) ?? order.length));
  }, [favorites, order]);
  const favoriteIds = useMemo(() => new Set(sorted.map(board => board.id)), [sorted]);
  const hotIds = useMemo(() => new Set(hot.map(board => board.id)), [hot]);

  const refresh = async (force = true) => {
    if (!uid || busy.current) return;
    const request = ++seq.current;
    setLoading(true);
    setError('');
    try {
      const next = await getFavorBoards(force);
      if (seq.current === request) setFavorites(next);
    } catch (err) {
      if (seq.current === request) setError(err instanceof Error ? err.message : t('收藏加载失败'));
    } finally {
      if (seq.current === request) setLoading(false);
    }
  };

  useEffect(() => {
    if (!favorites) void refresh(false);
    return () => { seq.current++; };
  }, []);

  const toggleFavorite = async (board: Board) => {
    if (!uid || busy.current || loading || error) return;
    const existing = favoriteIds.has(board.id);
    busy.current = true;
    setPending(board.id);
    try {
      await toggleFavorBoard(board.id, existing ? 'del' : 'add');
      setFavorites(previous => existing ? (previous || []).filter(item => item.id !== board.id) : [...(previous || []), board]);
      notify(t(existing ? '已取消收藏：{0}' : '已收藏：{0}', board.name));
    } catch (err) {
      notify(err instanceof Error ? err.message : t('收藏失败'), true);
    } finally {
      busy.current = false;
      setPending('');
    }
  };

  const reorder = (boards: Board[]) => {
    const next = boards.map(board => board.id);
    try { localStorage.setItem(ORDER_KEY, JSON.stringify(next)); setOrder(next); }
    catch { notify(t('未能保存排序'), true); }
  };
  const saveHot = (boards: Board[]) => {
    try { setHot(saveHotBoards(boards)); return true; }
    catch { notify(t('未能保存热门板块'), true); return false; }
  };
  const toggleHot = (board: Board) => {
    const pinned = !hotIds.has(board.id);
    try {
      setHot(setHotBoardPinned(board, pinned));
      notify(t(pinned ? '已添加到首页热门：{0}' : '已移出首页热门：{0}', board.name));
    } catch { notify(t('未能保存热门板块'), true); }
  };

  const actions = (board: Board) => ({
    board, favorited: favoriteIds.has(board.id), pinned: hotIds.has(board.id), pending: pending === board.id,
    favoriteDisabled: !uid || loading || Boolean(error || pending),
    onFavorite: () => void toggleFavorite(board), onPin: () => toggleHot(board),
  });
  return { uid, favorites: sorted, hot, loading, pending, error, refresh, actions, reorder, saveHot };
}

export type BoardControls = ReturnType<typeof useBoards>;
