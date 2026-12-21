import { useI18n } from '../i18n';
import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

export default function ReaderSheet({ title, children, close }: { title: string; children?: ReactNode; close: () => void }) {
  const { t } = useI18n();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    dialog.querySelector('textarea')?.focus();
    return () => dialog.close();
  }, []);
  return <dialog ref={ref} aria-label={title} onCancel={event => { event.preventDefault(); close(); }}
    onClick={event => { if (event.target === event.currentTarget) close(); }}
    className="reader-shell pb-safe m-auto mb-0 max-h-[90dvh] w-full overflow-y-auto overscroll-contain rounded-t-lg bg-[#fffdf6] text-zinc-900 backdrop:bg-black/35 dark:bg-zinc-900 dark:text-zinc-100">
    <div>
      <header className="reader-bar sticky top-0 z-10 bg-[#fffdf6] dark:bg-zinc-900">
        <h2 className="min-w-0 flex-1 truncate pl-1 text-base font-semibold">{title}</h2>
        <button className="reader-icon" onClick={close} title={t('关闭')} aria-label={t('关闭')}><X size={20} /></button>
      </header>
      {children}
    </div>
  </dialog>;
}
