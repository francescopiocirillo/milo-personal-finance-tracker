import { cryptoAccountType, portfolioOf, quantityFromInput, validMarketPair } from './investments.mjs';

export const version = 1;
export const accountTypes = ['Checking', 'Savings', 'Cash', 'Credit', 'Prepaid', 'Welfare', 'Other', cryptoAccountType];
export const colors = ['green', 'blue', 'gold', 'rose', 'purple', 'slate'];
export const accountColors = [...colors, 'teal', 'indigo', 'orange', 'berry'];
export const kinds = ['expense', 'income', 'transfer'];
export const recordTypes = ['account', 'category', 'subcategory', 'transaction', 'holding', 'subscription', 'pocket', 'pocketMove'];
export const pocketIcons = ['wallet', 'bag', 'home', 'coffee', 'train', 'heart', 'sparkle', 'safe', 'coins', 'car', 'umbrella', 'plane'];
export const subscriptionCadences = { monthly: 'Monthly', quarterly: 'Quarterly', yearly: 'Yearly' };
export const subscriptionMonths = { monthly: 1, quarterly: 3, yearly: 12 };
const subscriptionChargeRecord = /^subscription-charge-[a-z0-9][a-z0-9-]{0,63}-\d{4}-\d{2}-\d{2}$/i;
export const isSubscriptionCharge = id => subscriptionChargeRecord.test(id);
export const maximumCents = 99_999_999_999;
export const defaultPayDay = 27;
export const overviewPeriods = { '30': 'Last 30 days', '90': 'Last 90 days', month: 'This month', cycle: 'Pay cycle' };
const epoch = '2000-01-01T00:00:00.000Z';
const applePayCategory = 'apple-pay';
const applePayReview = 'apple-pay-to-review';
const applePayRecord = /^apple-pay-[0-9a-f]{64}$/;

export function day(date = new Date()) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

export function asDate(value) {
  return new Date(value + 'T12:00:00');
}

export function shift(value, days) {
  const date = asDate(value);
  date.setDate(date.getDate() + days);
  return day(date);
}

const money = new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR' });
export function euros(cents) {
  return money.format(cents / 100);
}

export function centsFromInput(input, negative = false) {
  // Convert the input directly to integer cents so balance calculations avoid floating-point rounding.
  const clean = input.trim().replace(',', '.');
  const match = /^(-?)(\d*)(?:\.(\d{1,2}))?$/.exec(clean);
  if (!match || (!match[2] && !match[3]) || (match[1] && !negative)) return null;
  const amount = (Number(match[2]) * 100 + Number((match[3] || '').padEnd(2, '0'))) * (match[1] ? -1 : 1);
  return Number.isSafeInteger(amount) && Math.abs(amount) <= maximumCents ? amount : null;
}

function seed(type, id, value) {
  return { id: 'seed-' + id, type, record: id, parents: [], at: epoch, value };
}

const defaultCategories = [
  ['home', 'Home', 'purple', 'home', [['rent', 'Rent'], ['utilities', 'Utilities']]],
  ['food', 'Food & drink', 'gold', 'coffee', [['groceries', 'Groceries'], ['dining', 'Dining out'], ['coffee', 'Coffee']]],
  ['transport', 'Transport', 'blue', 'train', [['transit', 'Public transport'], ['fuel', 'Fuel']]],
  ['lifestyle', 'Lifestyle', 'rose', 'sparkle', [['subscriptions', 'Subscriptions'], ['entertainment', 'Entertainment']]],
  ['shopping', 'Shopping', 'green', 'bag', [['clothes', 'Clothing'], ['electronics', 'Electronics']]],
  ['health', 'Health', 'slate', 'heart', [['pharmacy', 'Pharmacy'], ['fitness', 'Fitness']]],
  ['other', 'Other', 'slate', 'tag', [['misc', 'Miscellaneous']]]
];
// Categories created before income support have no kind and remain expenses.
// Filter-only key outside the allowed record ID alphabet.
export const uncategorizedIncome = ':uncategorized';
export const categoryKind = category => category?.kind ?? 'expense';
const incomeCategories = [
  ['income-salary', 'Salary', 'green', 'tag', [['income-pay', 'Regular pay'], ['income-bonus', 'Bonus'], ['income-overtime', 'Overtime']]],
  ['income-freelance', 'Freelance', 'blue', 'bag', []],
  ['income-investments', 'Investments', 'purple', 'sparkle', [['income-interest', 'Interest'], ['income-dividends', 'Dividends']]],
  ['income-refunds', 'Refunds', 'gold', 'tag', []],
  ['income-gifts', 'Gifts', 'rose', 'heart', []],
  ['income-other', 'Other income', 'slate', 'tag', []]
];
export const seedOps = [...defaultCategories, ...incomeCategories].flatMap(([id, name, color, icon, subs]) => [
  seed('category', id, { name, color, icon, archived: false, ...(id.startsWith('income-') ? { kind: 'income' } : {}) }),
  ...subs.map(([key, title]) => seed('subcategory', key, { name: title, category: id, archived: false }))
]);

