import { useI18n } from '../i18n';
import { Loader2 } from 'lucide-react';
import type { useThreadFeed } from '../hooks/useThreadFeed';
import ThreadListEntry from './ThreadListEntry';
import { LoadError } from './ReaderFeedback';

export default function ThreadFeed({ state, empty }: { state: ReturnType<typeof useThreadFeed>; empty: string }) {
  const { t } = useI18n();
  const { feed, loading, save, end, load, error } = state;
  return <>
    <div className="reader-list">
      {feed.rows.map(thread => <ThreadListEntry key={thread.id} thread={thread} onNavigate={save} />)}
    </div>
    {loading ? <div role="status" aria-label={t('正在加载')} className="grid place-items-center py-6"><Loader2 size={22} className="animate-spin text-amber-600" /></div>
      : error ? <LoadError error={error} retry={state.retry} />
      : !feed.rows.length ? <p className="reader-note">{empty}</p>
      : feed.more && <div ref={end} className="py-2 text-center">
        <button className="reader-action" onClick={() => void load()}>{t('加载更多')}</button>
      </div>}
  </>;
}
