import React, { useState, useEffect, useLayoutEffect, useRef } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { getBoard } from "../services/mockData";
import { getBoardPage, BoardPage } from "../services/ngaApi";
import { readNgaCredentials } from "../services/ngaCredentials";
import { ArrowLeft, Loader2, RefreshCw, Info } from "lucide-react";
import { isLoginRequiredError } from "../utils/authErrors";
import ThreadListEntry, { type SubBoardExpansions } from "../components/ThreadListEntry";
import { appendBoardThreads, groupBoardThreads } from "../utils/boardThreadGroups";

interface BoardState {
  data: BoardPage;
  page: number;
  expansions?: SubBoardExpansions;
  scrollTop: number;
  updatedAt: number;
}

function readBoardState(key: string): BoardState | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(key) || 'null');
    return saved?.data?.subBoards && Date.now() - saved.updatedAt < 300000 ? saved : null;
  } catch { return null; }
}

export default function ThreadList() {
  const { id } = useParams<{ id: string }>();
  return id ? <BoardThreads key={id} id={id} /> : <div className="p-8 text-center">板块不存在</div>;
}

function BoardThreads({ id }: { id: string; key?: string }) {
  const navigate = useNavigate();
  const cacheKey = `board_state_v2_${readNgaCredentials().uid || 'guest'}_${id}`;
  const [initial] = useState(() => readBoardState(cacheKey));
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
    try {
      sessionStorage.setItem(cacheKey, JSON.stringify({
        ...snapshot, scrollTop: scrollRef.current?.scrollTop || 0, updatedAt: Date.now(),
      }));
    } catch { /* Storage limits must not block navigation. */ }
  };

  const refresh = async () => {
    const request = ++requestSeq.current;
    moreInFlight.current = false;
    setLoadingMore(false);
    setLoading(true);
    setExpansions({});
    setError('');
    setMoreError('');
    sessionStorage.removeItem(cacheKey);
    sessionStorage.removeItem(`board_info_${readNgaCredentials().uid || 'guest'}_${id}`);
    try {
      const next = await getBoardPage(id, 1, true);
      if (request !== requestSeq.current) return;
      setData(next);
      setPage(1);
      if (scrollRef.current) scrollRef.current.scrollTop = 0;
    } catch (err: any) {
      if (request === requestSeq.current) setError(err.message || '加载失败');
    } finally {
      if (request === requestSeq.current) setLoading(false);
    }
  };

  useEffect(() => {
    if (!initial) void refresh();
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
      if (request === requestSeq.current) setMoreError(err.message || '加载失败');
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
  const boardName = data?.board.name || getBoard(id)?.name || '板块详情';
  const groups = groupBoardThreads(data?.threads || [], id);

  return (
    <div className="flex flex-col h-full min-h-0 overflow-hidden bg-[#FFF9E6] dark:bg-zinc-950">
      <header className="shrink-0 z-10 bg-[#FFFDF5] dark:bg-zinc-900 border-b border-gray-200 dark:border-zinc-800 px-3 py-2 flex items-center gap-2">
        <button aria-label="返回" title="返回" onClick={() => navigate(-1)} className="p-2 shrink-0"><ArrowLeft size={20} /></button>
        <h1 className="flex-1 min-w-0 text-base font-bold break-words leading-snug">{boardName}</h1>
        <Link to={`/board/${id}/info`} onClick={saveState} aria-label="板块信息" title="板块信息" className="p-2 shrink-0 rounded-md hover:bg-[#FDF4D4] dark:hover:bg-zinc-800"><Info size={20} /></Link>
        <button aria-label="刷新板块" title="刷新板块" onClick={() => void refresh()} disabled={loading} className="p-2 shrink-0 disabled:opacity-50"><RefreshCw size={20} className={loading ? 'animate-spin' : ''} /></button>
      </header>
      <div ref={scrollRef} className="reader-scroll" onScroll={handleScroll}>
        {loading ? <div role="status" className="flex justify-center p-12"><Loader2 className="w-8 h-8 animate-spin text-amber-500" /></div> : error ? (
          <div className="p-8 text-center text-sm space-y-4">
            <p role="alert" className="text-red-600">加载失败: {error}</p>
            {isLoginRequiredError(error) ? <Link to="/profile" className="text-amber-700 underline">去登录</Link> : <button onClick={() => void refresh()} className="text-amber-700 underline">重试</button>}
          </div>
        ) : data && <>
          <div className="divide-y divide-gray-100 dark:divide-zinc-800/50">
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
            {data.threads.length === 0 && <div className="p-8 text-center text-gray-500 text-sm">暂无帖子</div>}
          </div>
          {loadingMore ? <div className="p-4 flex justify-center"><Loader2 size={20} className="animate-spin" /></div> : data.hasMore && <div className="p-4 text-center text-sm">
            {moreError && <p role="alert" className="text-red-600 mb-2">{moreError}</p>}
            <button onClick={() => void loadMore()} className="text-amber-700 dark:text-amber-400 py-2">{moreError ? '重试加载' : '加载更多'}</button>
          </div>}
        </>}
      </div>
    </div>
  );
}
