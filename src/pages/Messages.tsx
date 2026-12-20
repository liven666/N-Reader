import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ChevronRight, ExternalLink, Loader2, RefreshCw } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { zhCN } from 'date-fns/locale';
import { getNotificationMessages, getPrivateMessageList, getPrivateMessageThread, mergeMessages, type Message, type PrivateMessageThread } from '../services/ngaApi';
import { activeNgaUser } from '../services/ngaCredentials';
import { openInInternalBrowser } from '../utils/internalLinks';
import { decodeNgaText } from '../utils/ngaText';
import { parseBBCode } from '../utils/bbcodeParser';
import { LoadError, LoginLink } from '../components/ReaderFeedback';
import ReaderSheet from '../components/ReaderSheet';

const tabs = [['reply', '回复我的'], ['reaction', '互动评价'], ['private', '短消息']] as const;
const inboxUrl = 'https://bbs.nga.cn/nuke.php?__lib=message&__act=message&action=list';

function formatTime(createdAt: string) {
  const date = new Date(createdAt);
  return Number.isNaN(date.getTime()) ? '' : formatDistanceToNow(date, { addSuffix: true, locale: zhCN });
}

function useMessages(enabled: boolean, fetchPage: (page: number) => Promise<Message[]>) {
  const [request, setRequest] = useState({ page: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [rows, setRows] = useState<Message[]>([]);
  const [more, setMore] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    let stopped = false;
    setLoading(true);
    setError('');
    const timer = setTimeout(async () => {
      try {
        const messages = await fetchPage(request.page);
        if (stopped) return;
        const previous = request.page === 1 ? [] : rows;
        const next = mergeMessages(previous, messages);
        setMore(next.length > previous.length);
        setRows(next);
      } catch (err) {
        if (!stopped) setError(err instanceof Error ? err.message : '消息加载失败');
      } finally {
        if (!stopped) setLoading(false);
      }
    }, 0);
    return () => { stopped = true; clearTimeout(timer); };
  }, [request, enabled, fetchPage]);
  return { rows, loading, error, more, refresh: () => setRequest({ page: 1 }),
    retry: () => setRequest({ ...request }), next: () => setRequest({ page: request.page + 1 }) };
}

export default function Messages() {
  const navigate = useNavigate();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const [uid] = useState(activeNgaUser);
  const filter = tabs.find(([id]) => id === params.get('tab'))?.[0] || 'reply';
  const privateTab = filter === 'private';
  const mid = privateTab && location.state?.conversation;
  const [visitedInbox, setVisitedInbox] = useState(privateTab);
  const notifications = useMessages(!!uid, getNotificationMessages);
  const inbox = useMessages(!!uid && visitedInbox, getPrivateMessageList);
  const current = privateTab ? inbox : notifications;
  const filtered = notifications.rows.filter(row => row.kind === filter);
  const visible = privateTab ? mergeMessages(inbox.rows, filtered) : filtered;

  const open = (message: Message) => {
    if (message.messageId) {
      navigate(location.pathname + location.search, { state: { conversation: message.messageId } });
    } else if (message.threadId) {
      const search = new URLSearchParams();
      if (message.page) search.set('page', String(message.page));
      if (message.postId) search.set('pid', message.postId);
      navigate('/thread/' + message.threadId + (search.size ? '?' + search : ''));
    }
  };

  return <div className="reader-page">
    <header className="reader-bar">
      <h1 className="mr-auto pl-1 text-xl font-bold">消息中心</h1>
      {uid && <button className="reader-icon" disabled={current.loading} aria-label="刷新消息" title="刷新消息" onClick={current.refresh}>
        <RefreshCw size={19} className={current.loading ? 'animate-spin' : ''} />
      </button>}
    </header>
    <div className="reader-tabs">
      {tabs.map(([id, label]) => <button key={id} aria-pressed={filter === id} className="reader-tab flex-1"
        onClick={() => { if (id === 'private') setVisitedInbox(true); setParams({ tab: id }, { replace: true }); }}>
        {label}
      </button>)}
    </div>
    <div className="reader-scroll" key={filter}>
      {!uid ? <LoginLink label="登录后查看消息" /> : <>
        <div className="reader-list">
          {visible.map(message => <button key={message.id} onClick={() => open(message)}
            className="flex w-full items-center gap-3 px-4 py-4 text-left active:bg-amber-100/50 dark:active:bg-zinc-800">
            <span className="min-w-0 flex-1">
              <span className="flex items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                <span className="truncate">{decodeNgaText(message.from)}</span>
                <time className="shrink-0">{formatTime(message.createdAt)}</time>
              </span>
              <span className="mt-1 block break-words text-base font-medium">{decodeNgaText(message.title)}</span>
              {message.content && <span className="mt-1 line-clamp-2 text-sm text-zinc-600 dark:text-zinc-300">
                {decodeNgaText(message.content).replace(/<br\s*\/?>/gi, ' ')}
              </span>}
            </span>
            <ChevronRight size={17} className="shrink-0 text-zinc-400" />
          </button>)}
        </div>
        {current.loading ? <Spinner />
          : current.error ? <LoadError error={current.error} retry={current.retry} />
          : !visible.length ? <p className="reader-note">暂无消息</p>
          : privateTab && inbox.more && <button className="reader-action w-full" onClick={inbox.next}>加载更多</button>}
        {!current.loading && (current.error || !visible.length || privateTab) &&
          <button className="reader-action w-full" onClick={() => void openInInternalBrowser(inboxUrl)}><ExternalLink size={15} />原站消息</button>}
      </>}
    </div>
    {uid && mid && <Conversation mid={mid} close={() => navigate(-1)} />}
  </div>;
}

function Spinner() {
  return <div className="grid place-items-center py-8" role="status" aria-label="正在加载消息"><Loader2 size={22} className="animate-spin text-amber-600" /></div>;
}

function Conversation({ mid, close }: { mid: string; close: () => void }) {
  const [detail, setDetail] = useState<PrivateMessageThread | null>(null);
  const [failed, setFailed] = useState(false);
  const original = () => openInInternalBrowser('https://bbs.nga.cn/nuke.php?__lib=message&__act=message&action=read&mid=' + encodeURIComponent(mid));
  useEffect(() => {
    let stopped = false;
    const timer = setTimeout(() => {
      getPrivateMessageThread(mid).then(data => {
        if (!stopped) setDetail(data);
      }).catch(() => {
        if (stopped) return;
        setFailed(true);
        void original();
      });
    }, 0);
    return () => { stopped = true; clearTimeout(timer); };
  }, [mid]);

  return <ReaderSheet title={decodeNgaText(detail?.title) || '私信详情'} close={close}>
    {failed ? <button className="reader-action w-full" onClick={() => void original()}>原站查看私信</button>
      : !detail ? <Spinner />
      : <div className="reader-list">
        {detail.messages.map((entry, index) => <article key={entry.id + ':' + index} className="break-words p-4 text-sm">
          <div className="mb-2 flex flex-wrap justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
            <span>{decodeNgaText(entry.from)}</span><time>{formatTime(entry.createdAt)}</time>
          </div>
          {parseBBCode(entry.content)}
        </article>)}
      </div>}
  </ReaderSheet>;
}
