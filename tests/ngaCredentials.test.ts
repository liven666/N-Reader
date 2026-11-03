import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { canLoginWithNgaWebsite, clearNgaCredentials, isNgaAuthVerified, loginNgaInApp, normalizeNgaCredentials, readNgaCredentials, verifyAndSaveNgaCredentials } from '../src/services/ngaCredentials';

const originalFetch = globalThis.fetch;
const storage = new Map<string, string>();
let rejectStorage = false;
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: (key: string) => storage.get(key) ?? null,
  setItem: (key: string, value: string) => {
    if (rejectStorage && value === 'candidate-token') throw new Error('Storage full');
    storage.set(key, value);
  },
  removeItem: (key: string) => storage.delete(key),
} });
afterEach(() => { globalThis.fetch = originalFetch; storage.clear(); rejectStorage = false; });

const oldSession = () => {
  storage.set('nreader_uid', '100');
  storage.set('nreader_cid', 'previous-token');
  storage.set('nreader_auth_verified', 'true');
};

test('manual login verifies the candidate identity before replacing the current session', async () => {
  oldSession();
  globalThis.fetch = async (_input, init) => {
    assert.deepEqual(readNgaCredentials(), { uid: '100', cid: 'previous-token' });
    const request = JSON.parse(String(init?.body));
    assert.equal(request.uid, '200');
    assert.equal(request.cid, 'candidate-token');
    assert.equal(request.method, 'GET');
    assert.equal(new URL(request.url).searchParams.get('__act'), 'get_stat');
    return Response.json({ data: { 0: { uid: 200, continued: 0 } } });
  };
  assert.deepEqual(await verifyAndSaveNgaCredentials({ uid: '200', cid: 'candidate-token' }), { uid: '200', cid: 'candidate-token' });
  assert.equal(isNgaAuthVerified(), true);
});

test('rejected, mismatched, public or malformed responses cannot report a successful login', async () => {
  oldSession();
  for (const payload of [{ error: { 0: '你必须先登录论坛' } }, { data: { 0: { uid: 100 } } }, { data: [] }, { data: ['success'] }, null]) {
    globalThis.fetch = async () => Response.json(payload);
    await assert.rejects(verifyAndSaveNgaCredentials({ uid: '200', cid: 'candidate-token' }));
    assert.deepEqual(readNgaCredentials(), { uid: '100', cid: 'previous-token' });
  }
  globalThis.fetch = async () => new Response('<html>login</html>', { status: 403 });
  await assert.rejects(verifyAndSaveNgaCredentials({ uid: '200', cid: 'candidate-token' }));
  assert.deepEqual(readNgaCredentials(), { uid: '100', cid: 'previous-token' });
});

test('storage failure rolls back instead of leaving a new UID paired with the previous CID', async () => {
  oldSession();
  rejectStorage = true;
  globalThis.fetch = async () => Response.json({ data: [{ uid: 200 }] });
  await assert.rejects(verifyAndSaveNgaCredentials({ uid: '200', cid: 'candidate-token' }), /无法保存/);
  assert.deepEqual(readNgaCredentials(), { uid: '100', cid: 'previous-token' });
  assert.equal(isNgaAuthVerified(), true);
});

test('invalid cookie values never reach the network, and normal pasted cookie fields are normalized', async () => {
  globalThis.fetch = async () => { assert.fail('invalid credentials must not be sent'); };
  for (const credentials of [{ uid: '0', cid: 'token' }, { uid: '200', cid: 'a\r\nb' }, { uid: 'user', cid: 'token' }]) {
    await assert.rejects(verifyAndSaveNgaCredentials(credentials), /格式不正确/);
  }
  assert.deepEqual(normalizeNgaCredentials(' ngaPassportUid=200; Path=/ ', 'ngaPassportCid=abc==; Secure'), { uid: '200', cid: 'abc==' });
});

test('web preview cannot pretend to capture NGA cookies and logout preserves unrelated preferences', async () => {
  assert.equal(canLoginWithNgaWebsite(), false);
  await assert.rejects(loginNgaInApp(), /Android/);
  oldSession();
  storage.set('nreader_cookie', 'obsolete');
  storage.set('nreader_hot_boards', '[]');
  await clearNgaCredentials();
  assert.deepEqual(readNgaCredentials(), { uid: '', cid: '' });
  assert.equal(isNgaAuthVerified(), false);
  assert.equal(storage.get('nreader_hot_boards'), '[]');
});
