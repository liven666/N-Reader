import { useI18n } from '../i18n';
import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ChevronsDown, ChevronsUp, Loader2, RefreshCw, Search, X } from 'lucide-react';
import { appLogo as logo } from '../config/appInfo';
import { filterForumCatalog, getCachedForumCatalog, getForumCatalog } from '../services/forumCatalog';
import { resolveHotBoards } from '../services/hotBoards';
import { readView, saveView } from '../services/viewState';
import { useBoards } from '../hooks/useBoards';
import { LoadError, LoginLink, useNotice } from '../components/ReaderFeedback';
import ForumBoardRow from '../components/ForumBoardRow';
import ForumCategoryDrawer from '../components/ForumCategoryDrawer';
import BoardList from './BoardList';

const ThreadSearch = lazy(() => import('./ThreadSearch'));
const EXPANSIONS_KEY = 'nreader_forum_drawers_v1';

export default function ForumDirectory() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [params, setParams] = useSearchParams();
  const categoryId = params.get('category') || 'saved';
  const saved = ['saved', 'all', 'favorites', 'hot'].includes(categoryId);
  const searching = pathname === '/search' || (saved && params.has('q'));
  const picking = pathname === '/forums' && !saved;
  const query = params.get('q') || '';
  const [catalog, setCatalog] = useState(getCachedForumCatalog);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [expansions, setExpansions] = useState(() => readView<Record<string, boolean>>(EXPANSIONS_KEY) || {});
  const { notify, feedback } = useNotice();
  const controls = useBoards(notify);
  const seq = useRef(0);
  const scroller = useRef<HTMLDivElement>(null);
  const activeTab = useRef<HTMLButtonElement>(null);
  const focusTab = useRef(false);

  const refresh = async (force: boolean) => {
    const request = ++seq.current;
    setRefreshing(true);
    setError('');
    try {
      const next = await getForumCatalog(force);
      if (request === seq.current) setCatalog(next);
    } catch (err) {
      if (request === seq.current) setError(err instanceof Error ? err.message : t('目录加载失败'));
    } finally {
      if (request === seq.current) setRefreshing(false);
    }
  };

  useEffect(() => {
    void refresh(false);
    return () => { seq.current++; };
  }, []);
  useEffect(() => saveView(EXPANSIONS_KEY, expansions), [expansions]);

  const categories = catalog?.categories;
  const selected = saved ? undefined : categories?.find(category => category.id === categoryId) || categories?.[0];
  const active = selected?.id || (saved ? 'saved' : categoryId);
  const views = [{ id: 'saved', name: t('收藏/热门') }, ...categories || []];
  const groups = selected?.sections.filter(section => section.name !== selected.name) || [];
  const anyExpanded = groups.some(section => expansions[section.id]);
  const toggleAll = () => setExpansions(previous => ({
    ...previous, ...Object.fromEntries(groups.map(section => [section.id, !anyExpanded])),
  }));
  const { byId, contexts } = useMemo(() => {
    const byId = new Map<string, (typeof controls.hot)[number]>();
    const contexts = new Map<string, string>();
    for (const category of categories || []) for (const section of category.sections) for (const board of section.boards) {
      if (byId.has(board.id)) continue;
      byId.set(board.id, board);
      contexts.set(board.id, section.name === category.name ? category.name : `${category.name} / ${section.name}`);
    }
    return { byId, contexts };
  }, [categories]);
  const hot = useMemo(() => resolveHotBoards(controls.hot, byId), [controls.hot, byId]);
  const matches = useMemo(() => !searching && query.trim()
    ? filterForumCatalog(categories || [], query).flatMap(section => section.boards) : [], [categories, query, searching]);

  useLayoutEffect(() => {
    if (searching || !catalog) return;
    const node = activeTab.current;
    node?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    if (focusTab.current) { node?.focus({ preventScroll: true }); focusTab.current = false; }
  }, [active, catalog, searching]);

  useLayoutEffect(() => {
    const node = scroller.current;
    if (!node || !catalog || saved || searching) return;
    const key = 'nreader_forum_view_' + active;
    const previous = readView<{ query: string; top: number }>(key);
    node.scrollTop = previous?.query === query ? previous.top : 0;
    return () => saveView(key, { query, top: node.scrollTop });
  }, [active, saved, searching, query, Boolean(catalog)]);

  const choose = (category: string) => {
    focusTab.current = true;
    setParams({ category }, { replace: true });
  };
  const back = () => window.history.state?.idx > 0 ? navigate(-1) : navigate('/', { replace: true });
  const searchIcon = <Search size={21} />;
  const spinner = <div role="status" aria-label={t('正在加载')} className="grid place-items-center p-8"><Loader2 size={22} className="animate-spin text-amber-600" /></div>;

  if (searching) return <Suspense fallback={spinner}>
    <ThreadSearch controls={controls} hot={hot} categories={categories || []} onBack={back} />
    {feedback}
  </Suspense>;

  return <div className="reader-page">
    <header className="reader-bar border-b-0">
      {picking ? <button aria-label={t('返回')} title={t('返回')} className="reader-icon" onClick={back}><ArrowLeft size={21} /></button>
        : <img src={logo} alt="" className="ml-1 h-8 w-8 rounded-lg" />}
      <h1 className="min-w-0 flex-1 text-xl font-bold">{picking ? t('论坛专区') : 'N-Reader'}</h1>
      {!saved && !query && !!groups.length && <button aria-label={anyExpanded ? t('收起全部分组') : t('展开全部分组')}
        title={anyExpanded ? t('收起全部分组') : t('展开全部分组')} onClick={toggleAll} className="reader-icon">
        {anyExpanded ? <ChevronsUp size={20} /> : <ChevronsDown size={20} />}
      </button>}
      <button className="reader-icon" aria-label={t('刷新论坛目录')} title={t('刷新论坛目录')}
        disabled={refreshing || controls.loading || !!controls.pending} onClick={() => { void refresh(true); void controls.refresh(); }}>
        <RefreshCw size={19} className={refreshing || controls.loading ? 'animate-spin' : ''} />
      </button>
      {!picking && <Link className="reader-icon" to="/search" aria-label={t('搜索板块或帖子')} title={t('搜索板块或帖子')}>{searchIcon}</Link>}
    </header>
    <nav role="tablist" aria-label={t('论坛分区')} className="reader-tabs" onKeyDown={event => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      const index = views.findIndex(view => view.id === active);
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? views.length - 1
        : (index + (event.key === 'ArrowRight' ? 1 : -1) + views.length) % views.length;
      choose(views[next].id);
    }}>
      {views.map(view => <button key={view.id} ref={active === view.id ? activeTab : undefined} role="tab"
        aria-selected={active === view.id} tabIndex={active === view.id ? 0 : -1}
        className="reader-tab" onClick={() => choose(view.id)}>{view.name}</button>)}
    </nav>
    {error && <div role="alert" className="flex items-center justify-between gap-2 px-4 text-xs text-red-600">
      {catalog ? t('目录更新失败，正在使用缓存') : t('目录加载失败')}<button className="reader-action" onClick={() => void refresh(true)}>{t('重试')}</button>
    </div>}
    {saved ? <BoardList controls={controls} hotBoards={hot} contexts={contexts}
      directoryHref={`/forums?category=${categories?.[0]?.id || 'other'}`} /> : <>
      {(picking || params.has('q')) && <div className="px-4 py-2">
        <div className="reader-input">
          <Search size={17} />
          <input type="search" aria-label={t('搜索论坛专区')} placeholder={t('搜索专区名称或 ID')} value={query}
            onChange={event => setParams({ category: active, q: event.target.value }, { replace: true })} />
          {query && <button aria-label={t('清空专区搜索')} title={t('清空专区搜索')} className="p-2" onClick={() => choose(active)}><X size={17} /></button>}
        </div>
      </div>}
      <div ref={scroller} className="reader-scroll pb-4">
        {!controls.uid ? <LoginLink label={t('登录后同步 NGA 收藏')} /> : controls.error && <LoadError error={controls.error} retry={() => void controls.refresh()} />}
        {!catalog && refreshing ? spinner : query.trim() ? <>
          <h2 className="reader-section">{t('搜索结果')} · {matches.length}</h2>
          {matches.map(board => <ForumBoardRow key={board.id} {...controls.actions(board)} subtitle={contexts.get(board.id)} />)}
          {!matches.length && <p className="reader-note">{t('没有找到相关专区')}</p>}
        </> : selected?.sections.map(section => {
          const rows = () => section.boards.map(board => <ForumBoardRow key={board.id} {...controls.actions(board)} />);
          const open = Boolean(expansions[section.id]);
          return section.name === selected.name ? <div key={section.id}>{rows()}</div>
            : <ForumCategoryDrawer key={section.id} nested name={section.name} count={section.boards.length}
              expanded={open} onToggle={() => setExpansions(previous => ({ ...previous, [section.id]: !open }))}>
              {open && rows()}
            </ForumCategoryDrawer>;
        })}
      </div>
    </>}
    {feedback}
  </div>;
}
