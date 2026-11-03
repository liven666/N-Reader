import { Link } from 'react-router-dom';
import { Loader2, Pin, Plus, Star } from 'lucide-react';
import type { Board } from '../services/ngaApi';
import BoardIcon from './BoardIcon';

interface Props {
  key?: string;
  board: Board;
  favorited: boolean;
  pinned: boolean;
  pending: boolean;
  favoriteDisabled: boolean;
  onFavorite: () => void;
  onPin: () => void;
  onNavigate: () => void;
  subtitle?: string;
}

export default function ForumBoardRow({ board, favorited, pinned, pending, favoriteDisabled, onFavorite, onPin, onNavigate, subtitle }: Props) {
  const favoriteLabel = `${favorited ? '取消论坛收藏' : '收藏论坛'}：${board.name}`;
  const pinLabel = `${pinned ? '移出首页热门' : '添加到首页热门'}：${board.name}`;
  return <div className="flex min-w-0 items-center border-b border-gray-100 dark:border-zinc-800/60 last:border-0 bg-[#FFFDF5] dark:bg-zinc-900" data-forum-id={board.id}>
    <Link to={`/board/${board.id}`} onClick={onNavigate} className="flex min-h-18 min-w-0 flex-1 items-center gap-3 px-3 py-3 hover:bg-amber-100/40 dark:hover:bg-zinc-800 focus-visible:outline-2 focus-visible:outline-amber-500">
      <BoardIcon board={board} className="w-9 h-9" />
      <span className="min-w-0 flex-1">
        <span className="block break-words text-sm font-medium leading-snug text-gray-900 dark:text-gray-100">{board.name}</span>
        {subtitle && <span className="mt-1 block break-words text-xs leading-snug text-gray-500 dark:text-gray-400">{subtitle}</span>}
      </span>
    </Link>
    <div className="flex shrink-0 items-center pr-1">
      <button type="button" title={favoriteLabel} aria-label={favoriteLabel} aria-pressed={favorited} disabled={favoriteDisabled || pending} onClick={onFavorite}
        className="flex h-10 w-10 items-center justify-center rounded-md text-gray-400 hover:bg-amber-100/60 dark:hover:bg-zinc-800 disabled:opacity-40">
        {pending ? <Loader2 size={17} className="animate-spin" /> : <Star size={17} className={favorited ? 'fill-amber-400 text-amber-500' : ''} />}
      </button>
      <button type="button" title={pinLabel} aria-label={pinLabel} aria-pressed={pinned} onClick={onPin}
        className={`flex h-10 w-10 items-center justify-center rounded-md hover:bg-amber-100/60 dark:hover:bg-zinc-800 ${pinned ? 'text-amber-700 dark:text-amber-400' : 'text-gray-400'}`}>
        {pinned ? <Pin size={17} className="fill-amber-200 dark:fill-amber-900" /> : <Plus size={18} />}
      </button>
    </div>
  </div>;
}
