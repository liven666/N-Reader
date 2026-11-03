import { canUseNativeNgaTransport, fetchNgaNative } from "./ngaNative";
import { readNgaCredentials } from "./ngaCredentials";
import { normalizeNgaImageUrl } from "../utils/ngaImage";
import { decodeNgaTopicMisc } from "../utils/ngaTopicMisc";

export interface Thread {
  id: string;
  boardId: string;
  title: string;
  author: string;
  replyCount: number;
  createdAt: string;
  isSticky?: boolean;
  targetBoardId?: string;
  collectionId?: string;
}

export interface Post {
  id: string;
  threadId: string;
  floor: number;
  author: string;
  authorId: string;
  avatar?: string;
  content: string;
  createdAt: string;
  likes: number;
}

export interface Board {
  id: string;
  name: string;
  icon?: string;
  description?: string;
}

export interface SubBoard extends Board {
  selected: boolean;
  selectable: boolean;
  flags: number;
  filterId: string;
}

export interface BoardPage {
  threads: Thread[];
  board: Board;
  header: string;
  headerThreadId: string;
  subBoards: SubBoard[];
  hasMore: boolean;
}

export interface PostPage {
  posts: Post[];
  threadTitle: string;
  replyCount: number;
  authorId: string;
  hasMore: boolean;
}

const cache = new Map<string, { data: any, timestamp: number }>();
const CACHE_TTL = 30000; // 30 seconds
let cacheEpoch = 0;

export function clearNgaRuntimeCache() {
  cacheEpoch++;
  favorEpoch++;
  cache.clear();
  cachedFavorBoards = null;
  cachedFavorThreads = null;
}

export async function fetchNga(url: string, method: "GET" | "POST" = "GET", postData?: any, useGuest: boolean = false, forceRefresh: boolean = false) {
  const requestEpoch = cacheEpoch;
  const cacheKey = `${method}:${url}:${typeof postData === 'object' ? JSON.stringify(postData) : (postData || '')}`;
  
  if (method === "GET" && !useGuest && !forceRefresh) {
    const cached = cache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
      return cached.data;
    }
  }

  const credentials = readNgaCredentials();
  const uid = useGuest ? null : credentials.uid;
  const cid = useGuest ? null : credentials.cid;

  if (canUseNativeNgaTransport()) {
    const data = await fetchNgaNative(url, method, postData, uid, cid);
    if (method === "GET" && data && !data.error && !useGuest && requestEpoch === cacheEpoch) {
      cache.set(cacheKey, { data, timestamp: Date.now() });
    }
    return data;
  }

  const res = await fetch("/api/nga", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url, uid, cid, method, postData })
  });
  
  if (!res.ok) {
    let errorMsg = "Network response was not ok";
    try {
      const errorData = await res.json();
      if (errorData && errorData.error) {
        errorMsg = typeof errorData.error === 'string' ? errorData.error : errorData.error[0];
        if (errorData.raw) {
          errorMsg += `\nRaw: ${errorData.raw}`;
        }
      }
    } catch (e) {
      // Ignore JSON parse error on error response
    }
    throw new Error(errorMsg);
  }
  
  const data = await res.json();
  
  if (method === "GET" && data && !data.error && !useGuest && requestEpoch === cacheEpoch) {
    cache.set(cacheKey, { data, timestamp: Date.now() });
  }
  
  return data;
}

let cachedFavorBoards: Board[] | null = null;
let favorEpoch = 0;

export function getCachedFavorBoards(): Board[] | null {
  return cachedFavorBoards;
}

