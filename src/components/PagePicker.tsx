import { useState } from 'react';
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';
import ReaderSheet from './ReaderSheet';

interface Props {
  current: number;
  total: number | null;
  jump: (page: number) => void;
  close: () => void;
}

export default function PagePicker({ current, total, jump, close }: Props) {
  const [input, setInput] = useState(String(current));
  const page = Number(input);
  const valid = Number.isSafeInteger(page) && page > 0 && (!total || page <= total);
  return <ReaderSheet title={total ? `跳转页码 · 共 ${total} 页` : '跳转页码'} close={close}>
    <form className="space-y-4 p-4" onSubmit={event => { event.preventDefault(); if (valid) jump(page); }}>
      <div className="flex items-center justify-between">
        <button type="button" className="reader-icon" title="首页" aria-label="首页" disabled={current === 1} onClick={() => jump(1)}><ChevronsLeft size={21} /></button>
        <button type="button" className="reader-icon" title="上一页" aria-label="上一页" disabled={current === 1} onClick={() => jump(current - 1)}><ChevronLeft size={20} /></button>
        <label className="reader-input mx-2 max-w-28"><input type="text" inputMode="numeric" aria-label="页码" className="text-center tabular-nums"
          onFocus={event => event.target.select()} value={input} maxLength={7} onChange={event => setInput(event.target.value.replace(/\D/g, ''))} /></label>
        <button type="button" className="reader-icon" title="下一页" aria-label="下一页" disabled={!!total && current >= total} onClick={() => jump(current + 1)}><ChevronRight size={20} /></button>
        <button type="button" className="reader-icon" title="末页" aria-label="末页" disabled={!total || current >= total} onClick={() => total && jump(total)}><ChevronsRight size={21} /></button>
      </div>
      <button type="submit" disabled={!valid} className="h-11 w-full rounded-md bg-amber-700 text-sm font-medium text-white disabled:opacity-40">跳转</button>
    </form>
  </ReaderSheet>;
}
