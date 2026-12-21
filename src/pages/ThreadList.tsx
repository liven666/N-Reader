import { useI18n } from '../i18n';
import React, { useState, useEffect, useLayoutEffect, useRef, useMemo } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { DEFAULT_BOARDS } from "../services/hotBoards";
import { getBoardPage, BoardPage } from "../services/ngaApi";
import { activeNgaUser } from "../services/ngaCredentials";
import { ArrowLeft, Loader2, RefreshCw, Info } from "lucide-react";
import { LoadError } from '../components/ReaderFeedback';
import ThreadListEntry, { type SubBoardExpansions } from "../components/ThreadListEntry";
import { appendBoardThreads, groupBoardThreads } from "../utils/boardThreadGroups";
import { boardKeys, readBoardView, saveView } from '../services/viewState';

interface BoardState {
  data: BoardPage;
  page: number;
  expansions?: SubBoardExpansions;
  scrollTop: number;
  updatedAt: number;
}

export default function ThreadList() {
  const { t } = useI18n();
  const { id } = useParams<{ id: string }>();
  return id ? <BoardThreads key={id} id={id} /> : <div className="p-8 text-center">{t('板块不存在')}</div>;
}

function BoardThreads({ id }: { id: string; key?: string }) {
  const { t, feedback: translateStatus } = useI18n();
  const navigate = useNavigate();
  const { list: cacheKey, info: infoKey } = boardKeys(activeNgaUser(), id);
  const [initial] = useState(() => readBoardView<BoardState>(cacheKey));
  const [data, setData] = useState<BoardPage | null>(initial?.data || null);
  const [page, setPage] = useState(initial?.page || 1);
  const [expansions, setExpansions] = useState<SubBoardExpansions>(initial?.expansions || {});
  const [loading, setLoading] = useState(!initial);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [moreError, setMoreError] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);
  const requestSeq = useRef(0);
  const moreInFlight = useRef(false);
  const snapshotRef = useRef({ data, page, expansions });
  snapshotRef.current = { data, page, expansions };

  const saveState = () => {
    const snapshot = snapshotRef.current;
    if (!snapshot.data) return;
    saveView(cacheKey, { ...snapshot, scrollTop: scrollRef.current?.scrollTop || 0, updatedAt: Date.now() });
  };

  const refresh = async (force = true) => {
    const request = ++requestSeq.current;
    moreInFlight.current = false;
    setLoadingMore(false);
    setLoading(true);
    setError('');
    setMoreError('');
    try {
      const next = await getBoardPage(id, 1, force);
      if (request !== requestSeq.current) return;
      if (force) saveView(infoKey, null);
      saveView(cacheKey, null);
      setData(next);
      setPage(1);
      if (scrollRef.current) scrollRef.current.scrollTop = 0;
    } catch (err: any) {
      if (request === requestSeq.current) setError(err.message || t('加载失败'));
    } finally {
      if (request === requestSeq.current) setLoading(false);
    }
  };

  useEffect(() => {
    if (!initial) void refresh(false);
    return () => { requestSeq.current++; };
  }, []);

  useLayoutEffect(() => {
    if (initial && scrollRef.current) scrollRef.current.scrollTop = initial.scrollTop;
    return saveState;
  }, []);

  const loadMore = async () => {
    if (loading || moreInFlight.current || !data?.hasMore) return;
    moreInFlight.current = true;
    setLoadingMore(true);
    setMoreError('');
    const request = requestSeq.current;
    const nextPage = page + 1;
    try {
      const next = await getBoardPage(id, nextPage);
      if (request !== requestSeq.current) return;
      setData(previous => {
        if (!previous) return previous;
        const merged = appendBoardThreads(previous.threads, next.threads);
        return { ...previous, threads: merged.threads, hasMore: next.hasMore && merged.hasNew };
      });
      setPage(nextPage);
    } catch (err: any) {
      if (request === requestSeq.current) setMoreError(err.message || t('加载失败'));
    } finally {
      if (request === requestSeq.current) {
        moreInFlight.current = false;
        setLoadingMore(false);
      }
    }
  };

  const handleScroll = (event: React.UIEvent<HTMLDivElement>) => {
    const { scrollTop, scrollHeight, clientHeight } = event.currentTarget;
    if (!moreError && scrollHeight - scrollTop <= clientHeight * 1.5) void loadMore();
  };
  const boardName = data?.board.name || DEFAULT_BOARDS.find(board => board.id === id)?.name || t('板块详情');
  const groups = useMemo(() => groupBoardThreads(data?.threads || [], id), [data, id]);

  return (
    <div className="reader-page">
      <header className="reader-bar">
        <button aria-label={t('返回')} title={t('返回')} onClick={() => window.history.state?.idx > 0 ? navigate(-1) : navigate('/', {replace:true})} className="reader-icon"><ArrowLeft size={20} /></button>
        <h1 className="flex-1 min-w-0 text-base font-bold break-words leading-snug">{boardName}</h1>
        <Link to={`/board/${id}/info`} onClick={saveState} aria-label={t('板块信息')} title={t('板块信息')} className="reader-icon"><Info size={20} /></Link>
        <button aria-label={t('刷新板块')} title={t('刷新板块')} onClick={() => void refresh()} disabled={loading} className="reader-icon"><RefreshCw size={20} className={loading ? 'animate-spin' : ''} /></button>
      </header>
      <div ref={scrollRef} className="reader-scroll" onScroll={handleScroll}>
        {loading && !data && <div role="status" className="flex justify-center p-12"><Loader2 className="w-8 h-8 animate-spin text-amber-500" /></div>}
        {error && <LoadError error={error} retry={() => void refresh()} />}
        {data && <>
          <div className="reader-list">
            {groups.map(({ thread, children }) => {
              const expansion = expansions[thread.id];
              const expanded = expansion && expansion.boardId === thread.targetBoardId ? expansion.expanded : true;
              return <ThreadListEntry
                key={`${thread.id}:${thread.targetBoardId || ''}`}
                thread={thread}
                groupedThreads={thread.targetBoardId && thread.targetBoardId !== id ? children : undefined}
                expanded={expanded}
                onToggle={() => setExpansions(previous => ({ ...previous, [thread.id]: { boardId: thread.targetBoardId, expanded: !expanded } }))}
                onNavigate={saveState}
              />;
            })}
            {data.threads.length === 0 && <div className="p-8 text-center text-gray-500 text-sm">{t('暂无帖子')}</div>}
          </div>
          {loadingMore ? <div className="p-4 flex justify-center"><Loader2 size={20} className="animate-spin" /></div> : data.hasMore && <div className="p-4 text-center text-sm">
            {moreError && <p role="alert" className="text-red-600 mb-2">{translateStatus(moreError)}</p>}
            <button onClick={() => void loadMore()} className="text-amber-700 dark:text-amber-400 py-2">{moreError ? t('重试加载') : t('加载更多')}</button>
          </div>}
        </>}
      </div>
    </div>
  );
}
