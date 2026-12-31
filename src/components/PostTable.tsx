import type { ReactNode } from 'react';
import { tagOptions, type BbNode } from '../utils/ngaMarkup';

interface Cell {
  header: boolean;
  options: string;
  content: BbNode[];
}

function tableRows(nodes: BbNode[]) {
  const rows: Cell[][] = [];
  let row: Cell[] = [];
  let header = false;
  for (const node of nodes) {
    if (typeof node !== 'string' && node.tag === 'tr') {
      if (row.length) rows.push(row);
      row = [];
      header = /\bth\b/i.test(tagOptions(node));
    } else if (typeof node !== 'string' && (node.tag === 'th' || node.tag === 'td')) {
      row.push({ header: header || node.tag === 'th', options: tagOptions(node), content: [] });
    } else {
      if (typeof node === 'string' && !node.trim() && !row.at(-1)?.content.length) continue;
      if (!row.length) row.push({ header, options: '', content: [] });
      row[row.length - 1].content.push(node);
    }
  }
  if (row.length) rows.push(row);
  return rows;
}

export default function PostTable({ nodes, borderless, render }: {
  nodes: BbNode[];
  borderless: boolean;
  render: (content: BbNode[]) => ReactNode;
}) {
  return <div className="my-3 max-w-full overflow-x-auto overscroll-x-contain">
    <table className="w-full border-collapse text-left text-[0.9375em]">
      <tbody>{tableRows(nodes).map((row, index) => <tr key={index}>
        {row.map(({ header, options, content }, column) => {
          let end = content.length;
          while (end > 0 && typeof content[end - 1] === 'string' && !String(content[end - 1]).trim()) end--;
          const CellTag = header ? 'th' : 'td';
          const colSpan = Number(options.match(/\bcolspan\s*=?\s*(\d{1,2})\b/i)?.[1]) || undefined;
          const rowSpan = Number(options.match(/\browspan\s*=?\s*(\d{1,2})\b/i)?.[1]) || undefined;
          const width = Number(options.match(/(?:^|\bwidth\s*=?\s*)(\d{1,3})(?:%|\s|$)/i)?.[1]);
          return <CellTag key={column} colSpan={colSpan} rowSpan={rowSpan}
            style={{ width: width > 0 && width <= 100 ? width + '%' : undefined }}
            className={`min-w-16 px-2.5 py-2 align-top break-words ${borderless ? '' : 'border border-stone-300 dark:border-zinc-600'} ${header ? 'bg-amber-100/60 font-semibold dark:bg-zinc-800' : ''}`}>
            {render(content.slice(0, end))}
          </CellTag>;
        })}
      </tr>)}</tbody>
    </table>
  </div>;
}
