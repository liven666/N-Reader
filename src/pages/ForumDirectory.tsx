import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ChevronsDown, ChevronsUp, Loader2, RefreshCw, Search, X } from 'lucide-react';
import { getCachedFavorBoards, getFavorBoards, toggleFavorBoard, type Board } from '../services/ngaApi';
import { filterForumCatalog, getCachedForumCatalog, getForumCatalog, type ForumCatalog } from '../services/forumCatalog';
import { readNgaCredentials } from '../services/ngaCredentials';
import { readHotBoards, setHotBoardPinned } from '../services/hotBoards';
import ForumBoardRow from '../components/ForumBoardRow';
import ForumCategoryDrawer from '../components/ForumCategoryDrawer';
import { isLoginRequiredError } from '../utils/authErrors';
import BoardList from './BoardList';

const EXPANSIONS_KEY = 'nreader_forum_drawers_v1';

function readExpansions(): Record<string, boolean> {
  try {
    const saved = JSON.parse(sessionStorage.getItem(EXPANSIONS_KEY) || '{}');
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return {};
    return Object.fromEntries(Object.entries(saved).filter(([, value]) => typeof value === 'boolean')) as Record<string, boolean>;
  } catch { return {}; }
}

export default function ForumDirectory() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const categoryId = params.get('category') || 'saved';
  const savedView = ['saved', 'all', 'favorites', 'hot'].includes(categoryId);
  const query = savedView ? '' : params.get('q') || '';
  const [catalog, setCatalog] = useState<ForumCatalog | null>(getCachedForumCatalog);
  const [loading, setLoading] = useState(!catalog);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [hotBoards, setHotBoards] = useState(readHotBoards);
  const [expansions, setExpansions] = useState<Record<string, boolean>>(readExpansions);
  const credentials = readNgaCredentials();
  const loggedIn = Boolean(credentials.uid && credentials.cid);
  const [favorBoards, setFavorBoards] = useState<Board[]>(getCachedFavorBoards() || []);
  const [favorLoading, setFavorLoading] = useState(loggedIn && !savedView);
  const [favorError, setFavorError] = useState('');
  const [pending, setPending] = useState<string | null>(null);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const requestSeq = useRef(0);
  const favorSeq = useRef(0);
  const favorBusy = useRef(false);
  const mounted = useRef(true);
  const scroller = useRef<HTMLDivElement>(null);
  const activeTab = useRef<HTMLButtonElement>(null);
  const focusTab = useRef(false);
  const viewKey = `nreader_forum_view_${categoryId}_${query}`;

  const refresh = async (force = true) => {
    const request = ++requestSeq.current;
    setRefreshing(true);
    setLoading(!catalog);
    setError('');
    try {
      const next = await getForumCatalog(force);
      if (request === requestSeq.current) setCatalog(next);
    } catch (err: any) {
      if (request === requestSeq.current) setError(err.message || '目录加载失败');
    } finally {
      if (request === requestSeq.current) { setLoading(false); setRefreshing(false); }
    }
  };

  const refreshFavorites = async () => {
    if (!loggedIn) return;
    const request = ++favorSeq.current;
    setFavorLoading(true);
    setFavorError('');
    try {
      const boards = await getFavorBoards(true);
      if (mounted.current && request === favorSeq.current) setFavorBoards(boards);
    } catch (err: any) {
      if (mounted.current && request === favorSeq.current) setFavorError(err.message || '收藏加载失败');
    } finally {
      if (mounted.current && request === favorSeq.current) setFavorLoading(false);
    }
  };

  useEffect(() => {
    mounted.current = true;
    void refresh(false);
    return () => { mounted.current = false; requestSeq.current++; favorSeq.current++; };
  }, []);

  useEffect(() => {
    if (savedView) return;
    setHotBoards(readHotBoards());
    void refreshFavorites();
  }, [savedView]);

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(null), 3500);
    return () => clearTimeout(timer);
  }, [message]);

  useEffect(() => {
    try { sessionStorage.setItem(EXPANSIONS_KEY, JSON.stringify(expansions)); } catch { /* Drawers also work when storage is full. */ }
  }, [expansions]);

  useLayoutEffect(() => {
    if (!catalog || !scroller.current) return;
    try { scroller.current.scrollTop = Number(sessionStorage.getItem(viewKey)) || 0; } catch { scroller.current.scrollTop = 0; }
  }, [viewKey, Boolean(catalog)]);

  const saveScroll = () => {
    try { sessionStorage.setItem(viewKey, String(scroller.current?.scrollTop || 0)); } catch { /* Navigation must not depend on storage. */ }
  };
  const updateFilter = (key: 'q' | 'category', value: string) => {
    saveScroll();
    setParams(previous => {
      const next = new URLSearchParams(previous);
      if (value) next.set(key, value); else next.delete(key);
      if (key === 'category') next.delete('q');
      return next;
    }, { replace: true });
  };
  const favoriteIds = new Set<string>(favorBoards.map((board: Board) => board.id));
  const hotIds = new Set<string>(hotBoards.map((board: Board) => board.id));
  const categories = catalog?.categories || [];
  const activeCategory = savedView ? 'saved' : categories.some(category => category.id === categoryId) ? categoryId : categories[0]?.id || categoryId;
  const contexts = new Map<string, string>(categories.flatMap(category => category.sections.flatMap(section => section.boards.map(board => [board.id, section.name === category.name ? category.name : `${category.name} / ${section.name}`] as const))));
  const sections = filterForumCatalog(categories, query, activeCategory, favoriteIds);
  const resultCount = sections.reduce((total, section) => total + section.boards.length, 0);
  const groupedView = !query.trim();
  const selectedCategory = categories.find(category => category.id === activeCategory);
  const subGroups = selectedCategory?.sections.filter(section => section.name !== selectedCategory.name) || [];
  const anyExpanded = subGroups.some(section => expansions[section.id]);
  const toggleDrawer = (id: string, initial = false) => setExpansions(previous => ({ ...previous, [id]: !(previous[id] ?? initial) }));
  const toggleAll = () => setExpansions(previous => ({ ...previous, ...Object.fromEntries(subGroups.map(section => [section.id, !anyExpanded])) }));
  const views = [{ id: 'saved', name: '收藏/热门' }, ...categories];

  useEffect(() => {
    activeTab.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    if (focusTab.current) { activeTab.current?.focus({ preventScroll: true }); focusTab.current = false; }
  }, [activeCategory, categories.length]);

  const toggleFavorite = async (board: Board) => {
    if (!loggedIn || favorBusy.current || favorLoading || favorError) return;
    const existing = favoriteIds.has(board.id);
    favorBusy.current = true;
    setPending(board.id);
    try {
      await toggleFavorBoard(board.id, existing ? 'del' : 'add');
      if (!mounted.current) return;
      setFavorBoards(previous => existing ? previous.filter(item => item.id !== board.id) : [...previous, board]);
      setMessage({ text: existing ? `已取消收藏：${board.name}` : `已收藏：${board.name}`, error: false });
    } catch (err: any) {
      if (mounted.current) setMessage({ text: err.message || '收藏失败', error: true });
    } finally {
      favorBusy.current = false;
      if (mounted.current) setPending(null);
    }
  };
  const toggleHot = (board: Board) => {
    const pinned = !hotIds.has(board.id);
    try {
      setHotBoards(setHotBoardPinned(board, pinned));
      setMessage({ text: `${pinned ? '已添加到首页热门' : '已移出首页热门'}：${board.name}`, error: false });
    } catch {
      setMessage({ text: '本地保存失败，请重试', error: true });
    }
  };

  const renderRow = (board: Board, subtitle?: string) => <ForumBoardRow key={board.id} board={board} subtitle={subtitle} favorited={favoriteIds.has(board.id)} pinned={hotIds.has(board.id)} pending={pending === board.id}
    favoriteDisabled={!loggedIn || favorLoading || Boolean(favorError) || pending !== null} onFavorite={() => void toggleFavorite(board)} onPin={() => toggleHot(board)} onNavigate={saveScroll} />;

  const tabs = <div className="shrink-0 bg-[#FFFDF5] dark:bg-zinc-900">
    <nav role="tablist" aria-label="论坛分区" className="flex gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden border-b border-gray-200 dark:border-zinc-800 px-2"
      onKeyDown={event => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        const index = views.findIndex(view => view.id === activeCategory);
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? views.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + views.length) % views.length;
        focusTab.current = true;
        updateFilter('category', views[next].id);
      }}>
      {views.map(view => <button key={view.id} ref={activeCategory === view.id ? activeTab : undefined} type="button" role="tab" aria-selected={activeCategory === view.id} tabIndex={activeCategory === view.id ? 0 : -1} onClick={() => { focusTab.current = true; updateFilter('category', view.id); }}
        className={`shrink-0 whitespace-nowrap border-b-2 px-3 py-3 text-sm font-medium ${activeCategory === view.id ? 'border-amber-500 text-amber-700 dark:text-amber-400' : 'border-transparent text-gray-500 dark:text-gray-400'}`}>{view.name}</button>)}
      {loading && <span role="status" aria-label="正在加载论坛分类" className="flex items-center px-2"><Loader2 size={16} className="animate-spin text-gray-400" /></span>}
    </nav>
    {savedView && error && <div role="alert" className="flex items-center gap-2 px-4 py-2 text-xs text-red-600"><span>分类加载失败：{error}</span><button type="button" onClick={() => void refresh()} className="underline">重试</button></div>}
  </div>;

  if (savedView) return <BoardList forumTabs={tabs} directoryHref={`/forums?category=${categories[0]?.id || 'other'}`} catalogBoards={filterForumCatalog(categories, '').flatMap(section => section.boards)} />;

  return <div className="flex h-full min-h-0 flex-col overflow-hidden bg-[#FFF9E6] dark:bg-zinc-950">
    <header className="shrink-0 flex items-center gap-2 border-b border-gray-200 dark:border-zinc-800 bg-[#FFFDF5] dark:bg-zinc-900 px-3 py-2">
      <button type="button" aria-label="返回" title="返回" onClick={() => window.history.state?.idx > 0 ? navigate(-1) : navigate('/')} className="p-2 shrink-0"><ArrowLeft size={20} /></button>
      <h1 className="flex-1 min-w-0 text-lg font-bold">论坛专区</h1>
      {groupedView && subGroups.length > 0 && <button type="button" aria-label={anyExpanded ? '收起全部分组' : '展开全部分组'} title={anyExpanded ? '收起全部分组' : '展开全部分组'} onClick={toggleAll} className="p-2 shrink-0">
        {anyExpanded ? <ChevronsUp size={20} /> : <ChevronsDown size={20} />}
      </button>}
      <button type="button" aria-label="刷新论坛目录" title="刷新论坛目录" disabled={refreshing} onClick={() => void refresh()} className="p-2 shrink-0 disabled:opacity-40"><RefreshCw size={20} className={refreshing ? 'animate-spin' : ''} /></button>
    </header>
    <div className="shrink-0 bg-[#FFFDF5] dark:bg-zinc-900 px-4 py-3">
      <div className="flex items-center gap-2 rounded-md border border-gray-200 dark:border-zinc-700 bg-[#FFF9E6] dark:bg-zinc-800 px-3">
        <Search size={17} className="shrink-0 text-gray-400" />
        <input type="search" aria-label="搜索论坛专区" placeholder="搜索专区名称或 ID" value={query} onChange={event => updateFilter('q', event.target.value)} className="h-10 w-full min-w-0 bg-transparent text-sm outline-none [&::-webkit-search-cancel-button]:appearance-none" />
        {query && <button type="button" aria-label="清空专区搜索" title="清空专区搜索" onClick={() => updateFilter('q', '')} className="flex h-9 w-8 shrink-0 items-center justify-center text-gray-400"><X size={17} /></button>}
      </div>
    </div>
    {tabs}
    <div ref={scroller} className="reader-scroll pb-4">
      {!loggedIn ? <div className="border-b border-gray-200 dark:border-zinc-800 px-4 py-3 text-xs text-gray-500"><Link to="/profile" className="text-amber-700 dark:text-amber-400 underline">登录</Link>后可同步论坛收藏</div> : favorError ? <div role="alert" className="flex flex-wrap items-center gap-2 px-4 py-3 text-xs text-red-600">
        <span>收藏加载失败：{favorError}</span>{isLoginRequiredError(favorError) ? <Link to="/profile" className="underline">去登录</Link> : <button type="button" onClick={() => void refreshFavorites()} className="underline">重试</button>}
      </div> : favorLoading && <p role="status" className="px-4 py-2 text-xs text-gray-500">正在同步收藏…</p>}
      {error && <div role="alert" className="flex flex-wrap items-center gap-2 px-4 py-3 text-xs text-red-600"><span>{catalog ? '目录更新失败' : '目录加载失败'}：{error}</span><button type="button" onClick={() => void refresh()} className="underline">重试</button></div>}
      {query.trim() && catalog && <p className="px-4 py-3 text-xs text-gray-500" role="status">搜索结果 · {resultCount}</p>}
      {loading ? <div role="status" aria-label="正在加载论坛目录" className="flex justify-center p-12"><Loader2 className="animate-spin text-amber-500" size={28} /></div> : <>
        {groupedView ? <>
          {selectedCategory && <h2 className="border-b border-gray-200 dark:border-zinc-800 px-4 py-3 text-sm font-semibold">{selectedCategory.name}<span className="ml-2 text-xs font-normal text-gray-500">{resultCount}</span></h2>}
          {selectedCategory?.sections.map(section => section.name === selectedCategory.name ? <div key={section.id}>{section.boards.map(board => renderRow(board))}</div>
            : <ForumCategoryDrawer key={section.id} nested name={section.name} count={section.boards.length} expanded={expansions[section.id] ?? false} onToggle={() => toggleDrawer(section.id)}>
              {section.boards.map(board => renderRow(board))}
            </ForumCategoryDrawer>)}
        </> : sections.map(section => <section key={section.id} aria-label={section.name}>
          <h2 className="sr-only">{section.name}</h2>
          {section.boards.map(board => renderRow(board, query.trim() ? contexts.get(board.id) : undefined))}
        </section>)}
        {!resultCount && catalog && <p className="py-12 text-center text-sm text-gray-500">{query.trim() ? '没有找到相关专区' : '暂无专区'}</p>}
      </>}
    </div>
    {message && <div role={message.error ? 'alert' : 'status'} className={`absolute bottom-20 left-4 right-4 z-20 flex items-center gap-2 rounded-md border px-3 py-2 text-sm shadow-md ${message.error ? 'border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300' : 'border-amber-200 bg-[#FFFDF5] text-gray-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-gray-100'}`}>
      <span className="min-w-0 flex-1 break-words">{message.text}</span><button type="button" aria-label="关闭提示" title="关闭提示" onClick={() => setMessage(null)} className="shrink-0 p-1"><X size={16} /></button>
    </div>}
  </div>;
}