export function demoOps(anchor) {
  const accounts = [
    ['everyday', 'Everyday Checking', 'Checking', 'green', 397600],
    ['reserve', 'Rainy Day Savings', 'Savings', 'blue', 650000],
    ['wallet', 'Cash Wallet', 'Cash', 'gold', 28195]
  ].map(([id, name, kind, color, opening]) => seed('account', id, { name, kind, color, opening, archived: false }));
  const items = [
    [0, 'Coffee at Morrow', 'expense', 480, 'wallet', 'food', 'coffee'],
    [1, 'Weekly groceries', 'expense', 6840, 'everyday', 'food', 'groceries'],
    [2, 'Monthly salary', 'income', 325000, 'everyday', 'income-salary', 'income-pay'],
    [3, 'Move to savings', 'transfer', 40000, 'everyday', '', '', 'reserve'],
    [5, 'Metro pass', 'expense', 3200, 'everyday', 'transport', 'transit'],
    [6, 'Bookshop', 'expense', 2350, 'wallet', 'lifestyle', 'entertainment'],
    [8, 'Dinner with friends', 'expense', 5240, 'everyday', 'food', 'dining'],
    [9, 'Weekend groceries', 'expense', 9138, 'everyday', 'food', 'groceries'],
    [11, 'Freelance project', 'income', 42000, 'everyday', 'income-freelance'],
    [13, 'Monthly rent', 'expense', 85000, 'everyday', 'home', 'rent'],
    [15, 'Internet & electricity', 'expense', 9460, 'everyday', 'home', 'utilities'],
    [17, 'Music subscription', 'expense', 1099, 'everyday', 'lifestyle', 'subscriptions'],
    [20, 'Train tickets', 'expense', 5990, 'everyday', 'transport', 'transit'],
    [22, 'Pharmacy', 'expense', 1722, 'wallet', 'health', 'pharmacy'],
    [26, 'Running shoes', 'expense', 7900, 'everyday', 'shopping', 'clothes'],
    [31, 'Previous salary', 'income', 310000, 'everyday', 'income-salary', 'income-pay'],
    [43, 'Previous rent', 'expense', 85000, 'everyday', 'home', 'rent'],
    [53, 'Weekend train', 'expense', 7580, 'everyday', 'transport', 'transit'],
    [62, 'October salary', 'income', 305000, 'everyday', 'income-salary', 'income-pay'],
    [76, 'Utilities', 'expense', 8320, 'everyday', 'home', 'utilities']
  ];
  const examples = [
    ['rainy', 'Rainy day fund', 'umbrella', 'blue', 400000, 400000],
    ['car', 'New car', 'car', 'green', 150000, 500000]
  ].flatMap(([id, name, icon, color, amount, goal]) => [
    seed('pocket', id, { account: 'reserve', name, icon, color, goal, archived: false }),
    seed('pocketMove', 'allocate-' + id, { account: 'reserve', from: '', to: id, amount, date: anchor })
  ]);
  return [...accounts, ...examples, ...items.map(([ago, title, kind, amount, account, category = '', subcategory = '', to = ''], i) =>
    seed('transaction', 'sample-' + i, { title, kind, amount, account, category, subcategory, to, date: shift(anchor, -ago), notes: '' }))];
}

export function operation(type, record, value, parents = []) {
  return { id: crypto.randomUUID(), type, record, parents: parents.map(parent => parent.id), at: new Date().toISOString(), value };
}

