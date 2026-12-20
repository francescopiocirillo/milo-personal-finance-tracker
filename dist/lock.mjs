import { read } from './store.mjs';
import { registerPasskey, verifyPasskey } from './passkey.mjs';

const key = 'appLock';
const panel = document.querySelector('#app-lock');
const changes = typeof BroadcastChannel === 'function' ? new BroadcastChannel('milo-app-lock') : null;
let db;
let config;
let onChange;
let locked = false;
let autoUnlockPending = false;
let platformAvailable = false;
let driveAttempt;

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

function styleUnlock(form, keypad) {
  panel.classList.add('mobile-unlock');
  const title = form.querySelector('h2');
  title.innerHTML = '<img src="./icons/ledger.svg" width="72" height="72" alt="Milo">Welcome back';
  const icon = path => '<svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="' + path + '"/></svg>';
  const erase = keypad.querySelector('[data-key="Delete"]');
  erase.setAttribute('aria-label', 'Delete');
  erase.innerHTML = icon('M9 5h11a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-7-7z M12 9l6 6m0-6-6 6');
  const passkey = form.querySelector('[data-passkey]');
  const clear = keypad.querySelector('[data-key="Clear"]');
  if (passkey) {
    passkey.className = '';
    passkey.setAttribute('aria-label', 'Unlock with passkey');
    passkey.innerHTML = icon('M3 8V5a2 2 0 0 1 2-2h3m8 0h3a2 2 0 0 1 2 2v3m0 8v3a2 2 0 0 1-2 2h-3M8 21H5a2 2 0 0 1-2-2v-3M8 9v1m8-1v1m-4-1v4h-1m-3 2q4 4 8 0');
    clear.before(passkey);
  }
  form.insertAdjacentHTML('beforeend', '<details class="pin-help"><summary>Forgot your PIN?</summary>' +
    '<p>Milo cannot recover your PIN. ' + (passkey ? 'Try your passkey. ' : '') +
    'Check for a recent backup or a synced copy on another device before clearing any app data.</p></details>');
  return length => {
    clear.hidden = Boolean(passkey) && !length;
    if (passkey) passkey.hidden = length > 0;
    return passkey ? 'Use your passkey or enter your PIN' : 'Enter your six-digit PIN to unlock Milo';
  };
}

// Keep PINs in the same form as desktop, but never focus a native input on mobile.
function installKeypad(form, unlock) {
  const inputs = [...form.querySelectorAll('input')];
  if (!inputs.length || !matchMedia('(pointer: coarse), (max-width: 680px)').matches) return;
  const labels = inputs.map(input => input.parentElement.textContent);
  for (const input of inputs) {
    input.type = 'hidden';
    input.parentElement.hidden = true;
  }
  form.classList.add('with-keypad');
  const submit = form.querySelector('[type="submit"]');
  const error = form.querySelector('[role="alert"]');
  submit.hidden = unlock;
  const keypad = document.createElement('div');
  keypad.className = 'pin-keys';
  keypad.innerHTML = ['1','2','3','4','5','6','7','8','9','Clear','0','Delete'].map(key =>
    '<button type="button" data-key="' + key + '">' + key + '</button>').join('');
  const display = document.createElement('div');
  display.setAttribute('role', 'status');
  display.innerHTML = '<strong></strong><div class="pin-dots" aria-hidden="true">' + '<i></i>'.repeat(6) + '</div>';
  // Keep the live region mounted so feedback never moves the keys under a finger.
  error.hidden = false;
  error.before(display);
  error.after(keypad);
  const updateUnlock = unlock && styleUnlock(form, keypad);
  let index = 0;
  function paint() {
    const length = inputs[index].value.length;
    display.firstElementChild.textContent = labels[index] + ' · ' + (index + 1) + '/' + inputs.length;
    if (inputs.length === 1) display.firstElementChild.textContent = updateUnlock ? updateUnlock(length) : labels[index];
    display.setAttribute('aria-label', labels[index] + ', ' + length + ' of 6 digits');
    display.querySelectorAll('i').forEach((dot, i) => dot.classList.toggle('filled', i < length));
    submit.disabled = inputs.some(input => input.value.length !== 6);
  }
  function press(key) {
    if (form.hasAttribute('aria-busy')) return;
    error.textContent = '';
    if (key === 'Clear') {
      index = 0;
      inputs.forEach(input => input.value = '');
    } else if (key === 'Delete') {
      if (!inputs[index].value && index) index--;
      inputs[index].value = inputs[index].value.slice(0, -1);
    } else if (inputs[index].value.length < 6) {
      inputs[index].value += key;
      if (inputs[index].value.length === 6 && index < inputs.length - 1) index++;
    }
    paint();
    if (unlock && !submit.disabled) form.requestSubmit();
  }
  keypad.onclick = event => {
    if (event.target.dataset.key) press(event.target.dataset.key);
  };
  form.onkeydown = event => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (/^[0-9]$/.test(event.key) || event.key === 'Backspace') {
      event.preventDefault();
      if (!event.repeat) press(event.key === 'Backspace' ? 'Delete' : event.key);
    }
  };
  paint();
  return () => {
    index = 0;
    form.reset();
    inputs.forEach(input => input.value = '');
    paint();
  };
}

