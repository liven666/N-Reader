import React, { useState, useEffect, useRef } from "react";
import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import { checkIn, getPostsByThread, toggleFavorThread, votePost, replyPost, Post } from "../services/ngaApi";
import { ArrowLeft, ThumbsUp, ThumbsDown, MessageSquareReply, Share2, Bookmark, BookmarkCheck, Loader2, X, Send, Smile } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { zhCN } from "date-fns/locale";
import PostContent from "../components/PostContent";
import { useSettings } from "../contexts/SettingsContext";
import { cn } from "../lib/utils";
import { isLoginRequiredError } from "../utils/authErrors";
import { openInInternalBrowser } from "../utils/internalLinks";
import { NgaSmileGroupKey, ngaSmileGroups } from "../utils/acEmoticons";
import ImageViewer from "../components/ImageViewer";
import NgaImage from "../components/NgaImage";
import { decodeNgaText } from "../utils/ngaText";

export default function ThreadDetail() {
  const { id } = useParams<{ id: string }>();
  return <ThreadReader key={id} id={id} />;
}

function ThreadReader({ id }: { id?: string; key?: string }) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { fontSize, lineHeight } = useSettings();
  const initialPage = Math.max(1, Number(searchParams.get("page") || "1") || 1);
  const targetPid = searchParams.get("pid");
  
  const [posts, setPosts] = useState<Post[]>([]);
  const [threadTitle, setThreadTitle] = useState("");
  const [replyCount, setReplyCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [originalAuthorId, setOriginalAuthorId] = useState('');
  const [onlyAuthor, setOnlyAuthor] = useState(false);
  const canFilterAuthor = /^[1-9]\d*$/.test(originalAuthorId);
  const requestSeq = useRef(0);
  const moreInFlight = useRef(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  
  const [isSaved, setIsSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  // Reply state
  const [isReplying, setIsReplying] = useState(false);
  const [replyContent, setReplyContent] = useState("");
  const [replyToPid, setReplyToPid] = useState<string | undefined>(undefined);
  const [submittingReply, setSubmittingReply] = useState(false);
  const [showSmilePanel, setShowSmilePanel] = useState(false);
  const [activeSmileGroup, setActiveSmileGroup] = useState<NgaSmileGroupKey>("ac");
  const replyTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  // Pagination state
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  // Image Viewer
  const [fullscreenImage, setFullscreenImage] = useState<string | null>(null);
  const autoFallbackKeyRef = useRef<string | null>(null);
  const positionedPostRef = useRef<string | null>(null);

  const getOriginalThreadUrl = (pageToOpen = initialPage) => {
    const params = new URLSearchParams({ tid: id || "" });
    if (pageToOpen > 1) params.set("page", String(pageToOpen));
    if (targetPid) params.set("pid", targetPid);
    if (onlyAuthor && originalAuthorId) {
      params.set('authorid', originalAuthorId);
      params.delete('pid');
    }
    return `https://bbs.nga.cn/read.php?${params.toString()}`;
  };

  const openOriginalThread = (pageToOpen = initialPage) =>
    openInInternalBrowser(getOriginalThreadUrl(pageToOpen));

  const leaveFailedThread = () => {
    const historyIndex = Number(window.history.state?.idx || 0);
    if (historyIndex > 0) {
      navigate(-1);
    } else {
      navigate("/", { replace: true });
    }
  };

  const openOriginalAfterFailure = async (message: string, pageToOpen: number) => {
    const fallbackKey = `${id}:${pageToOpen}:${targetPid || ""}:${onlyAuthor}`;
    if (autoFallbackKeyRef.current === fallbackKey) return;

    autoFallbackKeyRef.current = fallbackKey;
    setLoading(true);
    setError("");

    try {
      const result = await openOriginalThread(pageToOpen);
      if (result === "invalid") throw new Error("原帖链接无效");
      if (result === "native") leaveFailedThread();
    } catch (openError: any) {
      console.error("Open original thread after API failure:", { message, openError });
      autoFallbackKeyRef.current = null;
      setError(`内置浏览器打开失败: ${openError?.message || "未知错误"}`);
      setLoading(false);
    }
  };

  useEffect(() => {
    if (id) {
      autoFallbackKeyRef.current = null;
      positionedPostRef.current = null;
      // Check local storage for initial state, but we should ideally fetch from NGA
      const saved = JSON.parse(localStorage.getItem('nreader_saved_threads') || '[]');
      setIsSaved(saved.some((t: any) => t.id === id));
      
      moreInFlight.current = false;
      setLoadingMore(false);
      if (scrollRef.current) scrollRef.current.scrollTop = 0;
      fetchPosts(false, onlyAuthor ? 1 : initialPage);
    }
    return () => { requestSeq.current++; };
  }, [id, initialPage, onlyAuthor]);

  useEffect(() => {
    const key = `${id}:${initialPage}:${targetPid}`;
    if (!targetPid || onlyAuthor) {
      positionedPostRef.current = null;
      return;
    }
    if (loading || positionedPostRef.current === key) return;
    const frame = requestAnimationFrame(() => {
      const target = document.getElementById(`post-${targetPid}`);
      if (target) {
        target.scrollIntoView({ block: "center" });
        positionedPostRef.current = key;
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [id, initialPage, targetPid, loading, posts, onlyAuthor]);

  const fetchPosts = async (useGuest = false, pageToLoad = onlyAuthor ? 1 : initialPage, request = ++requestSeq.current) => {
    if (!id) return;
    moreInFlight.current = false;
    setLoadingMore(false);
    setLoading(true);
    setError("");
    try {
      const data = await getPostsByThread(id, pageToLoad, useGuest, onlyAuthor ? originalAuthorId : undefined);
      if (request !== requestSeq.current) return;
      if (data.posts.length === 0 && !onlyAuthor) {
        throw new Error("该帖子暂无内容或已被删除");
      }
      setPosts(data.posts);
      setThreadTitle(decodeNgaText(data.threadTitle) || "无标题");
      setReplyCount(data.replyCount || 0);
      if (data.authorId) setOriginalAuthorId(data.authorId);
      setPage(pageToLoad);
      setHasMore(data.hasMore);
      setLoading(false);
    } catch (err: any) {
      if (request !== requestSeq.current) return;
      console.error("Fetch posts error:", err);
      
      if (!useGuest) {
        // Try guest mode if authenticated fetch fails; public threads should still be readable.
        await fetchPosts(true, pageToLoad, request);
      } else if (onlyAuthor) {
        setError(err.message || '楼主内容加载失败');
        setLoading(false);
      } else {
        await openOriginalAfterFailure(err.message || "未知错误", pageToLoad);
      }
    }
  };

  const loadMore = async () => {
    if (loading || moreInFlight.current || !hasMore || !id) return;
    moreInFlight.current = true;
    setLoadingMore(true);
    const request = requestSeq.current;
    const nextPage = page + 1;
    try {
      let data;
      try {
        data = await getPostsByThread(id, nextPage, false, onlyAuthor ? originalAuthorId : undefined);
      } catch (error) {
        console.warn("Authenticated page load failed, retrying as guest:", error);
        if (request !== requestSeq.current) return;
        data = await getPostsByThread(id, nextPage, true, onlyAuthor ? originalAuthorId : undefined);
      }
      if (request !== requestSeq.current) return;
      if (data.posts.length === 0) {
        setHasMore(false);
      } else {
        const existingIds = new Set(posts.map(p => p.id));
        const newPosts = data.posts.filter(p => !existingIds.has(p.id));
        const mergedPosts = [...posts, ...newPosts];
        setPosts(mergedPosts);
        setPage(nextPage);
        setReplyCount(data.replyCount || replyCount);
        setHasMore(newPosts.length > 0 && data.hasMore);
      }
    } catch (err: any) {
      console.error("Failed to load more posts:", err);
    } finally {
      if (request === requestSeq.current) {
        moreInFlight.current = false;
        setLoadingMore(false);
      }
    }
  };

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const { scrollTop, clientHeight, scrollHeight } = e.currentTarget;
    if (scrollHeight - scrollTop <= clientHeight * 1.5) {
      loadMore();
    }
  };

  const handleToggleSave = async () => {
    if (!id || saving) return;
    setSaving(true);
    try {
      await toggleFavorThread(id, isSaved ? 'del' : 'add');
      
      // Update local storage for offline/quick access
      const saved = JSON.parse(localStorage.getItem('nreader_saved_threads') || '[]');
      let newSaved;
      if (isSaved) {
        newSaved = saved.filter((t: any) => t.id !== id);
      } else {
        newSaved = [...saved, { 
          id, 
          title: threadTitle, 
          author: posts[0]?.author || '未知', 
          replyCount, 
          createdAt: new Date().toISOString() 
        }];
      }
      localStorage.setItem('nreader_saved_threads', JSON.stringify(newSaved));
      setIsSaved(!isSaved);
    } catch (err: any) {
      alert(`收藏失败: ${err.message}`);
    } finally {
      setSaving(false);
    }
  };

  const handleVote = async (pid: string, value: 1 | -1) => {
    if (!id) return;
    try {
      await votePost(id, pid, value);
      // Optimistically update UI
      setPosts(posts.map(p => {
        if (p.id === pid) {
          return { ...p, likes: p.likes + value };
        }
        return p;
      }));
    } catch (err: any) {
      alert(`操作失败: ${err.message}`);
    }
  };

  const handleReplySubmit = async () => {
    if (!id || !replyContent.trim()) return;
    setSubmittingReply(true);
    try {
      await checkIn().catch((err) => {
        console.warn("Check-in before reply skipped:", err);
      });
      await replyPost(id, replyContent, replyToPid);
      setReplyContent("");
      setIsReplying(false);
      setShowSmilePanel(false);
      setReplyToPid(undefined);
      fetchPosts(false, page); // Refresh posts
    } catch (err: any) {
      if (/签到|check.?in|发言|回帖|评论/.test(String(err.message || ""))) {
        try {
          await checkIn();
          await replyPost(id, replyContent, replyToPid);
          setReplyContent("");
          setIsReplying(false);
          setShowSmilePanel(false);
          setReplyToPid(undefined);
          fetchPosts(false, page);
        } catch (retryErr: any) {
          alert(`回复失败: ${retryErr.message}`);
        }
      } else {
        alert(`回复失败: ${err.message}`);
      }
    } finally {
      setSubmittingReply(false);
    }
  };

  const openReplyModal = (pid?: string) => {
    setReplyToPid(pid);
    setShowSmilePanel(false);
    setIsReplying(true);
  };

  const insertSmile = (code: string) => {
    const textarea = replyTextareaRef.current;
    if (!textarea) {
      setReplyContent((current) => `${current}${code}`);
      return;
    }

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const nextValue = `${replyContent.slice(0, start)}${code}${replyContent.slice(end)}`;
    setReplyContent(nextValue);
    requestAnimationFrame(() => {
      textarea.focus();
      textarea.setSelectionRange(start + code.length, start + code.length);
    });
  };

  const handleShare = () => {
    const ngaUrl = `https://bbs.nga.cn/read.php?tid=${id}`;
    if (navigator.share) {
      navigator.share({
        title: threadTitle,
        url: ngaUrl
      }).catch(err => {
        console.error('Share failed', err);
      });
    } else {
      navigator.clipboard.writeText(ngaUrl);
      alert("原帖链接已复制到剪贴板");
    }
  };

  // Dynamic typography classes based on settings
  const textClasses = cn(
    "text-gray-800 dark:text-gray-200 break-words",
    {
      'text-sm': fontSize === 'small',
      'text-base': fontSize === 'medium',
      'text-lg': fontSize === 'large',
      'leading-snug': lineHeight === 'tight',
      'leading-relaxed': lineHeight === 'normal',
      'leading-loose': lineHeight === 'loose',
    }
  );
  const activeSmileGroupData = ngaSmileGroups.find((group) => group.key === activeSmileGroup) || ngaSmileGroups[0];

  return (
    <div className="flex flex-col h-full min-h-0 overflow-hidden bg-[#FFFDF5] dark:bg-zinc-950">
      <header className="shrink-0 sticky top-0 z-20 bg-[#FFFDF5]/95 dark:bg-zinc-900/95 backdrop-blur-md border-b border-gray-200 dark:border-zinc-800 px-2 py-2 flex items-center justify-between">
        <button 
          onClick={() => navigate(-1)}
          aria-label="返回"
          className="p-2 rounded-full hover:bg-[#FDF4D4] dark:hover:bg-zinc-800 transition-colors"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className="flex-1 px-2 min-w-0 flex justify-center">
          <span className="text-sm font-medium text-gray-500 truncate">帖子详情</span>
        </div>
        <div className="flex items-center">
          <label title={canFilterAuthor ? '仅看楼主' : '该帖暂无可用于筛选的楼主账号'} className="flex items-center gap-1.5 text-xs text-gray-600 dark:text-gray-300 px-2 py-2 whitespace-nowrap">
            <input type="checkbox" checked={onlyAuthor} disabled={!canFilterAuthor} onChange={event => setOnlyAuthor(event.target.checked)} className="w-4 h-4 accent-amber-600" />
            仅看楼主
          </label>
          <button 
            onClick={handleToggleSave}
            disabled={saving}
            className="p-2 rounded-full hover:bg-[#FDF4D4] dark:hover:bg-zinc-800 transition-colors disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-5 h-5 animate-spin text-gray-400" /> : isSaved ? <BookmarkCheck className="w-5 h-5 text-amber-600 dark:text-amber-400" /> : <Bookmark className="w-5 h-5 text-gray-600 dark:text-gray-300" />}
          </button>
        </div>
      </header>

      <div ref={scrollRef} className="reader-scroll pb-20" onScroll={handleScroll}>
        {loading ? (
          <div className="flex items-center justify-center p-12">
            <Loader2 className="w-8 h-8 animate-spin text-amber-500" />
          </div>
        ) : error ? (
          <div className="flex flex-col items-center justify-center p-12 text-center">
            <div className="text-red-500 text-sm mb-4">
              {isLoginRequiredError(error) ? "需要登录才能查看此帖子" : `加载失败: ${error}`}
            </div>
            {isLoginRequiredError(error) ? (
              <div className="flex gap-2">
                <button 
                  onClick={() => navigate("/profile")}
                  className="px-6 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-full text-sm font-medium transition-colors"
                >
                  去登录
                </button>
                <button 
                  type="button"
                  onClick={() => void openOriginalThread(initialPage)}
                  className="px-6 py-2 bg-gray-600 hover:bg-gray-700 text-white rounded-full text-sm font-medium transition-colors"
                >
                  内置浏览器打开
                </button>
              </div>
            ) : (
              <div className="flex gap-2">
                <button 
                  onClick={() => {
                    autoFallbackKeyRef.current = null;
                    void fetchPosts();
                  }}
                  className="px-6 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-full text-sm font-medium transition-colors"
                >
                  重试
                </button>
                <button 
                  type="button"
                  onClick={() => void openOriginalThread(initialPage)}
                  className="px-6 py-2 bg-gray-600 hover:bg-gray-700 text-white rounded-full text-sm font-medium transition-colors"
                >
                  内置浏览器打开
                </button>
              </div>
            )}
          </div>
        ) : (
          <>
            {/* Title Section */}
            <div className="px-4 pt-5 pb-4 border-b border-gray-100 dark:border-zinc-800/50">
              <h1 className="text-xl font-bold text-gray-900 dark:text-gray-50 leading-snug mb-3">
                {threadTitle}
              </h1>
              <div className="flex items-center justify-between text-xs text-gray-500 dark:text-gray-400">
                <span>{replyCount} 回复</span>
              </div>
            </div>

            {/* Posts */}
            <div className="divide-y divide-gray-100 dark:divide-zinc-800/50">
              {onlyAuthor && posts.length === 0 && <p className="p-8 text-center text-sm text-gray-500">暂无可见的楼主发言</p>}
              {posts.map((post) => (
                <div
                  key={post.id}
                  id={`post-${post.id}`}
                  className={`p-4 ${targetPid === post.id ? "bg-amber-50 dark:bg-amber-900/20 ring-1 ring-inset ring-amber-200 dark:ring-amber-800" : ""}`}
                >
                  {/* Post Header */}
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      {post.avatar ? (
                        <NgaImage src={post.avatar} alt="avatar" className="w-8 h-8 rounded-full object-cover bg-[#FDF4D4] dark:bg-zinc-800" referrerPolicy="no-referrer" />
                      ) : (
                        <div className="w-8 h-8 rounded-full bg-amber-100 dark:bg-amber-900/50 flex items-center justify-center text-amber-600 dark:text-amber-400 font-bold text-sm">
                          {(post.author || "未知").toString().charAt(0)}
                        </div>
                      )}
                      <div>
                        <div className="font-medium text-sm text-gray-900 dark:text-gray-200">
                          {post.author}
                        </div>
                        <div className="text-[10px] text-gray-500 dark:text-gray-400">
                          第 {post.floor} 楼 · {post.createdAt}
                        </div>
                      </div>
                    </div>
                    {(Number(post.floor) === 0 || (canFilterAuthor && post.authorId === originalAuthorId)) && (
                      <span className="px-2 py-0.5 bg-amber-50 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400 text-[10px] font-bold rounded">
                         楼主
                      </span>
                    )}
                  </div>

                  {/* Post Content */}
                  <div className={textClasses}>
                    <PostContent content={post.content} onImageClick={setFullscreenImage} />
                  </div>

                  {/* Post Actions */}
                  <div className="mt-4 flex items-center justify-end gap-4 text-gray-400 dark:text-gray-500">
                    <button 
                      onClick={() => handleVote(post.id, 1)}
                      className="flex items-center gap-1.5 text-xs hover:text-amber-600 dark:hover:text-amber-400 transition-colors"
                    >
                      <ThumbsUp className="w-4 h-4" />
                      {post.likes > 0 && <span>{post.likes}</span>}
                    </button>
                    <button 
                      onClick={() => handleVote(post.id, -1)}
                      className="flex items-center gap-1.5 text-xs hover:text-red-600 dark:hover:text-red-400 transition-colors"
                    >
                      <ThumbsDown className="w-4 h-4" />
                    </button>
                    <button 
                      onClick={() => openReplyModal(post.id)}
                      className="flex items-center gap-1.5 text-xs hover:text-amber-600 dark:hover:text-amber-400 transition-colors"
                    >
                      <MessageSquareReply className="w-4 h-4" />
                      回复
                    </button>
                  </div>
                </div>
              ))}
              {loadingMore && (
                <div className="p-4 flex justify-center border-t border-gray-100 dark:border-zinc-800/50">
                  <Loader2 className="w-5 h-5 animate-spin text-amber-500" />
                </div>
              )}
              {!loadingMore && hasMore && (
                <div className="p-4 flex justify-center border-t border-gray-100 dark:border-zinc-800/50">
                  <button
                    type="button"
                    onClick={loadMore}
                    className="px-4 py-2 bg-[#FDF4D4] dark:bg-zinc-800 text-amber-700 dark:text-amber-300 rounded-full text-sm font-medium active:scale-95 transition-transform"
                  >
                    加载更多
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* Bottom Action Bar */}
      <div className="fixed bottom-16 left-0 right-0 max-w-md mx-auto bg-[#FFFDF5]/95 dark:bg-zinc-900/95 backdrop-blur-md border-t border-gray-200 dark:border-zinc-800 p-3 flex items-center gap-3 z-40">
        <button 
          onClick={() => openReplyModal()}
          className="flex-1 bg-[#FDF4D4] dark:bg-zinc-800 rounded-full px-4 py-2 text-sm text-gray-500 dark:text-gray-400 flex items-center cursor-text text-left"
        >
          说点什么...
        </button>
        <button 
          onClick={handleShare}
          className="p-2 text-gray-500 hover:text-amber-600 dark:hover:text-amber-400 transition-colors"
        >
          <Share2 className="w-5 h-5" />
        </button>
      </div>

      {/* Reply Panel */}
      {isReplying && (
        <div className="fixed bottom-0 left-0 right-0 z-50 flex items-end justify-center pointer-events-none">
          <div className="bg-[#FFFDF5] dark:bg-zinc-900 w-full max-w-md rounded-t-2xl shadow-[0_-10px_30px_rgba(0,0,0,0.1)] overflow-hidden animate-in slide-in-from-bottom-full duration-200 pointer-events-auto border-t border-gray-200 dark:border-zinc-800 mb-16">
            <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100 dark:border-zinc-800">
              <h3 className="text-base font-medium text-gray-900 dark:text-gray-100">
                {replyToPid ? "回复帖子" : "发表回复"}
              </h3>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleReplySubmit}
                  disabled={!replyContent.trim() || submittingReply}
                  className="flex items-center gap-1.5 px-4 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-full text-sm font-medium transition-colors disabled:opacity-50"
                >
                  {submittingReply ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                  发送
                </button>
                <button 
                  onClick={() => setIsReplying(false)}
                  className="p-1.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 rounded-full hover:bg-[#FDF4D4] dark:hover:bg-zinc-800 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="p-4">
              <textarea
                ref={replyTextareaRef}
                autoFocus
                value={replyContent}
                onChange={(e) => setReplyContent(e.target.value)}
                placeholder="在此输入回复内容..."
                className="w-full h-44 p-3 bg-[#FFF9E6] dark:bg-zinc-800 border border-gray-200 dark:border-zinc-700 rounded-xl resize-none focus:outline-none focus:ring-2 focus:ring-amber-500/50 text-gray-900 dark:text-gray-100 text-sm"
              />
              <div className="mt-3 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setShowSmilePanel((value) => !value)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                    showSmilePanel
                      ? "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300"
                      : "bg-[#FDF4D4] text-gray-700 dark:bg-zinc-800 dark:text-gray-200"
                  }`}
                >
                  <Smile className="w-4 h-4" />
                  表情
                </button>
                <span className="text-xs text-gray-400">{replyContent.length}</span>
              </div>
              {showSmilePanel && (
                <div className="mt-3 rounded-xl border border-gray-100 dark:border-zinc-800 bg-[#FFF9E6] dark:bg-zinc-950 overflow-hidden">
                  <div className="flex gap-1 p-2 border-b border-gray-100 dark:border-zinc-800 overflow-x-auto">
                    {ngaSmileGroups.map((group) => (
                      <button
                        key={group.key}
                        type="button"
                        onClick={() => setActiveSmileGroup(group.key)}
                        className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                          activeSmileGroup === group.key
                            ? "bg-amber-600 text-white"
                            : "bg-[#FFFDF5] text-gray-600 dark:bg-zinc-900 dark:text-gray-300"
                        }`}
                      >
                        {group.label}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-7 gap-1 p-2 max-h-40 overflow-y-auto overscroll-y-none">
                    {activeSmileGroupData.smiles.map((smile) => (
                      <button
                        key={`${activeSmileGroupData.key}-${smile.name}`}
                        type="button"
                        title={smile.name}
                        onClick={() => insertSmile(smile.code)}
                        className="aspect-square rounded-lg bg-[#FFFDF5] dark:bg-zinc-900 border border-transparent hover:border-amber-200 dark:hover:border-amber-800 active:scale-95 transition-all flex items-center justify-center"
                      >
                        <NgaImage
                          src={smile.url}
                          alt={smile.name}
                          className="w-7 h-7 object-contain"
                          referrerPolicy="no-referrer"
                        />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Image Viewer */}
      {fullscreenImage && (
        <ImageViewer
          src={fullscreenImage}
          alt="帖子图片"
          onClose={() => setFullscreenImage(null)}
        />
      )}
    </div>
  );
}
