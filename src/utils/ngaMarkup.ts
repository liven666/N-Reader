import type { Translate } from '../i18n';
import { decodeNgaText } from './ngaText';
import { toHttpUrl } from './internalLinks';

export type BbNode = string | { tag: string; attrs: Record<string, string>; content: BbNode[]; start?: { to: number }; end?: { from: number } };

export function tagOptions(node: Exclude<BbNode, string>) {
  return decodeNgaText(String(Object.values(node.attrs)[0] || '')).trim();
}

export const formatTags = [
  'b', 'i', 'u', 's', 'del', 'sup', 'sub', 'color', 'font', 'size', 'span', 'upup', 'style',
  'align', 'center', 'l', 'r', 'h', 'hr', 'headline', 'hltxt', 'quote', 'collapse', 'randomblock',
  'list', '*', 'li', 'table', 'tr', 'th', 'td', 'code', 'dice', 'dices', 'diceroll',
  'url', 'uid', 'pid', 'tid', 'fid', 'stid', 'img', 'album', 'attach', 'media', 'flash', 'iframe',
];

// NGA accepts spaces instead of '=', numeric suffixes and table cells without end tags.
// Keep tr/td/th as separators (like [*] in lists); the table renderer groups them into rows.
function normalizeTags(source: string) {
  return source.replace(/\[(\/?)([a-z]+|\*)([^\[\]\n]*)\]/gi, (literal, end, name, suffix) => {
    const tag = name.toLowerCase();
    if (tag === 'br' && /^\s*\/?$/.test(suffix)) return '\n';
    if (tag === 'stripbr' || tag === 'fixsize' || tag === 'comment') return '';
    const compact = /^(?:td|th|tr|img|uid|pid|tid|fid|stid)$/.test(tag) && /^-?\d/.test(suffix);
    const plain = /^(?:b|i|s|u|l|r|del|sup|sub|upup|center|hr)$/.test(tag);
    if (!formatTags.includes(tag) || (plain && suffix.trim()) || (suffix && !/^[\s=]/.test(suffix) && !compact)) {
      // Avoid treating bracketed prose as attributes or a stray close as a parent end tag.
      return '&#91;' + literal.slice(1);
    }
    if (end) return ['td', 'th', 'tr', '*', 'hr'].includes(tag) ? '' : '[/' + tag + ']';
    const option = suffix.replace(/^\s*=?\s*/, '').trim().replace(/^(["'])(.*)\1$/, '$2');
    return '[' + tag + (option ? '=' + option : '') + ']';
  });
}

// @bbob pops the current parent on any closing tag. Remove unmatched pairs before
// parsing, so a stray [/color] cannot end a quote, or leave an opening tag in prose.
function discardUnpairedTags(source: string) {
  const parts = source.split(/(\[\/?[a-z]+(?:=[^\[\]\n]*)?\])/g);
  const pending = new Map<string, number[]>();
  for (let i = 1; i < parts.length; i += 2) {
    const token = parts[i];
    const closing = token[1] === '/';
    const name = token.slice(closing ? 2 : 1, -1).split('=', 1)[0];
    if (['tr', 'th', 'td', 'hr'].includes(name)) continue;
    if (closing) {
      if (!pending.get(name)?.pop()) parts[i] = '';
    } else {
      if (!pending.has(name)) pending.set(name, []);
      pending.get(name)!.push(i);
    }
  }
  for (const [name, indices] of pending) {
    for (const i of indices) {
      if (name === 'h') parts[i] = '[hr]';
      else if (['li', 'tid', 'pid', 'fid', 'stid'].includes(name)) parts[i] += '[/' + name + ']';
      else parts[i] = '';
    }
  }
  return parts.join('');
}

export function prepareNgaMarkup(text: string, t: Translate) {
  const imageBases: string[] = [];
  const source = text.replace(/<br\s*\/?>|\r\n?|\x07/gi, '\n')
    .replace(/&(?:amp;){0,3}(?:#0*91|#x0*5b|lbrack|lsqb);/gi, '[')
    .replace(/&(?:amp;){0,3}(?:#0*93|#x0*5d|rbrack|rsqb);/gi, ']')
    .split(/\[code(?:[= ][^\]\n]*)?\]([\s\S]*?)\[\/code\]/gi)
    .map((part, index) => {
      // The parser scans the entire source for closing tags, even inside code samples.
      if (index % 2) return '[code]' + part.replaceAll('[', '&#91;') + '[/code]';
      const body = part
        .replace(/\[urlreplace\](?:\[url\])?([^\[\]\n]+)(?:\[\/url\])?\[\/urlreplace\]/gi, (_, base) => {
          const url = toHttpUrl(decodeNgaText(base), 'https://bbs.nga.cn/');
          imageBases.push(url?.href.replace(/\/+$/, '') || '.');
          return '';
        })
        .replace(/\[collapse[= ]((?:[^\[\]\n]|\[[^\[\]\n]*\])+)\]/gi, (_, title) =>
          '[collapse=' + title.replaceAll('[', '&#91;').replaceAll(']', '&#93;') + ']')
        .replace(/\[@([^\[\]\n]{1,32})\]/g, '[uid]$1[/uid]')
        .replace(/^(={3,}|-{3,})([^\n]{0,100}?)\1[ \t]*$/gm, '[h]$2[/h]')
        .replace(/^\s*---[ \t]*$/gm, '[hr]');
      return normalizeTags(body)
        .replace(/(?:Reply to\s+)?\[(?:pid|tid)=[\d\s,-]+\](?:Reply|Topic)\[\/(?:pid|tid)\]\s*(?=(?:\[b\])?Post by )/gi, '')
        .replace(/Post by (\[uid=[\d\s]+\].*?\[\/uid\])\s*\((.*?)\):?/gi, t('回复 $1 ($2):'));
    }).join('');
  return { source: discardUnpairedTags(source), imageBases };
}

export function ngaReference(tag: string, ids: string) {
  if (tag === 'fid' || tag === 'stid') {
    return /^-?\d+$/.test(ids) ? 'https://bbs.nga.cn/thread.php?' + tag + '=' + ids : null;
  }
  if (!/^\d+(?:,\d+){0,2}$/.test(ids)) return null;
  let [tid, pid, page] = ids.split(',');
  if (!pid) return 'https://bbs.nga.cn/read.php?' + tag + '=' + tid;
  // Reply references exist in both pid,tid,page and tid,pid,page order.
  if (Number(pid) && Number(tid) > Number(pid)) [tid, pid] = [pid, tid];
  const query = new URLSearchParams({ tid, pid });
  if (Number(page) > 0) query.set('page', page);
  return 'https://bbs.nga.cn/read.php?' + query;
}
