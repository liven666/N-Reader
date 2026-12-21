import { useI18n } from '../i18n';
import { useState, useEffect, useRef, type ReactNode } from "react";
import { useSettings } from "../contexts/SettingsContext";
import { Settings, Type, AlignLeft, Trash2, Moon, Sun, Languages, MonitorSmartphone, ShieldCheck, KeyRound, CheckCircle2, CalendarDays, Loader2, Github, RefreshCw, LogIn, LogOut, ChevronDown } from "lucide-react";
import { appInfo, appLogo as nReaderLogo } from "../config/appInfo";
import { canUseNativeNgaTransport } from "../services/ngaNative";
import { CheckInResult, checkIn, clearNgaRuntimeCache, getCheckInStatus } from "../services/ngaApi";
import { canLoginWithNgaWebsite, clearNgaCredentials, getNgaCredentialsError, activeNgaUser, loginNgaInApp, readNgaCredentials, verifyAndSaveNgaCredentials } from "../services/ngaCredentials";
import { useAuth } from '../contexts/AuthContext';
import { clearReaderViews } from '../services/viewState';
import { clearForumCatalog } from '../services/forumCatalog';
import { useNotice } from '../components/ReaderFeedback';
import WebsiteLoginNotice from '../components/WebsiteLoginNotice';

