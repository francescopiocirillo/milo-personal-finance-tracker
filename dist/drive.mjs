import { cryptoAccountType } from './investments.mjs';
import { applePayCategories, isApplePayCapture, isSubscriptionCharge, readDocument, reconcile, version } from './model.mjs';
import { append, applePayPreferenceKey, claimDrive, read, setMeta } from './store.mjs';

const scope = 'https://www.googleapis.com/auth/drive.appdata';
const base = 'https://www.googleapis.com/drive/v3';
const upload = 'https://www.googleapis.com/upload/drive/v3';
let script;

export function loadIdentity() {
  if (globalThis.google?.accounts?.oauth2) return Promise.resolve(globalThis.google.accounts.oauth2);
  if (!script) {
    script = new Promise((resolve, reject) => {
      const element = document.createElement('script');
      element.src = 'https://accounts.google.com/gsi/client';
      element.async = true;
      const timer = setTimeout(fail, 15000);
      function fail() {
        clearTimeout(timer);
        element.remove();
        script = null;
        reject(new Error('Google Sign-In could not load. Check your connection and try again.'));
      }
      element.onload = () => {
        clearTimeout(timer);
        const api = globalThis.google?.accounts?.oauth2;
        if (api) resolve(api);
        else fail();
      };
      element.onerror = fail;
      document.head.append(element);
    });
  }
  return script;
}

export function googleToken(clientId) {
  const api = globalThis.google?.accounts?.oauth2;
  if (!api) throw new Error('Google Sign-In is still loading. Try again in a moment.');
  return new Promise((resolve, reject) => {
    const client = api.initTokenClient({
      client_id: clientId,
      scope,
      include_granted_scopes: false,
      callback(response) {
        if (response.error || !response.access_token || !api.hasGrantedAllScopes(response, scope)) {
          reject(new Error('Google Drive access was declined. Check the OAuth setup and allow Milo to access its app data.'));
        } else resolve({ value: response.access_token, expires: Date.now() + Number(response.expires_in) * 1000 });
      },
      error_callback(error) {
        const message = error.type === 'popup_failed_to_open' ? 'Allow the Google sign-in pop-up and try again.' : 'Google sign-in was closed or interrupted.';
        reject(new Error(message));
      }
    });
    client.requestAccessToken({ prompt: 'select_account' });
  });
}

async function request(url, token, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const response = await fetch(url, {
      ...options, signal: controller.signal, cache: 'no-store',
      headers: { ...options.headers, Authorization: 'Bearer ' + token }
    });
    if (response.status === 401) {
      const error = new Error('Your Google session expired. Reconnect to sync again.');
      error.code = 401;
      throw error;
    }
    if (!response.ok) {
      const info = await response.json().catch(() => ({}));
      const detail = info.error?.message;
      throw new Error(detail ? 'Google Drive: ' + detail : 'Google Drive could not complete the request.');
    }
    return await response.json();
  } catch (error) {
    if (error.name === 'AbortError' || error instanceof TypeError) {
      throw new Error('Google Drive is unreachable. Your changes are saved on this device.');
    }
    throw error;
  } finally { clearTimeout(timer); }
}

async function remoteFiles(token) {
  const params = new URLSearchParams({
    spaces: 'appDataFolder', q: "trashed = false and (name contains 'ledger-changes-' or name contains 'milo-holdings-' or name contains 'milo-crypto-' or name contains 'milo-account-deletions-' or name contains 'milo-pocket-deletions-' or name contains 'milo-pockets-' or name contains 'milo-subscriptions-')",
    fields: 'nextPageToken,incompleteSearch,files(id)', pageSize: '1000'
  });
  const result = [];
  do {
    const page = await request(base + '/files?' + params, token);
    if (page.incompleteSearch) throw new Error('Google Drive returned an incomplete list. Try syncing again.');
    result.push(...(page.files ?? []));
    if (!page.nextPageToken) return result;
    params.set('pageToken', page.nextPageToken);
  } while (true);
}