export async function getFavorBoards(forceRefresh = false): Promise<Board[]> {
  if (!forceRefresh && cachedFavorBoards) {
    return cachedFavorBoards;
  }

  const requestEpoch = favorEpoch;
  const data = await fetchNga(`https://bbs.nga.cn/nuke.php?__lib=forum_favor2&__act=forum_favor&action=get&__output=8`, 'GET', undefined, false, true);
  
  if (data.error) {
    throw new Error((typeof data.error === 'string' ? data.error : data.error[0]) || "Unknown NGA error");
  }

  const boardsData = Array.isArray(data.data) ? data.data[0] : (data.data?.["0"] || data.data || {});
  const boards: Board[] = [];
  
  for (const key in boardsData) {
    const b = boardsData[key];
    if (typeof b !== 'object' || b === null || (!b.fid && !b.stid)) continue;
    const collection = /^[1-9]\d*$/.test(String(b.stid));
    boards.push({
      id: collection ? `t${b.stid}` : String(b.fid),
      name: b.name || "未知板块",
      ...(collection && b.fid ? { icon: `https://img4.nga.cn/ngabbs/nga_classic/f/app/${b.fid}.png` } : {}),
    });
  }
  
  if (requestEpoch === favorEpoch) cachedFavorBoards = boards;
  return boards;
}
export async function getBoardPage(boardId: string, page = 1, forceRefresh = false): Promise<BoardPage> {
  const params = new URLSearchParams({ page: String(page), __output: '8' });
  params.set(boardId.startsWith('t') ? 'stid' : 'fid', boardId.replace(/^t/, ''));
  const data = await fetchNga(`https://bbs.nga.cn/thread.php?${params}`, "GET", undefined, false, forceRefresh);
  
  if (data.error) {
    throw new Error((typeof data.error === 'string' ? data.error : data.error[0]) || "Unknown NGA error");
  }

  return parseBoardPage(data.data || {}, boardId, page);
}

export function parseBoardPage(data: any, boardId: string, page: number): BoardPage {
  const forum = data.__F || {};
  const subBoards: SubBoard[] = Object.entries(forum.sub_forums || {}).flatMap(([key, value]) => {
    const entry = value as any;
    if (!entry || !/^-?\d+$/.test(String(entry[0])) || !entry[1]) return [];
    const flags = Number(entry[4]) || 0;
    // Mirror entries may also have a t-prefixed key; their flags still identify a regular forum.
    const collection = Boolean(flags & 16) || (entry[4] == null && key.startsWith('t'));
    const filterId = String(entry[3] || (collection ? entry[0] : ''));
    return [{
      id: `${collection ? 't' : ''}${entry[0]}`,
      name: String(entry[1]),
      description: String(entry[2] || ''),
      selected: Boolean(flags & 4),
      selectable: Boolean((flags & 2) || (flags & 768) === 768 || (flags & 1280) === 1280)
        && Boolean((flags & 1) || ((flags & 48) && filterId)),
      flags, filterId,
    }];
  });
  const threadsData = data.__T || {};
  const threads: Thread[] = [];
  
  for (const key in threadsData) {
    const t = threadsData[key];
    if (!t || typeof t !== 'object' || t.tid == null) continue;
    const misc = { ...decodeNgaTopicMisc(t.topic_misc), ...t.topic_misc_var };
    const collectionId = Number(misc[2]);
    const forumId = Number(misc[3]);
    const shortcut = subBoards.find(sub => sub.filterId === String(t.tid));
    const targetBoardId = shortcut?.id || ((Number(t.type) & 0x8000) ? `t${t.tid}` :
      (Number(t.type) & 0x200000) && Number.isSafeInteger(forumId) && forumId !== 0 ? String(forumId) : undefined);
    threads.push({
      id: t.tid?.toString(),
      boardId: t.fid?.toString(),
      title: t.subject,
      author: t.author,
      replyCount: t.replies,
      createdAt: t.postdate ? new Date(t.postdate * 1000).toISOString() : new Date().toISOString(),
      isSticky: String(t.topic_misc || '').includes('1'),
      targetBoardId,
      collectionId: Number.isSafeInteger(collectionId) && collectionId > 0 ? `t${collectionId}` : undefined,
    });
  }
  // Upstream order keeps each shortcut adjacent to its original preview posts.
  const total = data.__ROWS == null ? NaN : Number(data.__ROWS);
  const perPage = Number(data.__T__ROWS_PAGE) || 35;
  return {
    threads,
    board: { id: boardId, name: String(forum.name || '') },
    header: typeof forum.info === 'string' ? forum.info : '',
    headerThreadId: /^[1-9]\d*$/.test(String(forum.topped_topic)) ? String(forum.topped_topic) : '',
    subBoards,
    hasMore: threads.length > 0 && (Number.isFinite(total) ? page * perPage < total : true),
  };
}

