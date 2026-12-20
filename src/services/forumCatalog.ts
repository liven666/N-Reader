import { fetchNga, type Board } from './ngaApi';
import { decodeNgaText } from '../utils/ngaText';

export interface CatalogBoard extends Board {
  aliases: string[];
}

export interface ForumSection {
  id: string;
  name: string;
  boards: CatalogBoard[];
}

export interface ForumCategory {
  id: string;
  name: string;
  sections: ForumSection[];
}

export interface ForumCatalog {
  categories: ForumCategory[];
  updatedAt: number;
}

const CATALOG_KEY = 'nreader_forum_catalog_v1';
const CATALOG_TTL = 6 * 60 * 60 * 1000;
const CATALOG_URL = 'https://img4.nga.cn/proxy/cache_attach/bbs_index_data.js';

const values = (value: unknown): any[] => value && typeof value === 'object' ? Object.values(value) : [];

export function parseForumCatalog(payload: any): ForumCategory[] {
  const index = payload?.data?.[0] || payload?.data || payload;
  if (!index?.all || typeof index.all !== 'object') throw new Error('NGA 论坛目录格式异常');
  const order = [...new Set<string>([
    ...values(index.single?.[0]).map(String), ...Object.keys(index.all),
  ])];
  const categories: ForumCategory[] = [];
  for (const id of order) {
    const category = index.all[id];
    if (!category || id === 'fast' || id === 'follow') continue;
    const name = decodeNgaText(category.name || '').trim();
    if (!name) continue;
    const seen = new Map<string, CatalogBoard>();
    const sections: ForumSection[] = [];
    for (const [key, section] of Object.entries(category.content || {})) {
      const source = section as any;
      const boards: CatalogBoard[] = [];
      for (const entry of values(source?.content)) {
        if (!entry || typeof entry !== 'object') continue;
        const collection = /^[1-9]\d*$/.test(String(entry.stid));
        const rawId = collection ? entry.stid : entry.fid;
        if (!/^-?[1-9]\d*$/.test(String(rawId)) || typeof entry.name !== 'string' || !entry.name.trim()) continue;
        const boardId = `${collection ? 't' : ''}${rawId}`;
        const aliases = [entry.nameS, entry.infoS, entry.infoL].filter(value => typeof value === 'string').map(decodeNgaText);
        if (seen.has(boardId)) {
          const existing = seen.get(boardId)!;
          existing.aliases = [...new Set([...existing.aliases, decodeNgaText(entry.name), ...aliases])];
          continue;
        }
        const iconId = /^-?\d+$/.test(String(entry.icon)) ? entry.icon : entry.fid;
        const board: CatalogBoard = {
          id: boardId,
          name: decodeNgaText(entry.name).trim(),
          description: decodeNgaText(typeof entry.info === 'string' ? entry.info : typeof entry.infoL === 'string' ? entry.infoL : ''),
          icon: /^-?\d+$/.test(String(iconId)) ? `https://img4.nga.cn/ngabbs/nga_classic/f/app/${iconId}.png` : undefined,
          aliases,
        };
        seen.set(boardId, board);
        boards.push(board);
      }
      if (boards.length) {
        const sectionName = decodeNgaText(source.name || name);
        const previous = sections.at(-1);
        if (previous?.name === sectionName) previous.boards.push(...boards);
        else sections.push({ id: `${id}:${key}`, name: sectionName, boards });
      }
    }
    if (sections.length) categories.push({ id, name, sections });
  }
  if (!categories.length) throw new Error('NGA 返回了空的论坛目录');
  return categories;
}

export function getCachedForumCatalog(): ForumCatalog | null {
  try {
    const saved = JSON.parse(localStorage.getItem(CATALOG_KEY) || 'null');
    if (!saved || !Number.isFinite(saved.updatedAt) || !Array.isArray(saved.categories) || !saved.categories.length) return null;
    for (const category of saved.categories) {
      if (!category || typeof category.id !== 'string' || typeof category.name !== 'string' || !Array.isArray(category.sections)) return null;
      for (const section of category.sections) {
        if (!section || typeof section.id !== 'string' || typeof section.name !== 'string' || !Array.isArray(section.boards)) return null;
        if (section.boards.some(board => !board || typeof board.id !== 'string' || !/^(?:-?[1-9]\d*|t[1-9]\d*)$/.test(board.id)
          || typeof board.name !== 'string' || !Array.isArray(board.aliases) || board.aliases.some(alias => typeof alias !== 'string'))) return null;
      }
    }
    return saved;
  } catch {
    return null;
  }
}

let pendingCatalog: Promise<ForumCatalog> | null = null;

export function clearForumCatalog() {
  pendingCatalog = null;
  localStorage.removeItem(CATALOG_KEY);
}

export async function getForumCatalog(forceRefresh = false): Promise<ForumCatalog> {
  if (pendingCatalog && !forceRefresh) return pendingCatalog;
  const cached = getCachedForumCatalog();
  if (!forceRefresh && cached && Date.now() - cached.updatedAt < CATALOG_TTL) return cached;
  // Public directory requests must never send the user's NGA credentials to the CDN.
  const task = fetchNga(`${CATALOG_URL}?v=${Date.now()}`, 'GET', undefined, true, true)
    .then(payload => ({ categories: parseForumCatalog(payload), updatedAt: Date.now() }));
  pendingCatalog = task;
  try {
    const catalog = await task;
    if (pendingCatalog === task) {
      try { localStorage.setItem(CATALOG_KEY, JSON.stringify(catalog)); } catch { /* The directory also works without storage. */ }
    }
    return catalog;
  } finally {
    if (pendingCatalog === task) pendingCatalog = null;
  }
}

export function filterForumCatalog(categories: ForumCategory[], query: string, categoryId = 'all', favoriteIds?: Set<string>): ForumSection[] {
  const terms = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const seen = new Set<string>();
  const sections = categories.flatMap(category => {
    if (!terms.length && categoryId !== 'all' && categoryId !== 'favorites' && category.id !== categoryId) return [];
    return category.sections.flatMap(section => {
      const boards = section.boards.filter(board => {
        if (seen.has(board.id)) return false;
        if (terms.length) {
          const searchable = [board.id, board.name, board.description, ...board.aliases, category.name, section.name].join(' ').toLocaleLowerCase();
          if (!terms.every(term => searchable.includes(term))) return false;
        } else if (categoryId === 'favorites' && !favoriteIds?.has(board.id)) return false;
        seen.add(board.id);
        return true;
      });
      return boards.length ? [{ ...section, boards }] : [];
    });
  });
  if (terms.length || categoryId === 'favorites') {
    return sections.length ? [{ id: terms.length ? 'search' : 'favorites', name: terms.length ? '搜索结果' : '我的收藏', boards: sections.flatMap(section => section.boards) }] : [];
  }
  return sections;
}
