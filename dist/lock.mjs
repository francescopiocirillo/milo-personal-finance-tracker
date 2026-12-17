import { read } from './store.mjs';
import { registerPasskey, verifyPasskey } from './passkey.mjs';

const key = 'appLock';
const panel = document.querySelector('#app-lock');
const changes = typeof BroadcastChannel === 'function' ? new BroadcastChannel('milo-app-lock') : null;
let db;
let config;
let onChange;
let locked = false;
let platformAvailable = false;

async function derive(pin, salt) {
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 600000, hash: 'SHA-256' }, material, 256);
  return new Uint8Array(bits);
}

// A stale tab must never overwrite a newer PIN or reset another tab's failed attempts.
function persist(previous, next) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction('meta', 'readwrite');
    const store = tx.objectStore('meta');
    const request = store.get(key);
    request.onsuccess = () => {
      if (request.result?.revision !== previous?.revision) {
        tx.abort();
        return;
      }
      if (next) {
        next.revision = crypto.randomUUID();
        store.put(next, key);
      } else store.delete(key);
    };
    tx.oncomplete = () => {
      config = next;
      resolve();
    };
    tx.onabort = () => reject(new Error('Could not update the lock. Reopen Milo and try again.'));
  });
}

async function checkPin(pin, current) {
  if (current.retryAt > Date.now()) {
    throw new Error('Try again in ' + Math.ceil((current.retryAt - Date.now()) / 1000) + ' seconds.');
  }
  const hash = await derive(pin, current.salt);
  let difference = 0;
  for (let i = 0; i < hash.length; i++) difference |= hash[i] ^ current.hash[i];
  if (difference) {
    const failures = (current.failures || 0) + 1;
    const wait = failures < 5 ? 0 : Math.min(300, 30 * 2 ** (failures - 5));
    await persist(current, { ...current, failures, retryAt: Date.now() + wait * 1000 });
    throw new Error(wait ? 'Incorrect PIN. Try again in ' + wait + ' seconds.' : 'Incorrect PIN. Try again.');
  }
}

function action(id, label, style = 'secondary') {
  return '<button type="button" class="button ' + style + '" data-lock="' + id + '">' + label + '</button>';
}

// Platform hints only affect copy. WebAuthn decides availability and the OS chooses the method.
function verificationOptions() {
  const agent = navigator.userAgent;
  if (/Android/i.test(agent)) return 'a fingerprint, supported face unlock or your screen lock';
  if (/Windows/i.test(agent)) return 'Windows Hello (face, fingerprint or PIN)';
  if (/iPhone|iPad|iPod/i.test(agent) || (/Macintosh/i.test(agent) && navigator.maxTouchPoints > 1)) {
    return 'Face ID, Touch ID or your device passcode';
  }
  if (/Macintosh|Mac OS X/i.test(agent)) return 'Touch ID or your Mac password';
  return 'biometrics or your device screen lock';
}

export function lockSettings() {
  const controls = config ? action('lock', 'Lock now', 'primary') + action('change', 'Change PIN') +
    action('disable', 'Turn off PIN', 'danger-quiet') : action('setup', 'Set PIN', 'primary');
  const biometricRow = config && (platformAvailable || config.passkey) ?
    '<div class="setting-row"><div><strong>Biometric unlock</strong><p>Use a passkey. Depending on your settings, your device may offer ' +
    verificationOptions() + '.</p></div>' +
    (config.passkey ? action('remove', titles.remove) : action('enable', titles.enable)) + '</div>' : '';
  return '<section class="panel settings-panel"><div class="panel-heading"><div><h2>App lock</h2>' +
    '<p>Require a six-digit PIN when opening Milo or returning from the background on this device.</p></div>' +
    '<span class="status-chip' + (config ? ' live' : '') + '">' + (config ? 'On' : 'Off') + '</span></div>' +
    '<div class="settings-actions lock-actions">' + controls + '</div>' + biometricRow + '</section>';
}

function field(name, label) {
  return '<label>' + label + '<input type="password" inputmode="numeric" name="' + name +
    '" autocomplete="off" required minlength="6" maxlength="6" pattern="[0-9]{6}" title="Enter six digits"></label>';
}

const titles = { setup: 'Set PIN', change: 'Change PIN', disable: 'Turn off PIN', unlock: 'Unlock Milo',
  enable: 'Set up biometric unlock', remove: 'Turn off biometric unlock', enroll: 'Create passkey' };