function batchPrefix(op) {
  // Earlier versions can keep reading the parts of the journal they support.
  if (op.type === 'pocket' && op.value === null) return 'milo-pocket-deletions-';
  if (op.type === 'pocket' || op.type === 'pocketMove') return 'milo-pockets-';
  if (op.type === 'subscription' || (op.type === 'transaction' && isSubscriptionCharge(op.record))) return 'milo-subscriptions-';
  if (op.type === 'account' && op.value === null) return 'milo-account-deletions-';
  if ((op.type === 'account' && op.value.kind === cryptoAccountType) ||
    (op.type === 'holding' && op.value?.cryptoAccount)) return 'milo-crypto-';
  if (op.type === 'holding') return 'milo-holdings-';
  return 'ledger-changes-';
}

async function createBatch(operations, token) {
  // Each upload creates a new file, so an upload from one device cannot replace another device's changes.
  const boundary = 'ledger_' + crypto.randomUUID();
  const name = batchPrefix(operations[0]) + crypto.randomUUID() + '.json';
  const metadata = { name, parents: ['appDataFolder'], mimeType: 'application/json' };
  const doc = { format: 'ledger-changes', version, operations };
  const body = [
    '--' + boundary, 'Content-Type: application/json; charset=UTF-8', '', JSON.stringify(metadata),
    '--' + boundary, 'Content-Type: application/json; charset=UTF-8', '', JSON.stringify(doc), '--' + boundary + '--', ''
  ].join('\r\n');
  const file = await request(upload + '/files?uploadType=multipart&fields=id', token, {
    method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + boundary }, body
  });
  return { id: file.id, ops: operations.map(op => op.id) };
}

async function planApplePayCategories(db, additions) {
  const captures = additions.filter(isApplePayCapture);
  if (!captures.length) return;
  const since = await read(db, 'meta', applePayPreferenceKey);
  if (typeof since !== 'string') return;
  const eligible = new Set(captures.filter(op => op.at >= since).map(op => op.id));
  if (!eligible.size) return;
  const current = await read(db, 'personal');
  for (const op of current) eligible.delete(op.id);
  if (!eligible.size) return;
  const fresh = reconcile(current, additions);
  const revisions = await applePayCategories([...current, ...fresh], eligible);
  if (revisions.length) return { since, revisions };
}

export async function syncDrive(db, token, clientId, fetchFiles = remoteFiles, sendBatch = createBatch, driveRequest = request) {
  const { user } = await driveRequest(base + '/about?fields=user(permissionId,emailAddress)', token);
  if (!user?.permissionId) throw new Error('Google Drive could not identify this account.');
  const binding = await claimDrive(db, { user: user.permissionId, email: user.emailAddress ?? '', client: clientId });
  const [remote, localFiles] = await Promise.all([fetchFiles(token), read(db, 'files')]);
  const cached = new Map(localFiles.map(file => [file.id, file]));
  const known = new Set();
  for (let cursor = 0; cursor < remote.length; cursor += 8) {
    const batches = await Promise.all(remote.slice(cursor, cursor + 8).map(async ({ id }) => {
      if (cached.has(id)) return { file: cached.get(id), operations: [] };
      const doc = await driveRequest(base + '/files/' + encodeURIComponent(id) + '?alt=media', token);
      const operations = readDocument(doc, 'ledger-changes');
      return { file: { id, ops: operations.map(op => op.id) }, operations };
    }));
    for (const batch of batches) for (const id of batch.file.ops) known.add(id);
    const fresh = batches.filter(batch => !cached.has(batch.file.id));
    if (fresh.length) {
      const additions = fresh.flatMap(batch => batch.operations);
      const files = fresh.map(batch => batch.file);
      const applePay = await planApplePayCategories(db, additions);
      await append(db, 'personal', additions, files, { applePay });
    }
  }
  // Re-read the journal after downloading so this sync can also pick up edits made while it was running.
  const pending = (await read(db, 'personal')).filter(op => !known.has(op.id));
  const batches = new Map();
  for (const op of pending) {
    const prefix = batchPrefix(op);
    if (!batches.has(prefix)) batches.set(prefix, []);
    batches.get(prefix).push(op);
  }
  for (const batch of batches.values()) {
    for (let cursor = 0; cursor < batch.length; cursor += 160) {
      const file = await sendBatch(batch.slice(cursor, cursor + 160), token);
      await append(db, 'personal', [], [file]);
    }
  }
  const at = new Date().toISOString();
  await setMeta(db, 'lastSync', at);
  return { binding, at };
}
