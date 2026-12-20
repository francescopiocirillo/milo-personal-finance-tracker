import test from 'node:test';
import assert from 'node:assert/strict';
import { backup, categoryRemoval, day, operation, readDocument, reconcile, seedOps, viewOf } from '../dist/model.mjs';
import { overview } from '../dist/ui.mjs';

const ledger = ops => viewOf([...seedOps, ...ops]);
const movement = (kind, category, subcategory, extra = {}) => operation('transaction', crypto.randomUUID(), {
  kind, category, subcategory, title: 'Sample', date: day(), account: 'bank', to: '', notes: '', amount: 10000, ...extra
});
const remove = (view, type, id) => categoryRemoval(view, type, id)
  .map(target => operation(target.type, target.record, null, target.parents));

test('Income includes unclassified payments and leaves transfer fees to expenses', () => {
  const view = ledger([movement('income', 'income-salary', 'income-pay'), movement('income', '', ''),
    movement('transfer', 'other', 'misc', { to: 'cash', fee: 100 })]);
  const chart = kind => overview(view, 'month', { breakdownKind: kind }).split('class="panel spending"')[1].split('</section>')[0];
  assert.match(chart('income'), /Salary/);
  assert.match(chart('income'), /Uncategorized/);
  assert.equal(chart('income').match(/class="spend-share">50%/g).length, 2);
  assert.doesNotMatch(chart('income'), /data-id="other"/);
  assert.match(chart('expense'), /data-id="other"/);
  assert.match(overview(ledger([]), 'month', { breakdownKind: 'income' }), /No income in this period/);
});

test('Deleting unused defaults survives restore, duplicate sync and late references', () => {
  const deletions = remove(ledger([]), 'category', 'home');
  assert.equal(deletions.length, 3);
  const ops = reconcile([], readDocument(JSON.parse(JSON.stringify(backup(deletions))), 'ledger-backup'));
  assert.deepEqual(reconcile(ops, deletions), []);
  assert(!ledger(ops).category.has('home'));
  assert(!ledger(ops).subcategory.has('rent'));
  const late = movement('expense', 'home', 'rent');
  for (const combined of [[late, ...ops], [...ops, late]]) {
    const view = ledger(combined);
    assert(view.category.get('home').archived);
    assert(view.subcategory.get('rent').archived);
    assert(!view.subcategory.has('utilities'));
    assert.equal(remove(view, 'category', 'home').length, 0);
  }
});

test('Moving an expense between identically named subcategories frees only the old one', () => {
  const gift = category => operation('subcategory', category + '-gifts', { name: 'Gifts', category, archived: false });
  const original = movement('expense', 'lifestyle', 'lifestyle-gifts');
  const moved = operation('transaction', original.record, {
    ...original.value, category: 'shopping', subcategory: 'shopping-gifts'
  }, [original]);
  const ops = reconcile([], [gift('lifestyle'), gift('shopping'), original, moved]);
  const view = ledger(ops);
  const deletions = remove(view, 'subcategory', 'lifestyle-gifts');
  assert.equal(deletions.length, 1);
  assert.equal(remove(view, 'subcategory', 'shopping-gifts').length, 0);
  assert.equal(remove(view, 'category', 'shopping').length, 0);
  assert.equal(remove(view, 'category', 'lifestyle').length, 4);
  const doc = JSON.parse(JSON.stringify(backup([...ops, ...deletions])));
  const restored = ledger(reconcile([], readDocument(doc, 'ledger-backup').reverse()));
  assert(!restored.subcategory.has('lifestyle-gifts'));
  assert.equal(restored.transaction.get(original.record).subcategory, 'shopping-gifts');
  assert.equal(restored.subcategory.get('shopping-gifts').name, 'Gifts');
});

test('A transfer fee and an income entry protect their groups only while assigned', () => {
  const fee = movement('transfer', 'home', 'rent', { to: 'cash', fee: 50 });
  const edit = operation('transaction', fee.record, movement('income', 'income-salary', '').value, [fee]);
  const deletion = operation('transaction', fee.record, null, [edit]);
  assert.equal(remove(ledger([fee]), 'subcategory', 'rent').length, 0);
  const edited = ledger([fee, edit]);
  assert.equal(remove(edited, 'category', 'home').length, 3);
  assert.equal(remove(edited, 'category', 'income-salary').length, 0);
  assert.equal(remove(edited, 'subcategory', 'income-pay').length, 1);
  assert.equal(remove(ledger([fee, edit, deletion]), 'category', 'income-salary').length, 4);
});

test('A disputed transaction protects both groups until resolution', () => {
  const first = movement('expense', 'home', 'rent');
  const second = operation('transaction', first.record, movement('expense', 'shopping', 'clothes').value);
  const disputed = ledger([first, second]);
  assert.equal(remove(disputed, 'subcategory', 'rent').length, 0);
  assert.equal(remove(disputed, 'subcategory', 'clothes').length, 0);
  const resolved = operation('transaction', first.record, second.value, [first, second]);
  assert.equal(remove(ledger([first, second, resolved]), 'subcategory', 'rent').length, 1);
});

test('Active plans and surviving charges protect labels independently', () => {
  const term = { since: '2025-01-01', first: '2025-01-01', cadence: 'monthly', title: 'Plan',
    amount: 100, account: 'bank', category: 'lifestyle', subcategory: 'subscriptions' };
  const plan = operation('subscription', 'plan', { ended: '', terms: [term] });
  const ended = operation('subscription', 'plan', { ended: '2025-01-02', terms: [term] }, [plan]);
  const count = view => remove(view, 'subcategory', 'subscriptions').length;
  assert.equal(count(viewOf([...seedOps, plan], '2024-12-01')), 0);
  const billed = ledger([plan, ended]);
  assert.equal(count(billed), 0);
  const [charge] = billed.transaction.values();
  const deleted = operation('transaction', charge.id, null, billed.heads.get('transaction:' + charge.id));
  assert.equal(count(ledger(reconcile([], [plan, ended, deleted]))), 1);
});
