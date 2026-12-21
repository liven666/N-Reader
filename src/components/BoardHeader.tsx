import { useI18n } from '../i18n';
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronDown, ChevronRight, Loader2 } from "lucide-react";
import { getPostsByThread } from "../services/ngaApi";
import PostContent from "./PostContent";
import ImageViewer from "./ImageViewer";

// Keep desktop-width board-header tables in reading order on mobile.
export function readableBoardHeader(content: string) {
  return content
    .replace(/\[size=0%?\][\s\S]*?\[\/size\]/gi, '')
    .replace(/\[\/(?:td|tr)\]/gi, '<br/>')
    .replace(/\[\/?(?:table|tr|td|align|size|color|randomblock)(?:[^\]]*)\]/gi, '')
    .replace(/(?:<br\s*\/?>\s*){3,}/gi, '<br/><br/>')
    .replace(/^(?:<br\s*\/?>|\s)+|(?:<br\s*\/?>|\s)+$/gi, '');
}

export default function BoardHeader({ content, threadId, open, setOpen, postContent, setPostContent }: {
  content: string;
  threadId: string;
  key?: string;
  open: boolean;
  setOpen: (open: boolean) => void;
  postContent: string | null;
  setPostContent: (content: string) => void;
}) {
  const { t, feedback: translateStatus } = useI18n();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [image, setImage] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !threadId || postContent !== null) return;
    let active = true;
    setLoading(true);
    setError('');
    getPostsByThread(threadId).then(result => {
      if (!active) return;
      const post = result.posts.find(item => Number(item.floor) === 0) || result.posts[0];
      if (!post) throw new Error(t('板头内容暂不可用'));
      setLoading(false);
      setPostContent(post.content);
    }).catch(err => {
      if (active) setError(err.message || t('板头加载失败'));
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [open, threadId, postContent, attempt]);

  return (
    <section className="border-b border-gray-200 dark:border-zinc-800">
      <button type="button" aria-expanded={open} aria-controls="board-header-content" onClick={() => setOpen(!open)} className="w-full flex items-center justify-between px-4 py-3 text-sm font-medium">
        {t('板头与公告')}
        {open ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
      </button>
      {open && <div id="board-header-content" className="px-4 pb-4 text-sm leading-relaxed break-words overflow-hidden">
        {loading && <div role="status" className="py-4 flex justify-center"><Loader2 size={20} className="animate-spin" /></div>}
        <PostContent content={readableBoardHeader(postContent ?? content)} onImageClick={setImage} />
        {error && <div role="alert" className="mt-3 text-red-600">{translateStatus(error)}<button className="ml-3 underline" onClick={() => setAttempt(value => value + 1)}>{t('重试')}</button></div>}
        {threadId && <Link to={`/thread/${threadId}`} className="inline-flex items-center gap-1 mt-3 text-amber-700 dark:text-amber-400">{t('查看板头帖')}<ChevronRight size={16} /></Link>}
      </div>}
      {image && <ImageViewer src={image} onClose={() => setImage(null)} />}
    </section>
  );
}
