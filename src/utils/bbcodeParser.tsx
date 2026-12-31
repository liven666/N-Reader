import { useI18n, translator, type Translate } from '../i18n';
import React, { useState } from 'react';
import { parse } from '@bbob/parser';
import { ChevronRight, ChevronDown, Dices } from 'lucide-react';
import NgaImage from '../components/NgaImage';
import PostTable from '../components/PostTable';
import { resolveNgaSmileUrl } from './acEmoticons';
import { normalizeNgaImageUrl } from './ngaImage';
import { formatTags, ngaReference, prepareNgaMarkup, tagOptions, type BbNode } from './ngaMarkup';
import { decodeNgaText } from './ngaText';
import { toHttpUrl } from './internalLinks';

export function Collapse({ title, children }: { title: string, children: React.ReactNode, key?: React.Key }) {
  const { t } = useI18n();
  const [isOpen, setIsOpen] = useState(false);
  return (
    <div className="my-3 border border-gray-200 dark:border-zinc-700 rounded-lg overflow-hidden shadow-sm">
      <button type="button" aria-expanded={isOpen}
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

const blockTags = new Set(['quote', 'collapse', 'list', 'align', 'center', 'l', 'r', 'code', 'img', 'album', 'table', 'h', 'hr', 'headline', 'style']);
const linkClass = 'text-amber-700 dark:text-amber-400 hover:underline break-all';
const forumBase = 'https://bbs.nga.cn/';

function align(value: string) {
  switch (value.toLowerCase()) {
    case 'r': case 'right': return 'right';
    case 'center': return 'center';
    case 'justify': return 'justify';
    default: return 'left';
  }
}

function textContent(nodes: BbNode[], depth = 0): string {
  if (depth > 64) return '';
  return nodes.map(node => typeof node === 'string' ? node : textContent(node.content, depth + 1)).join('');
}

function isBlock(node: BbNode, depth = 0): boolean {
  return typeof node !== 'string' && depth < 64 && (blockTags.has(node.tag.toLowerCase()) || node.content.some(child => isBlock(child, depth + 1)));
}

export function parseBBCode(text: string, onImageClick?: (url: string) => void, t: Translate = translator('zh-CN').t): React.ReactNode {
  if (!text) return null;
  const { source, imageBases } = prepareNgaMarkup(text, t);
  // Parse nesting before rendering: earlier inline replacements split outer size/list tags.
  const ast = parse(source, { onlyAllowTags: formatTags, contextFreeTags: ['code'], caseFreeTags: true }) as unknown as BbNode[];

  const attachment = (raw: string) => normalizeNgaImageUrl(raw.trim().replace(/^\.(\d+)\//, (_, id) =>
    (imageBases[Number(id) - 1] || '.') + '/'));

  const image = (raw: string, width?: string, link?: string) => {
    const path = attachment(raw);
    const src = path && toHttpUrl(path, forumBase)?.href;
    if (!src) return raw;
    const percent = Number(width?.replace(/%$/, ''));
    const style = percent > 0 && percent <= 100 ? { width: percent + '%' } : undefined;
    const picture = <NgaImage src={src} alt={t('帖子图片')} className="block max-w-full object-contain" referrerPolicy="no-referrer" loading="lazy" />;
    if (link || !onImageClick) return <a className="my-2 block max-w-full" style={style} href={link || src}>{picture}</a>;
    return <button type="button" aria-label={t('查看大图')} style={style} className="my-2 block max-w-full cursor-zoom-in overflow-hidden rounded-md bg-transparent p-0 text-left shadow-sm" onClick={() => onImageClick(src)}>
      {picture}
    </button>;
  };

  const renderText = (raw: string): React.ReactNode => {
    const value = decodeNgaText(raw);
    const output: React.ReactNode[] = [];
    let offset = 0;
    for (const match of value.matchAll(/\[s:(?:([a-z0-9_]*):)?([^\]]+)\]/gi)) {
      output.push(value.slice(offset, match.index));
      const url = resolveNgaSmileUrl(match[1] || '0', match[2]);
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
    let afterBlock = true;
    const flush = (newline = false) => {
      if (line.length) output.push(<p key={output.length} className="mt-0 mb-0 first:mt-0 last:mb-0">{renderInline(line, depth)}</p>);
      else if (newline) output.push(<br key={output.length} />);
      line = [];
    };
    for (const node of nodes) {
      if (typeof node === 'string') {
        node.split('\n').forEach((part, index) => {
          if (index) {
            flush(!afterBlock);
            afterBlock = false;
          }
          if (part) line.push(part);
        });
      } else if (isBlock(node)) {
        flush();
        output.push(<React.Fragment key={output.length}>{renderTag(node, depth)}</React.Fragment>);
        afterBlock = true;
      } else line.push(node);
    }
    flush();
    return output;
  };

  const renderTag = (node: Exclude<BbNode, string>, depth: number): React.ReactNode => {
    if (depth > 64) return decodeNgaText(textContent(node.content));
    const tag = node.tag.toLowerCase();
    const parameter = tagOptions(node);
    const block = node.content.some(child => isBlock(child));
    const children = () => block ? renderFlow(node.content, depth + 1) : renderInline(node.content, depth + 1);
    const Wrapper = block ? 'div' : 'span';
    switch (tag) {
      case 'b': case 'upup': case 'hltxt': return block ? <div className="font-bold">{children()}</div> : <strong className="font-bold">{children()}</strong>;
      case 'i': return block ? <div className="italic">{children()}</div> : <em className="italic">{children()}</em>;
      case 'u': return block ? <div className="underline">{children()}</div> : <u>{children()}</u>;
      case 's': case 'del': return block ? <div className="line-through">{children()}</div> : <del>{children()}</del>;
      case 'sup': case 'sub': {
        const Script = tag;
        return block ? children() : <Script>{children()}</Script>;
      }
      case 'font': {
        const fontFamily = /^[\p{L}\d -]{1,48}$/u.test(parameter) ? parameter : undefined;
        return <Wrapper style={{ fontFamily }}>{children()}</Wrapper>;
      }
      case 'color': {
        const color = /^(?:#[\da-f]{3,8}|[a-z]+|rgba?\([\d\s.,%]+\))$/i.test(parameter) ? parameter : undefined;
        const bg = color?.match(/^bg([a-z]+)$/i);
        return <Wrapper style={bg ? { backgroundColor: bg[1] } : { color }}>{children()}</Wrapper>;
      }
      case 'style': {
        // Only honor NGA text options, not arbitrary styles, absolute positioning or HTML.
        const font = parameter.match(/\bfont\s+(\d+(?:\.\d+)?)(?:\s+(#[a-f\d]{3,6}))?/i);
        const alignment = parameter.match(/\balign\s+(left|center|right)\b/i);
        const fontSize = font ? Math.min(2.4, Math.max(0.5, Number(font[1]))) + 'em' : undefined;
        const Layout = alignment ? 'div' : Wrapper;
        return <Layout style={{ fontSize, color: font?.[2], textAlign: alignment ? align(alignment[1]) : undefined }}>{children()}</Layout>;
      }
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
      case 'align': case 'center': case 'l': case 'r':
        return <div style={{ textAlign: align(tag === 'align' ? parameter : tag) }}>{renderFlow(node.content, depth + 1)}</div>;
      case 'h': case 'headline': case 'hr':
        if (!node.content.length) return <hr className="my-3 border-stone-300 dark:border-zinc-700" />;
        return block ? <div className="my-3 font-semibold">{children()}</div>
          : <h3 className="my-3 border-b border-amber-300 pb-1 text-[1.15em] font-semibold dark:border-amber-800">{children()}</h3>;
      case 'table': return <PostTable nodes={node.content} borderless={/\bnoborder\b/i.test(parameter)}
        render={content => renderFlow(content, depth + 1)} />;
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
        const listStyleType = ({ a: 'lower-alpha', A: 'upper-alpha', i: 'lower-roman', I: 'upper-roman' } as const)[parameter];
        const List = ordered ? 'ol' : 'ul';
        return <List style={{ listStyleType }} className={`${ordered ? 'list-decimal' : 'list-disc'} my-3 pl-6 space-y-1`}>
          {items.map((content, index) => <li key={index} className="pl-1 break-words">{renderFlow(content, depth + 1)}</li>)}
        </List>;
      }
      case '*': return <>{'\u2022 '}{children()}</>;
      case 'li': return children();
      case 'code': return <pre className="my-3 whitespace-pre-wrap break-words rounded-md bg-gray-100 dark:bg-zinc-800 p-3 text-sm font-mono">{decodeNgaText(node.start && node.end ? source.slice(node.start.to, node.end.from) : textContent(node.content))}</pre>;
      case 'url': {
        const raw = parameter || decodeNgaText(textContent(node.content)).trim();
        const href = raw && toHttpUrl(raw, forumBase);
        if (!href) return children();
        if (block) {
          const visible = node.content.filter(child => typeof child !== 'string' || child.trim());
          const thumbnail = visible[0];
          if (visible.length === 1 && typeof thumbnail !== 'string' && thumbnail.tag === 'img') {
            return image(decodeNgaText(textContent(thumbnail.content)), tagOptions(thumbnail), href.href);
          }
        }
        return <a href={href.href} className={linkClass}>{node.content.length ? children() : raw}</a>;
      }
      case 'uid': return <span className="text-amber-600 dark:text-amber-400 font-medium">@{children()}</span>;
      case 'tid': case 'pid': case 'fid': case 'stid': {
        const href = ngaReference(tag, parameter || textContent(node.content).trim());
        return href ? <a href={href} className={linkClass}>{node.content.length ? children() : parameter}</a> : children();
      }
      case 'dice': case 'dices': case 'diceroll': return <DiceRoll content={textContent(node.content)} />;
      case 'img': return image(decodeNgaText(textContent(node.content)), parameter);
      case 'album': {
        const entries = node.content.flatMap<BbNode>(child => {
          if (typeof child !== 'string') return [child];
          return child.split(/\s+/).filter(Boolean).map(part =>
            /^(?:https?:\/\/|\.\d*\/)/i.test(part) ? { tag: 'img', attrs: {}, content: [part] } : part);
        });
        return <figure className="my-3">
          {parameter && <figcaption className="font-semibold">{parameter}</figcaption>}
          {renderFlow(entries, depth + 1)}
        </figure>;
      }
      case 'attach': case 'media': case 'flash': case 'iframe': {
        const raw = decodeNgaText(textContent(node.content)).trim();
        const src = tag === 'attach' ? attachment(raw) : raw;
        if (!/^(?:https?:)?\/\//i.test(src)) return children();
        if (tag === 'attach' && /\.(?:png|jpe?g|gif|webp|avif)(?:[?#]|$)/i.test(src)) return image(src);
        const href = toHttpUrl(src, forumBase);
        return href ? <a className={linkClass} href={href.href}>{tag === 'attach' ? href.pathname.split('/').pop() || raw : raw}</a> : children();
      }
      default: return children();
    }
  };
  return renderFlow(ast, 0);
}
