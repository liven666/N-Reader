import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ChevronDown, ChevronRight, Loader2, RefreshCw } from "lucide-react";
import { BoardPage, getBoardPage, setSubBoardSelected, SubBoard } from "../services/ngaApi";
import { readNgaCredentials } from "../services/ngaCredentials";
import { isLoginRequiredError } from "../utils/authErrors";
import BoardHeader from "../components/BoardHeader";
import BoardIcon from "../components/BoardIcon";

interface InfoState {
  data: BoardPage;
  headerOpen: boolean;
  headerContent: string | null;
  subBoardsOpen: boolean;
  scrollTop: number;
  updatedAt: number;
}

function readInfoState(key: string): InfoState | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(key) || 'null');
    return saved?.data?.subBoards && Date.now() - saved.updatedAt < 300000 ? saved : null;
  } catch { return null; }
}

export default function BoardInfo() {
  const { id } = useParams<{ id: string }>();
  return id ? <InfoPage key={id} id={id} /> : <div className="p-8 text-center">板块不存在</div>;
}

function InfoPage({ id }: { id: string; key?: string }) {
  const navigate = useNavigate();
  const uid = readNgaCredentials().uid || 'guest';
  const cacheKey = `board_info_${uid}_${id}`;
  const listCacheKey = `board_state_v2_${uid}_${id}`;
  const [initial] = useState(() => readInfoState(cacheKey));
  const [data, setData] = useState<BoardPage | null>(initial?.data || null);
  const [headerOpen, setHeaderOpen] = useState(initial?.headerOpen ?? true);
  const [headerContent, setHeaderContent] = useState<string | null>(initial?.headerContent ?? null);
  const [subBoardsOpen, setSubBoardsOpen] = useState(initial?.subBoardsOpen ?? true);
  const [loading, setLoading] = useState(!initial);
  const [error, setError] = useState('');
  const [pendingSubBoard, setPendingSubBoard] = useState<string | null>(null);
  const [selectionError, setSelectionError] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);
  const requestSeq = useRef(0);
  const selectionInFlight = useRef(false);
  const snapshotRef = useRef({ data, headerOpen, headerContent, subBoardsOpen });
  snapshotRef.current = { data, headerOpen, headerContent, subBoardsOpen };

  const saveState = () => {
    if (snapshotRef.current.data) sessionStorage.setItem(cacheKey, JSON.stringify({
      ...snapshotRef.current, scrollTop: scrollRef.current?.scrollTop || 0, updatedAt: Date.now(),
    }));
  };

  const loadInfo = async (force = false) => {
    const request = ++requestSeq.current;
    setLoading(true);
    setError('');
    try {
      const next = await getBoardPage(id, 1, force);
      if (request !== requestSeq.current) return;
      setData(next);
      setHeaderContent(null);
    } catch (err: any) {
      if (request === requestSeq.current) setError(err.message || '板块信息加载失败');
    } finally {
      if (request === requestSeq.current) setLoading(false);
    }
  };

  useEffect(() => {
    if (!initial) void loadInfo();
    return () => { requestSeq.current++; };
  }, []);

  useLayoutEffect(() => {
    if (initial && scrollRef.current) scrollRef.current.scrollTop = initial.scrollTop;
    return saveState;
  }, []);

  const toggleSubBoard = async (subBoard: SubBoard, selected: boolean) => {
    if (selectionInFlight.current) return;
    selectionInFlight.current = true;
    const request = ++requestSeq.current;
    setPendingSubBoard(subBoard.id);
    setSelectionError('');
    let saved = false;
    try {
      await setSubBoardSelected(id, subBoard, selected);
      saved = true;
      sessionStorage.removeItem(listCacheKey);
      sessionStorage.removeItem(cacheKey);
      if (request !== requestSeq.current) return;
      setData(previous => previous && { ...previous, subBoards: previous.subBoards.map(item => item.id === subBoard.id ? { ...item, selected } : item) });
      const next = await getBoardPage(id, 1, true);
      if (request === requestSeq.current) setData(next);
    } catch (err: any) {
      if (request === requestSeq.current) setSelectionError(`${saved ? '设置已保存，刷新失败: ' : ''}${err.message || '子板块设置失败'}`);
    } finally {
      selectionInFlight.current = false;
      if (request === requestSeq.current) setPendingSubBoard(null);
    }
  };

  const goBack = () => {
    if (Number(window.history.state?.idx || 0) > 0) navigate(-1);
    else navigate(`/board/${id}`, { replace: true });
  };

  return (
    <div className="flex flex-col h-full min-h-0 overflow-hidden bg-[#FFF9E6] dark:bg-zinc-950">
      <header className="shrink-0 z-10 bg-[#FFFDF5] dark:bg-zinc-900 border-b border-gray-200 dark:border-zinc-800 px-3 py-2 flex items-center gap-2">
        <button aria-label="返回" title="返回" onClick={goBack} className="p-2 shrink-0"><ArrowLeft size={20} /></button>
        <h1 className="flex-1 text-base font-bold">板块信息</h1>
        <button aria-label="刷新板块信息" title="刷新板块信息" onClick={() => void loadInfo(true)} disabled={loading || pendingSubBoard !== null} className="p-2 shrink-0 disabled:opacity-50"><RefreshCw size={20} className={loading ? 'animate-spin' : ''} /></button>
      </header>
      <div ref={scrollRef} className="reader-scroll">
        {loading ? <div role="status" className="flex justify-center p-12"><Loader2 className="w-8 h-8 animate-spin text-amber-500" /></div> : error ? <div className="p-8 text-center text-sm space-y-4">
          <p role="alert" className="text-red-600">加载失败: {error}</p>
          {isLoginRequiredError(error) ? <Link to="/profile" className="text-amber-700 underline">去登录</Link> : <button onClick={() => void loadInfo(true)} className="text-amber-700 underline">重试</button>}
        </div> : data && <>
          <h2 className="px-4 py-4 text-base font-semibold break-words border-b border-gray-200 dark:border-zinc-800">{data.board.name || '板块详情'}</h2>
          {(data.header || data.headerThreadId) && <BoardHeader key={`${id}:${data.headerThreadId}`} content={data.header} threadId={data.headerThreadId} open={headerOpen} setOpen={setHeaderOpen} postContent={headerContent} setPostContent={setHeaderContent} />}
          {data.subBoards.length > 0 && <section className="border-b border-gray-200 dark:border-zinc-800">
            <button aria-expanded={subBoardsOpen} aria-controls="sub-board-list" onClick={() => setSubBoardsOpen(!subBoardsOpen)} className="flex items-center justify-between w-full px-4 py-3 text-sm font-medium">
              <span>子板块 <span className="text-gray-500">{data.subBoards.length}</span></span>
              {subBoardsOpen ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
            </button>
            {subBoardsOpen && <div id="sub-board-list" className="divide-y divide-gray-200/60 dark:divide-zinc-800">
              {data.subBoards.map(subBoard => <div key={subBoard.id} className="flex items-center gap-2 px-4">
                <Link to={`/board/${subBoard.id}`} onClick={saveState} className="flex flex-1 min-w-0 items-center gap-2 py-3">
                  <BoardIcon board={subBoard} className="w-8 h-8" />
                  <div className="min-w-0 flex-1"><span className="block text-sm font-medium break-words">{subBoard.name}</span>{subBoard.description && <span className="block text-xs text-gray-500 break-words">{subBoard.description}</span>}</div>
                  <ChevronRight size={16} className="shrink-0 text-gray-400" />
                </Link>
                {subBoard.selectable && <label className="min-w-11 min-h-11 shrink-0 flex items-center justify-center cursor-pointer">
                  {pendingSubBoard === subBoard.id ? <Loader2 size={18} className="animate-spin" /> : <input type="checkbox" aria-label={`显示${subBoard.name}的主题`} checked={subBoard.selected} disabled={pendingSubBoard !== null} onChange={event => void toggleSubBoard(subBoard, event.target.checked)} className="w-5 h-5 accent-amber-600" />}
                </label>}
              </div>)}
            </div>}
            {selectionError && <p role="alert" className="px-4 pb-3 text-sm text-red-600">{selectionError}</p>}
          </section>}
          {!data.header && !data.headerThreadId && data.subBoards.length === 0 && <p className="p-8 text-center text-sm text-gray-500">暂无板头与子板块信息</p>}
        </>}
      </div>
    </div>
  );
}
