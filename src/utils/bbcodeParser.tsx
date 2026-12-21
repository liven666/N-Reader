import { useI18n, translator, type Translate } from '../i18n';
import React, { useState } from 'react';
import { parse } from '@bbob/parser';
import { ChevronRight, ChevronDown, Dices } from 'lucide-react';
import NgaImage from '../components/NgaImage';
import { resolveNgaSmileUrl } from './acEmoticons';
import { normalizeNgaImageUrl } from './ngaImage';
import { decodeNgaText } from './ngaText';
import { toHttpUrl } from './internalLinks';

export function Collapse({ title, children }: { title: string, children: React.ReactNode, key?: React.Key }) {
  const { t } = useI18n();
  const [isOpen, setIsOpen] = useState(false);
  return (
    <div className="my-3 border border-gray-200 dark:border-zinc-700 rounded-lg overflow-hidden shadow-sm">
      <button 
        onClick={() => setIsOpen(!isOpen)} 
        className="w-full flex items-center justify-between p-3 bg-[#FFF9E6] dark:bg-zinc-800/80 text-sm font-medium text-gray-700 dark:text-gray-200 hover:bg-[#FDF4D4] dark:hover:bg-zinc-700 transition-colors"
      >
        <span className="truncate pr-4">{decodeNgaText(title) || t('点击展开隐藏内容')}</span>
        {isOpen ? <ChevronDown className="w-4 h-4 shrink-0" /> : <ChevronRight className="w-4 h-4 shrink-0" />}
      </button>
      {isOpen && (
        <div className="p-3 border-t border-gray-200 dark:border-zinc-700 bg-[#FFFDF5] dark:bg-zinc-900 text-sm">
          {children}
        </div>
      )}
    </div>
  );
}

export function DiceRoll({ content }: { content: string, key?: React.Key }) {
  return (
    <span className="inline-flex items-center gap-1.5 px-2 py-1 bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 rounded text-xs font-mono border border-amber-200 dark:border-amber-800/50 mx-1">
      <Dices className="w-3.5 h-3.5" />
      {decodeNgaText(content)}
    </span>
  );
}

type BbNode = string | { tag: string; attrs: Record<string, string>; content: BbNode[]; start?: { to: number }; end?: { from: number } };
const allowedTags = ['b', 'i', 'u', 's', 'del', 'color', 'size', 'align', 'center', 'url', 'uid', 'pid', 'img', 'quote', 'collapse', 'list', '*', 'li', 'code', 'dices', 'diceroll'];
const blockTags = new Set(['quote', 'collapse', 'list', 'align', 'center', 'code', 'img']);

function textContent(nodes: BbNode[], depth = 0): string {
  if (depth > 64) return '';
  return nodes.map(node => typeof node === 'string' ? node : textContent(node.content, depth + 1)).join('');
}

function isBlock(node: BbNode, depth = 0): boolean {
  return typeof node !== 'string' && depth < 64 && (blockTags.has(node.tag.toLowerCase()) || node.content.some(child => isBlock(child, depth + 1)));
}

