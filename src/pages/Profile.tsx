import { useState, useEffect, useRef } from "react";
import { useSettings } from "../contexts/SettingsContext";
import { Settings, Type, AlignLeft, Trash2, Moon, ShieldCheck, ChevronRight, KeyRound, CheckCircle2, CalendarDays, Loader2, Github, RefreshCw, LogIn, LogOut, ChevronDown } from "lucide-react";
import nReaderLogo from "../assets/n-reader-logo.png";
import { appInfo } from "../config/appInfo";
import { canUseNativeNgaTransport } from "../services/ngaNative";
import { CheckInResult, checkIn, clearNgaRuntimeCache, getCheckInStatus } from "../services/ngaApi";
import { canLoginWithNgaWebsite, clearNgaCredentials, getNgaCredentialsError, isNgaAuthVerified, loginNgaInApp, readNgaCredentials, verifyAndSaveNgaCredentials } from "../services/ngaCredentials";
import { useAuth } from '../contexts/AuthContext';
import WebsiteLoginNotice from '../components/WebsiteLoginNotice';

export default function Profile() {
  const { fontSize, setFontSize, titleFontSize, setTitleFontSize, lineHeight, setLineHeight } = useSettings();
  const isNativeApp = canUseNativeNgaTransport();
  const websiteLoginAvailable = canLoginWithNgaWebsite();
  const { accountChanged } = useAuth();
  
  const [uid, setUid] = useState(() => readNgaCredentials().uid);
  const [cid, setCid] = useState(() => readNgaCredentials().cid);
  const [isLoggedIn] = useState(() => Boolean(readNgaCredentials().uid && readNgaCredentials().cid && isNgaAuthVerified()));
  const [authBusy, setAuthBusy] = useState<'website' | 'manual' | 'logout' | null>(null);
  const [authError, setAuthError] = useState(getNgaCredentialsError);
  const [showWebsiteLoginNotice, setShowWebsiteLoginNotice] = useState(false);
  const websiteLoginAction = useRef<HTMLButtonElement>(null);
  const manualLoginDetails = useRef<HTMLDetailsElement>(null);
  const manualUidInput = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<{text: string, type: 'success' | 'error'} | null>(null);
  const [checkInStatus, setCheckInStatus] = useState<CheckInResult | null>(null);
  const [checkingIn, setCheckingIn] = useState(false);
  const [loadingCheckInStatus, setLoadingCheckInStatus] = useState(false);
  const [checkInError, setCheckInError] = useState('');

  useEffect(() => {
    if (isLoggedIn) {
      void refreshCheckInStatus(false);
    } else {
      setCheckInStatus(null);
      setCheckInError('');
    }
  }, [isLoggedIn]);

  const showMessage = (text: string, type: 'success' | 'error') => {
    setMessage({ text, type });
    setTimeout(() => setMessage(null), 3000);
  };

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
      const message = error.message || '登录失败，请重试';
      setAuthError(message);
      showMessage(message, 'error');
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
      const message = error.message || '退出登录失败，请重试';
      setAuthError(message);
      showMessage(message, 'error');
    } finally {
      setAuthBusy(null);
    }
  };

  const refreshCheckInStatus = async (withToast = true) => {
    if (!isLoggedIn) return;
    setLoadingCheckInStatus(true);
    setCheckInError('');
    try {
      const status = await getCheckInStatus();
      setCheckInStatus(status);
      if (withToast) showMessage(status.checked === null ? '签到状态待确认' : '签到状态已更新', status.checked === null ? 'error' : 'success');
    } catch (err: any) {
      const error = err.message || '签到状态获取失败';
      setCheckInStatus(null);
      setCheckInError(error);
      if (withToast) showMessage(error, "error");
    } finally {
      setLoadingCheckInStatus(false);
    }
  };

  const handleCheckIn = async () => {
    if (!isLoggedIn || checkingIn) return;
    if (checkInStatus?.checked) {
      showMessage("今日已签到", "success");
      return;
    }

    setCheckingIn(true);
    setCheckInError('');
    try {
      const result = await checkIn();
      setCheckInStatus(result);
      showMessage(result.checked ? (result.message || "今日已签到") : (result.message || "签到状态已同步"), result.checked ? "success" : "error");
    } catch (err: any) {
      const error = err.message || '签到失败';
      setCheckInStatus(null);
      setCheckInError(error);
      showMessage(error, "error");
    } finally {
      setCheckingIn(false);
    }
  };

  const handleClearCache = () => {
    clearNgaRuntimeCache();
    localStorage.removeItem('nreader_saved_threads');
    showMessage("本地缓存已清理", "success");
  };

  return (
    <div className="flex flex-col h-full min-h-0 overflow-hidden bg-[#FFF9E6] dark:bg-zinc-950">
      <header className="shrink-0 sticky top-0 z-10 bg-[#FFFDF5]/90 dark:bg-zinc-900/90 backdrop-blur-md border-b border-gray-200 dark:border-zinc-800 px-4 py-3">
        <h1 className="text-xl font-bold tracking-tight">我的</h1>
      </header>

      {message && (
        <div role={message.type === 'error' ? 'alert' : 'status'} className={`fixed top-16 left-1/2 -translate-x-1/2 z-50 max-w-[calc(100%-2rem)] px-4 py-2 rounded-full shadow-lg text-sm font-medium transition-colors ${
          message.type === 'success' ? 'bg-green-500 text-white' : 'bg-red-500 text-white'
        }`}>
          {message.text}
        </div>
      )}

      <div className="reader-scroll p-4 space-y-6">
        {/* User Card */}
        <div className="bg-[#FFFDF5] dark:bg-zinc-900 rounded-2xl p-5 border border-gray-100 dark:border-zinc-800 shadow-sm flex items-center gap-4">
          <div className="w-16 h-16 shrink-0 rounded-xl bg-[#FFF2BF] dark:bg-amber-950/40 border border-amber-100 dark:border-amber-900/50 p-2.5">
            <img src={nReaderLogo} alt="N-Reader" className="w-full h-full object-contain" />
          </div>
          <div className="flex-1 min-w-0">
            <h2 className="text-lg font-bold text-gray-900 dark:text-gray-100 break-words">
              {isLoggedIn ? `NGA 用户 (${uid})` : "NGA 访客"}
            </h2>
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">
              {isLoggedIn
                ? isNativeApp ? "安装版直连 NGA，凭证仅保存在本机" : "已连接到 NGA 代理服务"
                : "尚未登录 NGA"}
            </p>
          </div>
        </div>

        {/* Login Settings */}
        <section>
          <h3 className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-3 px-1 flex items-center gap-1.5">
            <KeyRound className="w-4 h-4" /> 账号登录
          </h3>
          <div className="bg-[#FFFDF5] dark:bg-zinc-900 rounded-lg border border-gray-100 dark:border-zinc-800 p-4">
            {isLoggedIn ? (
              <div className="flex flex-col items-center justify-center py-3">
                <CheckCircle2 className="w-12 h-12 text-green-500 mb-3" />
                <p className="text-sm font-medium text-gray-900 dark:text-gray-100 mb-4">已登录 NGA</p>
                <div className="flex flex-wrap items-center justify-center gap-3">
                  {websiteLoginAvailable && <button type="button" onClick={() => void handleLogin(true)} disabled={Boolean(authBusy)}
                    className="flex min-h-10 items-center gap-2 rounded-md border border-amber-200 px-3 py-2 text-sm text-amber-700 disabled:opacity-50 dark:border-amber-900 dark:text-amber-400">
                    {authBusy === 'website' ? <Loader2 size={16} className="animate-spin" /> : <LogIn size={16} />} 切换账号
                  </button>}
                  <button type="button" disabled={Boolean(authBusy)} onClick={handleLogout}
                    className="flex min-h-10 items-center gap-2 px-3 py-2 bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 rounded-md text-sm font-medium hover:bg-red-100 dark:hover:bg-red-900/40 transition-colors disabled:opacity-50">
                    {authBusy === 'logout' ? <Loader2 size={16} className="animate-spin" /> : <LogOut size={16} />} 退出登录
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <button ref={websiteLoginAction} type="button" onClick={() => void handleLogin(true)} disabled={Boolean(authBusy)}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-md bg-amber-600 px-3 text-sm font-medium text-white hover:bg-amber-700 disabled:opacity-50">
                  {authBusy === 'website' ? <Loader2 size={18} className="animate-spin" /> : <LogIn size={18} />} {authBusy === 'website' ? '正在登录 NGA' : 'NGA 官网登录'}
                </button>
                {!websiteLoginAvailable && <p className="text-xs text-gray-500 dark:text-gray-400">{isNativeApp ? '官网登录需要更新安装包' : '官网自动登录仅在 Android 安装版中可用'}</p>}
                <details ref={manualLoginDetails} className="group border-t border-gray-100 pt-3 dark:border-zinc-800">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-sm text-gray-600 dark:text-gray-300 [&::-webkit-details-marker]:hidden">
                    手动导入 UID/CID <ChevronDown size={16} className="shrink-0 transition-transform group-open:rotate-180" />
                  </summary>
                  <form onSubmit={event => { event.preventDefault(); void handleLogin(); }} className="mt-4 space-y-4">
                    <div>
                      <label htmlFor="nga-login-uid" className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">ngaPassportUid (UID)</label>
                      <input ref={manualUidInput} id="nga-login-uid" type="text" inputMode="numeric" autoComplete="off" maxLength={20} required disabled={Boolean(authBusy)}
                        value={uid} onChange={event => setUid(event.target.value)} placeholder="输入您的 UID"
                        className="w-full px-3 py-2 bg-[#FFF9E6] dark:bg-zinc-800 border border-gray-200 dark:border-zinc-700 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-amber-500" />
                    </div>
                    <div>
                      <label htmlFor="nga-login-cid" className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">ngaPassportCid (CID)</label>
                      <input id="nga-login-cid" type="password" autoComplete="off" maxLength={4096} required disabled={Boolean(authBusy)}
                        value={cid} onChange={event => setCid(event.target.value)} placeholder="输入您的 CID"
                        className="w-full px-3 py-2 bg-[#FFF9E6] dark:bg-zinc-800 border border-gray-200 dark:border-zinc-700 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-amber-500" />
                    </div>
                    <button type="submit" disabled={Boolean(authBusy)}
                      className="flex h-11 w-full items-center justify-center gap-2 bg-amber-600 hover:bg-amber-700 text-white rounded-md text-sm font-medium transition-colors disabled:opacity-50">
                      {authBusy === 'manual' ? <Loader2 size={16} className="animate-spin" /> : <KeyRound size={16} />} {authBusy === 'manual' ? '正在验证' : '验证并登录'}
                    </button>
                  </form>
                </details>
              </div>
            )}
            {authError && <p role="alert" className="mt-3 break-words text-xs text-red-600 dark:text-red-400">{authError}</p>}
          </div>
        </section>

        {isLoggedIn && (
          <section>
            <div className="mb-3 flex items-center justify-between px-1">
              <h3 className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider flex items-center gap-1.5">
                <CalendarDays className="w-4 h-4" /> 每日签到
              </h3>
              <button type="button" title="刷新签到状态" aria-label="刷新签到状态" onClick={() => void refreshCheckInStatus()} disabled={checkingIn || loadingCheckInStatus}
                className="flex h-9 w-9 shrink-0 items-center justify-center text-gray-500 disabled:opacity-40">
                <RefreshCw size={17} className={loadingCheckInStatus ? 'animate-spin' : ''} />
              </button>
            </div>
            <div className="bg-[#FFFDF5] dark:bg-zinc-900 rounded-xl border border-gray-100 dark:border-zinc-800 p-4">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0 flex-1" aria-live="polite">
                  <p className="text-sm font-medium text-gray-900 dark:text-gray-100">
                    {checkingIn ? '正在签到' : loadingCheckInStatus ? "正在同步" : checkInStatus?.checked === true ? "今日已签到" : checkInStatus?.checked === false ? "今日未签到" : '签到状态待确认'}
                  </p>
                  <p className={`mt-1 text-xs break-words ${checkInError ? 'text-red-600 dark:text-red-400' : 'text-gray-500 dark:text-gray-400'}`}>
                    {checkInError || checkInStatus?.message || "尚未同步签到状态"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleCheckIn}
                  disabled={checkingIn || loadingCheckInStatus || checkInStatus?.checked === true}
                  className="shrink-0 min-w-24 px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-sm font-medium transition-colors disabled:opacity-50 flex items-center justify-center gap-1.5"
                >
                  {checkingIn ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                  {checkingIn ? '签到中' : checkInStatus?.checked ? '已签到' : '签到'}
                </button>
              </div>
            </div>
          </section>
        )}

        {/* Reading Settings */}
        <section>
          <h3 className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-3 px-1 flex items-center gap-1.5">
            <Settings className="w-4 h-4" /> 阅读设置
          </h3>
          <div className="bg-[#FFFDF5] dark:bg-zinc-900 rounded-xl border border-gray-100 dark:border-zinc-800 overflow-hidden divide-y divide-gray-100 dark:divide-zinc-800">
            
            {/* Font Size */}
            <div className="p-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-[#FFF9E6] dark:bg-zinc-800 flex items-center justify-center text-gray-600 dark:text-gray-300">
                  <Type className="w-4 h-4" />
                </div>
                <span className="text-sm font-medium text-gray-900 dark:text-gray-100">正文字体大小</span>
              </div>
              <div className="flex bg-[#FDF4D4] dark:bg-zinc-800 p-1 rounded-lg">
                {(['small', 'medium', 'large'] as const).map((size) => (
                  <button
                    key={size}
                    onClick={() => setFontSize(size)}
                    className={`px-3 py-1 text-xs font-medium rounded-md transition-all ${
                      fontSize === size 
                        ? 'bg-[#FFFDF5] dark:bg-zinc-700 text-amber-600 dark:text-amber-400 shadow-sm' 
                        : 'text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
                    }`}
                  >
                    {size === 'small' ? '小' : size === 'medium' ? '中' : '大'}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-[#FFF9E6] dark:bg-zinc-800 flex items-center justify-center text-gray-600 dark:text-gray-300">
                  <Type className="w-4 h-4" />
                </div>
                <span className="text-sm font-medium text-gray-900 dark:text-gray-100">帖子标题字号</span>
              </div>
              <div role="group" aria-label="帖子标题字号" className="flex shrink-0 bg-[#FDF4D4] dark:bg-zinc-800 p-1 rounded-lg">
                {(['small', 'medium', 'large'] as const).map((size) => (
                  <button key={size} onClick={() => setTitleFontSize(size)} aria-pressed={titleFontSize === size}
                    className={`px-3 py-1 text-xs font-medium rounded-md ${titleFontSize === size ? 'bg-[#FFFDF5] dark:bg-zinc-700 text-amber-600 dark:text-amber-400 shadow-sm' : 'text-gray-500 dark:text-gray-400'}`}>
                    {size === 'small' ? '小' : size === 'medium' ? '中' : '大'}
                  </button>
                ))}
              </div>
            </div>

            {/* Line Height */}
            <div className="p-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-[#FFF9E6] dark:bg-zinc-800 flex items-center justify-center text-gray-600 dark:text-gray-300">
                  <AlignLeft className="w-4 h-4" />
                </div>
                <span className="text-sm font-medium text-gray-900 dark:text-gray-100">正文行距</span>
              </div>
              <div className="flex bg-[#FDF4D4] dark:bg-zinc-800 p-1 rounded-lg">
                {(['tight', 'normal', 'loose'] as const).map((height) => (
                  <button
                    key={height}
                    onClick={() => setLineHeight(height)}
                    className={`px-3 py-1 text-xs font-medium rounded-md transition-all ${
                      lineHeight === height 
                        ? 'bg-[#FFFDF5] dark:bg-zinc-700 text-amber-600 dark:text-amber-400 shadow-sm' 
                        : 'text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
                    }`}
                  >
                    {height === 'tight' ? '紧凑' : height === 'normal' ? '适中' : '宽松'}
                  </button>
                ))}
              </div>
            </div>

            {/* Dark Mode Hint */}
            <div className="p-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-[#FFF9E6] dark:bg-zinc-800 flex items-center justify-center text-gray-600 dark:text-gray-300">
                  <Moon className="w-4 h-4" />
                </div>
                <span className="text-sm font-medium text-gray-900 dark:text-gray-100">深色模式</span>
              </div>
              <span className="text-xs text-gray-400">跟随系统</span>
            </div>

          </div>
        </section>

        {/* System & Privacy */}
        <section>
          <h3 className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-3 px-1 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4" /> 系统与隐私
          </h3>
          <div className="bg-[#FFFDF5] dark:bg-zinc-900 rounded-xl border border-gray-100 dark:border-zinc-800 overflow-hidden divide-y divide-gray-100 dark:divide-zinc-800">
            <button 
              onClick={handleClearCache}
              className="w-full p-4 flex items-center justify-between hover:bg-[#FFF9E6] dark:hover:bg-zinc-800/50 transition-colors active:bg-[#FDF4D4] dark:active:bg-zinc-800"
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-red-50 dark:bg-red-900/20 flex items-center justify-center text-red-600 dark:text-red-400">
                  <Trash2 className="w-4 h-4" />
                </div>
                <span className="text-sm font-medium text-gray-900 dark:text-gray-100">清除本地缓存</span>
              </div>
              <ChevronRight className="w-5 h-5 text-gray-400" />
            </button>
          </div>
        </section>

        <footer className="border-t border-[#F0E6D2] dark:border-zinc-800 pt-6 pb-8 text-center">
          <div className="flex items-center justify-center gap-3">
            <div className="w-11 h-11 rounded-lg bg-[#FFF2BF] dark:bg-amber-950/40 border border-amber-100 dark:border-amber-900/50 p-2">
              <img src={nReaderLogo} alt="N-Reader" className="w-full h-full object-contain" />
            </div>
            <div className="text-left">
              <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">{appInfo.name}</p>
              <p className="text-xs text-gray-500 dark:text-gray-400">v{appInfo.version} · Build {appInfo.build}</p>
            </div>
          </div>
          <p className="mt-5 text-xs font-medium text-gray-600 dark:text-gray-300">{appInfo.releaseSummary}</p>
          <p className="mt-2 flex items-center justify-center gap-1 text-[11px] text-gray-400">
            <CalendarDays className="w-3.5 h-3.5" /> {appInfo.releasedAt}
          </p>
          <a href="https://github.com/liven666/N-Reader" aria-label="查看 N-Reader GitHub 项目" className="mt-3 inline-flex items-center justify-center gap-1.5 py-2 text-xs text-amber-700 dark:text-amber-400 hover:underline">
            <Github className="w-4 h-4 shrink-0" /> GitHub · liven666/N-Reader
          </a>
          <p className="mt-3 text-[10px] text-gray-400">仅供学习交流使用，请遵守 NGA 社区规范</p>
        </footer>
      </div>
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