export function viewOf(operations, today = day()) {
  // A record can have several active revisions when devices edit it independently.
  const byId = new Map(operations.map(value => [value.id, value]));
  const superseded = new Set();
  const previousRecords = new Map();
  const newestFirst = (a, b) => b.at.localeCompare(a.at) || b.id.localeCompare(a.id);
  for (const op of byId.values()) {
    if (op.value && ['account', 'category', 'subcategory', 'pocket'].includes(op.type)) {
      const key = op.type + ':' + op.record;
      const previous = previousRecords.get(key);
      if (!previous || newestFirst(op, previous) < 0) previousRecords.set(key, op);
    }
    for (const parentId of op.parents) {
      const parent = byId.get(parentId);
      if (parent?.type === op.type && parent.record === op.record) superseded.add(parentId);
    }
  }
  const heads = new Map();
  for (const op of byId.values()) {
    if (superseded.has(op.id)) continue;
    const key = op.type + ':' + op.record;
    if (!heads.has(key)) heads.set(key, []);
    heads.get(key).push(op);
  }
  // Only live revisions can block deletion. Check every unresolved alternative,
  // even when a different version is currently displayed.
  const categoryReferences = new Set();
  function trackCategories({ category, subcategory }) {
    if (category) categoryReferences.add('category:' + category);
    if (subcategory) categoryReferences.add('subcategory:' + subcategory);
  }
  const accountReferences = new Set();
  const reservedPockets = new Set();
  for (const variants of [...heads.values()]) {
    if (variants[0].type !== 'subscription') continue;
    const subscription = variants.sort(newestFirst)[0];
    addSubscriptionCharges(heads, subscription, today);
    for (const { value } of variants) {
      if (!value.ended) {
        const latest = value.terms.at(-1);
        accountReferences.add(latest.account);
        trackCategories(latest);
        if (latest.pocket) reservedPockets.add(latest.pocket);
      }
      if (variants.length > 1) value.terms.forEach(trackCategories);
    }
  }
  for (const variants of heads.values()) {
    for (const { type, value } of variants) {
      if (value && (type === 'pocket' || type === 'pocketMove')) accountReferences.add(value.account);
      if (!value || (type !== 'transaction' && type !== 'holding')) continue;
      // Includes generated charges that still exist, even after a subscription ends.
      if (type === 'transaction') {
        trackCategories(value);
        if (variants.length > 1) {
          if (value.pocket) reservedPockets.add(value.pocket);
          if (value.toPocket) reservedPockets.add(value.toPocket);
        }
      }
      for (const id of [value.account, value.to, value.cryptoAccount]) if (id) accountReferences.add(id);
    }
  }
  const result = { account: new Map(), category: new Map(), subcategory: new Map(), transaction: new Map(), holding: new Map(),
    reservedPockets, deletedPockets: new Map(), pocket: new Map(), pocketMove: new Map(), subscription: new Map(), conflicts: [], heads, accountReferences, categoryReferences };
  const needed = new Set(categoryReferences);
  for (const id of accountReferences) needed.add('account:' + id);
  // A different device may add a child while an unused group is being removed.
  for (const variants of heads.values()) {
    for (const op of variants) {
      if (op.type === 'subcategory' && op.value) needed.add('category:' + op.value.category);
    }
  }
  for (const [key, variants] of heads) {
    const referenced = needed.has(key) || variants[0].type === 'pocket';
    variants.sort(referenced ? (a, b) => Number(Boolean(b.value)) - Number(Boolean(a.value)) || newestFirst(a, b) : newestFirst);
    const { type, record, value } = variants[0];
    if (value) result[type].set(record, { ...value, id: record });
    else if (referenced && previousRecords.has(key)) {
      // Preserve labels if an offline transaction arrives after a deletion.
      result[type].set(record, { ...previousRecords.get(key).value, id: record, archived: true });
    }
    if (variants.length > 1) result.conflicts.push({ type, record, variants });
  }
  // Keep the original label on past transactions. A late offline change that
  // brings back a balance or recurring charge keeps the pocket accessible.
  const books = new Map();
  for (const [id, pocket] of result.pocket) {
    if (heads.get('pocket:' + id)[0].value || reservedPockets.has(id)) continue;
    if (!books.has(pocket.account)) books.set(pocket.account, pocketBook(result, pocket.account));
    if (books.get(pocket.account).get(id).balance !== 0) continue;
    result.deletedPockets.set(id, pocket);
    result.pocket.delete(id);
  }
  return result;
}

export function pocketRemovalError(data, id) {
  const pocket = data.pocket.get(id);
  if (!pocket) return 'This pocket is no longer available.';
  if (data.reservedPockets.has(id)) return 'Reassign linked subscriptions or resolve transaction conflicts before deleting this pocket.';
  if (pocketBook(data, pocket.account).get(id).balance !== 0) return 'Move the remaining funds or cover the shortfall before deleting this pocket.';
  return '';
}

export const pocketName = (data, id) => (data.pocket.get(id) ?? data.deletedPockets.get(id))?.name;