export function parseBBCode(text: string, onImageClick?: (url: string) => void, t: Translate = translator('zh-CN').t): React.ReactNode {
  if (!text) return null;
  const source = text.replace(/<br\s*\/?>/gi, '\n').replace(/\r\n?/g, '\n')
    .replace(/\[pid=[\d\s,]+\]Reply\[\/pid\]\s*/gi, '')
    .replace(/Post by (\[uid=[\d\s]+\].*?\[\/uid\])\s*\((.*?)\):/gi, t('回复 $1 ($2):'));
  // Parse nesting before rendering: earlier inline replacements split outer size/list tags.
  const ast = parse(source, { onlyAllowTags: allowedTags, contextFreeTags: ['*'] }) as unknown as BbNode[];

  const renderText = (raw: string): React.ReactNode => {
    const value = decodeNgaText(raw);
    const output: React.ReactNode[] = [];
    let offset = 0;
    for (const match of value.matchAll(/\[s:([a-zA-Z0-9_]+):([^\]]+)\]/g)) {
      output.push(value.slice(offset, match.index));
      const url = resolveNgaSmileUrl(match[1], match[2]);
      output.push(url ? <NgaImage key={match.index} src={url} alt={match[0]} title={match[0]} className="inline-block w-7 h-7 object-contain align-[-0.35em] mx-0.5" referrerPolicy="no-referrer" loading="lazy" /> : match[0]);
      offset = match.index + match[0].length;
    }
    output.push(value.slice(offset));
    return output;
  };

  const renderInline = (nodes: BbNode[], depth: number): React.ReactNode => nodes.map((node, index) =>
    <React.Fragment key={index}>{typeof node === 'string' ? node.split('\n').map((line, i) => <React.Fragment key={i}>{i > 0 && <br />}{renderText(line)}</React.Fragment>) : renderTag(node, depth)}</React.Fragment>);

  const renderFlow = (nodes: BbNode[], depth: number): React.ReactNode => {
    const output: React.ReactNode[] = [];
    let line: BbNode[] = [];
    const flush = (newline = false) => {
      if (line.length) output.push(<p key={output.length} className="mt-0 mb-0 first:mt-0 last:mb-0">{renderInline(line, depth)}</p>);
      else if (newline) output.push(<br key={output.length} />);
      line = [];
    };
    for (const node of nodes) {
      if (typeof node === 'string') {
        node.split('\n').forEach((part, index) => { if (index) flush(true); if (part) line.push(part); });
      } else if (isBlock(node)) {
        flush();
        output.push(<React.Fragment key={output.length}>{renderTag(node, depth)}</React.Fragment>);
      } else line.push(node);
    }
    flush();
    return output;
  };

  const renderTag = (node: Exclude<BbNode, string>, depth: number): React.ReactNode => {
    if (depth > 64) return decodeNgaText(textContent(node.content));
    const tag = node.tag.toLowerCase();
    const parameter = decodeNgaText(String(Object.values(node.attrs || {})[0] || ''));
    const block = node.content.some(child => isBlock(child));
    const children = () => block ? renderFlow(node.content, depth + 1) : renderInline(node.content, depth + 1);
    const Wrapper = block ? 'div' : 'span';
    switch (tag) {
      case 'b': return block ? <div className="font-bold">{children()}</div> : <strong className="font-bold text-gray-900 dark:text-gray-100">{children()}</strong>;
      case 'i': return <em className="italic">{children()}</em>;
      case 'u': return <u>{children()}</u>;
      case 's': case 'del': return <del>{children()}</del>;
      case 'color': return <Wrapper style={{ color: /^(?:#[\da-f]{3,8}|[a-z]+|rgba?\([\d\s.,%]+\))$/i.test(parameter) ? parameter : undefined }}>{children()}</Wrapper>;
      case 'size': {
        const value = /^(\d+(?:\.\d+)?)(%|px|em)?$/.exec(parameter);
        let fontSize: string | undefined;
        if (value) {
          const numeric = Number(value[1]);
          const percent = value[2] === 'em' ? numeric * 100 : value[2] === 'px' ? numeric / 16 * 100 : !value[2] && numeric <= 7 ? 70 + numeric * 10 : numeric;
          fontSize = `${Math.min(240, Math.max(50, percent))}%`;
        }
        return <Wrapper style={{ fontSize }}>{children()}</Wrapper>;
      }
      case 'align': case 'center': return <div style={{ textAlign: tag === 'center' ? 'center' : /^(left|center|right|justify)$/.test(parameter) ? parameter as 'left' : 'left' }}>{renderFlow(node.content, depth + 1)}</div>;
      case 'quote': return <blockquote className="border-l-4 border-amber-500 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-400 p-2 my-2 text-gray-700 dark:text-gray-300 rounded-r-md">{renderFlow(node.content, depth + 1)}</blockquote>;
      case 'collapse': return <Collapse title={parameter}>{renderFlow(node.content, depth + 1)}</Collapse>;
      case 'list': {
        const items: BbNode[][] = [];
        let item: BbNode[] | undefined;
        for (const child of node.content) {
          if (typeof child !== 'string' && ['*', 'li'].includes(child.tag.toLowerCase())) {
            item = [...child.content]; items.push(item);
          } else {
            if (!item && typeof child === 'string' && !child.trim()) continue;
            if (!item) { item = []; items.push(item); }
            item.push(child);
          }
        }
        const ordered = /^(?:1|a|i)$/i.test(parameter);
        const List = ordered ? 'ol' : 'ul';
        return <List className={`${ordered ? 'list-decimal' : 'list-disc'} my-3 pl-6 space-y-1`}>
          {items.map((content, index) => <li key={index} className="pl-1 break-words">{renderFlow(content, depth + 1)}</li>)}
        </List>;
      }
      case '*': return <>{'\u2022 '}{children()}</>;
      case 'li': return children();
      case 'code': return <pre className="my-3 whitespace-pre-wrap break-words rounded-md bg-gray-100 dark:bg-zinc-800 p-3 text-sm font-mono">{decodeNgaText(node.start && node.end ? source.slice(node.start.to, node.end.from) : textContent(node.content))}</pre>;
      case 'url': {
        const href = toHttpUrl(parameter || decodeNgaText(textContent(node.content)), 'https://bbs.nga.cn/');
        return href ? <a href={href.toString()} className="text-amber-600 dark:text-amber-400 hover:underline break-all">{children()}</a> : children();
      }
      case 'uid': return <span className="text-amber-600 dark:text-amber-400 font-medium">@{children()}</span>;
      case 'pid': return children();
      case 'dices': case 'diceroll': return <DiceRoll content={textContent(node.content)} />;
      case 'img': {
        const src = normalizeNgaImageUrl(decodeNgaText(textContent(node.content)));
        if (!toHttpUrl(src, 'https://bbs.nga.cn/')) return null;
        return <button type="button" aria-label={t('查看大图')} className="my-2 block max-w-full cursor-zoom-in overflow-hidden rounded-md bg-transparent p-0 text-left shadow-sm" onClick={() => onImageClick?.(src)}>
          <NgaImage src={src} alt={t('帖子图片')} className="block max-w-full object-contain" referrerPolicy="no-referrer" loading="lazy" />
        </button>;
      }
      default: return children();
    }
  };
  return renderFlow(ast, 0);
}
