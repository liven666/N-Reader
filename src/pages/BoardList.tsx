import React, { useState, useEffect, useLayoutEffect, useRef } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { getFavorBoards, getCachedFavorBoards, toggleFavorBoard, searchThreads, Board, Thread } from "../services/ngaApi";
import { ChevronRight, Search, Loader2, Star, MessageSquare, Clock, GripVertical, Edit2, Trash2, Plus, LayoutGrid } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { zhCN } from "date-fns/locale";
import { SortableList } from "../components/SortableList";
import { HotBoardEditModal } from "../components/HotBoardEditModal";
import { isLoginRequiredError } from "../utils/authErrors";
import BoardIcon from "../components/BoardIcon";
import { useSettings, titleFontClasses } from "../contexts/SettingsContext";
import { decodeNgaText } from "../utils/ngaText";
import { readHotBoards, saveHotBoards } from "../services/hotBoards";

const SEARCH_HISTORY_KEY = "nreader_search_history";
const SEARCH_STATE_KEY = "nreader_search_state";
const MAX_SEARCH_HISTORY = 20;

interface SavedSearchState {
  query: string;
  results: Thread[];
  page: number;
  hasMore: boolean;
  error: string;
  scrollTop: number;
  updatedAt: number;
}

function readSearchHistory(): string[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(SEARCH_HISTORY_KEY) || "[]");
    return Array.isArray(parsed) ? parsed.filter((item) => typeof item === "string") : [];
  } catch {
    return [];
  }
}

function writeSearchHistory(history: string[]) {
  localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(history));
}

function getInitialSearchQuery() {
  if (typeof window === "undefined") return "";
  return new URLSearchParams(window.location.search).get("q")?.trim() || "";
}

function readSavedSearchState(query: string): SavedSearchState | null {
  if (!query) return null;
  try {
    const parsed = JSON.parse(sessionStorage.getItem(SEARCH_STATE_KEY) || "null");
    if (!parsed || parsed.query !== query || !Array.isArray(parsed.results)) return null;
    return {
      query: parsed.query,
      results: parsed.results,
      page: Number(parsed.page) || 1,
      hasMore: Boolean(parsed.hasMore),
      error: typeof parsed.error === "string" ? parsed.error : "",
      scrollTop: Number(parsed.scrollTop) || 0,
      updatedAt: Number(parsed.updatedAt) || 0,
    };
  } catch {
    return null;
  }
}

interface BoardListProps {
  forumTabs?: React.ReactNode;
  directoryHref?: string;
  catalogBoards?: Board[];
}