// The editor and the IndexedDB write transaction both check the same deletion plan.
export function categoryRemoval(data, type, id) {
  if (!['category', 'subcategory'].includes(type) || !data[type].has(id)) return [];
  const targets = [[type, id]];
  if (type === 'category') {
    for (const child of data.subcategory.values()) {
      if (child.category === id) targets.push(['subcategory', child.id]);
    }
  }
  const plan = [];
  for (const [scope, record] of targets) {
    const key = scope + ':' + record;
    const parents = data.heads.get(key);
    if (data.categoryReferences.has(key) || parents?.length !== 1) return [];
    plan.push({ type: scope, record, parents });
  }
  return plan;
}

export function isApplePayCapture(op) {
  return op.type === 'transaction' && op.id === op.record && applePayRecord.test(op.id) &&
    op.parents.length === 0 && op.value?.kind === 'expense' && op.value.category === applePayCategory &&
    op.value.subcategory === applePayReview;
}

async function applePayCategoryRevision(capture, choice) {
  // Sync retries and devices using the same category must create the same revision.
  const key = new TextEncoder().encode(JSON.stringify([capture.id, choice.category, choice.subcategory]));
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', key));
  const id = 'apple-pay-auto-' + Array.from(hash, byte => byte.toString(16).padStart(2, '0')).join('');
  return { ...capture, id, parents: [capture.id], value: { ...capture.value, ...choice } };
}

export async function applePayCategories(operations, eligible) {
  if (!eligible.size) return [];
  const data = viewOf([...seedOps, ...operations]);
  const captures = operations.filter(isApplePayCapture)
    .sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id));
  const learned = new Map();
  const revisions = [];
  for (const capture of captures) {
    const title = capture.value.title;
    if (title === 'Apple Pay purchase') continue;
    const heads = data.heads.get('transaction:' + capture.record);
    if (heads?.length !== 1 || heads[0].value?.kind !== 'expense') continue;
    const merchant = title.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
    const head = heads[0];
    if (head.id === capture.id) {
      const choice = learned.get(merchant);
      if (choice && eligible.has(capture.id)) revisions.push(applePayCategoryRevision(capture, choice));
    } else if (head.value.category !== applePayCategory && !head.id.startsWith('apple-pay-auto-')) {
      const category = data.category.get(head.value.category);
      const subcategory = data.subcategory.get(head.value.subcategory);
      if (category && categoryKind(category) === 'expense' && subcategory && !category.archived && !subcategory.archived && subcategory.category === category.id) {
        learned.set(merchant, { category: category.id, subcategory: subcategory.id });
      }
    }
  }
  return Promise.all(revisions);
}

export function balances(data) {
  // Crypto accounts get a market valuation from holdings. Transfers only affect their fiat side here.
  const totals = new Map([...data.account].filter(([, account]) => account.kind !== cryptoAccountType)
    .map(([id, account]) => [id, account.opening]));
  for (const entry of data.transaction.values()) {
    const change = entry.kind === 'income' ? entry.amount : -entry.amount - (entry.fee ?? 0);
    if (totals.has(entry.account)) totals.set(entry.account, totals.get(entry.account) + change);
    if (entry.kind === 'transfer' && totals.has(entry.to)) totals.set(entry.to, totals.get(entry.to) + entry.amount);
  }
  return totals;
}

// A move is a single journal event. Only transactions affect the real account.
export function pocketBook(data, account) {
  const rows = new Map();
  const free = { id: '', name: 'Unallocated', icon: 'wallet', color: 'slate', balance: 0, history: [] };
  rows.set('', free);
  for (const pocket of data.pocket.values()) {
    if (pocket.account === account) rows.set(pocket.id, { ...pocket, balance: 0, history: [] });
  }
  function post(id, amount, date, title, transaction = '') {
    // When Drive delivers transactions before their pocket, count them as unallocated until it arrives.
    if (data.deletedPockets.has(id)) return;
    const row = rows.get(id) ?? free;
    row.balance += amount;
    row.history.push({ amount, date, title, transaction });
  }
  const opening = data.account.get(account)?.opening;
  if (opening) post('', opening, '', 'Opening balance');
  for (const t of data.transaction.values()) {
    if (t.account === account) post(t.pocket, t.kind === 'income' ? t.amount : -t.amount - (t.fee ?? 0),
      t.date, t.title + (t.fee ? ' (incl. fee)' : ''), t.id);
    if (t.to === account) post(t.toPocket, t.amount, t.date, t.title, t.id);
  }
  for (const move of data.pocketMove.values()) {
    if (move.account !== account) continue;
    post(move.from, -move.amount, move.date, 'To ' + (rows.get(move.to)?.name ?? pocketName(data, move.to) ?? 'pending pocket'));
    post(move.to, move.amount, move.date, 'From ' + (rows.get(move.from)?.name ?? pocketName(data, move.from) ?? 'pending pocket'));
  }
  return rows;
}