export async function setSubBoardSelected(boardId: string, subBoard: SubBoard, selected: boolean): Promise<void> {
  if (!subBoard.selectable) throw new Error('该子板块不支持筛选');
  const union = Boolean(subBoard.flags & 1);
  const params = new URLSearchParams({ __lib: 'user_option', __act: 'set', raw: '3', __output: '8' });
  params.set((union ? selected : !selected) ? 'add' : 'del', union ? subBoard.id : subBoard.filterId);
  const response = await fetchNga(`https://bbs.nga.cn/nuke.php?${params}`, 'POST', {
    fid: boardId.replace(/^t/, ''), type: union ? '0' : '1',
    info: union ? 'add_to_allow_union_fids' : 'add_to_block_tids',
  });
  if (response.error) throw new Error(getNgaError(response) || '子板块设置失败');
  clearNgaRuntimeCache();
}

export async function getPostsByThread(threadId: string, page = 1, useGuest = false, authorId?: string): Promise<PostPage> {
  const filter = authorId ? `&authorid=${encodeURIComponent(authorId)}` : '';
  const data = await fetchFirstNga([
    `https://bbs.nga.cn/read.php?tid=${threadId}&page=${page}&__output=11${filter}`,
    `https://bbs.nga.cn/read.php?tid=${threadId}&page=${page}&__output=8${filter}`,
  ], useGuest);
  
  if (data.error) {
    throw new Error((typeof data.error === 'string' ? data.error : data.error[0]) || "Unknown NGA error");
  }

  const postsData = data.data?.__R || {};
  const usersData = data.data?.__U || {};
  const threadInfo = data.data?.__T || {};
  
  const posts: Post[] = [];
  
  for (const key in postsData) {
    const p = postsData[key];
    if (!p || typeof p !== 'object') continue;
    const user = usersData[p.authorid];
    let avatar = user?.avatar;
    if (typeof avatar === 'string' && avatar.startsWith('{')) {
      try {
        const parsed = JSON.parse(avatar);
        avatar = parsed[0] || parsed.url || undefined;
      } catch (e) {
        avatar = undefined;
      }
    } else if (typeof avatar === 'object' && avatar !== null) {
      avatar = avatar[0] || avatar.url || undefined;
    }
    
    if (typeof avatar === 'string') avatar = normalizeNgaImageUrl(avatar) || undefined;
    posts.push({
      id: p.pid?.toString(),
      threadId: p.tid?.toString(),
      floor: p.lou,
      author: user?.username || p.authorid?.toString() || "匿名",
      authorId: String(p.authorid ?? ''),
      avatar: avatar,
      content: p.content || "",
      createdAt: p.postdate,
      likes: p.score || 0,
    });
  }
  
  const total = data.data?.__ROWS == null ? NaN : Number(data.data.__ROWS);
  const perPage = Number(data.data?.__R__ROWS_PAGE) || 20;
  const replyCount = Number(threadInfo.replies) || 0;
  const maxFloor = Math.max(...posts.map(post => Number(post.floor)).filter(Number.isFinite));
  return {
    posts,
    threadTitle: threadInfo.subject || "帖子详情",
    replyCount,
    authorId: String(threadInfo.authorid ?? posts.find(post => Number(post.floor) === 0)?.authorId ?? ''),
    hasMore: posts.length > 0 && (Number.isFinite(total) ? page * perPage < total :
      authorId ? posts.length >= perPage : Number.isFinite(maxFloor) && replyCount > 0 ? maxFloor < replyCount : posts.length >= perPage),
  };
}

export async function toggleFavorBoard(boardId: string, action: 'add' | 'del'): Promise<void> {
  const params = new URLSearchParams({ __lib: 'forum_favor2', __act: 'forum_favor', action, __output: '8' });
  params.set(boardId.startsWith('t') ? 'stid' : 'fid', boardId.replace(/^t/, ''));
  const data = await fetchNga(`https://bbs.nga.cn/nuke.php?${params}`);
  if (data.error) {
    throw new Error((typeof data.error === 'string' ? data.error : data.error[0]) || "Unknown NGA error");
  }
  // Clear cache
  favorEpoch++;
  cachedFavorBoards = null;
  for (const key of cache.keys()) {
    if (key.includes('forum_favor2')) {
      cache.delete(key);
    }
  }
}

let cachedFavorThreads: Thread[] | null = null;

export function getCachedFavorThreads(): Thread[] | null {
  return cachedFavorThreads;
}

