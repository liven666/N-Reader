import { useI18n } from '../i18n';
import { memo, useMemo, useRef, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Clock, Search, Trash2, X } from 'lucide-react';
import type { BoardControls } from '../hooks/useBoards';
import { useThreadFeed } from '../hooks/useThreadFeed';
import { filterForumCatalog, type ForumCategory } from '../services/forumCatalog';
import { searchThreads, type Board } from '../services/ngaApi';
import { readStringList } from '../services/viewState';
import ThreadFeed from '../components/ThreadFeed';
import ForumBoardRow from '../components/ForumBoardRow';

const HISTORY = 'nreader_search_history';
interface Props {
  controls: BoardControls;
  hot: Board[];
  categories: ForumCategory[];
  onBack: () => void;
}

export default function ThreadSearch(props: Props) {
  const { t } = useI18n();
  const [params, setParams] = useSearchParams();
  const { key: entryKey } = useLocation();
  const [history, setHistory] = useState(() => readStringList(HISTORY));
  const input = useRef<HTMLInputElement>(null);
  const composing = useRef(false);
  const query = params.get('q')?.trim() || '';
  const [draft, setDraft] = useState(query);
  const keyword = draft.trim();
  const updateHistory = (next: string[]) => {
    setHistory(next);
    try { localStorage.setItem(HISTORY, JSON.stringify(next)); } catch { /* Optional search history. */ }
  };
  const submit = () => {
    if (!keyword || composing.current) return;
    setDraft(keyword);
    input.current?.blur();
    updateHistory([keyword, ...history.filter(item => item !== keyword)].slice(0, 20));
    setParams({ q: keyword }, { replace: true });
  };
  const clear = () => {
    setDraft('');
    if (query) setParams({ q: '' }, { replace: true });
    input.current?.focus();
  };

  return <div className="reader-page">
    <header className="reader-bar">
      <button className="reader-icon" onClick={props.onBack} aria-label={t('取消搜索')} title={t('取消搜索')}><ArrowLeft size={21} /></button>
      <form role="search" className="flex min-w-0 flex-1 items-center gap-2" onSubmit={event => { event.preventDefault(); submit(); }}>
        <div className="reader-input">
          <Search size={17} className="shrink-0" />
          <input type="search" enterKeyHint="search" aria-label={t('搜索板块或帖子')} placeholder={t('搜索板块或帖子...')} ref={input}
            autoFocus={!query} value={draft} onChange={event => setDraft(event.target.value)}
            onCompositionStart={() => { composing.current = true; }} onCompositionEnd={() => { composing.current = false; }} />
          {(draft || query) && <button type="button" className="-mr-2 p-2" aria-label={t('清空搜索')} title={t('清空搜索')} onClick={clear}><X size={17} /></button>}
        </div>
        <button type="submit" className="reader-action min-w-12 shrink-0" disabled={!keyword}>{t('搜索')}</button>
      </form>
    </header>
    {query ? <SearchResults {...props} key={entryKey} query={query} entryKey={entryKey} /> :
      <div className="reader-scroll">
        <div className="reader-section"><h2 className="flex-1">{t('搜索历史')}</h2>
          {!!history.length && <button className="reader-action" onClick={() => updateHistory([])}>{t('清空')}</button>}
        </div>
        {history.map(item => <div key={item} className="flex items-center border-b border-stone-100 px-3 dark:border-zinc-800">
          <button className="flex min-h-13 min-w-0 flex-1 items-center gap-3 px-1 text-left text-sm" onClick={() => { setDraft(item); input.current?.focus(); }}>
            <Clock size={16} className="shrink-0 text-zinc-400" /><span className="truncate">{item}</span>
          </button>
          <button className="reader-icon" title={t('删除记录')} aria-label={t('删除搜索记录 {0}', item)} onClick={() => updateHistory(history.filter(value => value !== item))}><Trash2 size={16} /></button>
        </div>)}
        {!history.length && <div className="reader-note">{t('暂无搜索记录')}</div>}
      </div>}
  </div>;
}

const SearchResults = memo(function SearchResults({ controls, hot, categories, query, entryKey }: Props & { key?: string; query: string; entryKey: string }) {
  const { t } = useI18n();
  const state = useThreadFeed({
    // Back restores this entry; explicitly submitting the same keyword starts a new search.
    query: `${entryKey}:${query}`, enabled: query.length >= 2, cacheKey: 'nreader_search_state_' + (controls.uid || 'guest'),
    fetchPage: page => searchThreads(query, page),
  });
  const boards = useMemo(() => {
    const local = [...controls.favorites, ...hot].filter(board =>
      [board.name, board.id].some(value => value.toLowerCase().includes(query.toLowerCase())));
    const catalog = filterForumCatalog(categories, query).flatMap(group => group.boards);
    return [...new Map([...local, ...catalog].map(board => [board.id, board])).values()];
  }, [categories, controls.favorites, hot, query]);
  const [all, setAll] = useState(false);
  return <div className="reader-scroll" ref={state.root}>
    {!!boards.length && <>
      <div className="reader-section"><h2 className="flex-1">{t('板块')} · {boards.length}</h2>
        {boards.length > 3 && <button className="reader-action" aria-expanded={all} onClick={() => setAll(!all)}>{all ? t('收起') : t('全部板块')}</button>}
      </div>
      {(all ? boards : boards.slice(0, 3)).map(board => <ForumBoardRow key={board.id} {...controls.actions(board)} onNavigate={state.save} />)}
    </>}
    <h2 className="reader-section">{t('帖子')}</h2>
    {query.length < 2 ? <p className="reader-note">{t('搜索帖子至少需要两个字')}</p> : <ThreadFeed state={state} empty={t('没有找到相关帖子')} />}
  </div>;
});
