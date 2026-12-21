import { useI18n } from '../i18n';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Check, LogIn, RefreshCw, X } from 'lucide-react';
import { isLoginRequiredError } from '../utils/authErrors';
import { activeNgaUser } from '../services/ngaCredentials';

export function LoadError({ error, retry }: { error: string; retry: () => void }) {
  const { t, feedback: translateStatus } = useI18n();
  const denied = error.includes('注册用户') || error.includes('威望大于');
  const login = isLoginRequiredError(error) || (denied && !activeNgaUser());
  return <div role="alert" className="reader-note">
    <p>{login ? activeNgaUser() ? t('请重新登录 NGA') : t('登录后即可查看') : translateStatus(error.replace(/^\d+:/, ''))}</p>
    {login ? <Link className="reader-action" to="/profile"><LogIn size={16} />{t('去登录')}</Link>
      : <button type="button" className="reader-action" onClick={retry}><RefreshCw size={15} />{t('重试')}</button>}
  </div>;
}

export function LoginLink({ label }: { label: string }) {
  const { t } = useI18n();
  return <Link to="/profile" className="flex min-h-16 items-center justify-between gap-3 px-4 py-2 text-sm text-zinc-500 dark:text-zinc-400">
    {label}
    <span className="reader-action shrink-0"><LogIn size={16} />{t('登录')}</span>
  </Link>;
}

export function useNotice() {
  const { t, feedback: translateStatus } = useI18n();
  const [notice, setNotice] = useState<{ message: string; error: boolean } | null>(null);
  useEffect(() => {
    if (!notice) return;
    const timeout = setTimeout(() => setNotice(null), notice.error ? 5000 : 2800);
    return () => clearTimeout(timeout);
  }, [notice]);
  const notify = useCallback((message: string, error = false) => setNotice({ message, error }), []);
  return {
    notify,
    feedback: notice && <div className="reader-toast" role={notice.error ? 'alert' : 'status'}>
      {notice.error ? <AlertCircle size={18} className="shrink-0 text-red-400" /> : <Check size={18} className="shrink-0 text-emerald-400" />}
      <span className="min-w-0 flex-1 break-words">{translateStatus(notice.message)}</span>
      <button onClick={() => setNotice(null)} className="p-1" aria-label={t('关闭提示')} title={t('关闭提示')}><X size={16} /></button>
    </div>,
  };
}