export async function toggleFavorThread(threadId: string, action: 'add' | 'del'): Promise<void> {
  const url = action === 'add' 
    ? `https://bbs.nga.cn/nuke.php?__lib=topic_favor&__act=topic_favor&action=add&raw=3&nouse=post&tid=${threadId}&pid=0&__output=8`
    : `https://bbs.nga.cn/nuke.php?__lib=topic_favor&__act=topic_favor&action=del&raw=3&tid=${threadId}&page=1&tidarray=${threadId}&__output=8`;
  
  // NGA favor actions require POST
  const data = await fetchNga(url, "POST", "");
  
  if (data.error) {
    throw new Error((typeof data.error === 'string' ? data.error : data.error[0]) || "Unknown NGA error");
  }
  // Clear cache
  cachedFavorThreads = null;
  for (const key of cache.keys()) {
    if (key.includes('favor=1')) {
      cache.delete(key);
    }
  }
}

export async function getFavorThreads(page = 1, forceRefresh = false): Promise<Thread[]> {
  if (!forceRefresh && page === 1 && cachedFavorThreads) {
    return cachedFavorThreads;
  }

  const data = await fetchNga(`https://bbs.nga.cn/thread.php?favor=1&page=${page}&__output=8`);
  if (data.error) {
    throw new Error((typeof data.error === 'string' ? data.error : data.error[0]) || "Unknown NGA error");
  }

  const threadsData = data.data?.__T || {};
  const threads: Thread[] = [];
  
  for (const key in threadsData) {
    const t = threadsData[key];
    if (typeof t !== 'object') continue;
    threads.push({
      id: t.tid?.toString(),
      boardId: t.fid?.toString(),
      title: t.subject,
      author: t.author,
      replyCount: t.replies,
      createdAt: t.postdate ? new Date(t.postdate * 1000).toISOString() : new Date().toISOString(),
    });
  }
  
  if (page === 1) {
    cachedFavorThreads = threads;
  }
  return threads;
}

export async function votePost(tid: string, pid: string, value: 1 | -1): Promise<void> {
  const postData = { step: 1 };
  const data = await fetchNga(`https://bbs.nga.cn/nuke.php?__lib=topic_recommend&__act=add&tid=${tid}&pid=${pid}&value=${value}&__output=8`, "POST", postData);
  if (data.error) {
    throw new Error((typeof data.error === 'string' ? data.error : data.error[0]) || "Unknown NGA error");
  }
  // Clear cache for this thread
  for (const key of cache.keys()) {
    if (key.includes(`read.php?tid=${tid}`)) {
      cache.delete(key);
    }
  }
}

export async function replyPost(tid: string, content: string, pid?: string): Promise<void> {
  const postData = {
    step: 2,
    tid: tid,
    pid: pid || "0",
    post_content: content
  };
  
  const data = await fetchNga(`https://bbs.nga.cn/post.php?action=reply&__output=8`, "POST", postData);
  const errorMsg = getNgaError(data);
  if (errorMsg && !isPostSuccessMessage(errorMsg)) {
    throw new Error(String(errorMsg) || "Unknown NGA error");
  }
  // Clear cache for this thread
  for (const key of cache.keys()) {
    if (key.includes(`read.php?tid=${tid}`)) {
      cache.delete(key);
    }
  }
}

export interface Message {
  id: string;
  kind: "reply" | "private" | "reaction";
  from: string;
  title: string;
  content: string;
  createdAt: string;
  isRead: boolean;
  threadId?: string;
  postId?: string;
  page?: number;
  messageId?: string;
}

export interface PrivateMessageEntry {
  id: string;
  from: string;
  content: string;
  createdAt: string;
}

export interface PrivateMessageThread {
  id: string;
  title: string;
  messages: PrivateMessageEntry[];
}

export interface CheckInResult {
  checked: boolean | null;
  message: string;
}

function getNgaError(data: any) {
  if (data.error) {
    return typeof data.error === 'string' 
      ? data.error 
      : (Array.isArray(data.error) ? data.error[0] : Object.values(data.error)[0]);
  }
  return null;
}

function isPostSuccessMessage(value: unknown) {
  const message = String(value || "");
  return /(发帖|发贴|发表|发布).*?(完毕|成功)|回复.*?成功|操作成功/.test(message);
}

function toIsoDate(value: any) {
  const time = Number(value);
  if (Number.isFinite(time) && time > 0) {
    return new Date(time * 1000).toISOString();
  }
  return new Date().toISOString();
}

function asArray(value: any): any[] {
  if (!value) return [];
  if (Array.isArray(value)) return value;
  if (typeof value === "object") return Object.values(value);
  return [];
}

