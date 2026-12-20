import { Capacitor, registerPlugin } from '@capacitor/core';

export interface NgaCredentials {
  uid: string;
  cid: string;
}

interface NativeNgaSession extends NgaCredentials { verified: boolean; cancelled?: boolean }
interface NgaAuthPlugin {
  getSession(): Promise<NativeNgaSession>;
  login(): Promise<NativeNgaSession | { cancelled: true }>;
  importCredentials(credentials: NgaCredentials): Promise<NativeNgaSession>;
  migrateCredentials(credentials: NgaCredentials & { verified: boolean }): Promise<NativeNgaSession>;
  logout(): Promise<void>;
  syncCookies(credentials: NgaCredentials): Promise<void>;
}

const NgaAuth = registerPlugin<NgaAuthPlugin>('NgaAuth');
let nativeSession: NativeNgaSession = { uid: '', cid: '', verified: false };
let initializationError = '';

const useNativeStore = () => Capacitor.getPlatform() === 'android';
export const canLoginWithNgaWebsite = () => useNativeStore() && Capacitor.isPluginAvailable('NgaAuth');
export const getNgaCredentialsError = () => initializationError;
export const syncNgaBrowserCookies = (credentials: NgaCredentials) => NgaAuth.syncCookies(credentials);

function cleanLooseValue(input: string, name: string) {
  return input
    .trim()
    .replace(new RegExp(`^${name}=`, "i"), "")
    .split(";")[0]
    .trim();
}

export function normalizeNgaCredentials(uidInput: string | null, cidInput: string | null): NgaCredentials {
  const uidRaw = uidInput || "";
  const cidRaw = cidInput || "";

  return {
    uid: cleanLooseValue(uidRaw, "ngaPassportUid"),
    cid: cleanLooseValue(cidRaw, "ngaPassportCid"),
  };
}

export function readNgaCredentials(): NgaCredentials {
  if (useNativeStore()) return { uid: nativeSession.uid, cid: nativeSession.cid };
  const credentials = normalizeNgaCredentials(
    localStorage.getItem("nreader_uid"),
    localStorage.getItem("nreader_cid")
  );
  localStorage.removeItem("nreader_cookie");
  return credentials;
}

function clearLegacyCredentials() {
  for (const key of ['nreader_uid', 'nreader_cid', 'nreader_cookie', 'nreader_auth_verified']) localStorage.removeItem(key);
}

function activateNativeSession(session: NativeNgaSession) {
  nativeSession = { ...normalizeNgaCredentials(session.uid, session.cid), verified: session.verified === true };
  initializationError = '';
  clearLegacyCredentials();
  return readNgaCredentials();
}

export async function initializeNgaCredentials() {
  if (!useNativeStore()) return;
  try {
    let session = await NgaAuth.getSession();
    if (!session.uid || !session.cid) {
      const legacy = normalizeNgaCredentials(localStorage.getItem('nreader_uid'), localStorage.getItem('nreader_cid'));
      if (legacy.uid && legacy.cid) session = await NgaAuth.migrateCredentials({ ...legacy, verified: localStorage.getItem('nreader_auth_verified') === 'true' });
    }
    activateNativeSession(session);
  } catch {
    initializationError = '本地登录状态无法读取，请重新登录；原有凭证未删除。';
    throw new Error(initializationError);
  }
}

export function isNgaAuthVerified() {
  if (useNativeStore()) return nativeSession.verified;
  return localStorage.getItem("nreader_auth_verified") === "true";
}

export function activeNgaUser() {
  const { uid, cid } = readNgaCredentials();
  return uid && cid && isNgaAuthVerified() ? uid : '';
}

function validateInput(credentials: NgaCredentials) {
  if (!/^[1-9]\d{0,19}$/.test(credentials.uid) || !/^[\x21-\x7e]{1,4096}$/.test(credentials.cid) || /[;,"\\]/.test(credentials.cid)) {
    throw new Error('UID 或 CID 格式不正确');
  }
}

export async function loginNgaInApp(): Promise<NgaCredentials | null> {
  if (!canLoginWithNgaWebsite()) throw new Error('官网自动登录仅在 Android 安装版中可用');
  const session = await NgaAuth.login();
  if (session.cancelled) return null;
  const verified = session as NativeNgaSession;
  validateInput(verified);
  if (!verified.verified) throw new Error('NGA 尚未确认登录成功');
  return activateNativeSession(verified);
}

export async function verifyAndSaveNgaCredentials(input: NgaCredentials): Promise<NgaCredentials> {
  const credentials = normalizeNgaCredentials(input.uid, input.cid);
  validateInput(credentials);
  if (useNativeStore()) {
    const session = await NgaAuth.importCredentials(credentials);
    if (!session.verified) throw new Error('NGA 尚未确认登录成功');
    return activateNativeSession(session);
  }

  // Verify the candidate directly, without replacing the currently active session or its caches.
  const response = await fetch('/api/nga', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(20000),
    body: JSON.stringify({ url: 'https://bbs.nga.cn/nuke.php?__lib=check_in&__act=get_stat&__output=11', ...credentials, method: 'GET' }),
  });
  let result: any;
  try { result = await response.json(); } catch { throw new Error('NGA 登录验证返回异常，请稍后重试'); }
  if (!response.ok || result?.error) {
    const detail = typeof result?.error === 'string' ? result.error : Object.values(result?.error || {})[0];
    throw new Error(typeof detail === 'string' ? detail : 'NGA 登录验证失败，请重试');
  }
  const records = [result?.data?.[0], result?.data?.[1]];
  if (!records.some(record => record && String(record.uid) === credentials.uid)) throw new Error('NGA 未确认登录身份，请检查 UID/CID');
  const previous = ['nreader_uid', 'nreader_cid', 'nreader_auth_verified'].map(key => [key, localStorage.getItem(key)] as const);
  try {
    localStorage.setItem('nreader_uid', credentials.uid);
    localStorage.setItem('nreader_cid', credentials.cid);
    localStorage.setItem('nreader_auth_verified', 'true');
  } catch {
    for (const [key, value] of previous) {
      try { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value); } catch { /* Preserve whatever the browser still allows. */ }
    }
    throw new Error('登录凭证无法保存，请检查本地存储后重试');
  }
  localStorage.removeItem('nreader_cookie');
  initializationError = '';
  return credentials;
}

export async function clearNgaCredentials() {
  if (useNativeStore()) {
    await NgaAuth.logout();
    nativeSession = { uid: '', cid: '', verified: false };
  }
  clearLegacyCredentials();
  initializationError = '';
}

export function buildNgaCookieHeader(uid: string, cid: string) {
  if (!uid || !cid) return "";
  return `ngaPassportUid=${uid}; ngaPassportCid=${cid};`;
}