function dateInMonth(monthStart, dayOfMonth) {
  const last = asDate(monthStart);
  last.setMonth(last.getMonth() + 1, 0);
  return shift(monthStart, Math.min(dayOfMonth, last.getDate()) - 1);
}

export function shiftMonth(value, months) {
  const first = asDate(value.slice(0, 8) + '01');
  first.setMonth(first.getMonth() + months);
  return dateInMonth(day(first), asDate(value).getDate());
}

export function subscriptionChargeOnOrAfter({ first, cadence }, from) {
  const monthNumber = value => Number(value.slice(0, 4)) * 12 + Number(value.slice(5, 7));
  const span = subscriptionMonths[cadence];
  const elapsed = Math.max(0, monthNumber(from) - monthNumber(first));
  const offset = Math.floor(elapsed / span) * span;
  const candidate = shiftMonth(first, offset);
  return candidate >= from ? candidate : shiftMonth(first, offset + span);
}

export function subscriptionNextCharge(subscription, today = day()) {
  if (subscription.ended) return null;
  const term = subscription.terms.at(-1);
  return subscriptionChargeOnOrAfter(term, term.since > today ? term.since : shift(today, 1));
}

function addSubscriptionCharges(heads, { record, value: subscription }, today) {
  // A due date is the same transaction on every device. Saved edits and deletions take precedence.
  const finalDay = subscription.ended && subscription.ended < today ? subscription.ended : today;
  for (const [index, term] of subscription.terms.entries()) {
    const nextTerm = subscription.terms[index + 1]?.since;
    if (term.since > finalDay) break;
    for (let date = subscriptionChargeOnOrAfter(term, term.since);
      date <= finalDay && (!nextTerm || date < nextTerm);
      date = subscriptionChargeOnOrAfter(term, shift(date, 1))) {
      const id = 'subscription-charge-' + record + '-' + date;
      const key = 'transaction:' + id;
      if (heads.has(key)) continue;
      const { title, amount, account, category, subcategory } = term;
      const value = { title, amount, account, category, subcategory, date, kind: 'expense', to: '', notes: '' };
      if (term.pocket) value.pocket = term.pocket;
      heads.set(key, [{ ...seed('transaction', id, value), at: date + 'T00:00:00.000Z' }]);
    }
  }
}

function daysSinceMonday(value) {
  return (asDate(value).getDay() + 6) % 7;
}

export function monthGrid(value) {
  const start = value.slice(0, 8) + '01';
  const end = dateInMonth(start, 31);
  const lastCell = shift(end, 6 - daysSinceMonday(end));
  const days = [];
  for (let date = shift(start, -daysSinceMonday(start)); date <= lastCell; date = shift(date, 1)) days.push(date);
  return { start, end, days };
}

export function rangeFor(preset, end = day(), payDay = defaultPayDay) {
  const monthStart = end.slice(0, 8) + '01';
  if (preset === 'cycle') {
    const thisPayDate = dateInMonth(monthStart, payDay);
    // Keep the chosen day across months and start on the last day when the month is shorter.
    const previousMonth = shift(monthStart, -1).slice(0, 8) + '01';
    const start = thisPayDate <= end ? thisPayDate : dateInMonth(previousMonth, payDay);
    return { start, end };
  }
  const start = ({
    '30': () => shift(end, -29),
    '90': () => shift(end, -89),
    month: () => monthStart
  })[preset]();
  return { start, end };
}

export function inRange(entries, { start, end }) {
  return entries.filter(item => item.date >= start && item.date <= end);
}

// Only the fee is spending. Keep the transfer ID so editing the expense opens the whole movement.
export function cashFlowEntry(entry) {
  if (entry.kind !== 'transfer') return entry;
  if (!entry.fee) return null;
  const { fee, ...movement } = entry;
  return { ...movement, title: 'Transfer fee · ' + entry.title, kind: 'expense', amount: fee, to: '' };
}

export function lastFeeCategory(operations, data) {
  let latest;
  for (const op of operations) {
    if (op.type !== 'transaction' || !op.value?.fee) continue;
    if (!latest || op.at > latest.at || (op.at === latest.at && op.id > latest.id)) latest = op;
  }
  if (!latest) return {};
  const { category, subcategory } = latest.value;
  const group = data.category.get(category);
  const sub = data.subcategory.get(subcategory);
  if (!group || group.archived || categoryKind(group) !== 'expense') return {};
  return { category, subcategory: sub && !sub.archived && sub.category === category ? subcategory : '' };
}