function show(mode) {
  const setting = mode === 'setup' || mode === 'change';
  const hint = {
    setup: 'Keep a backup and remember your PIN. This screen lock does not encrypt data. Milo cannot recover a forgotten PIN.',
    disable: 'Enter your PIN to remove the app lock and any linked passkey from Milo.',
    enroll: 'Create a passkey for Milo on this device. You can always unlock with your Milo PIN.',
    remove: 'This unlinks the passkey from Milo. You can delete it separately in your passkey manager.'
  };
  panel.innerHTML = '<form class="dialog-inner" autocomplete="off"><h2 id="lock-title">' + titles[mode] + '</h2>' +
    (hint[mode] ? '<p class="help">' + hint[mode] + '</p>' : '') +
    (config && mode !== 'enroll' ? field('pin', locked ? 'Six-digit PIN' : 'Current PIN') : '') +
    (setting ? field('next', 'New six-digit PIN') + field('confirm', 'Confirm PIN') : '') +
    '<p class="form-error" role="alert" hidden></p><button class="button primary" type="submit">' +
    (mode === 'enable' ? 'Continue' : titles[mode]) + '</button>' +
    (locked ? (config.passkey ? '<button class="button secondary" type="button" autofocus>Unlock with passkey</button>' : '') :
      '<button class="button quiet" type="button">Cancel</button>') + '</form>';
  const form = panel.querySelector('form');
  const alternate = form.querySelector('button[type="button"]');
  if (alternate) alternate.onclick = () => locked ? submit(true) : closePanel();
  form.onsubmit = event => {
    event.preventDefault();
    event.stopPropagation();
    submit(false);
  };
  async function submit(usePasskey) {
    if (form.hasAttribute('aria-busy')) return;
    const error = form.querySelector('[role="alert"]');
    error.hidden = true;
    form.setAttribute('aria-busy', 'true');
    try {
      await processForm(form, mode, usePasskey);
    } catch (reason) {
      error.textContent = usePasskey || mode === 'enroll' ? 'Passkey verification failed or was cancelled. Try again or use your PIN.' : reason.message;
      error.hidden = false;
      form.querySelector('input')?.select();
    } finally {
      delete form.dataset.verifying;
      form.removeAttribute('aria-busy');
    }
  }
  if (!panel.open) panel.showModal();
  if (!document.hidden && (!locked || !config.passkey)) form.querySelector('input')?.focus();
}

async function processForm(form, mode, usePasskey) {
  if (!crypto.subtle) throw new Error('Open Milo over HTTPS or localhost to use App lock.');
  const values = new FormData(form);
  if (values.has('next') && values.get('next') !== values.get('confirm')) throw new Error('The PINs do not match.');
  // Other tabs can update the retry counter while this screen is open.
  // Start passkey requests directly in the tap handler for Safari.
  let passkey;
  if (usePasskey) {
    form.dataset.verifying = 'true';
    if (!await verifyPasskey(config.passkey)) throw new Error('Verification failed.');
  } else if (mode === 'enroll') {
    passkey = await registerPasskey();
  }
  const current = await read(db, 'meta', key);
  if (!form.isConnected) return;
  if (current?.generation !== config?.generation) {
    location.reload();
    return;
  }
  let next = { ...current, failures: 0, retryAt: 0 };
  if (passkey) next.passkey = passkey;
  else if (!usePasskey && current) await checkPin(values.get('pin'), current);
  if (!form.isConnected) return;
  if (mode === 'enable') {
    // A separate tap preserves the user gesture required by Safari for WebAuthn.
    if (current.failures) await persist(current, next);
    if (form.isConnected) show('enroll');
    return;
  }
  if (mode === 'setup' || mode === 'change') {
    next.salt = crypto.getRandomValues(new Uint8Array(16));
    next.hash = await derive(values.get('next'), next.salt);
  }
  if (mode === 'remove') delete next.passkey;
  if (mode !== 'unlock') next.generation = crypto.randomUUID();
  if (!form.isConnected) return;
  await persist(current, mode === 'disable' ? undefined : next);
  if (mode !== 'unlock') changes?.postMessage('changed');
  if (form.isConnected && !document.hidden) closePanel();
  if (document.hidden && !config) closePanel();
  else if (document.hidden) lock();
  if (mode !== 'unlock') onChange();
}

function closePanel() {
  locked = false;
  document.body.classList.remove('locked');
  panel.close();
  panel.replaceChildren();
}

function lock() {
  if (!config || locked) return;
  locked = true;
  document.body.classList.add('locked');
  show('unlock');
}

export async function initLock(database, refreshSettings) {
  db = database;
  onChange = refreshSettings;
  config = await read(db, 'meta', key);
  lock();
  panel.oncancel = event => {
    event.preventDefault();
    if (!locked) closePanel();
  };
  document.addEventListener('click', event => {
    const control = event.target.closest('[data-lock]');
    if (!control || locked) return;
    const mode = control.dataset.lock;
    if (mode === 'lock') lock();
    else show(mode);
  });
  const protect = () => {
    if (locked) {
      if (!panel.querySelector('[data-verifying]')) show('unlock');
      panel.querySelector('form')?.reset();
      return;
    }
    if (panel.open) closePanel();
    lock();
  };
  window.addEventListener('pagehide', protect);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) protect();
  });
  if (changes) changes.onmessage = () => location.reload();
  if (window.isSecureContext && navigator.credentials?.create && navigator.credentials?.get &&
      window.AuthenticatorAttestationResponse?.prototype.getPublicKey &&
      window.PublicKeyCredential?.isUserVerifyingPlatformAuthenticatorAvailable) {
    PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable().then(available => {
      platformAvailable = available;
      if (available && config && !config.passkey) onChange();
    }).catch(() => {});
  }
}
