import { useI18n } from '../i18n';
import { memo } from 'react';
import { MessageSquareReply, ThumbsDown, ThumbsUp } from 'lucide-react';
import type { Post } from '../services/ngaApi';
import PostContent from './PostContent';
import NgaImage from './NgaImage';
import { useSettings, titleFontClasses } from '../contexts/SettingsContext';

interface Props {
  key?: string;
  post: Post;
  page: number;
  isOwner: boolean;
  highlighted: boolean;
  busy: boolean;
  vote: (post: Post, value: 1 | -1) => void;
  reply: (post: Post) => void;
  showImage: (url: string) => void;
}

const spacing = { tight: 'leading-snug', normal: 'leading-relaxed', loose: 'leading-loose' };

export default memo(function ReaderPost({ post, page, isOwner, highlighted, busy, vote, reply, showImage }: Props) {
  const { t } = useI18n();
  const { fontSize, lineHeight } = useSettings();
  return <article id={`post-${post.id}`} data-floor-page={page}
    className={`px-4 pb-1 pt-4 ${highlighted ? 'bg-amber-50 dark:bg-amber-950/30' : ''}`}>
    <div className="mb-3 flex items-center gap-2.5">
      {post.avatar ? <NgaImage src={post.avatar} alt="" className="h-9 w-9 shrink-0 rounded-full bg-amber-100 object-cover" referrerPolicy="no-referrer" loading="lazy" />
        : <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-amber-100 font-medium text-amber-800 dark:bg-amber-950 dark:text-amber-300">
          {Array.from(String(post.author || t('匿名')))[0]}
        </span>}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 text-sm font-semibold">
          <span className="min-w-0 break-all">{post.author || t('匿名')}</span>
          {isOwner && <span className="rounded bg-amber-100 px-1 py-0.5 text-[11px] text-amber-800 dark:bg-amber-950 dark:text-amber-300">{t('楼主')}</span>}
        </div>
        <time className="text-xs text-zinc-500 dark:text-zinc-400">{post.createdAt}</time>
      </div>
      <span className="shrink-0 text-xs tabular-nums text-zinc-500 dark:text-zinc-400">{t('第 {0} 楼', post.floor)}</span>
    </div>
    <div className={`break-words text-gray-800 dark:text-gray-200 ${titleFontClasses[fontSize]} ${spacing[lineHeight]}`}>
      <PostContent content={post.content} onImageClick={showImage} />
    </div>
    <div className="mt-2 flex items-center justify-end gap-1 text-xs text-zinc-500 dark:text-zinc-400">
      <button type="button" aria-label={t('赞')} title={t('赞')} disabled={busy} onClick={() => vote(post, 1)} className="post-action">
        <ThumbsUp size={16} />{post.likes > 0 && post.likes}
      </button>
      <button type="button" aria-label={t('踩')} title={t('踩')} disabled={busy} onClick={() => vote(post, -1)} className="reader-icon"><ThumbsDown size={16} /></button>
      <button type="button" onClick={() => reply(post)} className="post-action"><MessageSquareReply size={16} />{t('回复')}</button>
    </div>
  </article>;
});
