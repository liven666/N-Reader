import { useI18n } from '../i18n';
import { lazy, Suspense, useLayoutEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Check, ChevronDown, ChevronUp, Flame, GripVertical, Loader2, Pencil, Plus, Star, Trash2 } from 'lucide-react';
import BoardIcon from '../components/BoardIcon';
import ForumBoardRow from '../components/ForumBoardRow';
import { HotBoardEditModal } from '../components/HotBoardEditModal';
import { LoadError, LoginLink } from '../components/ReaderFeedback';
import type { Board } from '../services/ngaApi';
import { readView, saveView } from '../services/viewState';
import type { BoardControls } from '../hooks/useBoards';

const SortableList = lazy(() => import('../components/SortableList').then(module => ({ default: module.SortableList<Board> })));

interface Props {
  controls: BoardControls;
  directoryHref: string;
  hotBoards: Board[];
  contexts: Map<string, string>;
}

export default function BoardList({ controls, directoryHref, hotBoards, contexts }: Props) {
  const { t } = useI18n();
  const { uid, favorites, loading, error, actions, saveHot, reorder, refresh } = controls;
  const key = 'nreader_saved_view_' + (uid || 'guest');
  const [initial] = useState(() => readView<{ expanded: boolean; top: number }>(key));
  const [expanded, setExpanded] = useState(initial?.expanded === true);
  const [editing, setEditing] = useState<'hot' | 'favorites' | null>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const editingBoard = hotBoards.find(board => board.id === location.state?.editHotBoard);
  const openEditor = (board: Board) => navigate(location.pathname + location.search, { state: { editHotBoard: board.id } });
  const closeEditor = () => navigate(-1);
  const root = useRef<HTMLDivElement>(null);
  const restore = useRef(initial?.top || 0);

  useLayoutEffect(() => {
    const node = root.current;
    if (!node || loading) return;
    node.scrollTop = restore.current;
    return () => {
      restore.current = node.scrollTop;
      saveView(key, { expanded, top: node.scrollTop });
    };
  }, [loading, expanded, key]);

  const section = (type: 'hot' | 'favorites', boards: Board[]) => {
    const hot = type === 'hot';
    const edit = editing === type;
    const label = hot ? t('热门板块') : t('我的收藏');
    const addLabel = hot ? t('从论坛专区添加热门板块') : t('从论坛专区添加收藏');
    const Icon = hot ? Flame : Star;
    return <section>
      <div className="reader-section">
        <Icon size={17} className={hot ? 'text-orange-600' : 'text-amber-600'} />
        <h2>{label}</h2>
        {!!boards.length && <span className="text-xs font-normal tabular-nums text-zinc-500">{boards.length}</span>}
        <div className="ml-auto flex items-center">
          {(hot || uid) && <Link to={directoryHref} aria-label={addLabel} title={addLabel} className="reader-icon"><Plus size={19} /></Link>}
          {!!boards.length && <button type="button" className="reader-action" aria-label={t(edit ? '完成编辑{0}' : '编辑{0}', label)}
            aria-pressed={edit} onClick={() => setEditing(edit ? null : type)}>
            {edit ? <Check size={16} /> : <Pencil size={15} />}{edit ? t('完成') : t('编辑')}
          </button>}
        </div>
      </div>
      {!hot && !uid ? <LoginLink label={t('登录后同步 NGA 收藏')} />
        : !hot && loading && !boards.length ? <div className="grid min-h-16 place-items-center"><Loader2 role="status" size={20} className="animate-spin text-amber-600" /></div>
        : !hot && error ? <LoadError error={error} retry={() => void refresh()} />
        : edit && boards.length ? <Suspense fallback={<div className="reader-note">{t('正在打开编辑…')}</div>}>
          <SortableList items={boards} onReorder={hot ? saveHot : reorder} droppableId={type} keyExtractor={board => board.id}
            renderItem={(board, _, handle) => <div className="flex min-h-16 items-center gap-2 border-b border-stone-100 bg-[#fffdf6] px-2 dark:border-zinc-800 dark:bg-zinc-900">
              <div {...handle} className="reader-icon cursor-grab touch-none" aria-label={t('排序：{0}', board.name)}><GripVertical size={20} /></div>
              <BoardIcon board={board} className="h-8 w-8" />
              <span className="min-w-0 flex-1 break-words text-sm font-medium">{board.name}</span>
              {hot && <div className="flex">
                <button className="reader-icon" aria-label={t('编辑：{0}', board.name)} title={t('编辑')} onClick={() => openEditor(board)}><Pencil size={16} /></button>
                <button className="reader-icon text-red-500" aria-label={t('移除：{0}', board.name)} title={t('移出热门')} onClick={actions(board).onPin}><Trash2 size={17} /></button>
              </div>}
            </div>} />
        </Suspense> : !boards.length ? <Link to={directoryHref} className="reader-action w-full py-5"><Plus size={16} />{hot ? t('添加热门板块') : t('添加收藏')}</Link>
        : hot ? boards.map(board => <ForumBoardRow key={board.id} {...actions(board)} home
          subtitle={board.custom || contexts.get(board.id) === board.name ? board.description : contexts.get(board.id) || board.description} />)
        : <>
          <div className="grid grid-cols-2 gap-x-3 gap-y-1 px-4 py-2">
            {(expanded ? boards : boards.slice(0, 10)).map(board =>
              <Link key={board.id} to={`/board/${board.id}`} className="flex min-h-14 items-center gap-2 rounded-md py-2 hover:bg-amber-100/50 dark:hover:bg-zinc-800">
                <BoardIcon board={board} className="h-8 w-8" />
                <h3 className="min-w-0 break-words text-sm font-medium leading-snug">{board.name}</h3>
              </Link>)}
          </div>
          {boards.length > 10 && <button className="reader-action w-full" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
            {expanded ? <><ChevronUp size={16} />{t('收起')}</> : <><ChevronDown size={16} />{t('展开全部')} ({boards.length})</>}
          </button>}
        </>}
    </section>;
  };

  return <div ref={root} className="reader-scroll pb-4">
    {section('favorites', favorites)}
    {section('hot', hotBoards)}
    {editingBoard && <HotBoardEditModal board={editingBoard} onClose={closeEditor}
      onSave={board => { if (saveHot(controls.hot.map(item => item.id === editingBoard.id ? board : item))) closeEditor(); }} />}
  </div>;
}