export function flow(entries) {
  return entries.reduce((result, item) => {
    const movement = cashFlowEntry(item);
    if (movement) result[movement.kind] += movement.amount;
    return result;
  }, { expense: 0, income: 0 });
}

export function chartBuckets(entries, range) {
  const buckets = [];
  for (let start = shift(range.start, -daysSinceMonday(range.start)); start <= range.end; start = shift(start, 7)) {
    const end = shift(start, 6);
    const includedFrom = start < range.start ? range.start : start;
    const includedTo = end > range.end ? range.end : end;
    buckets.push({
      start, end, includedFrom, includedTo,
      ...flow(inRange(entries, { start: includedFrom, end: includedTo }))
    });
  }
  return buckets;
}

export function orderedTransactions(data) {
  return [...data.transaction.values()].sort((a, b) => b.date.localeCompare(a.date) ||
    data.heads.get('transaction:' + b.id)[0].at.localeCompare(data.heads.get('transaction:' + a.id)[0].at) || a.title.localeCompare(b.title));
}

function csvCell(value) {
  let text = String(value ?? '');
  if (typeof value !== 'number' && /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}

export function movementCsv(data) {
  const rows = [['Date', 'Description', 'Type', 'Amount', 'Currency', 'From account', 'To account', 'Category', 'Subcategory', 'Notes', 'ID', 'From pocket', 'To pocket']];
  for (const item of orderedTransactions(data)) {
    const account = data.account.get(item.account)?.name ?? '';
    rows.push([item.date, item.title, item.kind, item.kind === 'expense' ? -item.amount / 100 : item.amount / 100, 'EUR',
      item.kind === 'income' ? '' : account, item.kind === 'income' ? account : data.account.get(item.to)?.name ?? '',
      item.fee ? '' : data.category.get(item.category)?.name, item.fee ? '' : data.subcategory.get(item.subcategory)?.name, item.notes, item.id,
      item.kind === 'income' ? '' : pocketName(data, item.pocket),
      pocketName(data, item.kind === 'income' ? item.pocket : item.toPocket)]);
    if (item.fee) {
      const fee = cashFlowEntry(item);
      rows.push([fee.date, fee.title, fee.kind, -fee.amount / 100, 'EUR', account, '',
        data.category.get(fee.category)?.name, data.subcategory.get(fee.subcategory)?.name, fee.notes, fee.id + '-fee', pocketName(data, item.pocket), '']);
    }
  }
  return '\uFEFF' + rows.map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

const identifier = value => typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,119}$/i.test(value);
const bounded = (value, max) => typeof value === 'string' && value.length <= max;
const required = (value, max) => bounded(value, max) && value.trim().length > 0;
const validDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) &&
  new Date(value).toISOString().slice(0, 10) === value;
const validSubscriptionDate = value => validDate(value) && value >= '1900-01-01' && value <= '9998-12-31';
const validAmount = value => Number.isSafeInteger(value) && Math.abs(value) <= maximumCents;
const validRef = value => value === '' || identifier(value);
const invalidFormat = () => new Error('This file contains an invalid Milo record or uses an unsupported format.');

