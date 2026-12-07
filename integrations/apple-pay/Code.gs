const TOKEN_PROPERTY = 'MILO_CAPTURE_TOKEN';
const ACCOUNT_ID = /^[a-z0-9][a-z0-9-]{0,119}$/i;
const CAPTURE_TOKEN = /^[a-f0-9]{64}$/;
const TIMESTAMP = /^(\d{4}-\d{2}-\d{2})T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{3})?(?:Z|[+-]\d{2}:[0-5]\d)$/;
const REVIEW_CATEGORY = 'apple-pay';
const REVIEW_SUBCATEGORY = 'apple-pay-to-review';
const CATEGORY_CREATED_AT = '2000-01-01T00:00:00.000Z';

function checkApplePaySetup() {
  const token = PropertiesService.getScriptProperties().getProperty(TOKEN_PROPERTY);
  if (!CAPTURE_TOKEN.test(token || '')) throw new Error('Set MILO_CAPTURE_TOKEN to 64 lowercase hexadecimal characters.');
  Drive.Files.list({ spaces: 'appDataFolder', pageSize: 1, fields: 'files(id)' });
}

function doPost(event) {
  const contents = event && event.postData && event.postData.contents;
  if (!contents || contents.length > 2048) return json_({ ok: false, error: 'invalid-request' });
  let input;
  try {
    input = JSON.parse(contents);
  } catch {
    return json_({ ok: false, error: 'invalid-request' });
  }
  const token = PropertiesService.getScriptProperties().getProperty(TOKEN_PROPERTY);
  if (!tokensMatch_(token, input && input.token)) return json_({ ok: false, error: 'unauthorized' });

  const payment = readPayment_(input);
  if (!payment) return json_({ ok: false, error: 'invalid-payment' });
  const fingerprint = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, JSON.stringify(payment), Utilities.Charset.UTF_8)
    .map(byte => (byte & 255).toString(16).padStart(2, '0')).join('');
  const name = 'ledger-changes-apple-pay-' + fingerprint + '.json';
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return json_({ ok: false, error: 'busy-retry' });
  try {
    const existing = Drive.Files.list({
      spaces: 'appDataFolder',
      q: "name = '" + name + "' and trashed = false",
      pageSize: 1,
      fields: 'files(id),incompleteSearch'
    });
    if (existing.incompleteSearch) return json_({ ok: false, error: 'drive-unavailable' });
    if (existing.files && existing.files.length) return json_({ ok: true, duplicate: true });
    const batch = JSON.stringify({ format: 'ledger-changes', version: 1, operations: paymentOperations_(payment, fingerprint) });
    Drive.Files.create({ name, parents: ['appDataFolder'], mimeType: 'application/json' },
      Utilities.newBlob(batch, 'application/json', name), { fields: 'id' });
    return json_({ ok: true, duplicate: false });
  } catch {
    return json_({ ok: false, error: 'drive-unavailable' });
  } finally {
    lock.releaseLock();
  }
}

function tokensMatch_(expected, incoming) {
  if (typeof expected !== 'string' || typeof incoming !== 'string' ||
    !CAPTURE_TOKEN.test(expected) || !CAPTURE_TOKEN.test(incoming)) return false;
  let difference = 0;
  for (let index = 0; index < expected.length; index++) difference |= expected.charCodeAt(index) ^ incoming.charCodeAt(index);
  return difference === 0;
}

function readPayment_({ account, amountCents, currency, occurredAt, merchant }) {
  if (typeof account !== 'string' || !ACCOUNT_ID.test(account) ||
    !Number.isSafeInteger(amountCents) || amountCents <= 0 || amountCents > 99_999_999_999 ||
    currency !== 'EUR' || typeof occurredAt !== 'string' ||
    (merchant != null && typeof merchant !== 'string')) return null;
  const stamp = TIMESTAMP.exec(occurredAt);
  if (!stamp) return null;
  const date = stamp[1];
  const localDay = new Date(date + 'T00:00:00.000Z');
  const instant = new Date(occurredAt);
  if (!Number.isFinite(localDay.getTime()) || localDay.toISOString().slice(0, 10) !== date || !Number.isFinite(instant.getTime())) return null;
  return { account, amount: amountCents, date, at: instant.toISOString(), title: (merchant || '').trim().slice(0, 120) || 'Apple Pay purchase' };
}

function paymentOperations_(payment, fingerprint) {
  const { at, date, amount, account, title } = payment;
  const id = 'apple-pay-' + fingerprint;
  // Repeated batches carry the same revisions, so a retry never undoes ledger edits or deletes.
  return [
    { id: 'apple-pay-category-v1', type: 'category', record: REVIEW_CATEGORY, parents: [], at: CATEGORY_CREATED_AT,
      value: { name: 'Apple Pay', color: 'slate', icon: 'tag', archived: false } },
    { id: 'apple-pay-review-v1', type: 'subcategory', record: REVIEW_SUBCATEGORY, parents: [], at: CATEGORY_CREATED_AT,
      value: { name: 'To review', category: REVIEW_CATEGORY, archived: false } },
    { id, type: 'transaction', record: id, parents: [], at,
      value: { title, kind: 'expense', amount, account, to: '', category: REVIEW_CATEGORY, subcategory: REVIEW_SUBCATEGORY,
        date, notes: 'Captured from Apple Pay.' } }
  ];
}

function json_(value) {
  return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);
}
