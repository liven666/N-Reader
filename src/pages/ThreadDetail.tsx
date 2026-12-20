import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Bookmark, BookmarkCheck, ChevronsUp, FileText, Loader2, PencilLine, Share2 } from 'lucide-react';
import { checkIn, replyPost, toggleFavorThread, votePost, type Post } from '../services/ngaApi';
import { activeNgaUser } from '../services/ngaCredentials';
import { bookmarkKnown, draftKey, updateBookmark } from '../services/readerState';
import { readView, saveView } from '../services/viewState';
import { useThreadReader } from '../hooks/useThreadReader';
import { openInInternalBrowser } from '../utils/internalLinks';
import { decodeNgaText } from '../utils/ngaText';
import { LoadError, useNotice } from '../components/ReaderFeedback';
import ImageViewer from '../components/ImageViewer';
import ReaderPost from '../components/ReaderPost';
import ReplyComposer from '../components/ReplyComposer';
import PagePicker from '../components/PagePicker';

type Sheet = { type: 'pages' } | { type: 'reply'; target?: Pick<Post, 'id' | 'floor' | 'author'> };

export default function ThreadDetail() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const page = Number(params.get('page'));
  const initialPage = Number.isSafeInteger(page) && page > 0 ? page : 1;
  const target = params.get('pid');
  return id && <ThreadReader key={`${id}:${initialPage}:${target}`} id={id} initialPage={initialPage} target={target} />;
}