export default function Profile() {
  const { t, locale, feedback: translateStatus } = useI18n();
  const { fontSize, setFontSize, titleFontSize, setTitleFontSize, lineHeight, setLineHeight, theme, setTheme, language, setLanguage } = useSettings();
  const sizes = { small: t('小'), medium: t('中'), large: t('大') };
  const lines = { tight: t('紧凑'), normal: t('适中'), loose: t('宽松') };
  const isNativeApp = canUseNativeNgaTransport();
  const websiteLoginAvailable = canLoginWithNgaWebsite();
  const { accountChanged } = useAuth();
  
  const { notify, feedback } = useNotice();
  const [account] = useState(activeNgaUser);
  const [uid, setUid] = useState(() => account || readNgaCredentials().uid);
  const [cid, setCid] = useState('');
  const [authBusy, setAuthBusy] = useState<'website' | 'manual' | 'logout' | null>(null);
  const [authError, setAuthError] = useState(getNgaCredentialsError);
  const [showWebsiteLoginNotice, setShowWebsiteLoginNotice] = useState(false);
  const websiteLoginAction = useRef<HTMLButtonElement>(null);
  const manualLoginDetails = useRef<HTMLDetailsElement>(null);
  const manualUidInput = useRef<HTMLInputElement>(null);
  const handleLogin = async (website = false) => {
    if (authBusy) return;
    if (website && !websiteLoginAvailable) {
      setShowWebsiteLoginNotice(true);
      return;
    }
    setAuthBusy(website ? 'website' : 'manual');
    setAuthError('');
    try {
      const credentials = website ? await loginNgaInApp() : await verifyAndSaveNgaCredentials({ uid, cid });
      if (credentials) accountChanged();
    } catch (error: any) {
      const message = error.message || t('登录失败，请重试');
      setAuthError(message);
    } finally {
      setAuthBusy(null);
    }
  };

  const handleLogout = async () => {
    if (authBusy) return;
    setAuthBusy('logout');
    setAuthError('');
    try {
      await clearNgaCredentials();
      accountChanged();
    } catch (error: any) {
      const message = error.message || t('退出登录失败，请重试');
      setAuthError(message);
    } finally {
      setAuthBusy(null);
    }
  };

  const handleClearCache = () => {
    clearNgaRuntimeCache();
    clearReaderViews();
    try {
      clearForumCatalog();
      localStorage.removeItem('nreader_saved_threads');
      notify(t('本地缓存已清理'));
    } catch {
      notify(t('部分缓存无法清除'), true);
    }
  };

  return (
    <div className="reader-page">
      <header className="reader-bar">
        <h1 className="pl-1 text-xl font-bold">{t('我的')}</h1>
      </header>
      <div className="reader-scroll">
        <section className="p-4">
          <div className="mb-4 flex items-center gap-3">
            <img src={nReaderLogo} alt="N-Reader" className="h-12 w-12 shrink-0 rounded-lg" />
            <div className="min-w-0">
              <h2 className="break-words text-base font-semibold">{account ? t('NGA 用户 ({0})', account) : t('NGA 访客')}</h2>
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">{!account ? t('尚未登录 NGA') : isNativeApp ? t('已登录 NGA · 凭证仅保存在本机') : t('已登录 NGA · 本地预览')}</p>
            </div>
          </div>
          {account ? (
            <div className="flex flex-wrap items-center gap-3">
              {websiteLoginAvailable && <button onClick={() => void handleLogin(true)} disabled={!!authBusy} className="reader-action">
                {authBusy === 'website' ? <Loader2 size={16} className="animate-spin" /> : <LogIn size={16} />}{t('切换账号')}
              </button>}
              <button disabled={!!authBusy} onClick={handleLogout} className="reader-action text-red-700 dark:text-red-400">
                {authBusy === 'logout' ? <Loader2 size={16} className="animate-spin" /> : <LogOut size={16} />}{t('退出登录')}
              </button>
            </div>
          ) : (
          <div className="space-y-4">
            <button ref={websiteLoginAction} type="button" onClick={() => void handleLogin(true)} disabled={Boolean(authBusy)}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-md bg-amber-700 px-3 text-sm font-medium text-white hover:bg-amber-800 disabled:opacity-50">
              {authBusy === 'website' ? <Loader2 size={18} className="animate-spin" /> : <LogIn size={18} />} {authBusy === 'website' ? t('正在登录 NGA') : t('NGA 官网登录')}
            </button>
            {!websiteLoginAvailable && <p className="text-xs text-gray-500 dark:text-gray-400">{isNativeApp ? t('官网登录需要更新安装包') : t('官网自动登录仅在 Android 安装版中可用')}</p>}
            <details ref={manualLoginDetails} className="group border-t border-gray-100 pt-3 dark:border-zinc-800">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-sm text-gray-600 dark:text-gray-300 [&::-webkit-details-marker]:hidden">
                {t('手动导入 UID/CID')} <ChevronDown size={16} className="shrink-0 transition-transform group-open:rotate-180" />
              </summary>
              <form onSubmit={event => { event.preventDefault(); void handleLogin(); }} className="mt-4 space-y-4">
                <div>
                  <label htmlFor="nga-login-uid" className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">ngaPassportUid (UID)</label>
                  <input ref={manualUidInput} id="nga-login-uid" type="text" inputMode="numeric" autoComplete="off" maxLength={20} required disabled={Boolean(authBusy)}
                    value={uid} onChange={event => setUid(event.target.value)} placeholder={t('输入您的 UID')}
                    className="w-full px-3 py-2 bg-[#FFF9E6] dark:bg-zinc-800 border border-gray-200 dark:border-zinc-700 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-amber-500" />
                </div>
                <div>
                  <label htmlFor="nga-login-cid" className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">ngaPassportCid (CID)</label>
                  <input id="nga-login-cid" type="password" autoComplete="off" maxLength={4096} required disabled={Boolean(authBusy)}
                    value={cid} onChange={event => setCid(event.target.value)} placeholder={t('输入您的 CID')}
                    className="w-full px-3 py-2 bg-[#FFF9E6] dark:bg-zinc-800 border border-gray-200 dark:border-zinc-700 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-amber-500" />
                </div>
                <button type="submit" disabled={Boolean(authBusy)}
                  className="flex h-11 w-full items-center justify-center gap-2 bg-amber-700 hover:bg-amber-800 text-white rounded-md text-sm font-medium transition-colors disabled:opacity-50">
                  {authBusy === 'manual' ? <Loader2 size={16} className="animate-spin" /> : <KeyRound size={16} />} {authBusy === 'manual' ? t('正在验证') : t('验证并登录')}
                </button>
              </form>
            </details>
          </div>
        )}
          {authError && <p role="alert" className="mt-3 break-words text-sm text-red-600 dark:text-red-400">{translateStatus(authError)}</p>}
        </section>

        {account && <DailyCheckIn notify={notify} />}

        <section>
          <h2 className="reader-section"><Settings size={16} />{t('阅读设置')}</h2>
          <div className="reader-list">
            <ReadingChoice title={t('正文字体大小')} icon={Type} options={sizes} value={fontSize} change={setFontSize} />
            <ReadingChoice title={t('帖子标题字号')} icon={Type} options={sizes} value={titleFontSize} change={setTitleFontSize} />
            <ReadingChoice title={t('正文行距')} icon={AlignLeft} options={lines} value={lineHeight} change={setLineHeight} />
            <ReadingChoice title={t('外观')} icon={Moon} value={theme} change={setTheme} wide
              options={{
                light: <><Sun size={15} className="text-amber-500" />{t('浅色')}</>,
                dark: <><Moon size={15} />{t('深色')}</>,
                system: <><MonitorSmartphone size={15} />{t('跟随系统')}</>,
              }} />
            <ReadingChoice title={t('界面语言')} icon={Languages} value={language} change={setLanguage} wide
              options={{ 'zh-CN': <span lang="zh-CN">简体中文</span>, en: <span lang="en">English</span>, system: t('跟随系统') }} />
          </div>
        </section>
        <section>
          <h2 className="reader-section"><ShieldCheck size={16} />{t('系统与隐私')}</h2>
          <button onClick={handleClearCache} className="flex min-h-14 w-full items-center gap-2 px-4 text-sm active:bg-amber-100/50">
            <Trash2 size={17} />{t('清除本地缓存')}
          </button>
        </section>
        <footer className="border-t border-[#F0E6D2] dark:border-zinc-800 px-4 pt-6 pb-8 text-center">
          <div className="flex items-center justify-center gap-3">
            <div className="w-11 h-11 rounded-lg bg-[#FFF2BF] dark:bg-amber-950/40 border border-amber-100 dark:border-amber-900/50 p-2">
              <img src={nReaderLogo} alt="N-Reader" className="w-full h-full object-contain" />
            </div>
            <div className="text-left">
              <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">{appInfo.name}</p>
              <p className="text-xs text-gray-500 dark:text-gray-400">v{appInfo.version} · Build {appInfo.build}</p>
            </div>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-gray-600 dark:text-gray-300">{locale === 'en' ? appInfo.releaseSummaryEn : appInfo.releaseSummary}</p>
          <p className="mt-2 flex items-center justify-center gap-1 text-[11px] text-gray-400">
            <CalendarDays className="w-3.5 h-3.5" /> {appInfo.releasedAt}
          </p>
          <a href="https://github.com/liven666/N-Reader" aria-label={t('查看 N-Reader GitHub 项目')} className="mt-3 inline-flex items-center justify-center gap-1.5 py-2 text-xs text-amber-700 dark:text-amber-400 hover:underline">
            <Github className="w-4 h-4 shrink-0" /> GitHub · liven666/N-Reader
          </a>
          <p className="mt-1 text-xs text-gray-400">{t('仅供学习交流使用，请遵守 NGA 社区规范')}</p>
        </footer>
      </div>
      {feedback}
      {showWebsiteLoginNotice && <WebsiteLoginNotice nativeApp={isNativeApp}
        onClose={() => {
          setShowWebsiteLoginNotice(false);
          requestAnimationFrame(() => websiteLoginAction.current?.focus({ preventScroll: true }));
        }}
        onManualLogin={() => {
          setShowWebsiteLoginNotice(false);
          if (manualLoginDetails.current) manualLoginDetails.current.open = true;
          requestAnimationFrame(() => {
            manualUidInput.current?.scrollIntoView({ block: 'nearest' });
            manualUidInput.current?.focus({ preventScroll: true });
          });
        }} />}
    </div>
  );
}