function firstString(source: any, keys: string[]) {
  for (const key of keys) {
    const value = source?.[key];
    if (value !== undefined && value !== null && String(value).trim() !== "") {
      return String(value);
    }
  }
  return "";
}

function firstNumber(source: any, keys: string[]) {
  for (const key of keys) {
    const value = Number(source?.[key]);
    if (Number.isFinite(value) && value > 0) return value;
  }
  return 0;
}

async function fetchFirstNga(urls: string[], useGuest = false) {
  let lastError: unknown;
  let lastErrorData: any = null;

  for (const url of urls) {
    try {
      const data = await fetchNga(url, "GET", undefined, useGuest, true);
      const errorMsg = getNgaError(data);
      if (errorMsg) {
        lastErrorData = data;
        lastError = new Error(String(errorMsg));
        continue;
      }
      return data;
    } catch (error) {
      lastError = error;
    }
  }

  if (lastErrorData) return lastErrorData;
  throw lastError || new Error("NGA 接口请求失败");
}

function checkedFromMessage(message: string): boolean | null {
  if (/未签到|尚未.*签到|还没.*签到|还未.*签到|签到失败|未完成签到|\bunchecked\b|\bnot checked\b/i.test(message)) return false;
  if (/签到(?:成功|完成)|(?:已经|今日已|今天已|您已|你已|已)签(?:到|过)|\bchecked in\b/i.test(message)) return true;
  return null;
}

function makeCheckInResult(data: any): CheckInResult {
  if (!data || typeof data !== 'object') return { checked: null, message: '签到状态待确认' };
  const errorMsg = getNgaError(data);
  if (errorMsg) {
    const message = String(errorMsg);
    if (checkedFromMessage(message) === true) return { checked: true, message };
    throw new Error(message);
  }

  const record = data.data?.[0] ?? data.data;
  const message = typeof record === 'string' ? record.trim()
    : firstString(record, ['message', 'msg']) || firstString(data, ['message', 'msg']);
  let checked: boolean | null = null;
  // get_stat returns the sign-in record first; later entries are balances, not status flags.
  if (record && typeof record === 'object') {
    const lastDay = record.last_day;
    const nowDay = record.now_day;
    if (lastDay !== undefined && nowDay !== undefined && /^\d+$/.test(String(lastDay))
      && /^\d+$/.test(String(nowDay)) && Number(nowDay) > 0 && Number(lastDay) <= Number(nowDay)) {
      checked = Number(lastDay) === Number(nowDay);
    } else if (typeof record.checked === 'boolean' || record.checked === 0 || record.checked === 1) {
      checked = Boolean(record.checked);
    }
  }
  checked ??= checkedFromMessage(message);

  let summary = '';
  if (checked !== null && record && typeof record === 'object') {
    const counts = [['continued', '连续'], ['sum', '累计']].flatMap(([key, label]) => {
      const value = record[key];
      return value !== undefined && /^\d+$/.test(String(value)) ? [`${label}签到 ${value} 天`] : [];
    });
    summary = counts.join(' · ');
  }
  return {
    checked,
    message: message || summary || (checked === true ? '今日已签到' : checked === false ? '今日尚未签到' : '签到状态待确认'),
  };
}

export async function getCheckInStatus(): Promise<CheckInResult> {
  const data = await fetchNga("https://bbs.nga.cn/nuke.php?__lib=check_in&__act=get_stat&__output=8", "GET", undefined, false, true);
  return makeCheckInResult(data);
}

export async function checkIn(): Promise<CheckInResult> {
  const credentials = readNgaCredentials();
  if (!credentials.uid || !credentials.cid) throw new Error('请先登录后再签到');

  const isAuthError = (error: unknown) => /登录|凭证|CLIENT/i.test(String(error instanceof Error ? error.message : error));
  const currentStatus = await getCheckInStatus().catch(error => {
    if (isAuthError(error)) throw error;
    return null;
  });
  if (currentStatus?.checked) {
    return { ...currentStatus, message: "今日已签到" };
  }

  let failure: unknown;
  try {
    const data = await fetchNga("https://bbs.nga.cn/nuke.php?__lib=check_in&__act=check_in&__output=8", "POST", {});
    const result = makeCheckInResult(data);
    if (result.checked === true) return result;
    if (result.checked === false) failure = new Error(result.message);
  } catch (error) {
    if (isAuthError(error)) throw error;
    if (checkedFromMessage(String(error instanceof Error ? error.message : error)) === true) {
      return { checked: true, message: '今日已签到' };
    }
    failure = error;
  }

  // A timeout or an unfamiliar acknowledgement may still follow a successful submission.
  const confirmed = await getCheckInStatus().catch(() => null);
  if (confirmed?.checked) return { ...confirmed, message: '今日已签到' };
  throw failure || new Error('未能确认签到结果，请稍后重试');
}

