import test from 'node:test';
import assert from 'node:assert/strict';
import { pbkdf2Sync } from 'node:crypto';
import { googleToken } from '../dist/drive.mjs';

// Exercise the real lock and OAuth callbacks without a network or a personal ledger.
test('Drive sign-in can resume only the session that opened it', async t => {
  const events = {};
  const listen = (name, fn) => { events[name] = fn; };
  const button = {};
  let biometricAttempts = 0;
  const passkey = { click() { biometricAttempts++; } };
  const form = {
    isConnected: true, dataset: {}, hasAttribute: () => false, setAttribute() {}, removeAttribute() {},
    querySelectorAll: () => [], querySelector: selector => selector.includes('alert') ? {} : null, reset() {}
  };
  const panel = {
    classList: { remove() {} }, open: false, showModal() { this.open = true; },
    close() { this.open = false; }, replaceChildren() { this.innerHTML = ''; },
    querySelector: selector => selector === 'form' ? form : selector === 'button' ? button :
      selector === 'button[data-passkey]' ? passkey : null
  };
  const classes = new Set();
  globalThis.document = { hidden: false, addEventListener: listen, querySelector: () => panel,
    body: { classList: { add: key => classes.add(key), remove: key => classes.delete(key) } } };
  globalThis.window = { addEventListener: listen };
  globalThis.BroadcastChannel = undefined;
  globalThis.FormData = class extends Map { constructor() { super([['pin', '012345']]); } };
  let popup;
  globalThis.google = { accounts: { oauth2: {
    initTokenClient: options => ({ requestAccessToken() { popup = options; } }),
    hasGrantedAllScopes: response => response.granted
  } } };
  const salt = new Uint8Array(16);
  let record = { salt, hash: pbkdf2Sync('012345', salt, 600000, 32, 'sha256'), passkey: {} };
  const db = { transaction() {
    const read = { result: record };
    const tx = { objectStore: () => ({ get: () => read, put: value => { record = value; } }) };
    queueMicrotask(() => { read.onsuccess(); tx.oncomplete?.(); });
    return tx;
  } };
  const { initLock, withDriveSignIn } = await import('../dist/lock.mjs');
  await initLock(db, () => {});
  function visibility(hidden) { document.hidden = hidden; events.visibilitychange(); }
  function checkLock() {
    assert(classes.has('locked') && panel.open);
    assert.match(panel.innerHTML, /Unlock Milo/);
  }
  async function unlock() {
    checkLock();
    const closed = Promise.withResolvers();
    panel.close = () => { panel.open = false; closed.resolve(); };
    form.onsubmit({ preventDefault() {}, stopPropagation() {} });
    await closed.promise;
  }
  const start = () => withDriveSignIn(() => googleToken('test'));
  const grant = () => popup.callback({ access_token: 'test', expires_in: 3600, granted: true });
  const now = t.mock.method(Date, 'now', () => 1000);
  assert.equal(biometricAttempts, 1);
  await assert.rejects(start(), /Unlock Milo/);
  await unlock();
  const first = start();
  visibility(true);
  grant();
  await first;
  assert(classes.has('locked') && panel.open);
  now.mock.mockImplementation(() => 60999);
  visibility(false);
  assert(!panel.open && !classes.has('locked'));
  const second = start();
  visibility(true);
  visibility(false);
  assert(panel.open);
  grant();
  await second;
  assert(!panel.open);
  assert.equal(biometricAttempts, 1);
  visibility(true);
  visibility(false);
  checkLock();
  assert.equal(biometricAttempts, 2);

  for (const fail of [
    () => popup.error_callback({ type: 'popup_closed' }),
    () => popup.callback({ access_token: 'test', granted: false }),
    () => popup.callback({ error: 'access_denied' })
  ]) {
    await unlock();
    const pending = start();
    fail();
    await assert.rejects(pending);
    checkLock();
  }
  await unlock();
  const expired = start();
  visibility(true);
  grant();
  await expired;
  now.mock.mockImplementation(() => 120999);
  visibility(false);
  checkLock();

  await unlock();
  let expire;
  const timer = t.mock.method(globalThis, 'setTimeout', (callback, delay) => {
    assert.equal(delay, 60000);
    expire = callback;
  });
  const delayed = start();
  timer.mock.restore();
  expire();
  checkLock();
  grant();
  await delayed;
  checkLock();

  for (const interrupt of [() => button.onclick(), () => events.pagehide(),
    () => { visibility(true); visibility(false); visibility(true); visibility(false); }]) {
    await unlock();
    const pending = start();
    interrupt();
    grant();
    await pending;
    checkLock();
  }
});
