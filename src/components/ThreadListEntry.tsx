import { useI18n } from '../i18n';
import React, { useId } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, ChevronRight, Clock, MessageSquare, Pin } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { zhCN } from 'date-fns/locale';
import type { Thread } from '../services/ngaApi';
import { titleFontClasses, useSettings } from '../contexts/SettingsContext';
import { decodeNgaText } from '../utils/ngaText';

export interface SubBoardExpansion {
  boardId: string;
  expanded: boolean;
}

export type SubBoardExpansions = Record<string, SubBoardExpansion>;

interface EntryProps {
  key?: string;
  thread: Thread;
  groupedThreads?: Thread[];
  expanded?: boolean;
  onToggle?: () => void;
  onNavigate: () => void;
}

export default function ThreadListEntry({ thread, groupedThreads, expanded = true, onToggle, onNavigate }: EntryProps) {
  const { t, locale } = useI18n();
  const { titleFontSize } = useSettings();
  const panelId = useId();
  const boardId = thread.targetBoardId;
  const canExpand = !!boardId && !!groupedThreads?.length;
  const rowId = `thread-${thread.id}`;
  const title = decodeNgaText(thread.title) || t('无标题');
  const time = new Date(thread.createdAt);

  const summary = <>
    <h2 className={`${titleFontClasses[titleFontSize]} font-medium text-gray-900 dark:text-gray-100 leading-snug mb-2 break-words`}>
      {thread.isSticky && <Pin aria-label={t('置顶')} className="w-3.5 h-3.5 inline-block text-red-600 mr-1 align-baseline" />}
      {title}
    </h2>
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500 dark:text-gray-400">
      <span className="break-all">{thread.author || t('匿名')}</span>
      {Number.isFinite(time.getTime()) && <span className="inline-flex items-center gap-1"><Clock size={14} />{formatDistanceToNow(time, { addSuffix: true, locale: locale === 'zh-CN' ? zhCN : undefined })}</span>}
      <span className="inline-flex items-center gap-1 ml-auto"><MessageSquare size={14} />{thread.replyCount}</span>
    </div>
  </>;
  const linkClasses = 'block p-4 bg-[#FFFDF5] dark:bg-zinc-900 active:bg-[#FDF4D4] dark:active:bg-zinc-800';
  const target = boardId ? `/board/${boardId}` : `/thread/${thread.id}`;

  if (!canExpand) return <Link id={rowId} data-board-id={thread.boardId} to={target} onClick={onNavigate} className={linkClasses}>{summary}</Link>;

  return <div id={rowId} data-board-id={thread.boardId} data-target-board-id={boardId} className="bg-[#FFFDF5] dark:bg-zinc-900">
    <div className="flex items-start pl-1">
      <button
        type="button"
        aria-label={t(expanded ? '收起{0}' : '展开{0}', title)}
        title={t(expanded ? '收起{0}' : '展开{0}', title)}
        aria-expanded={expanded}
        aria-controls={panelId}
        onClick={onToggle}
        className="mt-1.5 w-11 h-11 shrink-0 flex items-center justify-center rounded-md text-gray-500 dark:text-gray-400 hover:bg-[#FDF4D4] dark:hover:bg-zinc-800"
      >
        {expanded ? <ChevronDown size={20} /> : <ChevronRight size={20} />}
      </button>
      <Link to={target} onClick={onNavigate} className={`${linkClasses} flex-1 min-w-0 pl-0`}>{summary}</Link>
    </div>
    <div id={panelId} role="region" aria-label={t('{0}帖子列表', title)} hidden={!expanded} className="ml-5 border-l-2 border-amber-200 dark:border-zinc-700">
      <div className="divide-y divide-gray-100 dark:divide-zinc-800/50">
        {groupedThreads.map(child => <ThreadListEntry
          key={`${child.id}:${child.targetBoardId || ''}`}
          thread={child}
          onNavigate={onNavigate}
        />)}
      </div>
    </div>
  </div>;
}
