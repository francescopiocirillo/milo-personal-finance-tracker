import test from 'node:test';
import assert from 'node:assert/strict';
import { backup, balances, day, flow, movementCsv, operation, pocketRemovalError, pocketBook, readDocument, reconcile, seedOps, viewOf } from '../dist/model.mjs';
import { accountsPage, overview } from '../dist/ui.mjs';

const account = (id, kind = 'Savings', opening = 100000) =>
  operation('account', id, { name: id, kind, color: 'blue', opening, archived: false });
const pocket = (id, account = 'bank') =>
  operation('pocket', id, { name: id, account, color: 'blue', icon: 'car', goal: 50000, archived: false });
const move = (from, to, amount) => {
  const id = crypto.randomUUID();
  return { ...operation('pocketMove', id, { account: 'bank', from, to, amount, date: day() }), id };
};
const expense = { account: 'bank', kind: 'expense', title: 'Lunch', pocket: 'food-budget', date: day(),
  amount: 3000, category: 'food', subcategory: 'coffee', to: '', notes: '' };
const base = [account('bank'), pocket('food-budget'), pocket('travel'), move('', 'food-budget', 50000)];
const view = ops => viewOf([...seedOps, ...reconcile([], ops)]);
function check(data, expected, id = 'bank') {
  const rows = pocketBook(data, id);
  assert.deepEqual(Object.fromEntries([...rows].map(([key, row]) => [key, row.balance])), expected);
  assert.equal(Object.values(expected).reduce((a,b) => a + b, 0), balances(data).get(id));
}

test('Moving funds changes allocations and history only', () => {
  const data = view([...base, move('food-budget', 'travel', 20000), move('travel', '', 100)]);
  check(data, { '': 50100, 'food-budget': 30000, travel: 19900 });
  assert.equal(data.transaction.size, 0);
  assert.equal(pocketBook(data, 'bank').get('travel').history.length, 2);
  assert.ok(data.accountReferences.has('bank'));
});

test('Income, spending, transfer and fee affect the appropriate sides', () => {
  const data = view([...base, account('second'), pocket('car', 'second'),
    operation('transaction', 'expense', expense),
    operation('transaction', 'salary', { ...expense, kind: 'income', category: '', subcategory: '', pocket: 'travel' }),
    operation('transaction', 'transfer', { ...expense, kind: 'transfer', to: 'second', toPocket: 'car', fee: 52 })]);
  check(data, { '': 50000, 'food-budget': 43948, travel: 3000 });
  check(data, { '': 100000, car: 3000 }, 'second');
  assert.equal(flow([...data.transaction.values()]).expense, 3052);
  assert.match(movementCsv(data), /"food-budget","car"/);
});

test('Apple Pay starts unallocated and edits and deletions apply exactly once', () => {
  const id = 'apple-pay-' + 'a'.repeat(64);
  const capture = { ...operation('transaction', id, { ...expense, pocket: '', category: 'apple-pay', subcategory: 'apple-pay-to-review' }), id };
  const ops = [...base, capture];
  check(view(ops), { '': 47000, 'food-budget': 50000, travel: 0 });
  const edit = operation('transaction', id, expense, [capture]);
  check(view([...ops, edit]), { '': 50000, 'food-budget': 47000, travel: 0 });
  check(view([...ops, edit, operation('transaction', id, null, [edit])]), { '': 50000, 'food-budget': 50000, travel: 0 });
});

test('Recurring charges and pockets survive a full JSON round trip', () => {
  const term = { since: day(), first: day(), cadence: 'monthly', title: 'Plan', account: 'bank',
    amount: 999, category: 'food', subcategory: 'coffee', pocket: 'food-budget' };
  const ops = [...base, operation('subscription', 'plan', { terms: [term], ended: '' })];
  const doc = JSON.parse(JSON.stringify(backup(ops)));
  assert.equal(doc.pockets[0].balanceCents, 49001);
  assert.equal(doc.pocketMoves.length, 1);
  const restored = readDocument(doc, 'ledger-backup');
  check(view(restored), { '': 50000, 'food-budget': 49001, travel: 0 });
  assert.deepEqual(reconcile(ops, restored), []);
});

test('Out-of-order sync, retries and simultaneous allocations preserve all changes', () => {
  const ops = [...base, move('', 'travel', 40000), move('', 'food-budget', 20000)];
  const current = [];
  for (const op of ops.reverse()) {
    const batch = readDocument({ format: 'ledger-changes', version: 1, operations: [op] }, 'ledger-changes');
    current.push(...reconcile(current, batch));
    assert.deepEqual(reconcile(current, batch), []);
  }
  check(view(current), { '': -10000, 'food-budget': 70000, travel: 40000 });
});

test('Invalid allocations, cross-account links and Crypto pockets are rejected', () => {
  assert.throws(() => view([...base, move('travel', 'travel', 100)]));
  assert.throws(() => view([...base, move('', 'travel', -1)]));
  assert.throws(() => view([...base, pocket('travel', 'elsewhere')]));
  assert.throws(() => view([...base, operation('transaction', 'bad', { ...expense, account: 'elsewhere' })]));
  assert.throws(() => view([account('tokens', 'Crypto', 0), pocket('car', 'tokens')]));
});

