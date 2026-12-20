import type { Board } from './ngaApi';

export const DEFAULT_BOARDS: Board[] = [
  { id: "843", name: "国际新闻", description: "国际新闻与时事讨论", icon: "🌍" },
  { id: "-7", name: "网事杂谈", description: "生活、情感、杂谈", icon: "☕" },
  { id: "436", name: "消费电子 IT新闻", description: "数码产品、手机、家电", icon: "📱" },
  { id: "414", name: "游戏综合讨论区", description: "各类游戏综合讨论", icon: "🎮" },
  { id: "510521", name: "泰坦重铸(时光)", description: "魔兽世界时光服讨论", icon: "⏳" },
];

const HOT_BOARDS_KEY = 'nreader_hot_boards';

function validBoard(board: any): board is Board {
  return board && typeof board.id === 'string' && /^(?:-?[1-9]\d*|t[1-9]\d*)$/.test(board.id)
    && typeof board.name === 'string' && Boolean(board.name.trim());
}

export function readHotBoards(): Board[] {
  try {
    const saved = localStorage.getItem(HOT_BOARDS_KEY);
    if (saved !== null) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) return [...new Map<string, Board>(parsed.filter(validBoard).map(board => [board.id, board])).values()];
    }
  } catch { /* Recover old or malformed storage without touching other preferences. */ }
  return DEFAULT_BOARDS.map(board => ({ ...board }));
}

export function saveHotBoards(boards: Board[]): Board[] {
  const next = [...new Map(boards.filter(validBoard).map(board => [board.id, board])).values()];
  localStorage.setItem(HOT_BOARDS_KEY, JSON.stringify(next));
  return next;
}

export function setHotBoardPinned(board: Board, pinned: boolean): Board[] {
  const previous = readHotBoards();
  if (!validBoard(board)) throw new Error('板块信息不完整');
  return saveHotBoards(pinned ? previous.some(item => item.id === board.id) ? previous : [...previous, board]
    : previous.filter(item => item.id !== board.id));
}

export function resolveHotBoards(boards: Board[], catalog: Map<string, Board>) {
  return boards.map(board => {
    const fallback = DEFAULT_BOARDS.find(item => item.id === board.id);
    const official = catalog.get(board.id);
    const oldName: Record<string, string> = {
      '843': '国际区/国新区', '436': '消费电子', '414': '游戏综合', '510521': '泰坦重铸时光服',
    };
    const isDefault = !board.custom && fallback && (board.name === fallback.name || board.name === oldName[board.id]);
    return {
      ...board,
      name: isDefault ? official?.name || fallback.name : board.name,
      description: isDefault ? official?.description || fallback.description : board.description,
      icon: isDefault ? official?.icon || board.icon : board.icon,
    };
  });
}