function ThreadReader({ id, initialPage, target }: { key?: string; id: string; initialPage: number; target: string | null }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [uid] = useState(activeNgaUser);
  const [entryKey] = useState(() => location.state?.readerKey || location.key);
  const sheet = location.state?.readerSheet as Sheet | undefined;
  const [image, setImage] = useState<string | null>(null);
  const [saved, setSaved] = useState(() => bookmarkKnown(uid, id));
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [voting, setVoting] = useState('');
  const votePending = useRef(false);
  const sending = useRef(false);
  const mounted = useRef(true);
  const { notify, feedback } = useNotice();

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const back = () => window.history.state?.idx > 0 ? navigate(-1) : navigate('/', { replace: true });
  const openOriginal = async (page: number) => {
    const params = new URLSearchParams({ tid: id, page: String(page) });
    if (target) params.set('pid', target);
    const result = await openInInternalBrowser('https://bbs.nga.cn/read.php?' + params);
    if (result === 'invalid') throw new Error('无效链接');
    if (result === 'native' && mounted.current) back();
  };

  const reader = useThreadReader({ uid, id, entryKey, initialPage, target, fallback: openOriginal });
  const { pages, first, last, loading, error, visible, author, owner } = reader;
  const title = decodeNgaText(first?.threadTitle) || '帖子详情';
  const total = last?.totalPages ?? (last && !last.hasMore ? last.page : null);
  const canFilter = /^[1-9]\d*$/.test(author);
  const openSheet = useCallback((next: Sheet) => {
    navigate(location.pathname + location.search, { state: { readerKey: entryKey, readerSheet: next } });
  }, [navigate, location.pathname, location.search, entryKey]);

  const reply = useCallback((post?: Post) => {
    if (!uid) { navigate('/profile'); return; }
    openSheet({ type: 'reply', target: post && { id: post.id, author: post.author, floor: post.floor } });
  }, [uid, navigate, openSheet]);

  const toggleBookmark = async () => {
    if (!uid) { navigate('/profile'); return; }
    if (saving) return;
    setSaving(true);
    try {
      await toggleFavorThread(id, saved ? 'del' : 'add');
      updateBookmark(uid, id, !saved);
      setSaved(!saved);
      notify(saved ? '已取消收藏' : '已收藏帖子');
    } catch (err) {
      notify(err instanceof Error ? err.message : '收藏失败', true);
    } finally { setSaving(false); }
  };

  const applyVote = reader.vote;
  const vote = useCallback(async (post: Post, value: 1 | -1) => {
    if (!uid) { navigate('/profile'); return; }
    if (votePending.current) return;
    votePending.current = true;
    setVoting(post.id);
    try {
      await votePost(id, post.id, value);
      applyVote(post, value);
    } catch (err) {
      notify(err instanceof Error ? err.message : '操作失败', true);
    } finally { votePending.current = false; setVoting(''); }
  }, [uid, navigate, id, applyVote, notify]);

  const send = async (text: string, pid?: string) => {
    if (!uid || sending.current) return;
    sending.current = true;
    setSubmitting(true);
    try {
      await checkIn().catch(() => null);
      if (!mounted.current || uid !== activeNgaUser()) throw new Error('账号已变更，未发送回复');
      // A lost acknowledgement does not imply the post failed. Never resubmit automatically.
      await replyPost(id, text, pid);
      saveView(draftKey(uid, id, pid ? { id: pid } : undefined), null);
      if (!mounted.current) return;
      if (window.history.state?.key === location.key) back();
      notify('回复已发送');
      void reader.afterReply().catch(() => notify('回复已发送，刷新帖子后可查看'));
    } finally {
      sending.current = false;
      setSubmitting(false);
    }
  };

  const share = async () => {
    const url = `https://bbs.nga.cn/read.php?tid=${id}`;
    try {
      if (navigator.share) await navigator.share({ title, url });
      else { await navigator.clipboard.writeText(url); notify('原帖链接已复制'); }
    } catch (err) {
      if (!(err instanceof Error && err.name === 'AbortError')) notify('分享失败，请重试', true);
    }
  };

  const jump = (page: number) => {
    back();
    const node = reader.scroll.current?.querySelector<HTMLElement>(`[data-reader-page="${page}"]`);
    if (node) {
      if (page === first.page) reader.scroll.current!.scrollTop = 0;
      else node.scrollIntoView({ block: 'start' });
    } else void reader.load(page, 'jump');
  };
  const bookmarkLabel = saved ? '取消收藏帖子' : '收藏帖子';
  const draft = readView<string>(draftKey(uid, id));

  return <div className="reader-page">
    <header className="reader-bar">
      <button className="reader-icon" onClick={back} title="返回" aria-label="返回"><ArrowLeft size={21} /></button>
      <span className="min-w-0 flex-1 truncate text-sm font-medium text-zinc-600 dark:text-zinc-300">帖子详情</span>
      <label title="仅看楼主" className="flex min-h-11 shrink-0 items-center gap-1.5 text-sm">
        <input type="checkbox" checked={!!owner} disabled={!canFilter} onChange={reader.toggleOwner} className="h-4 w-4 accent-amber-700" />
        仅看楼主
      </label>
      <button onClick={toggleBookmark} disabled={saving || !first} title={bookmarkLabel} aria-label={bookmarkLabel} aria-pressed={saved} className="reader-icon">
        {saving ? <Loader2 size={20} className="animate-spin" /> : saved ? <BookmarkCheck size={21} className="text-amber-600" /> : <Bookmark size={21} />}
      </button>
    </header>

    {loading === 'jump' && <div role="status" className="flex items-center justify-center gap-2 py-2 text-xs"><Loader2 className="animate-spin" size={15} />正在跳转</div>}
    {reader.jumpFailed && <LoadError error={error} retry={reader.retry} />}
    <div ref={reader.scroll} className="reader-scroll" onScroll={reader.onScroll}>
      {loading === 'initial' && <div role="status" aria-label="正在加载帖子" className="grid place-items-center py-14"><Loader2 size={26} className="animate-spin text-amber-600" /></div>}
      {first && <>
        <div className="border-b border-stone-200 px-4 pb-4 pt-5 dark:border-zinc-800">
          <h1 className="mb-2 break-words text-xl font-bold leading-snug">{title}</h1>
          <div className="text-xs text-zinc-500 dark:text-zinc-400">{last.replyCount} 回复</div>
        </div>
        {first.page > 1 && <button className="reader-action w-full" disabled={!!loading} onClick={() => void reader.load(first.page - 1, 'jump', true)}>
          <ChevronsUp size={16} />上一页
        </button>}
        {pages.map(page => <section key={page.page} data-reader-page={page.page} className="reader-list">
          {page.page > 1 && <div className="bg-[#f9f6e9] py-2 text-center text-xs text-zinc-500 dark:bg-zinc-950 dark:text-zinc-400">第 {page.page} 页</div>}
          {page.posts.map(post => <ReaderPost key={post.id} post={post} page={page.page} highlighted={target === post.id}
            isOwner={Number(post.floor) === 0 || (canFilter && post.authorId === author)}
            vote={vote} busy={voting === post.id} reply={reply} showImage={setImage} />)}
        </section>)}
        {!first.posts.length && owner && <p className="reader-note">暂无可见的楼主发言</p>}
        {loading === 'more' && <div role="status" aria-label="正在加载更多" className="grid place-items-center py-5"><Loader2 className="animate-spin" size={20} /></div>}
        {!loading && !error && last.hasMore && <button className="reader-action w-full py-4" onClick={() => void reader.load(last.page + 1, 'more')}>加载更多</button>}
      </>}
      {error && !reader.jumpFailed && <LoadError error={error} retry={reader.retry} />}
    </div>

    {first && <div className="pb-safe shrink-0 border-t border-stone-200 dark:border-zinc-800">
      <div className="flex items-center gap-2 px-3 py-2">
        <button className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-lg bg-[#f7f1da] px-3 text-left text-sm text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300"
          disabled={submitting} onClick={() => reply()}>
          <PencilLine size={16} className="shrink-0" /><span className="truncate">{submitting ? '正在发送…' : draft ? '草稿：' + draft : '说点什么...'}</span>
        </button>
        <button className="reader-action tabular-nums" disabled={!!loading} title="跳转页码" aria-label="跳转页码" onClick={() => openSheet({ type: 'pages' })}>
          <FileText size={16} />{total ? `${visible}/${total}` : `第 ${visible} 页`}
        </button>
        <button onClick={share} className="reader-icon" title="分享" aria-label="分享"><Share2 size={20} /></button>
      </div>
    </div>}
    {sheet?.type === 'pages' && first && <PagePicker current={visible} total={total} close={back} jump={jump} />}
    {sheet?.type === 'reply' && uid && <ReplyComposer uid={uid} thread={id} target={sheet.target} close={back} submitting={submitting} submit={send} />}
    {image && <ImageViewer src={image} alt="帖子图片" onClose={() => setImage(null)} />}
    {feedback}
  </div>;
}
