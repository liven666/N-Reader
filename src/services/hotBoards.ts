import type { Board } from './ngaApi';
import { MOCK_BOARDS } from './mockData';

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
  return MOCK_BOARDS.map(board => ({ ...board }));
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