function cleanOperation(op) {
  if (!op || !identifier(op.id) || op.id.startsWith('seed-') || !recordTypes.includes(op.type) || !identifier(op.record) ||
    !Array.isArray(op.parents) || !op.parents.every(identifier) || new Set(op.parents).size !== op.parents.length || op.parents.includes(op.id) ||
    typeof op.at !== 'string' || !Number.isFinite(Date.parse(op.at)) || new Date(op.at).toISOString() !== op.at) throw invalidFormat();
  const v = op.value;
  let value;
  if (['account', 'category', 'subcategory', 'transaction', 'holding', 'pocket'].includes(op.type) && v === null) value = null;
  else if (!v || typeof v !== 'object') throw invalidFormat();
  else if (op.type === 'pocket') {
    const { account, name, icon, color, goal, archived } = v;
    if (!identifier(account) || !required(name, 70) || !pocketIcons.includes(icon) || !accountColors.includes(color) ||
      !validAmount(goal) || goal < 0 || typeof archived !== 'boolean') throw invalidFormat();
    value = { account, name, icon, color, goal, archived };
  } else if (op.type === 'pocketMove') {
    const { account, from, to, amount, date } = v;
    if (!identifier(account) || !validRef(from) || !validRef(to) || from === to ||
      !validAmount(amount) || amount <= 0 || !validDate(date) || op.parents.length || op.record !== op.id) throw invalidFormat();
    value = { account, from, to, amount, date };
  } else if (op.type === 'transaction') {
    const fee = v.fee === undefined ? 0 : v.fee;
    if (!validAmount(fee) || fee < 0 || (fee && v.kind !== 'transfer')) throw invalidFormat();
    const categorized = v.kind === 'expense' || fee > 0;
    if (!kinds.includes(v.kind) || !validAmount(v.amount) || v.amount <= 0 || !identifier(v.account) || !validRef(v.to) ||
      !validRef(v.category) || !validRef(v.subcategory) || !validDate(v.date) || !required(v.title, 120) || !bounded(v.notes, 2000) ||
      (v.kind === 'income' ? v.subcategory && !v.category : categorized ? !v.category || !v.subcategory : v.category || v.subcategory) ||
      (v.kind === 'transfer' ? !v.to || v.to === v.account : v.to)) throw invalidFormat();
    const { title, kind, amount, account, to, category, subcategory, date, notes } = v;
    value = { title, kind, amount, account, to, category, subcategory, date, notes };
    if (fee) value.fee = fee;
    if (!validRef(v.pocket ?? '') || !validRef(v.toPocket ?? '') || (v.toPocket && !to)) throw invalidFormat();
    if (v.pocket) value.pocket = v.pocket;
    if (v.toPocket) value.toPocket = v.toPocket;
  } else if (op.type === 'subscription') {
    if (op.record.length > 64 || (v.ended !== '' && !validSubscriptionDate(v.ended)) ||
      !Array.isArray(v.terms) || !v.terms.length) throw invalidFormat();
    const terms = v.terms.map((term, index) => {
      if (!term || typeof term !== 'object') throw invalidFormat();
      const { since, first, cadence, title, amount, account, category, subcategory } = term;
      if (!validSubscriptionDate(since) || !validSubscriptionDate(first) || (index && since <= v.terms[index - 1].since) ||
        !Object.hasOwn(subscriptionCadences, cadence) || !required(title, 120) || !validAmount(amount) || amount <= 0 ||
        !identifier(account) || !identifier(category) || !identifier(subcategory)) throw invalidFormat();
      if (!validRef(term.pocket ?? '')) throw invalidFormat();
      return { since, first, cadence, title, amount, account, category, subcategory, ...(term.pocket && { pocket: term.pocket }) };
    });
    value = { terms, ended: v.ended };
  } else if (op.type === 'holding') {
    const { name, pair, quantity, cost, account, bookValue, cryptoAccount = '' } = v;
    if (!required(name, 70) || !validMarketPair(pair) || typeof quantity !== 'string' || quantityFromInput(quantity) !== quantity ||
      (cost !== null && (!validAmount(cost) || cost < 0)) || !validRef(account) || !validAmount(bookValue) ||
      bookValue < 0 || (!account && bookValue !== 0) || !validRef(cryptoAccount) ||
      (cryptoAccount && cryptoAccount === account)) throw invalidFormat();
    value = { name, pair, quantity, cost, account, bookValue };
    if (cryptoAccount) value.cryptoAccount = cryptoAccount;
  } else {
    if (!required(v.name, 70) || typeof v.archived !== 'boolean') throw invalidFormat();
    const { name, archived } = v;
    if (op.type === 'account' && accountTypes.includes(v.kind) && accountColors.includes(v.color) && validAmount(v.opening) &&
      (v.kind !== cryptoAccountType || v.opening === 0)) {
      value = { name, kind: v.kind, color: v.color, opening: v.opening, archived };
    } else if (op.type === 'category' && colors.includes(v.color) && ['home', 'coffee', 'train', 'sparkle', 'bag', 'heart', 'tag'].includes(v.icon)) {
      if (v.kind !== undefined && v.kind !== 'income' && v.kind !== 'expense') throw invalidFormat();
      value = { name, color: v.color, icon: v.icon, archived };
      if (v.kind === 'income') value.kind = 'income';
    } else if (op.type === 'subcategory' && identifier(v.category)) {
      value = { name, category: v.category, archived };
    } else throw invalidFormat();
  }
  return { id: op.id, type: op.type, record: op.record, parents: [...op.parents].sort(), at: op.at, value };
}

export function readDocument(doc, format) {
  if (!doc || doc.format !== format || doc.version !== version || !Array.isArray(doc.operations)) throw invalidFormat();
  return doc.operations.map(cleanOperation);
}

