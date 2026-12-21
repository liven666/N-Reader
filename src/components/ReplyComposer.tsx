import { useI18n } from '../i18n';
import { useRef, useState } from 'react';
import { Loader2, Send, Smile } from 'lucide-react';
import { ngaSmileGroups, type NgaSmileGroupKey } from '../utils/acEmoticons';
import { readView, saveView } from '../services/viewState';
import { draftKey } from '../services/readerState';
import type { Post } from '../services/ngaApi';
import NgaImage from './NgaImage';
import ReaderSheet from './ReaderSheet';

interface Props {
  uid: string;
  thread: string;
  target?: Pick<Post, 'id' | 'floor' | 'author'>;
  close: () => void;
  submitting: boolean;
  submit: (content: string, pid?: string) => Promise<void>;
}

export default function ReplyComposer({ uid, thread, target, close, submitting, submit }: Props) {
  const { t, feedback: translateStatus } = useI18n();
  const key = draftKey(uid, thread, target);
  const [text, setText] = useState(() => readView<string>(key) || '');
  const [error, setError] = useState('');
  const [group, setGroup] = useState<NgaSmileGroupKey | null>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const selection = ngaSmileGroups.find(item => item.key === group);

  const edit = (next: string) => {
    setText(next);
    setError('');
    saveView(key, next || null);
  };

  const insertSmile = (code: string) => {
    const el = input.current;
    if (!el || submitting) return;
    const start = el.selectionStart;
    edit(text.slice(0, start) + code + text.slice(el.selectionEnd));
    requestAnimationFrame(() => {
      el.focus({ preventScroll: true });
      el.setSelectionRange(start + code.length, start + code.length);
    });
  };

  const send = async () => {
    if (!text.trim() || submitting) return;
    setError('');
    try { await submit(text, target?.id); }
    catch (err) { setError(err instanceof Error ? err.message : t('发送失败，请稍后重试')); }
  };

  return <ReaderSheet title={target ? t('回复 {0} · 第 {1} 楼', target.author || t('匿名'), target.floor) : t('发表回复')} close={close}>
    <div className="px-4 pb-3 pt-2">
      <textarea ref={input} autoFocus disabled={submitting} aria-label={t('回复内容')} placeholder={t('在此输入回复内容...')}
        value={text} onChange={event => edit(event.target.value)}
        className="block h-32 max-h-[25dvh] min-h-20 w-full resize-none bg-transparent py-1 text-base leading-relaxed outline-none" />
      {error && <p role="alert" className="break-words py-2 text-sm text-red-600 dark:text-red-400">{translateStatus(error)}</p>}
      <div className="flex items-center gap-2 border-t border-stone-200 pt-2 dark:border-zinc-800">
        <button type="button" aria-pressed={!!group} className="reader-action" onClick={() => setGroup(group ? null : 'ac')}>
          <Smile size={20} />{t('表情')}
        </button>
        <span className="mr-auto text-xs text-zinc-400">{text.length}</span>
        <button disabled={submitting || !text.trim()} onClick={() => void send()}
          className="inline-flex h-10 items-center gap-2 rounded-md bg-amber-700 px-4 text-sm font-semibold text-white disabled:opacity-40">
          {submitting ? <Loader2 size={17} className="animate-spin" /> : <Send size={17} />}{t('发送')}
        </button>
      </div>
      {selection && <>
        <div className="reader-tabs">
          {ngaSmileGroups.map(item => <button key={item.key} aria-pressed={item.key === group}
            onClick={() => setGroup(item.key)} className="reader-tab">{t(item.label)}</button>)}
        </div>
        <div className="grid max-h-40 grid-cols-7 gap-1 overflow-y-auto overscroll-contain py-2">
          {selection.smiles.map(smile => <button key={smile.code} title={smile.name} disabled={submitting}
            onClick={() => insertSmile(smile.code)} className="grid min-h-10 place-items-center rounded-md hover:bg-amber-100/50">
            <NgaImage src={smile.url} alt={smile.name} className="h-7 w-7 object-contain" loading="lazy" referrerPolicy="no-referrer" />
          </button>)}
        </div>
      </>}
    </div>
  </ReaderSheet>;
}
