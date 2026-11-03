import type { Thread } from '../services/ngaApi';

export interface BoardThreadGroup {
  thread: Thread;
  children: Thread[];
}

export function groupBoardThreads(threads: Thread[], boardId: string): BoardThreadGroup[] {
  const groups: BoardThreadGroup[] = [];
  const shortcuts = new Map<string, BoardThreadGroup>();
  const seen = new Set<string>();
  let active: BoardThreadGroup | undefined;

  for (const thread of threads) {
    if (thread.targetBoardId && thread.targetBoardId !== boardId) {
      active = shortcuts.get(thread.id);
      if (!active && !seen.has(thread.id)) {
        active = { thread, children: [] };
        shortcuts.set(thread.id, active);
        groups.push(active);
        seen.add(thread.id);
      }
      continue;
    }
    // Only consecutive posts belonging to this shortcut are part of its disclosure.
    const target = active?.thread.targetBoardId;
    const belongsToGroup = target?.startsWith('t') ? thread.collectionId === target : thread.boardId === target;
    if (thread.targetBoardId || !belongsToGroup) active = undefined;
    if (seen.has(thread.id)) continue;
    seen.add(thread.id);
    if (active) active.children.push(thread);
    else groups.push({ thread, children: [] });
  }
  return groups;
}

export function appendBoardThreads(previous: Thread[], next: Thread[]): { threads: Thread[]; hasNew: boolean } {
  const seen = new Set(previous.map(thread => thread.id));
  let hasNew = false;
  const additions = next.filter(thread => {
    if (!seen.has(thread.id)) {
      seen.add(thread.id);
      hasNew = true;
      return true;
    }
    // Repeated shortcuts retain the next page's grouping context, but render only once.
    return !!thread.targetBoardId;
  });
  return { threads: hasNew ? [...previous, ...additions] : previous, hasNew };
}
