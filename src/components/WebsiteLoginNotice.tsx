import { useI18n } from '../i18n';
import { useEffect, useId, useRef } from 'react';
import { KeyRound, Smartphone, X } from 'lucide-react';

interface WebsiteLoginNoticeProps {
  nativeApp: boolean;
  onClose: () => void;
  onManualLogin: () => void;
}

export default function WebsiteLoginNotice({ nativeApp, onClose, onManualLogin }: WebsiteLoginNoticeProps) {
  const { t } = useI18n();
  const dialog = useRef<HTMLDialogElement>(null);
  const manualLoginAction = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
    manualLoginAction.current?.focus({ preventScroll: true });
    return () => { if (element?.open) element.close(); };
  }, []);

  return <dialog ref={dialog} aria-labelledby={titleId} aria-describedby={descriptionId} aria-modal="true"
    onCancel={event => { event.preventDefault(); onClose(); }}
    onClick={event => { if (event.target === event.currentTarget) onClose(); }}
    className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-lg border border-gray-200 bg-[#FFFDF5] p-0 text-gray-900 shadow-xl backdrop:bg-black/40 dark:border-zinc-700 dark:bg-zinc-900 dark:text-gray-100">
    <div className="flex items-center gap-2 border-b border-gray-100 px-4 py-3 dark:border-zinc-800">
      <Smartphone size={20} className="shrink-0 text-amber-600" />
      <h2 id={titleId} className="min-w-0 flex-1 text-base font-semibold">{nativeApp ? t('安装版需要更新') : t('当前是网页预览')}</h2>
      <button type="button" aria-label={t('关闭登录提示')} title={t('关闭登录提示')} onClick={onClose} className="flex h-9 w-9 shrink-0 items-center justify-center text-gray-500 hover:text-gray-900 dark:hover:text-gray-100"><X size={18} /></button>
    </div>
    <div className="space-y-4 p-4">
      <p id={descriptionId} className="text-sm leading-relaxed text-gray-600 dark:text-gray-300">{nativeApp
        ? t('当前安装包尚未包含官网登录模块。更新安装包后，才能在 App 内完成 NGA 官网登录。')
        : t('当前网页无法读取 NGA 官网的登录凭证。自动登录需要 Android 安装版；网页预览可使用 UID/CID 登录。')}</p>
      <button ref={manualLoginAction} type="button" onClick={onManualLogin} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-md bg-amber-600 px-3 py-2 text-sm font-medium text-white hover:bg-amber-700">
        <KeyRound size={17} className="shrink-0" /> {t('使用 UID/CID 登录')}
      </button>
    </div>
  </dialog>;
}