function ReadingChoice<T extends string>({ title, icon: Icon, options, value, change, wide }: {
  title: string; icon: typeof Type; options: Record<T, ReactNode>; wide?: boolean; value: T; change: (next: T) => void;
}) {
  return <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
    <span className="flex items-center gap-2 text-sm"><Icon size={17} />{title}</span>
    <div role="group" aria-label={title} className={`grid grid-cols-3 rounded-lg bg-[#f7f1da] p-1 dark:bg-zinc-800 ${wide ? 'w-full' : 'reading-scale'}`}>
      {(Object.keys(options) as T[]).map(option => <button key={option} onClick={() => change(option)} aria-pressed={value === option}
        className="flex h-9 min-w-11 items-center justify-center gap-1 whitespace-nowrap rounded-md px-1.5 text-xs text-zinc-600 aria-pressed:bg-white aria-pressed:font-semibold aria-pressed:text-amber-800 aria-pressed:shadow-sm dark:text-zinc-300 dark:aria-pressed:bg-zinc-700 dark:aria-pressed:text-amber-400">
        {options[option]}
      </button>)}
    </div>
  </div>;
}

function DailyCheckIn({ notify }: { notify: (message: string, error?: boolean) => void }) {
  const { t, feedback: translateStatus } = useI18n();
  const [status, setStatus] = useState<CheckInResult | null>(null);
  const [busy, setBusy] = useState<'loading' | 'checking' | null>('loading');
  const [error, setError] = useState('');
  const request = useRef(0);

  const sync = async (submit = false) => {
    const id = ++request.current;
    setBusy(submit ? 'checking' : 'loading');
    setError('');
    try {
      const next = await (submit ? checkIn() : getCheckInStatus());
      if (id !== request.current) return;
      setStatus(next);
      if (submit) notify(next.message || t('今日已签到'), !next.checked);
    } catch (err) {
      if (id === request.current) setError(err instanceof Error ? err.message : t('签到状态获取失败'));
    } finally {
      if (id === request.current) setBusy(null);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => void sync(), 0);
    return () => { clearTimeout(timer); request.current++; };
  }, []);

  const label = busy === 'checking' ? t('正在签到') : busy ? t('正在同步') : status?.checked ? t('今日已签到')
    : !error && status?.checked === false ? t('今日未签到') : t('签到状态待确认');
  const detail = translateStatus(error || status?.message || '');
  return <section>
    <div className="reader-section">
      <CalendarDays size={16} /><h2 className="mr-auto">{t('每日签到')}</h2>
      <button className="reader-icon" title={t('刷新签到状态')} aria-label={t('刷新签到状态')} onClick={() => void sync()} disabled={!!busy}>
        <RefreshCw size={17} className={busy === 'loading' ? 'animate-spin' : ''} />
      </button>
    </div>
    <div className="flex items-center justify-between gap-3 p-4">
      <div aria-live="polite" className="min-w-0 text-sm">
        <p className="font-medium">{label}</p>
        {!busy && detail && detail !== label && <p className={`mt-1 break-words text-xs ${error ? 'text-red-600 dark:text-red-400' : 'text-zinc-500 dark:text-zinc-400'}`}>{detail}</p>}
      </div>
      <button onClick={() => void sync(true)} disabled={!!busy || !!status?.checked}
        className="flex h-10 min-w-24 px-3 shrink-0 items-center justify-center gap-1.5 rounded-md bg-amber-700 text-sm font-medium text-white disabled:bg-stone-100 disabled:text-zinc-600 dark:disabled:bg-zinc-800 dark:disabled:text-zinc-300">
        {busy === 'checking' ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
        {status?.checked ? t('已签到') : t('签到')}
      </button>
    </div>
  </section>;
}