function show(mode) {
  panel.classList.remove('mobile-unlock');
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
    (locked ? (config.passkey ? '<button class="button secondary" type="button" data-passkey autofocus>Unlock with passkey</button>' : '') :
      '<button class="button quiet" type="button">Cancel</button>') + '</form>';
  const form = panel.querySelector('form');
  const alternate = form.querySelector('button[type="button"]');
  const resetPad = installKeypad(form, mode === 'unlock');
  if (alternate) alternate.onclick = () => locked ? submit(true) : closePanel();
  form.onsubmit = event => {
    event.preventDefault();
    event.stopPropagation();
    submit(false);
  };
  async function submit(usePasskey) {
    if (form.hasAttribute('aria-busy')) return;
    if (!usePasskey && [...form.querySelectorAll('input')].some(input => !/^[0-9]{6}$/.test(input.value))) return;
    const error = form.querySelector('[role="alert"]');
    error.textContent = '';
    error.hidden = !resetPad;
    form.setAttribute('aria-busy', 'true');
    try {
      await processForm(form, mode, usePasskey);
    } catch (reason) {
      error.textContent = usePasskey || mode === 'enroll' ? 'Passkey unavailable or cancelled. Try again or use your PIN.' : reason.message;
      error.hidden = false;
      if (resetPad) resetPad();
      else form.querySelector('input')?.select();
    } finally {
      delete form.dataset.verifying;
      form.removeAttribute('aria-busy');
    }
  }
  if (!panel.open) panel.showModal();
  if (!resetPad && !document.hidden && (!locked || !config.passkey)) form.querySelector('input')?.focus();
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
  panel.classList.remove('mobile-unlock');
  panel.close();
  panel.replaceChildren();
}

// Consume the request before invoking the OS. Its own prompt can hide and resume the page.
function tryAutoUnlock() {
  if (!locked || !autoUnlockPending || document.hidden) return;
  autoUnlockPending = false;
  panel.querySelector('button[data-passkey]')?.click();
}

function lock(automatic = false) {
  if (!config || locked) return;
  locked = true;
  autoUnlockPending = automatic && Boolean(config.passkey);
  document.body.classList.add('locked');
  show('unlock');
}

// Cover the already unlocked session while the Google popup owns the screen.
// Never persist the exception or let a late callback unlock a different session.
export async function withDriveSignIn(requestToken) {
  if (!config) return requestToken();
  if (locked || panel.open || document.hidden) throw new Error('Unlock Milo before connecting Google Drive.');

  const deadline = Date.now() + 60000;
  const attempt = { authorized: false, left: false };
  driveAttempt = attempt;
  locked = true;
  autoUnlockPending = false;
  document.body.classList.add('locked');
  panel.innerHTML = '<div class="dialog-inner drive-sign-in"><h2 id="lock-title">Google Drive</h2>' +
    '<p class="help">Finish signing in with Google. Your data stays hidden until you return.</p>' +
    '<button type="button" class="button secondary">Lock now</button></div>';
  panel.showModal();

  function finish(resume) {
    if (driveAttempt !== attempt) return;
    clearTimeout(timer);
    driveAttempt = undefined;
    if (resume) closePanel();
    else show('unlock');
  }
  attempt.cancel = () => finish(false);
  attempt.check = () => {
    // Mobile browsers may suspend the timeout while the popup is open.
    if (Date.now() >= deadline) finish(false);
    else if (attempt.authorized && !document.hidden) finish(true);
  };
  const timer = setTimeout(attempt.cancel, 60000);
  panel.querySelector('button').onclick = attempt.cancel;
  try {
    const access = await requestToken();
    attempt.authorized = true;
    attempt.check();
    return access;
  } catch (error) {
    attempt.cancel();
    throw error;
  }
}

export async function initLock(database, refreshSettings) {
  db = database;
  onChange = refreshSettings;
  config = await read(db, 'meta', key);
  lock(true);
  panel.oncancel = event => {
    event.preventDefault();
    if (driveAttempt) driveAttempt.cancel();
    else if (!locked) closePanel();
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
    lock(true);
  };
  window.addEventListener('pagehide', () => {
    if (driveAttempt) driveAttempt.cancel();
    else protect();
  });
  document.addEventListener('visibilitychange', () => {
    if (driveAttempt) {
      if (!document.hidden) driveAttempt.check();
      else if (driveAttempt.left) driveAttempt.cancel();
      else driveAttempt.left = true;
      return;
    }
    if (document.hidden) protect();
    else tryAutoUnlock();
  });
  window.addEventListener('pageshow', tryAutoUnlock);
  tryAutoUnlock();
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
