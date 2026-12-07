import { reconcile } from './model.mjs';

export function openLedger() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('ledger-personal-finance', 1);
    request.onerror = () => reject(new Error('Local storage is unavailable. Open Milo in a regular browser window and try again.'));
    request.onblocked = () => reject(new Error('Close other Milo tabs and reload to open local storage.'));
    request.onupgradeneeded = () => {
      const db = request.result;
      db.createObjectStore('personal', { keyPath: 'id' });
      db.createObjectStore('demo', { keyPath: 'id' });
      db.createObjectStore('meta');
      db.createObjectStore('files', { keyPath: 'id' });
    };
    request.onsuccess = () => resolve(request.result);
  });
}

export function read(db, store, key) {
  return new Promise((resolve, reject) => {
    const source = db.transaction(store).objectStore(store);
    const request = key === undefined ? source.getAll() : source.get(key);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export function setMeta(db, key, value) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction('meta', 'readwrite');
    tx.objectStore('meta').put(value, key);
    tx.oncomplete = () => resolve(value);
    tx.onabort = () => reject(tx.error);
  });
}

export function claimDrive(db, binding) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction('meta', 'readwrite');
    const meta = tx.objectStore('meta');
    const request = meta.get('driveBinding');
    let conflict = false;
    request.onsuccess = () => {
      const existing = request.result;
      if (existing && (existing.user !== binding.user || existing.client !== binding.client)) {
        conflict = true;
        tx.abort();
      } else meta.put(binding, 'driveBinding');
    };
    tx.oncomplete = () => resolve(binding);
    tx.onabort = () => reject(conflict ? new Error('This ledger is linked to a different Google account or OAuth client. Reconnect using the original account and client.') : tx.error);
  });
}

export function append(db, store, additions, files = []) {
  // Record downloaded batch IDs in the same transaction as their revisions so retries can recover safely.
  return new Promise((resolve, reject) => {
    const tx = db.transaction(files.length ? [store, 'files'] : [store], 'readwrite');
    const journal = tx.objectStore(store);
    const request = journal.getAll();
    let result;
    let inserted;
    let error;
    request.onsuccess = () => {
      try {
        inserted = reconcile(request.result, additions);
        for (const op of inserted) journal.add(op);
        if (files.length) {
          const index = tx.objectStore('files');
          for (const file of files) index.put(file);
        }
        result = [...request.result, ...inserted];
      } catch (reason) { error = reason; tx.abort(); }
    };
    tx.oncomplete = () => resolve({ operations: result, inserted: inserted.length });
    tx.onabort = () => reject(error || tx.error || new Error('Changes could not be saved to this device.'));
  });
}