function parseNotificationMessages(data: any): Message[] {
  const errorMsg = getNgaError(data);
  if (errorMsg) throw new Error(errorMsg as string || "Unknown NGA error");

  const groups = data.data?.["0"] || (Array.isArray(data.data) ? data.data[0] : data.data) || {};
  const messages: Message[] = [];

  asArray(groups["0"]).forEach((reply, index) => {
    if (!reply || typeof reply !== "object") return;
    const authorName = String(reply["2"] || "有人");
    const repliedName = String(reply["4"] || "你");
    const subject = String(reply["5"] || "帖子");
    const threadId = reply["6"]?.toString();
    const postId = reply["7"]?.toString();
    const page = Number(reply["10"]) || undefined;
    const createdAt = toIsoDate(reply["9"]);
    if (!threadId) return;

    messages.push({
      id: `reply-${threadId}-${postId || index}-${reply["9"] || Date.now()}`,
      kind: "reply",
      from: authorName,
      title: `回复：${subject}`,
      content: `${authorName} 回复了 ${repliedName} 的发言`,
      createdAt,
      isRead: false,
      threadId,
      postId,
      page,
    });
  });

  asArray(groups["1"]).forEach((privateMessage, index) => {
    if (!privateMessage || typeof privateMessage !== "object") return;
    const authorName = String(privateMessage["2"] || "未知用户");
    const messageId = privateMessage["6"]?.toString();
    const createdAt = toIsoDate(privateMessage["9"]);
    if (!messageId) return;

    messages.push({
      id: `private-${messageId}-${privateMessage["9"] || index}`,
      kind: "private",
      from: authorName,
      title: `私信：${authorName}`,
      content: "点击查看私信会话",
      createdAt,
      isRead: false,
      messageId,
    });
  });

  asArray(groups["2"]).forEach((reaction, index) => {
    if (!reaction || typeof reaction !== "object") return;
    const subject = String(reaction["5"] || "帖子");
    const threadId = reaction["6"]?.toString();
    const postId = reaction["7"]?.toString();
    const createdAt = toIsoDate(reaction["9"]);
    if (!threadId) return;

    messages.push({
      id: `reaction-${threadId}-${postId || index}-${reaction["9"] || Date.now()}`,
      kind: "reaction",
      from: "系统提醒",
      title: `评价变化：${subject}`,
      content: "你的发言有新的赞踩变化",
      createdAt,
      isRead: false,
      threadId,
      postId,
    });
  });

  return messages;
}

async function getNotificationMessages(): Promise<Message[]> {
  const urls = [
    "https://bbs.nga.cn/nuke.php?__lib=noti&__act=get_all&raw=3&time_limit=1&__output=8",
    "https://bbs.nga.cn/nuke.php?__lib=notify&__act=list&__output=8",
  ];
  let firstEmptyResult: Message[] | null = null;
  let lastError: unknown;

  for (const url of urls) {
    try {
      const data = await fetchNga(url, "GET", undefined, false, true);
      const messages = parseNotificationMessages(data);
      if (messages.length > 0) return messages;
      firstEmptyResult = messages;
    } catch (error) {
      lastError = error;
    }
  }

  if (firstEmptyResult) return firstEmptyResult;
  throw lastError || new Error("消息加载失败");
}

