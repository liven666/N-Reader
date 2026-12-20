import { RefreshCw } from 'lucide-react';
import { getFavorThreads } from '../services/ngaApi';
import { activeNgaUser } from '../services/ngaCredentials';
import { useThreadFeed } from '../hooks/useThreadFeed';
import ThreadFeed from '../components/ThreadFeed';
import { LoginLink } from '../components/ReaderFeedback';

export default function Following() {
  const uid = activeNgaUser();
  const state = useThreadFeed({ query: uid, enabled: !!uid, cacheKey: 'nreader_following_' + uid, fetchPage: getFavorThreads });
  return <div className="reader-page">
    <header className="reader-bar">
      <h1 className="ml-1 flex-1 text-xl font-bold">收藏的帖子</h1>
      {uid && <button onClick={() => void state.load(true)} disabled={state.loading} className="reader-icon" title="刷新收藏" aria-label="刷新收藏">
        <RefreshCw size={19} className={state.loading && !state.feed.page ? 'animate-spin' : ''} />
      </button>}
    </header>
    <div className="reader-scroll" ref={state.root}>
      {uid ? <ThreadFeed state={state} empty="暂无收藏的帖子" /> : <LoginLink label="登录后查看收藏的帖子" />}
    </div>
  </div>;
}
