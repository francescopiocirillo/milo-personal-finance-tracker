import { pocketRemovalError, pocketBook, categoryRemoval, applePayCategories, isApplePayCapture, reconcile, viewOf } from './model.mjs';

export const applePayPreferenceKey = 'autoCategorizeApplePay';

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

export async function migrateApplePayPreference(db) {
  const started = new Date().toISOString();
  const current = await read(db, 'personal');
  const eligible = new Set(current.filter(isApplePayCapture).map(op => op.id));
  const revisions = await applePayCategories(current, eligible);
  await append(db, 'personal', [], [], { applePay: { since: true, revisions, migrateTo: started } });
  return typeof (await read(db, 'meta', applePayPreferenceKey)) === 'string';
}

export function append(db, store, additions, files = [], { applePay, accountRemoval, categoryBase, pocketBase, pocketRemovalBase } = {}) {
  // Record downloaded batch IDs in the same transaction as their revisions so retries can recover safely.
  return new Promise((resolve, reject) => {
    const stores = [store];
    if (files.length) stores.push('files');
    if (applePay) stores.push('meta');
    const tx = db.transaction(stores, 'readwrite');
    const journal = tx.objectStore(store);
    const request = journal.getAll();
    let result;
    let inserted;
    let error;
    function commit(preference) {
      try {
        const current = request.result;
        // Read availability inside the write transaction so two tabs cannot allocate the same funds.
        if (pocketRemovalBase) {
          const view = viewOf([...pocketRemovalBase, ...current]);
          const { record, parents } = additions[0];
          const heads = view.heads.get('pocket:' + record) ?? [];
          if (heads.length !== parents.length || heads.some(op => !parents.includes(op.id))) {
            throw new Error('This pocket changed. Reopen it and try again.');
          }
          const reason = pocketRemovalError(view, record);
          if (reason) throw new Error(reason);
        }
        if (pocketBase) {
          const view = viewOf([...pocketBase, ...current]);
          const account = additions[0].value.account;
          if (!view.account.has(account) || view.account.get(account).archived) throw new Error('Account unavailable.');
          const book = pocketBook(view, account);
          for (const { type, record, value } of additions) {
            if (type === 'pocket') book.set(record, { ...value, balance: book.get(record)?.balance ?? 0 });
            if (type === 'pocketMove') {
              const source = book.get(value.from);
              const target = book.get(value.to);
              if (!source || !target) throw new Error('Reopen this account and select the pockets again.');
              if (value.amount > source.balance) throw new Error('Not enough money in ' + source.name + '. Choose a smaller amount.');
              if (target.archived && target.balance + value.amount > 0) throw new Error('Restore the destination pocket first.');
              source.balance -= value.amount;
              target.balance += value.amount;
            }
          }
        }
        if (categoryBase) {
          const view = viewOf([...categoryBase, ...current]);
          const root = additions[0];
          const plan = categoryRemoval(view, root.type, root.record);
          const confirmed = new Map(additions.map(op => [op.type + ':' + op.record, op.parents[0]]));
          if (plan.length !== additions.length || plan.some(({ type, record, parents }) =>
            confirmed.get(type + ':' + record) !== parents[0].id)) {
            throw new Error('This category changed or is now in use. Reopen Categories and try again.');
          }
        }
        if (accountRemoval) {
          const { id, base } = accountRemoval;
          const view = viewOf([...base, ...current]);
          if (view.accountReferences.has(id)) throw new Error('This account has linked transactions, pockets, holdings, or subscriptions. Archive it to keep its history.');
          if (!view.account.has(id)) throw new Error('This account was already deleted.');
          const active = view.heads.get('account:' + id) ?? [];
          const confirmed = additions[0].parents;
          if (active.length !== confirmed.length || active.some(op => !confirmed.includes(op.id))) {
            throw new Error('This account changed while the confirmation was open. Reopen it and try again.');
          }
        }
        inserted = reconcile(current, additions);
        if (applePay && preference === applePay.since) {
          const loaded = [...current, ...inserted];
          const eligible = new Set((applePay.migrateTo ? current : inserted).map(op => op.id));
          const heads = viewOf(loaded).heads;
          const applicable = applePay.revisions.filter(op => {
            const [parent] = op.parents;
            const active = heads.get('transaction:' + op.record);
            return eligible.has(parent) && active?.length === 1 && active[0].id === parent;
          });
          inserted.push(...reconcile(loaded, applicable));
          if (applePay.migrateTo) tx.objectStore('meta').put(applePay.migrateTo, applePayPreferenceKey);
        }
        for (const op of inserted) journal.add(op);
        if (files.length) {
          const index = tx.objectStore('files');
          for (const file of files) index.put(file);
        }
        result = [...request.result, ...inserted];
      } catch (reason) { error = reason; tx.abort(); }
    }
    request.onsuccess = () => {
      if (!applePay) { commit(); return; }
      const preference = tx.objectStore('meta').get(applePayPreferenceKey);
      preference.onsuccess = () => commit(preference.result);
    };
    tx.oncomplete = () => resolve({ operations: result, inserted: inserted.length });
    tx.onabort = () => reject(error || tx.error || new Error('Changes could not be saved to this device.'));
  });
}