test('Hidden balances hide the allocation bar and progress too', () => {
  const data = view(base);
  const shown = new Set(['bank']);
  const html = accountsPage(data, balances(data), new Set(), shown);
  assert.match(html, /food-budget/);
  assert.doesNotMatch(html, /€|% of|pocket-bar/);
  assert.match(accountsPage(data, balances(data), shown, shown), /100% of/);
});

test('Empty pockets can be removed after use without changing history or balances', () => {
  const ops = [...base, operation('transaction', 'lunch', expense), move('food-budget', '', 47000)];
  const before = view(ops);
  assert.equal(pocketRemovalError(before, 'food-budget'), '');
  const deletion = operation('pocket', 'food-budget', null, [base[1]]);
  const removed = [...ops, deletion];
  const doc = JSON.parse(JSON.stringify(backup(removed)));
  assert.deepEqual(doc.pockets.map(p => p.id), ['travel']);
  const restored = readDocument(doc, 'ledger-backup');
  const after = view(restored.reverse());
  assert.equal(after.pocket.has('food-budget'), false);
  assert.equal(movementCsv(after), movementCsv(before));
  assert.match(movementCsv(after), /food-budget/);
  check(after, { '': 97000, travel: 0 });
  assert.deepEqual(reconcile(removed, restored), []);
  const late = view([...removed, move('', 'food-budget', 500)]);
  assert.equal(late.pocket.get('food-budget').archived, true);
  check(late, { '': 96500, travel: 0, 'food-budget': 500 });
});

test('Zero balance includes archived pockets but excludes Unallocated, debt and active subscriptions', () => {
  const archived = operation('pocket', 'travel', { ...base[2].value, archived: true }, [base[2]]);
  const data = view([...base, archived]);
  assert.equal(pocketRemovalError(data, 'travel'), '');
  assert.ok(pocketRemovalError(data, ''));
  assert.ok(pocketRemovalError(data, 'food-budget'));
  const debt = view([...base, operation('transaction', 'expense', { ...expense, pocket: 'travel' })]);
  assert.ok(pocketRemovalError(debt, 'travel'));
  const term = { since: '9998-01-01', first: '9998-01-01', cadence: 'monthly', title: 'Plan', account: 'bank',
    amount: 999, category: 'food', subcategory: 'coffee', pocket: 'travel' };
  const plan = operation('subscription', 'plan', { terms: [term], ended: '' });
  assert.match(pocketRemovalError(view([...base, plan]), 'travel'), /subscriptions/);
  const deletion = operation('pocket', 'travel', null, [archived]);
  assert.equal(view([...base, archived, deletion]).pocket.has('travel'), false);
  assert.ok(view([...base, archived, deletion, plan]).pocket.has('travel'));
});

const warning = (ops, options = {}) => overview(view(ops), 'month', options)
  .match(/<section class="pocket-alert".*?<\/section>/)?.[0] ?? '';

test('Overview includes Unallocated shortfalls outside the period and clears them at zero', () => {
  const ops = [...base, move('', 'travel', 50000),
    operation('transaction', 'old', { ...expense, pocket: '', date: '2000-01-01' })];
  const alert = warning(ops);
  assert.match(alert, /1 pocket has a negative balance/);
  assert.match(alert, /data-action="pocket-history" data-account="bank" data-id=""/);
  assert.match(alert, /Unallocated/);
  assert.equal(warning([...ops, move('travel', '', expense.amount)]), '');
  assert.equal(warning([account('bank', 'Credit', -5000)]), '');
});

test('Overview links each negative pocket and respects both privacy controls', () => {
  const ops = [...base, move('', 'travel', 50000),
    operation('transaction', 'food', { ...expense, amount: 51000 }),
    operation('transaction', 'other', { ...expense, pocket: '' })];
  const visibleAccountBalances = new Set(['bank']);
  assert.doesNotMatch(warning(ops, { visibleAccountBalances }), /€/);
  assert.doesNotMatch(warning(ops, { totalBalanceVisible: true }), /€/);
  const alert = warning(ops, { totalBalanceVisible: true, visibleAccountBalances });
  assert.match(alert, /2 pockets have negative balances/);
  assert.match(alert, /data-id="food-budget"/);
  assert.match(alert, /-€10.00/);
  assert.match(alert, /-€30.00/);
  assert.doesNotMatch(alert, /travel/);
});

test('Mobile pocket creation targets active non-Crypto accounts only, even when collapsed', () => {
  const archived = account('old');
  archived.value.archived = true;
  const data = view([...base, account('wallet', 'Cash'), account('tokens', 'Crypto', 0), archived]);
  const html = accountsPage(data, balances(data));
  assert.equal(html.match(/class="pocket-add"/g).length, 2);
  for (const id of ['bank', 'wallet']) {
    assert.ok(html.includes('data-account="' + id + '" aria-label="New pocket for ' + id + '"'));
  }
  assert.match(html, /class="account-meta"><small>Savings<\/small><button[^>]+class="pocket-add".*?Pocket<\/span><\/button><\/div><\/div><strong class="account-amount">/);
  assert.doesNotMatch(overview(data, 'month'), /pocket-add/);
});
