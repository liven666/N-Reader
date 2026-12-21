import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';

export type Theme = 'system' | 'light' | 'dark';
export type Locale = 'zh-CN' | 'en';
export type Language = 'system' | Locale;
export interface SystemDisplay { dark: boolean; language: string }

interface NativePreferences {
  getSystem(): Promise<SystemDisplay>;
  setPreferences(options: { theme: Theme; language: Language }): Promise<void>;
  addListener(event: 'systemChanged', listener: (system: SystemDisplay) => void): Promise<PluginListenerHandle>;
}

const native = Capacitor.isPluginAvailable('ReaderPreferences')
  ? registerPlugin<NativePreferences>('ReaderPreferences') : null;

export function resolveDisplay(theme: Theme, language: Language, system: SystemDisplay) {
  const locale: Locale = language === 'system'
    ? /^zh(?:[-_]|$)/i.test(system.language) ? 'zh-CN' : 'en'
    : language;
  return { dark: theme === 'system' ? system.dark : theme === 'dark', locale };
}

export function readPreferences(): { theme: Theme; language: Language } {
  const theme = localStorage.getItem('nreader_theme');
  const language = localStorage.getItem('nreader_language');
  return {
    theme: theme === 'light' || theme === 'dark' ? theme : 'system',
    language: language === 'zh-CN' || language === 'en' ? language : 'system',
  };
}

export function savePreferences(theme: Theme, language: Language) {
  localStorage.setItem('nreader_theme', theme);
  localStorage.setItem('nreader_language', language);
  void native?.setPreferences({ theme, language }).catch(() => {});
}

const colorQuery = '(prefers-color-scheme: dark)';

function browserDisplay(): SystemDisplay {
  return { dark: window.matchMedia(colorQuery).matches, language: navigator.language };
}

export function applyDisplay({ dark, locale }: ReturnType<typeof resolveDisplay>) {
  document.documentElement.classList.toggle('dark', dark);
  document.documentElement.lang = locale;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#18181b' : '#fffdf6');
}

// WebView may cache its language or follow the host activity's theme instead of the device.
export async function initializeDisplay() {
  const { theme, language } = readPreferences();
  const browser = browserDisplay();
  applyDisplay(resolveDisplay(theme, language, browser));
  if (!native) return browser;
  const system = await native.getSystem().catch(() => browser);
  applyDisplay(resolveDisplay(theme, language, system));
  return system;
}

export function watchSystem(onChange: (system: SystemDisplay) => void) {
  const media = window.matchMedia(colorQuery);
  let active = true;
  const update = (system: SystemDisplay) => { if (active) onChange(system); };
  const refresh = () => {
    if (native) void native.getSystem().then(update).catch(() => update(browserDisplay()));
    else update(browserDisplay());
  };
  const subscription = native?.addListener('systemChanged', update);
  media.addEventListener('change', refresh);
  window.addEventListener('languagechange', refresh);
  document.addEventListener('visibilitychange', refresh);
  return () => {
    active = false;
    void subscription?.then(handle => handle.remove());
    media.removeEventListener('change', refresh);
    window.removeEventListener('languagechange', refresh);
    document.removeEventListener('visibilitychange', refresh);
  };
}