export function reconcile(current, additions) {
  // Imports and sync retries can replay revisions. Each ID must always identify the same contents.
  const all = new Map(current.map(op => [op.id, op]));
  const inserted = [];
  for (const raw of additions) {
    const op = cleanOperation(raw);
    const existing = all.get(op.id);
    if (existing && JSON.stringify(cleanOperation(existing)) !== JSON.stringify(op)) {
      throw new Error('A record ID is already in use with different contents. No changes were imported.');
    }
    if (!existing) { all.set(op.id, op); inserted.push(op); }
  }
  if (!inserted.length) return inserted;
  const graph = new Map([...seedOps, ...all.values()].map(op => [op.id, op]));
  // Check known references even when Drive delivers a category after its transactions.
  const owners = new Map();
  const cryptoAccounts = new Set();
  const groups = new Map();
  const parents = new Map();
  for (const op of graph.values()) {
    if (!op.value) continue;
    if (op.type === 'account' && op.value.kind === cryptoAccountType) cryptoAccounts.add(op.record);
    if (op.type === 'pocket') {
      if (owners.has(op.record) && owners.get(op.record) !== op.value.account) throw invalidFormat();
      owners.set(op.record, op.value.account);
    }
    if (op.type === 'category') {
      const kind = categoryKind(op.value);
      if (groups.has(op.record) && groups.get(op.record) !== kind) throw invalidFormat();
      groups.set(op.record, kind);
    }
    if (op.type === 'subcategory') parents.set(op.record, op.value.category);
  }
  function checkPocket(id, account) {
    if (id && (cryptoAccounts.has(account) || (owners.has(id) && owners.get(id) !== account))) throw invalidFormat();
  }
  function checkGroup({ category, subcategory, kind, pocket, account, toPocket, to }) {
    checkPocket(pocket, account);
    checkPocket(toPocket, to);
    if (groups.has(category) && groups.get(category) !== (kind === 'income' ? 'income' : 'expense')) throw invalidFormat();
    if (parents.has(subcategory) && parents.get(subcategory) !== category) throw invalidFormat();
  }
  for (const op of all.values()) {
    if (op.type === 'pocket' && op.value) checkPocket(op.record, op.value.account);
    if (op.type === 'pocketMove') {
      checkPocket(op.value.from, op.value.account);
      checkPocket(op.value.to, op.value.account);
    }
    if (op.type === 'transaction' && op.value) checkGroup(op.value);
    if (op.type === 'subscription') op.value.terms.forEach(checkGroup);
  }
  const counts = new Map();
  const children = new Map();
  for (const op of all.values()) {
    // A Drive batch can arrive before its parents. Validate known links as they become available.
    const resolved = op.parents.filter(id => graph.has(id));
    counts.set(op.id, resolved.filter(id => all.has(id)).length);
    for (const id of resolved) {
      const parent = graph.get(id);
      if (parent.record !== op.record || parent.type !== op.type) throw invalidFormat();
      if (!children.has(id)) children.set(id, []);
      children.get(id).push(op.id);
    }
  }
  const ready = [...counts].filter(([, count]) => count === 0).map(([id]) => id);
  for (let i = 0; i < ready.length; i++) {
    for (const id of children.get(ready[i]) ?? []) {
      counts.set(id, counts.get(id) - 1);
      if (counts.get(id) === 0) ready.push(id);
    }
  }
  if (ready.length !== all.size) throw invalidFormat();
  return inserted;
}

export function backup(operations, quotes = {}) {
  const data = viewOf([...seedOps, ...operations]);
  const { accountValues } = portfolioOf(data.holding, balances(data), quotes, data.account);
  const pocketBalances = new Map();
  for (const { account } of data.pocket.values()) {
    if (pocketBalances.has(account)) continue;
    const book = pocketBook(data, account);
    pocketBalances.set(account, new Map([...book].map(([id, row]) => [id, row.balance])));
  }
  return {
    format: 'ledger-backup', version, exportedAt: new Date().toISOString(), currency: 'EUR',
    accounts: [...data.account.values()].map(a => ({ ...a, balanceCents: accountValues.get(a.id) })),
    pockets: [...data.pocket.values()].map(p => ({ ...p, balanceCents: pocketBalances.get(p.account).get(p.id) })),
    pocketMoves: [...data.pocketMove.values()],
    categories: [...data.category.values()], subcategories: [...data.subcategory.values()],
    transactions: orderedTransactions(data), holdings: [...data.holding.values()], subscriptions: [...data.subscription.values()], operations
  };
}
