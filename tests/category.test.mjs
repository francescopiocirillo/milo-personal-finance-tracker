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

test('History protects edited, deleted and recurring entries but not unused siblings', () => {
  const fee = movement('transfer', 'home', 'rent', { to: 'cash', fee: 50 });
  const edit = operation('transaction', fee.record, movement('income', 'income-salary', '').value, [fee]);
  const deletion = operation('transaction', fee.record, null, [edit]);
  const recurring = operation('subscription', 'plan', { ended: '2025-01-02', terms: [{
    since: '2025-01-01', first: '2025-01-01', cadence: 'monthly', title: 'Plan', amount: 100,
    account: 'bank', category: 'lifestyle', subcategory: 'subscriptions'
  }] });
  const view = ledger(reconcile([], [fee, edit, deletion, recurring]));
  for (const group of ['home', 'income-salary', 'lifestyle']) assert.equal(remove(view, 'category', group).length, 0);
  for (const sub of ['rent', 'subscriptions']) assert.equal(remove(view, 'subcategory', sub).length, 0);
  assert.equal(remove(view, 'subcategory', 'utilities').length, 1);
});