export default function BoardList({ forumTabs, directoryHref = '/forums?category=other', catalogBoards = [] }: BoardListProps = {}) {
  const { titleFontSize } = useSettings();
  const initialSearchRef = useRef<{ query: string; state: SavedSearchState | null } | null>(null);
  if (!initialSearchRef.current) {
    const query = getInitialSearchQuery();
    initialSearchRef.current = { query, state: readSavedSearchState(query) };
  }

  const initialSearch = initialSearchRef.current;
  const [, setUrlSearchParams] = useSearchParams();
  const cached = getCachedFavorBoards();
  const [favorBoards, setFavorBoards] = useState<Board[]>(cached || []);
  const [loading, setLoading] = useState(!cached);
  const [error, setError] = useState("");
  const [isSearching, setIsSearching] = useState(initialSearch.query.length > 0);
  const [searchQuery, setSearchQuery] = useState(initialSearch.query);
  const [toggling, setToggling] = useState<string | null>(null);
  const [showAllFavs, setShowAllFavs] = useState(false);
  const [searchHistory, setSearchHistory] = useState<string[]>(readSearchHistory);
  
  const rootRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const skipInitialSearchRef = useRef(Boolean(initialSearch.state));
  const restoredScrollTopRef = useRef(initialSearch.state?.scrollTop || 0);
  const searchRequestSeq = useRef(0);
  
  // Hot boards state
  const [hotBoards, setHotBoards] = useState<Board[]>(readHotBoards);
  const [isEditingHotBoards, setIsEditingHotBoards] = useState(false);
  const [editingBoard, setEditingBoard] = useState<Board | null>(null);
  const [showEditModal, setShowEditModal] = useState(false);

  // Favor boards order state
  const [favorBoardOrder, setFavorBoardOrder] = useState<string[]>(() => {
    const saved = localStorage.getItem('nreader_favor_board_order');
    return saved ? JSON.parse(saved) : [];
  });
  const [isEditingFavorBoards, setIsEditingFavorBoards] = useState(false);

  const [searchThreadsResult, setSearchThreadsResult] = useState<Thread[]>(initialSearch.state?.results || []);
  const [isSearchingThreads, setIsSearchingThreads] = useState(false);
  const [searchThreadError, setSearchThreadError] = useState(initialSearch.state?.error || "");
  const [searchPage, setSearchPage] = useState(initialSearch.state?.page || 1);
  const [hasMoreThreads, setHasMoreThreads] = useState(initialSearch.state?.hasMore ?? true);

  const trimmedSearchQuery = searchQuery.trim();
  const matchingBoards = trimmedSearchQuery
    ? Array.from(new Map([...favorBoards, ...hotBoards, ...catalogBoards]
      .filter(b => b.name.toLowerCase().includes(trimmedSearchQuery.toLowerCase()))
      .map(b => [b.id, b])).values())
    : [];

  const getSearchScrollTop = () => rootRef.current?.scrollTop || 0;

  const persistSearchState = (scrollTop = getSearchScrollTop()) => {
    const query = searchQuery.trim();
    if (!query) {
      sessionStorage.removeItem(SEARCH_STATE_KEY);
      return;
    }

    sessionStorage.setItem(SEARCH_STATE_KEY, JSON.stringify({
      query,
      results: searchThreadsResult,
      page: searchPage,
      hasMore: hasMoreThreads,
      error: searchThreadError,
      scrollTop,
      updatedAt: Date.now(),
    }));
  };

  const addSearchHistory = (query: string) => {
    const normalized = query.trim();
    if (normalized.length < 2) return;

    setSearchHistory((prev) => {
      const next = [normalized, ...prev.filter((item) => item !== normalized)].slice(0, MAX_SEARCH_HISTORY);
      writeSearchHistory(next);
      return next;
    });
  };

  const removeSearchHistory = (query: string) => {
    setSearchHistory((prev) => {
      const next = prev.filter((item) => item !== query);
      writeSearchHistory(next);
      return next;
    });
  };

  const clearSearchHistory = () => {
    setSearchHistory([]);
    writeSearchHistory([]);
  };

  const applyHistorySearch = (query: string) => {
    setIsSearching(true);
    setSearchQuery(query);
  };

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && !isSearchingThreads && hasMoreThreads) {
          loadMoreThreads();
        }
      },
      { threshold: 0.1 }
    );
    if (bottomRef.current) {
      observer.observe(bottomRef.current);
    }
    return () => observer.disconnect();
  }, [isSearchingThreads, hasMoreThreads, searchPage, searchQuery]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const query = searchQuery.trim();
    if (query) {
      params.set("q", query);
    } else {
      params.delete("q");
    }
    setUrlSearchParams(params, { replace: true });
  }, [searchQuery, setUrlSearchParams]);

  useEffect(() => {
    if (searchQuery.trim()) {
      persistSearchState();
    } else {
      sessionStorage.removeItem(SEARCH_STATE_KEY);
    }
  }, [searchQuery, searchThreadsResult, searchPage, hasMoreThreads, searchThreadError]);

  useLayoutEffect(() => {
    if (!restoredScrollTopRef.current || !searchThreadsResult.length) return;
    const scrollContainer = rootRef.current;
    if (scrollContainer) {
      scrollContainer.scrollTop = restoredScrollTopRef.current;
      restoredScrollTopRef.current = 0;
    }
  }, [searchThreadsResult.length]);

  const sortFavorBoards = (boards: Board[], order: string[]) => {
    return [...boards].sort((a, b) => {
      const indexA = order.indexOf(a.id);
      const indexB = order.indexOf(b.id);
      if (indexA === -1 && indexB === -1) return 0;
      if (indexA === -1) return 1;
      if (indexB === -1) return -1;
      return indexA - indexB;
    });
  };

  const fetchBoards = (force = false) => {
    if (!force && getCachedFavorBoards()) {
      setFavorBoards(sortFavorBoards(getCachedFavorBoards()!, favorBoardOrder));
      setLoading(false);
      return;
    }
    setLoading(true);
    getFavorBoards(force)
      .then(data => {
        setFavorBoards(sortFavorBoards(data, favorBoardOrder));
        setLoading(false);
      })
      .catch(err => {
        setError(err.message);
        setLoading(false);
      });
  };

  useEffect(() => {
    fetchBoards();
  }, []);

  const performThreadSearch = async (query: string, page: number, append = false) => {
    const normalizedQuery = query.trim();
    if (normalizedQuery.length < 2) return;

    const requestSeq = ++searchRequestSeq.current;
    setIsSearchingThreads(true);
    setSearchThreadError("");
    if (page === 1) addSearchHistory(normalizedQuery);

    try {
      const data = await searchThreads(normalizedQuery, page);
      if (requestSeq !== searchRequestSeq.current) return;
      setSearchThreadsResult(prev => append ? [...prev, ...data] : data);
      setHasMoreThreads(data.length > 0);
    } catch (err: any) {
      if (requestSeq !== searchRequestSeq.current) return;
      setSearchThreadError(err.message);
    } finally {
      if (requestSeq === searchRequestSeq.current) {
        setIsSearchingThreads(false);
      }
    }
  };

  useEffect(() => {
    const query = searchQuery.trim();
    if (skipInitialSearchRef.current && query === initialSearch.query) {
      return;
    }
    skipInitialSearchRef.current = false;

    if (query.length > 1) {
      setSearchThreadsResult([]);
      setSearchThreadError("");
      setSearchPage(1);
      setHasMoreThreads(true);
      setIsSearchingThreads(true);

      const timer = setTimeout(() => {
        performThreadSearch(query, 1, false);
      }, 500);
      return () => clearTimeout(timer);
    } else {
      searchRequestSeq.current += 1;
      setSearchThreadsResult([]);
      setSearchThreadError("");
      setSearchPage(1);
      setHasMoreThreads(true);
      setIsSearchingThreads(false);
    }
  }, [searchQuery]);

  const loadMoreThreads = () => {
    const query = searchQuery.trim();
    if (!isSearchingThreads && hasMoreThreads && query.length > 1) {
      const nextPage = searchPage + 1;
      setSearchPage(nextPage);
      performThreadSearch(query, nextPage, true);
    }
  };

  const resetSearch = () => {
    searchRequestSeq.current += 1;
    setIsSearching(false);
    setSearchQuery("");
    setSearchThreadsResult([]);
    setSearchThreadError("");
    setSearchPage(1);
    setHasMoreThreads(true);
    setIsSearchingThreads(false);
    sessionStorage.removeItem(SEARCH_STATE_KEY);
  };

  const handleToggleFavor = async (e: React.MouseEvent, boardId: string, isFavorited: boolean) => {
    e.preventDefault();
    e.stopPropagation();
    if (toggling) return;
    
    setToggling(boardId);
    try {
      await toggleFavorBoard(boardId, isFavorited ? 'del' : 'add');
      fetchBoards(true);
    } catch (err: any) {
      alert(`操作失败: ${err.message}`);
    } finally {
      setToggling(null);
    }
  };

  const isBoardFavorited = (id: string) => favorBoards.some(b => b.id === id);

  const handleSaveHotBoard = (board: Board) => {
    let newBoards;
    if (editingBoard) {
      newBoards = hotBoards.map(b => b.id === editingBoard.id ? board : b);
    } else {
      newBoards = [...hotBoards, board];
    }
    setHotBoards(saveHotBoards(newBoards));
    setShowEditModal(false);
    setEditingBoard(null);
  };

  const handleDeleteHotBoard = (id: string) => {
    const newBoards = hotBoards.filter(b => b.id !== id);
    setHotBoards(saveHotBoards(newBoards));
  };

  const handleReorderHotBoards = (newBoards: Board[]) => {
    setHotBoards(saveHotBoards(newBoards));
  };

  const handleReorderFavorBoards = (newBoards: Board[]) => {
    setFavorBoards(newBoards);
    const newOrder = newBoards.map(b => b.id);
    setFavorBoardOrder(newOrder);
    localStorage.setItem('nreader_favor_board_order', JSON.stringify(newOrder));
  };

  return (
    <div className="flex flex-col h-full min-h-0 overflow-hidden">
      <header className="shrink-0 sticky top-0 z-10 bg-[#FFFDF5]/80 dark:bg-zinc-900/80 backdrop-blur-md border-b border-gray-100 dark:border-zinc-800 px-4 py-3 flex items-center justify-between">
        {isSearching ? (
          <div className="flex-1 flex items-center bg-[#FDF4D4] dark:bg-zinc-800 rounded-full px-3 py-1.5 mr-2">
            <Search className="w-4 h-4 text-gray-400 mr-2" />
            <input
              type="text"
              autoFocus
              placeholder="搜索板块或帖子..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="flex-1 bg-transparent border-none outline-none text-sm text-gray-900 dark:text-gray-100 placeholder-gray-400"
            />
          </div>
        ) : (
          <h1 className="text-xl font-bold tracking-tight">N-Reader</h1>
        )}
        {!isSearching && !forumTabs && <Link to={directoryHref} aria-label="论坛专区" title="论坛专区" className="ml-auto mr-2 p-2 rounded-md text-gray-600 dark:text-gray-300 hover:bg-[#FDF4D4] dark:hover:bg-zinc-800"><LayoutGrid size={21} /></Link>}
        <button
          aria-label={isSearching ? '取消搜索' : '搜索板块或帖子'}
          title={isSearching ? '取消搜索' : '搜索板块或帖子'}
          onClick={() => {
            if (isSearching) {
              resetSearch();
            } else {
              setIsSearching(true);
            }
          }}
          className="p-2 rounded-full bg-[#FDF4D4] dark:bg-zinc-800 text-gray-600 dark:text-gray-300 hover:bg-[#F0E6D2] dark:hover:bg-zinc-700 transition-colors"
        >
          {isSearching ? <span className="text-sm px-1">取消</span> : <Search className="w-5 h-5" />}
        </button>
      </header>
      {forumTabs}

      <div ref={rootRef} className="reader-scroll p-4 space-y-6">
        {isSearching && trimmedSearchQuery === "" ? (
          <section>
            <div className="flex items-center justify-between px-1 mb-3">
              <h2 className="text-sm font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                搜索历史
              </h2>
              {searchHistory.length > 0 && (
                <button
                  onClick={clearSearchHistory}
                  className="text-xs text-amber-600 dark:text-amber-400 font-medium"
                >
                  清空
                </button>
              )}
            </div>
            <div className="bg-[#FFFDF5] dark:bg-zinc-900 rounded-xl border border-gray-100 dark:border-zinc-800 overflow-hidden divide-y divide-gray-100 dark:divide-zinc-800">
              {searchHistory.length > 0 ? (
                searchHistory.map((item) => (
                  <div key={item} className="flex items-center">
                    <button
                      onClick={() => applyHistorySearch(item)}
                      className="flex-1 min-w-0 flex items-center p-4 text-left hover:bg-[#FFF9E6] dark:hover:bg-zinc-800/50 transition-colors"
                    >
                      <Clock className="w-4 h-4 text-gray-400 mr-3 shrink-0" />
                      <span className="text-sm text-gray-800 dark:text-gray-100 truncate">{item}</span>
                    </button>
                    <button
                      onClick={() => removeSearchHistory(item)}
                      className="p-4 text-gray-400 hover:text-red-500 transition-colors"
                      aria-label={`删除搜索记录 ${item}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))
              ) : (
                <div className="p-8 text-center text-gray-500 dark:text-gray-400 text-sm">
                  暂无搜索记录
                </div>
              )}
            </div>
          </section>
        ) : trimmedSearchQuery !== "" ? (
          <section>
            <h2 className="text-sm font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-3 px-1">
              搜索结果
            </h2>
            <div className="bg-[#FFFDF5] dark:bg-zinc-900 rounded-xl border border-gray-100 dark:border-zinc-800 overflow-hidden divide-y divide-gray-100 dark:divide-zinc-800">
              {matchingBoards.map((board) => (
                <Link
                  key={`search-${board.id}`}
                  to={`/board/${board.id}`}
                  className="flex items-center p-4 hover:bg-[#FFF9E6] dark:hover:bg-zinc-800/50 transition-colors active:bg-[#FDF4D4] dark:active:bg-zinc-800"
                >
                  <BoardIcon board={board} className="w-9 h-9 mr-3" />
                  <div className="flex-1 min-w-0">
                    <h3 className="text-base font-medium break-words">{board.name}</h3>
                  </div>
                  <button 
                    onClick={(e) => handleToggleFavor(e, board.id, isBoardFavorited(board.id))}
                    className="p-2 mr-2 rounded-full hover:bg-[#FDF4D4] dark:hover:bg-zinc-700 transition-colors"
                  >
                    {toggling === board.id ? (
                      <Loader2 className="w-5 h-5 animate-spin text-gray-400" />
                    ) : (
                      <Star className={`w-5 h-5 ${isBoardFavorited(board.id) ? 'fill-yellow-400 text-yellow-400' : 'text-gray-400'}`} />
                    )}
                  </button>
                  <ChevronRight className="w-5 h-5 text-gray-400" />
                </Link>
              ))}
              {matchingBoards.length === 0 && (
                <div className="p-8 text-center text-gray-500 dark:text-gray-400 text-sm">
                  没有找到相关板块
                </div>
              )}
            </div>
            
            <h2 className="text-sm font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider mt-6 mb-3 px-1">
              帖子搜索结果
            </h2>
            <div className="bg-[#FFFDF5] dark:bg-zinc-900 rounded-xl border border-gray-100 dark:border-zinc-800 overflow-hidden divide-y divide-gray-100 dark:divide-zinc-800">
              {isSearchingThreads && searchThreadsResult.length === 0 ? (
                <div className="flex justify-center p-8">
                  <Loader2 className="w-6 h-6 animate-spin text-amber-500" />
                </div>
              ) : searchThreadError ? (
                <div className="p-8 text-center text-red-500 text-sm">
                  {searchThreadError.includes("注册用户") ? "请先登录以搜索帖子" : `搜索失败: ${searchThreadError}`}
                </div>
              ) : searchThreadsResult.length > 0 ? (
                <>
                  {searchThreadsResult.map((thread) => (
                    <Link
                      key={`thread-${thread.id}`}
                      to={`/thread/${thread.id}`}
                      onClick={() => persistSearchState()}
                      className="block p-4 hover:bg-[#FFF9E6] dark:hover:bg-zinc-800/80 transition-colors active:bg-[#FDF4D4] dark:active:bg-zinc-800"
                    >
                      <div className="flex items-start gap-3">
                        <div className="flex-1 min-w-0">
                          <h2 className={`${titleFontClasses[titleFontSize]} font-medium text-gray-900 dark:text-gray-100 leading-snug mb-2 flex items-start gap-2`}>
                            <span className="line-clamp-3 break-words">{decodeNgaText(thread.title)}</span>
                          </h2>
                          <div className="flex items-center text-xs text-gray-500 dark:text-gray-400 space-x-3">
                            <span className="flex items-center font-medium text-gray-600 dark:text-gray-300">
                              {thread.author}
                            </span>
                            <span className="flex items-center">
                              <Clock className="w-3.5 h-3.5 mr-1" />
                              {formatDistanceToNow(new Date(thread.createdAt), { addSuffix: true, locale: zhCN })}
                            </span>
                            <span className="flex items-center ml-auto">
                              <MessageSquare className="w-3.5 h-3.5 mr-1" />
                              {thread.replyCount}
                            </span>
                          </div>
                        </div>
                      </div>
                    </Link>
                  ))}
                  <div ref={bottomRef} className="h-4" />
                  {isSearchingThreads && searchThreadsResult.length > 0 && (
                    <div className="flex justify-center p-4">
                      <Loader2 className="w-6 h-6 animate-spin text-amber-500" />
                    </div>
                  )}
                </>
              ) : trimmedSearchQuery.length > 1 ? (
                <div className="p-8 text-center text-gray-500 dark:text-gray-400 text-sm">
                  没有找到相关帖子
                </div>
              ) : (
                <div className="p-8 text-center text-gray-500 dark:text-gray-400 text-sm">
                  请输入至少2个字符进行搜索
                </div>
              )}
            </div>
          </section>
        ) : (
          <>
            <section>
              <div className="flex justify-between items-center px-1 mb-3">
                <h2 className="text-sm font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                  我的收藏
                </h2>
                <div className="flex items-center gap-2">
                  <Link to={directoryHref} aria-label="从论坛专区添加收藏" title="从论坛专区添加收藏" className="flex h-8 w-8 items-center justify-center rounded-md text-amber-600 dark:text-amber-400 hover:bg-[#FDF4D4] dark:hover:bg-zinc-800"><Plus size={18} /></Link>
                {favorBoards.length > 0 && (
                  <button 
                    onClick={() => setIsEditingFavorBoards(!isEditingFavorBoards)}
                    className="text-xs text-amber-600 dark:text-amber-400 font-medium"
                  >
                    {isEditingFavorBoards ? '完成' : '编辑'}
                  </button>
                )}
                </div>
              </div>
              
              {loading ? (
                <div className="flex justify-center p-4">
                  <Loader2 className="w-6 h-6 animate-spin text-amber-500" />
                </div>
              ) : error ? (
                <div className="text-sm text-red-500 px-1 mb-4">
                  {isLoginRequiredError(error) ? (
                    <span>请先<Link to="/profile" className="underline text-amber-600">登录</Link>以查看收藏的板块</span>
                  ) : (
                    <span>加载失败: {error}</span>
                  )}
                </div>
              ) : favorBoards.length > 0 ? (
                <div className="space-y-3">
                  {isEditingFavorBoards ? (
                <SortableList
                  items={favorBoards}
                  onReorder={handleReorderFavorBoards}
                  droppableId="favor-boards"
                  direction="vertical"
                  className="space-y-2"
                  keyExtractor={(b) => b.id}
                  renderItem={(board, index, dragHandleProps) => (
                    <div className="flex items-center p-3 bg-[#FFF9E6] dark:bg-zinc-800/50 rounded-xl border border-gray-100 dark:border-zinc-800">
                      <div {...dragHandleProps} className="mr-3 text-gray-400 cursor-grab active:cursor-grabbing">
                        <GripVertical className="w-5 h-5" />
                      </div>
                      <BoardIcon board={board} className="w-9 h-9 mr-3" />
                      <div className="flex-1 min-w-0">
                        <h3 className="text-sm font-medium text-gray-900 dark:text-gray-100 break-words">
                          {board.name}
                        </h3>
                      </div>
                    </div>
                  )}
                />
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  {(showAllFavs ? favorBoards : favorBoards.slice(0, 10)).map((board) => (
                    <Link
                      key={board.id}
                      to={`/board/${board.id}`}
                      className="flex items-center gap-2 p-2.5 min-h-16 bg-[#FFF9E6] dark:bg-zinc-800/50 rounded-lg border border-gray-100 dark:border-zinc-800 hover:shadow-sm transition-colors"
                    >
                      <BoardIcon board={board} className="w-8 h-8" />
                      <div className="flex-1 min-w-0">
                        <h3 className="text-sm leading-snug font-medium text-gray-900 dark:text-gray-100 break-words">
                          {board.name}
                        </h3>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
              
              {favorBoards.length > 10 && !isEditingFavorBoards && (
                <button
                  onClick={() => setShowAllFavs(!showAllFavs)}
                  className="w-full py-2 text-sm text-amber-600 dark:text-amber-400 font-medium bg-[#FFF9E6] dark:bg-zinc-800/50 rounded-xl border border-gray-100 dark:border-zinc-800 hover:bg-[#FDF4D4] dark:hover:bg-zinc-700 transition-colors"
                >
                  {showAllFavs ? "收起" : `展开全部 (${favorBoards.length})`}
                </button>
              )}
            </div>
          ) : (
            <div className="text-sm text-gray-500 px-1 mb-4">暂无收藏的板块</div>
          )}
        </section>

        <section>
          <div className="flex justify-between items-center px-1 mb-3">
            <h2 className="text-sm font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
              热门板块
            </h2>
            <div className="flex items-center gap-2">
              <Link to={directoryHref} aria-label="从论坛专区添加热门板块" title="从论坛专区添加热门板块" className="flex h-8 w-8 items-center justify-center rounded-md text-amber-600 dark:text-amber-400 hover:bg-[#FDF4D4] dark:hover:bg-zinc-800"><Plus size={18} /></Link>
            <button
              onClick={() => setIsEditingHotBoards(!isEditingHotBoards)}
              className="text-xs text-amber-600 dark:text-amber-400 font-medium"
            >
              {isEditingHotBoards ? '完成' : '编辑'}
            </button>
            </div>
          </div>
          <div className="bg-[#FFFDF5] dark:bg-zinc-900 rounded-xl border border-gray-100 dark:border-zinc-800 overflow-hidden divide-y divide-gray-100 dark:divide-zinc-800">
            {isEditingHotBoards ? (
              <SortableList
                items={hotBoards}
                onReorder={handleReorderHotBoards}
                droppableId="hot-boards"
                direction="vertical"
                keyExtractor={(b) => b.id}
                renderItem={(board, index, dragHandleProps) => (
                  <div className="flex items-center p-4 bg-white dark:bg-zinc-900 border-b border-gray-100 dark:border-zinc-800 last:border-0">
                    <div {...dragHandleProps} className="mr-3 text-gray-400 cursor-grab active:cursor-grabbing">
                      <GripVertical className="w-5 h-5" />
                    </div>
                    <BoardIcon board={board} className="w-9 h-9 mr-3" />
                    <div className="flex-1 min-w-0">
                      <h3 className="text-base font-medium break-words">{board.name}</h3>
                    </div>
                    <button 
                      onClick={() => {
                        setEditingBoard(board);
                        setShowEditModal(true);
                      }}
                      className="p-2 mr-1 text-gray-400 hover:text-amber-600 transition-colors"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button 
                      onClick={() => handleDeleteHotBoard(board.id)}
                      className="p-2 text-gray-400 hover:text-red-500 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                )}
              />
            ) : (
              hotBoards.map((board) => (
                <Link
                  key={`hot-${board.id}`}
                  to={`/board/${board.id}`}
                  className="flex items-center p-4 hover:bg-[#FFF9E6] dark:hover:bg-zinc-800/50 transition-colors active:bg-[#FDF4D4] dark:active:bg-zinc-800"
                >
                  <BoardIcon board={board} className="w-9 h-9 mr-3" />
                  <div className="flex-1 min-w-0">
                    <h3 className="text-base font-medium break-words">{board.name}</h3>
                  </div>
                  <button 
                    onClick={(e) => handleToggleFavor(e, board.id, isBoardFavorited(board.id))}
                    className="p-2 mr-2 rounded-full hover:bg-[#FDF4D4] dark:hover:bg-zinc-700 transition-colors"
                  >
                    {toggling === board.id ? (
                      <Loader2 className="w-5 h-5 animate-spin text-gray-400" />
                    ) : (
                      <Star className={`w-5 h-5 ${isBoardFavorited(board.id) ? 'fill-yellow-400 text-yellow-400' : 'text-gray-400'}`} />
                    )}
                  </button>
                  <ChevronRight className="w-5 h-5 text-gray-400" />
                </Link>
              ))
            )}
            {isEditingHotBoards && (
              <Link
                to={directoryHref}
                className="w-full flex items-center justify-center p-4 text-amber-600 dark:text-amber-400 hover:bg-[#FFF9E6] dark:hover:bg-zinc-800/50 transition-colors"
              >
                <Plus className="w-5 h-5 mr-2" />
                添加热门板块
              </Link>
            )}
          </div>
        </section>
          </>
        )}
      </div>

      {showEditModal && (
        <HotBoardEditModal
          board={editingBoard || undefined}
          onSave={handleSaveHotBoard}
          onClose={() => {
            setShowEditModal(false);
            setEditingBoard(null);
          }}
        />
      )}
    </div>
  );
}
