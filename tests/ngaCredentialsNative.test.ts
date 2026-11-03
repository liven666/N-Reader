import assert from 'node:assert/strict';
import { after, beforeEach, test } from 'node:test';

const names = ['Capacitor', 'androidBridge', 'window', 'localStorage'] as const;
const descriptors = names.map(name => Object.getOwnPropertyDescriptor(globalThis, name));
const storage = new Map<string, string>();
let session = { uid: '', cid: '', verified: false };
let cancelLogin = false;
let failMethod = '';
const calls: Array<{ method: string; options: any }> = [];
Object.defineProperty(globalThis, 'androidBridge', { configurable: true, value: {} });
Object.defineProperty(globalThis, 'window', { configurable: true, value: { atob: globalThis.atob } });
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: (key: string) => storage.get(key) ?? null,
  setItem: (key: string, value: string) => storage.set(key, value),
  removeItem: (key: string) => storage.delete(key),
} });
Object.defineProperty(globalThis, 'Capacitor', { configurable: true, writable: true, value: {
  PluginHeaders: [{ name: 'NgaAuth', methods: ['getSession', 'login', 'importCredentials', 'migrateCredentials', 'logout'].map(name => ({ name, rtype: 'promise' })) }],
  nativePromise: async (plugin: string, method: string, options: any) => {
    assert.equal(plugin, 'NgaAuth');
    calls.push({ method, options });
    if (method === failMethod) throw new Error('Native auth failed');
    if (method === 'getSession') return { ...session };
    if (method === 'login') {
      if (cancelLogin) return { cancelled: true };
      session = { uid: '200', cid: 'website-token', verified: true };
    } else if (method === 'importCredentials') session = { ...options, verified: true };
    else if (method === 'migrateCredentials') session = { ...options };
    else if (method === 'logout') session = { uid: '', cid: '', verified: false };
    return { ...session };
  },
} });
const auth = await import('../src/services/ngaCredentials');
beforeEach(async () => {
  storage.clear(); session = { uid: '', cid: '', verified: false }; failMethod = ''; cancelLogin = false; calls.length = 0;
  await auth.initializeNgaCredentials(); calls.length = 0;
});
after(() => names.forEach((name, index) => {
  if (descriptors[index]) Object.defineProperty(globalThis, name, descriptors[index]!); else Reflect.deleteProperty(globalThis, name);
}));

test('Android restores the vault before API consumers read credentials without plaintext local storage', async () => {
  session = { uid: '100', cid: 'vault-token', verified: true };
  await auth.initializeNgaCredentials();
  assert.deepEqual(auth.readNgaCredentials(), { uid: '100', cid: 'vault-token' });
  assert.equal(auth.isNgaAuthVerified(), true);
  assert.equal(storage.has('nreader_cid'), false);
});

test('legacy Android credentials are deleted only after encrypted migration succeeds', async () => {
  storage.set('nreader_uid', '100'); storage.set('nreader_cid', 'legacy-token'); storage.set('nreader_auth_verified', 'true');
  storage.set('nreader_hot_boards', '[]');
  failMethod = 'migrateCredentials';
  await assert.rejects(auth.initializeNgaCredentials(), /原有凭证未删除/);
  assert.equal(storage.get('nreader_cid'), 'legacy-token');
  failMethod = '';
  await auth.initializeNgaCredentials();
  assert.deepEqual(auth.readNgaCredentials(), { uid: '100', cid: 'legacy-token' });
  assert.equal(storage.has('nreader_cid'), false);
  assert.equal(storage.get('nreader_hot_boards'), '[]');
});

test('website login uses the native result, while cancellation and failure preserve the previous account', async () => {
  session = { uid: '100', cid: 'vault-token', verified: true };
  await auth.initializeNgaCredentials();
  assert.equal(auth.canLoginWithNgaWebsite(), true);
  cancelLogin = true;
  assert.equal(await auth.loginNgaInApp(), null);
  assert.equal(auth.readNgaCredentials().uid, '100');
  cancelLogin = false; failMethod = 'login';
  await assert.rejects(auth.loginNgaInApp(), /Native auth failed/);
  assert.equal(auth.readNgaCredentials().uid, '100');
  failMethod = '';
  assert.deepEqual(await auth.loginNgaInApp(), { uid: '200', cid: 'website-token' });
  assert.equal(storage.has('nreader_uid'), false);
  assert.equal(storage.has('nreader_cid'), false);
});

test('manual native login verifies and saves through the vault, never through the web proxy', async () => {
  assert.deepEqual(await auth.verifyAndSaveNgaCredentials({ uid: '300', cid: 'manual-token' }), { uid: '300', cid: 'manual-token' });
  assert.equal(calls.at(-1)?.method, 'importCredentials');
  assert.equal(auth.isNgaAuthVerified(), true);
  assert.equal(storage.size, 0);
});

test('logout waits for native cookie and vault cleanup before clearing the active session', async () => {
  session = { uid: '100', cid: 'vault-token', verified: true };
  await auth.initializeNgaCredentials();
  failMethod = 'logout';
  await assert.rejects(auth.clearNgaCredentials());
  assert.equal(auth.readNgaCredentials().uid, '100');
  failMethod = '';
  await auth.clearNgaCredentials();
  assert.deepEqual(auth.readNgaCredentials(), { uid: '', cid: '' });
  assert.equal(auth.isNgaAuthVerified(), false);
});