async function getPrivateMessageList(page = 1): Promise<Message[]> {
  const query = `__lib=message&__act=message&action=list&page=${page}`;
  const data = await fetchFirstNga([
    `https://bbs.nga.cn/nuke.php?${query}&__output=8`,
    `https://bbs.nga.cn/nuke.php?${query}&raw=3&__output=8`,
    `https://bbs.nga.cn/nuke.php?${query}&raw=3`,
    `https://bbs.nga.cn/nuke.php?${query}`,
    `https://ngabbs.com/nuke.php?${query}&__output=8`,
    `https://nga.178.com/nuke.php?${query}&__output=8`,
  ]);
  const errorMsg = getNgaError(data);
  if (errorMsg) throw new Error(errorMsg as string || "Unknown NGA error");

  const messagesData = Array.isArray(data.data) ? data.data[0] : data.data || {};

  return asArray(messagesData)
    .filter((m) => m && typeof m === "object" && (m.mid || m.tid || m.id))
    .map((m, index) => {
      const messageId = (m.mid || m.tid || m.id)?.toString();
      return {
        id: `private-list-${messageId || index}`,
        kind: "private" as const,
        from: m.from_username || m.lastposter || m.username || "未知用户",
        title: m.subject || "私信会话",
        content: m.content || m.lastpost || "点击查看私信会话",
        createdAt: toIsoDate(m.time || m.postdate || m.lastpostdate),
        isRead: m.is_read === 1 || m.read === 1,
        messageId,
      };
    })
    .filter((message) => Boolean(message.messageId));
}

export async function getMessages(page = 1): Promise<Message[]> {
  let fulfilled: Message[];

  try {
    fulfilled = await getNotificationMessages();
  } catch (notificationError) {
    try {
      fulfilled = await getPrivateMessageList(page);
    } catch {
      throw notificationError;
    }
  }

  const deduped = new Map<string, Message>();
  for (const message of fulfilled) {
    const key = message.messageId ? `private-${message.messageId}` : message.id;
    if (!deduped.has(key)) deduped.set(key, message);
  }

  return [...deduped.values()].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

function collectPrivateMessageEntries(value: any, output: PrivateMessageEntry[] = []) {
  if (!value || typeof value !== "object") return output;

  const content = firstString(value, ["content", "post_content", "message", "body", "text"]);
  if (content) {
    const createdAt = toIsoDate(firstNumber(value, ["postdate", "time", "timestamp", "dateline"]));
    output.push({
      id: firstString(value, ["pid", "id", "mid"]) || `pm-${output.length}`,
      from: firstString(value, ["author", "authorname", "username", "from_username", "from", "name"]) || "未知用户",
      content,
      createdAt,
    });
    return output;
  }

  for (const child of Object.values(value)) {
    collectPrivateMessageEntries(child, output);
  }

  return output;
}

export async function getPrivateMessageThread(mid: string, page = 1): Promise<PrivateMessageThread> {
  const query = `__lib=message&__act=message&action=read&mid=${mid}&page=${page}`;
  const data = await fetchFirstNga([
    `https://bbs.nga.cn/nuke.php?${query}&__output=8`,
    `https://bbs.nga.cn/nuke.php?${query}&raw=3&__output=8`,
    `https://bbs.nga.cn/nuke.php?${query}&raw=3`,
    `https://bbs.nga.cn/nuke.php?${query}`,
    `https://ngabbs.com/nuke.php?${query}&__output=8`,
    `https://nga.178.com/nuke.php?${query}&__output=8`,
  ]);
  const errorMsg = getNgaError(data);
  if (errorMsg) throw new Error(errorMsg as string || "Unknown NGA error");

  const root = Array.isArray(data.data) ? data.data[0] : data.data || {};
  const messages = collectPrivateMessageEntries(root);
  const title = firstString(root, ["subject", "title"]) || `私信 #${mid}`;

  return {
    id: mid,
    title,
    messages: messages.length > 0 ? messages : [{
      id: `pm-${mid}`,
      from: "系统",
      content: "私信内容解析为空，请稍后重试或在 NGA 原站查看。",
      createdAt: new Date().toISOString(),
    }],
  };
}

export async function searchThreads(keyword: string, page = 1): Promise<Thread[]> {
  const postData = {
    key: keyword,
    page: page,
    __output: 8
  };
  
  const data = await fetchNga(`https://bbs.nga.cn/thread.php?__output=8`, "POST", postData);
  if (data.error) {
    throw new Error((typeof data.error === 'string' ? data.error : data.error[0]) || "Unknown NGA error");
  }

  const threadsData = data.data?.__T || {};
  const threads: Thread[] = [];
  
  for (const key in threadsData) {
    const t = threadsData[key];
    if (typeof t !== 'object') continue;
    threads.push({
      id: t.tid?.toString(),
      boardId: t.fid?.toString(),
      title: t.subject,
      author: t.author,
      replyCount: t.replies,
      createdAt: t.postdate ? new Date(t.postdate * 1000).toISOString() : new Date().toISOString(),
    });
  }
  
  return threads;
}
