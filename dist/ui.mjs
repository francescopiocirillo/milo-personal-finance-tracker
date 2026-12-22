import { cryptoAccountType, quoteLifetime } from './investments.mjs';
import { pocketName, pocketBook, uncategorizedIncome, categoryKind, asDate, balances, cashFlowEntry, chartBuckets, day, defaultPayDay, euros, flow, inRange, monthGrid, orderedTransactions, overviewPeriods, rangeFor, subscriptionCadences, subscriptionMonths, subscriptionNextCharge, isSubscriptionCharge } from './model.mjs';

export const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

const paths = {
  car: '<path d="M3 16v-5l3-6h12l3 6v5H3Zm0-5h18M5 16v3m14-3v3M7 13.5h1m8 0h1"/>',
  umbrella: '<path d="M2 12a10 10 0 0 1 20 0H2Zm10 0v7a2 2 0 0 1-4 0M12 2V1"/>',
  plane: '<path d="m3 13 7-5V4a2 2 0 0 1 4 0v4l7 5v2l-7-2v5l2 2v1l-4-1-4 1v-1l2-2v-5l-7 2Z"/>',
  grid: '<rect x="3.5" y="3.5" width="7" height="7" rx="1"/><rect x="13.5" y="3.5" width="7" height="7" rx="1"/><rect x="3.5" y="13.5" width="7" height="7" rx="1"/><rect x="13.5" y="13.5" width="7" height="7" rx="1"/>',
  list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  wallet: '<path d="M20 8V5a1 1 0 0 0-1.3-1L5.5 7A2.8 2.8 0 0 0 3 10v8a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-2m-16-8h14a2 2 0 0 1 2 2v2"/><path d="M21 12h-5a2 2 0 0 0 0 4h5a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1Z"/>',
  bank: '<path d="M3 9h18L12 3 3 9Zm1 12h16M6 17v-5m6 5v-5m6 5v-5"/>',
  tag: '<path d="M20.7 13.3 13 21l-9-9V4h8l8.7 8.7a.4.4 0 0 1 0 .6ZM8.1 8.1h.01"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .4 1.9l.1.1-2 2-.1-.1a1.7 1.7 0 0 0-1.9-.4 1.7 1.7 0 0 0-1 1.5v.1h-2.8v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.4l-.1.1-2-2 .1-.1a1.7 1.7 0 0 0 .4-1.9 1.7 1.7 0 0 0-1.5-1.1h-.1v-2.8h.1a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.4-1.9l-.1-.1 2-2 .1.1a1.7 1.7 0 0 0 1.9.4 1.7 1.7 0 0 0 1.1-1.5v-.1h2.8v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.4l.1-.1 2 2-.1.1a1.7 1.7 0 0 0-.4 1.9 1.7 1.7 0 0 0 1.5 1h.1v2.8h-.1a1.7 1.7 0 0 0-1.5 1.1Z" transform="translate(-1.5 -.45)"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>',
  calendar: '<rect x="4" y="5" width="16" height="16" rx="2"/><path d="M8 3v4m8-4v4M4 10h16"/>',
  coins: '<circle cx="9" cy="9" r="5.5"/><path d="M13.5 8a6 6 0 1 1-5.7 6.6M9 7v4"/>',
  down: '<path d="M7 6h11v11M18 6 6 18" transform="rotate(90 12 12)"/>',
  up: '<path d="M6 17 18 5m-8 0h8v8"/>',
  transfer: '<path d="M4 8h15m-4-4 4 4-4 4m5 4H5m4-4-4 4 4 4"/>',
  cloud: '<path d="M7 18a4.5 4.5 0 1 1 .8-8.9 5.2 5.2 0 0 1 10.1 1.2h.3a3.9 3.9 0 0 1 0 7.7Z"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  coffee: '<path d="M4 8h12v5a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V8Zm12 1h2a2 2 0 0 1 0 4h-2M3 21h16M8 3v2m4-2v2"/>',
  home: '<path d="m3 10 9-7 9 7M5 9v11h14V9M10 20v-6h4v6"/>',
  train: '<rect x="5" y="3" width="14" height="15" rx="4"/><path d="M5 11h14M9 15h.01M15 15h.01M8 18l-2 3m10-3 2 3"/>',
  sparkle: '<path d="M12 2.5 14.5 9.5 21.5 12 14.5 14.5 12 21.5 9.5 14.5 2.5 12 9.5 9.5 12 2.5Z"/>',
  bag: '<path d="M5 8h14l1.5 13h-17L5 8Zm4 2V6a3 3 0 0 1 6 0v4"/>',
  heart: '<path d="M20 5.5a4.5 4.5 0 0 0-6.4 0L12 7l-1.6-1.5A4.5 4.5 0 0 0 4 12l8 8 8-8a4.5 4.5 0 0 0 0-6.5Z"/>',
  card: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18m-14 5h4"/>',
  cash: '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.01M18 12h.01"/>',
  safe: '<rect x="3.5" y="4.5" width="17" height="14" rx="2"/><path d="M7.5 18.5V21m9-2.5V21M7 9v5"/><circle cx="14" cy="11.5" r="2.5"/>',
  lab: '<path d="M9 3h6m-5 0v6l-5 8a2 2 0 0 0 1.7 3h10.6a2 2 0 0 0 1.7-3l-5-8V3M8 14h8"/>',
  search: '<circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5 5"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  edit: '<path d="m14 6 4 4M4 20l5-1 11-11a1.4 1.4 0 0 0 0-2l-2-2a1.4 1.4 0 0 0-2 0L5 15l-1 5Z"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',
  upload: '<path d="M12 15V3m-5 5 5-5 5 5M4 16v4h16v-4"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/>',
  repeat: '<path d="m16 2 4 4-4 4M20 6H7a4 4 0 0 0-4 4v1m5 11-4-4 4-4m-4 4h13a4 4 0 0 0 4-4v-1"/>',
  refresh: '<path d="M20 9a8 8 0 1 0 .1 5m.9-10v5h-5"/>',
  phone: '<rect x="7" y="3" width="10" height="18" rx="2"/><path d="M11 17h2"/>',
  archive: '<path d="M5 8v12h14V8M3 4h18v4H3zm6 8h6"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5"/>',
  alert: '<path d="M12 3 2.6 20h18.8L12 3Zm0 6v5m0 3h.01"/>',
  eye: '<path d="M2 12s4-6.5 10-6.5S22 12 22 12s-4 6.5-10 6.5S2 12 2 12Z"/><circle cx="12" cy="12" r="2.5"/>',
  eyeOff: '<path d="m3 3 18 18M10.7 5.6a9 9 0 0 1 1.3-.1c5.9 0 10 6.5 10 6.5a18 18 0 0 1-3.1 3.4M6.5 6.9A18.4 18.4 0 0 0 2 12s4.6 6.5 10 6.5a9.5 9.5 0 0 0 4.7-1.4m-6.5-6.9a2.5 2.5 0 0 0 3.6 3.6"/>'
};
export const icon = (name, size = 18) => '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (paths[name] ?? paths.tag) + '</svg>';
export const emblem = '<svg width="23" height="23" viewBox="0 0 48 48" fill="none" aria-hidden="true"><path d="M10 11h12c5 0 8 3.5 8 8v19H18c-4.5 0-8-3.5-8-8V11Z" fill="currentColor"/><path d="M38 12h-3v26h-2v3h5V12Z" fill="currentColor"/><path d="M15 19h8m-8 5h8" stroke="#dce8cb" stroke-width="2" stroke-linecap="round"/></svg>';

export const pages = [['overview', 'Overview', 'grid'], ['transactions', 'Transactions', 'list'],
  ['accounts', 'Accounts', 'wallet'], ['crypto', 'Crypto', 'coins'], ['categories', 'Categories', 'tag'], ['settings', 'Settings', 'settings']];
export const calendarRoute = 'transactions/calendar';
export const subscriptionsRoute = 'transactions/subscriptions';
export const labels = Object.fromEntries(pages.map(([id, label]) => [id, label]));
const workspacePages = pages.filter(([id]) => id !== 'settings');
export const titleFor = { pocket: 'Pocket', account: 'Account', category: 'Category', subcategory: 'Subcategory', transaction: 'Transaction', holding: 'Holding', subscription: 'Subscription' };
export const kindNames = { expense: 'Expense', income: 'Income', transfer: 'Transfer' };
const ordinal = new Intl.PluralRules('en', { type: 'ordinal' });
const ordinals = { one: 'st', two: 'nd', few: 'rd', other: 'th' };
const spendColors = ['#54755c', '#bb9456', '#658b9b', '#a17074', '#8676a2', '#81936d', '#737e87', '#ab765e'];
const dateFormat = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });
const longDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const monthFormat = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' });
const calendarDateFormat = new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
const compactAmount = new Intl.NumberFormat('en-IE', { notation: 'compact', maximumFractionDigits: 2 });
const weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const shortDate = value => dateFormat.format(asDate(value));
export const displayDate = value => longDate.format(asDate(value));

// The native picker stays interactive, while the visible touch field can shrink independently.
export const dateCaption = value => value ? value.split('-').reverse().join('/') : 'dd/mm/yyyy';

export function dateControl(value, attributes) {
  return '<span class="date-control"><input type="date" ' + attributes + ' value="' + escape(value) + '">' +
    '<span class="date-face" aria-hidden="true"><span>' + escape(dateCaption(value)) + '</span>' +
    icon('calendar', 16) + '</span></span>';
}

export function button(text, action, { type = 'secondary', symbol, attrs = '' } = {}) {
  return '<button type="button" class="button ' + type + '" data-action="' + action + '" ' + attrs + '>' + (symbol ? icon(symbol, 17) : '') + '<span>' + escape(text) + '</span></button>';
}

export function link(text, path) {
  return '<a class="text-link" href="#' + path + '">' + escape(text) + '</a>';
}

export function badge(symbol, color, size = '') {
  return '<span class="badge ' + escape(color) + ' ' + size + '">' + icon(symbol) + '</span>';
}

export function accountIcon(kind) {
  return ({ Checking: 'bank', Savings: 'safe', Cash: 'cash', Credit: 'card', Prepaid: 'card', Welfare: 'heart', [cryptoAccountType]: 'coins' })[kind] ?? 'wallet';
}

function driveShortcut(online, { configured, connected, busy }) {
  if (!configured) return '';
  const label = !online ? 'Google Drive offline' : busy ? (connected ? 'Syncing Google Drive' : 'Connecting to Google Drive') :
    connected ? 'Sync Google Drive now' : 'Connect Google Drive';
  return '<button type="button" class="icon-button drive-shortcut' + (connected ? ' connected' : '') + '" id="drive-shortcut" ' +
    'data-action="' + (connected ? 'sync' : 'connect') + '" aria-label="' + label + '" title="' + label + '"' +
    (!online || busy ? ' aria-disabled="true"' : '') + '>' + icon(connected ? 'refresh' : 'cloud', 22) + '</button>';
}

export function chrome(page, demo, driveLine, online, drive = {}) {
  const compactLabels = { transactions: 'Activity' };
  const links = (mobile = false) => workspacePages.map(([id, label, name]) =>
    '<a href="#' + id + '" class="nav-link" ' + (id === page ? 'aria-current="page"' : '') + '>' +
    icon(name) + '<span>' + (mobile ? compactLabels[id] ?? label : label) + '</span></a>').join('');
  const brand = '<a class="brand" href="#overview"><span class="brand-mark">' + emblem + '</span><span class="brand-name">Milo<small>Personal finance</small></span></a>';
  return {
    sidebar: brand + '<nav class="side-nav" aria-label="Pages"><p class="side-label">Workspace</p>' + links() +
      '</nav><div class="side-footer"><a class="drive-card" href="#settings" data-action="drive-settings">' +
      '<span class="drive-icon">' + icon('cloud', 19) + '</span><span><strong>Google Drive</strong><small>' + escape(driveLine) + '</small></span>' + icon('chevron', 14) +
      '</a><div class="local-status"><i></i>' + (online ? 'Stored on this device' : 'Offline · changes saved locally') + '</div></div>',
    top: '<div class="mobile-brand">' + brand + '</div><div class="breadcrumb">' + icon('grid', 15) + '<span>Workspace</span>' + icon('chevron', 13) +
      '<strong>' + labels[page] + '</strong></div><div class="topbar-actions">' + (demo ? '' : driveShortcut(online, drive)) +
      '<a href="#settings" class="icon-button settings-link" aria-label="Settings" title="Settings"' +
      (page === 'settings' ? ' aria-current="page"' : '') + '>' + icon('settings', 23) + '</a></div>',
    mobile: links(true),
    demo: demo ? '<div class="demo-strip">' + icon('lab', 18) + '<span><strong>Sample data</strong><span>Explore Milo with an example workspace.</span></span>' + button('Use my data', 'personal', { type: 'demo-button' }) + '</div>' : ''
  };
}

export function pageHeading(title, caption, action = '') {
  return '<div class="page-heading"><div><h1>' + title + '</h1><p>' + caption + '</p></div>' + action + '</div>';
}

function balanceAmount(amount, hidden) {
  return hidden ? '<span aria-hidden="true">*****</span><span class="sr-only">Balance hidden</span>' : amount === null ? '—' : euros(amount);
}

function balanceToggle(label, visible, accountId = '', handler = 'toggle-balance') {
  const action = (visible ? 'Hide ' : 'Show ') + label;
  return '<button type="button" class="icon-button balance-toggle" data-action="' + handler + '" data-id="' + escape(accountId) +
    '" aria-label="' + escape(action) + '" title="' + escape(action) + '">' + icon(visible ? 'eyeOff' : 'eye', 18) + '</button>';
}

function metric(title, amount, iconName, color, caption, { first = false, hidden = false } = {}) {
  const indicator = first ? balanceToggle('total balance, income and expenses', !hidden) : badge(iconName, color, 'small');
  return '<article class="metric ' + (first ? 'metric-lead' : '') + '"><div class="metric-top"><h2>' + title + '</h2>' + indicator +
    '</div><div class="metric-value">' + balanceAmount(amount, hidden) + '</div><p>' + caption + '</p></article>';
}

function empty(symbol, title, caption, action = '') {
  return '<div class="empty">' + badge(symbol, 'green') + '<strong>' + title + '</strong><p>' + caption + '</p>' + action + '</div>';
}

function chart(data, range) {
  const buckets = chartBuckets(data, range);
  const max = Math.max(...buckets.flatMap(x => [x.income, x.expense]));
  const unit = 10 ** Math.floor(Math.log10(Math.max(100, max) / 4));
  const step = Math.ceil(Math.max(400, max) / 4 / unit) * unit;
  const ceiling = step * 4;
  const axis = val => val >= 100000 ? '€' + Number((val / 100000).toFixed(2)) + 'k' : '€' + val / 100;
  const bars = buckets.map(({ start, end, includedFrom, includedTo, income, expense }) => {
    const week = 'Mon ' + shortDate(start) + ' – Sun ' + shortDate(end);
    const included = start !== includedFrom || end !== includedTo ?
      'Included: ' + shortDate(includedFrom) + (includedFrom === includedTo ? '' : ' – ' + shortDate(includedTo)) : '';
    const summary = week + '. ' + (included ? included + '. ' : '') + 'Income ' + euros(income) + ', expenses ' + euros(expense);
    return '<div class="bar-group" tabindex="0" role="img" aria-label="' + escape(summary) + '">' +
      '<div class="bar-pair"><i class="income-bar" style="--height:' + (income ? Math.max(1.6, income / ceiling * 100) : 0) + '%"></i>' +
      '<i class="expense-bar" style="--height:' + (expense ? Math.max(1.6, expense / ceiling * 100) : 0) + '%"></i></div>' +
      '<div class="chart-date">' + shortDate(start) + '</div><div class="chart-tip" aria-hidden="true"><strong>' + week +
      '</strong>' + (included ? '<span>' + included + '</span>' : '') + '<span>Income ' + euros(income) + '</span><span>Expenses ' + euros(expense) + '</span></div></div>';
  }).join('');
  return '<div class="chart"><div class="axis" aria-hidden="true">' + [4, 3, 2, 1, 0].map(i => '<span>' + axis(i * step) + '</span>').join('') +
    '</div><div class="plot-scroll"><div class="plot" style="min-width:' + buckets.length * 52 + 'px"><div class="chart-lines" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>' +
    bars + '</div></div></div>';
}

function accountRow(item, totals, { large = false, balanceVisible = false } = {}) {
  const isCrypto = item.kind === cryptoAccountType;
  const privateBalance = item.kind === 'Checking' || item.kind === 'Savings' || isCrypto;
  const cents = totals.get(item.id);
  const amount = balanceAmount(cents, privateBalance && !balanceVisible);
  const detail = isCrypto ? (cents === null ? ' · Waiting for prices' : ' · Market value') : '';
  const addPocket = large && !item.archived && !isCrypto ?
    '<button type="button" class="pocket-add" data-action="new-pocket" data-account="' + escape(item.id) +
    '" aria-label="New pocket for ' + escape(item.name) + '"><span>' + icon('plus', 13) + 'Pocket</span></button>' : '';
  return '<div class="account-row"><div class="account-entry">' + badge(accountIcon(item.kind), item.color) +
    '<div class="entry-text"><button type="button" class="account-name" data-action="' + (large ? 'edit-record' : 'account-history') +
    '" data-type="account" data-id="' + escape(item.id) + '"><strong>' + escape(item.name) + '</strong></button>' +
    '<div class="account-meta"><small>' + item.kind + detail + (item.archived ? ' · Archived' : '') +
    '</small>' + addPocket + '</div></div><strong class="account-amount">' + amount + '</strong>' +
    (large && !privateBalance ? icon('chevron', 16) : '') + '</div>' +
    (privateBalance ? balanceToggle('balance for ' + item.name, balanceVisible, item.id) : '') + '</div>';
}

function entryCategory(entry, data) {
  if (entry.kind === 'income' && !entry.category) return { name: 'Income', sub: '', icon: 'up', color: 'green' };
  if (entry.kind === 'transfer') {
    const from = data.account.get(entry.account)?.kind;
    const to = data.account.get(entry.to)?.kind;
    if (to === cryptoAccountType) return { name: 'Crypto purchase', sub: '', icon: 'coins', color: 'slate' };
    if (from === cryptoAccountType) return { name: 'Crypto sale', sub: '', icon: 'coins', color: 'slate' };
    return { name: 'Transfer', sub: '', icon: 'transfer', color: 'blue' };
  }
  const category = data.category.get(entry.category);
  return { name: category?.name ?? 'Unknown category', sub: data.subcategory.get(entry.subcategory)?.name ?? '', icon: category?.icon ?? 'tag', color: category?.color ?? 'slate' };
}

export function transactionTable(entries, data) {
  return '<table class="transactions-table"><thead><tr><th scope="col">Transaction</th><th scope="col">Category</th><th scope="col">Account</th><th scope="col">Date</th><th scope="col">Amount</th><th scope="col"><span class="sr-only">Edit</span></th></tr></thead><tbody>' +
    entries.map(entry => {
      const cat = entryCategory(entry, data);
      const account = data.account.get(entry.account)?.name ?? 'Unknown account';
      const to = data.account.get(entry.to)?.name ?? 'Unknown account';
      const amount = (entry.kind === 'expense' ? '−' : entry.kind === 'income' ? '+' : '') + euros(entry.amount);
      const fee = entry.fee ? '<small class="entry-fee">Fee ' + euros(entry.fee) + '</small>' : '';
      const source = account + (entry.pocket ? ' · ' + (pocketName(data, entry.pocket) ?? 'Pending') : '');
      const where = entry.kind === 'transfer' ? source + ' → ' + to +
        (entry.toPocket ? ' · ' + (pocketName(data, entry.toPocket) ?? 'Pending') : '') : source;
      const recurring = isSubscriptionCharge(entry.id) ? '<span class="recurring-mark" title="Subscription charge">' +
        icon('repeat', 13) + '<span class="sr-only">Subscription charge</span></span>' : '';
      return '<tr><td><button class="entry-button" type="button" data-action="edit-record" data-type="transaction" data-id="' + escape(entry.id) +
        '">' + badge(cat.icon, cat.color) + '<span class="entry-text"><strong>' + escape(entry.title) + recurring + '</strong><small class="mobile-date">' +
        shortDate(entry.date) + ' · ' + escape(cat.sub || cat.name) + '</small></span></button></td><td><span class="tag ' + escape(cat.color) + '" title="' +
        escape(cat.name) + '">' + escape(cat.sub || cat.name) + '</span></td><td class="entry-account">' + escape(where) + '</td><td class="entry-date">' +
        displayDate(entry.date) + '</td><td class="entry-amount ' + entry.kind + '">' + amount + fee + '</td><td><button type="button" class="icon-button row-edit" title="Edit transaction" aria-label="Edit ' +
        escape(entry.title) + '" data-action="edit-record" data-type="transaction" data-id="' + escape(entry.id) + '">' + icon('chevron', 15) + '</button></td></tr>';
    }).join('') + '</tbody></table>';
}

function categoryPanel(data, entries, total, selectedCategory, kind) {
  const income = kind === 'income';
  const label = income ? 'income' : 'expenses';
  const heading = '<div class="panel-heading"><div><h2>' + (income ? 'Income' : 'Spending') +
    ' by category</h2><p>Share of ' + label + ' in this period</p></div>' +
    '<div class="tabs" role="group" aria-label="Category breakdown">' +
    ['expense', 'income'].map(key => button(key === 'income' ? 'Income' : 'Expenses', 'breakdown-kind', {
      type: 'tab', attrs: 'data-kind="' + key + '" aria-pressed="' + (key === kind) + '"'
    })).join('') + '</div></div>';
  if (!total) return '<section class="panel spending">' + heading + empty('tag', 'No ' + label + ' in this period',
    (income ? 'Income' : 'Expenses') + ' will appear here by category.') + '</section>';
  const byCategory = new Map();
  for (const entry of entries) {
    if (entry.kind !== kind) continue;
    const key = entry.category || uncategorizedIncome;
    byCategory.set(key, (byCategory.get(key) ?? 0) + entry.amount);
  }
  const breakdown = [...byCategory].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([id, amount], index) => ({
    id, amount, share: amount / total * 100, name: id === uncategorizedIncome ? 'Uncategorized' : data.category.get(id)?.name ?? 'Unknown category', color: spendColors[index % spendColors.length]
  }));
  const selected = breakdown.find(item => item.id === selectedCategory);
  const displayShare = share => (share < 0.1 ? '<0.1' : Number(share.toFixed(1))) + '%';
  let offset = 0;
  const segments = breakdown.map(item => {
    const circle = '<circle class="spend-slice' + (item === selected ? ' selected' : '') + '" data-action="select-spending" data-id="' + escape(item.id) +
      '" cx="60" cy="60" r="48" pathLength="100" stroke="' + item.color + '" stroke-dasharray="' + item.share + ' 100" stroke-dashoffset="' +
      (-offset) + '"><title>' + escape(item.name + ' · ' + displayShare(item.share)) + '</title></circle>';
    offset += item.share;
    return circle;
  }).join('');
  const rows = breakdown.map(item => '<button type="button" class="spend-row" data-action="select-spending" data-id="' + escape(item.id) +
    '" aria-pressed="' + (item === selected) + '"><i style="--slice:' + item.color + '" aria-hidden="true"></i><span class="spend-name">' + escape(item.name) +
    '</span><strong>' + euros(item.amount) + '</strong><span class="spend-share">' + escape(displayShare(item.share)) + '</span></button>').join('');
  return '<section class="panel spending">' + heading + '<div class="spend-body"><div class="donut' + (selected ? ' has-selection' : '') +
    '"><svg viewBox="0 0 120 120" aria-hidden="true"><circle class="spend-ring" cx="60" cy="60" r="48"/><g transform="rotate(-90 60 60)">' +
    segments + '</g></svg><div class="donut-label"><span>' + escape(selected?.name ?? 'Total ' + label) + '</span><strong>' +
    euros(selected?.amount ?? total) + '</strong>' + (selected ? '<small>' + escape(displayShare(selected.share)) + ' of ' + label + '</small>' : '') +
    '</div></div><div class="spend-list" aria-label="' + (income ? 'Income' : 'Expense') + ' categories">' + rows + '</div></div><div class="spend-footer">' +
    button(selected ? 'View transactions' : 'View ' + label, 'category-history', {
      type: 'quiet', attrs: 'data-id="' + escape(selected?.id ?? '') + '"'
    }) + '</div></section>';
}

function pocketWarning(data, hidden, visibleAccounts = new Set()) {
  // Budget balances include the full ledger, independent of the chart period.
  const owners = new Set([...data.pocket.values()].map(p => p.account));
  const links = [];
  for (const id of owners) {
    const account = data.account.get(id);
    if (!account || account.kind === cryptoAccountType) continue;
    const mask = hidden || pocketHidden(account, visibleAccounts);
    for (const row of pocketBook(data, id).values()) {
      if (row.balance >= 0) continue;
      links.push('<button type="button" data-action="pocket-history" data-account="' + escape(id) +
        '" data-id="' + escape(row.id) + '"><span>' + escape(account.name) + ' · <strong>' + escape(row.name) +
        '</strong></span><b>' + balanceAmount(row.balance, mask) + '</b>' + icon('chevron', 15) + '</button>');
    }
  }
  if (!links.length) return '';
  const title = links.length === 1 ? '1 pocket has a negative balance' : links.length + ' pockets have negative balances';
  return '<section class="pocket-alert" aria-labelledby="pocket-alert-title"><h2 id="pocket-alert-title">' +
    icon('alert', 17) + title + '</h2>' + links.join('') + '</section>';
}

export function overview(data, period, { payDay = defaultPayDay, selectedCategory = '', breakdownKind = 'expense', totalBalanceVisible = false, visibleAccountBalances, portfolio, cryptoVisible = false } = {}) {
  const entries = orderedTransactions(data);
  const range = rangeFor(period, undefined, payDay);
  const scoped = inRange(entries, range).map(cashFlowEntry).filter(Boolean);
  const { income, expense } = flow(scoped);
  const totalByAccount = portfolio?.accountValues ?? balances(data);
  const sortValue = item => totalByAccount.get(item.id) ?? Number.MIN_SAFE_INTEGER;
  const accounts = [...data.account.values()].sort((a, b) => a.archived - b.archived || sortValue(b) - sortValue(a));
  const hasHoldings = Boolean(portfolio?.positions.length);
  const total = hasHoldings && portfolio.value === null ? null : portfolio ? portfolio.cash + portfolio.value :
    [...totalByAccount.values()].reduce((sum, num) => sum + num, 0);
  const hidden = !totalBalanceVisible;
  const balanceCaption = hasHoldings ? total === null ? 'Waiting for crypto prices' : 'Account balances and crypto' :
    accounts.length + (accounts.length === 1 ? ' account in your ledger' : ' accounts in your ledger');
  const payControl = period === 'cycle' ? '<label class="cycle-control"><span>Starts on</span><select id="pay-day" aria-label="Pay cycle start day">' +
    Array.from({ length: 31 }, (_, i) => i + 1).map(value => option(value, value + ordinals[ordinal.select(value)], payDay)).join('') + '</select></label>' : '';
  const controls = '<div class="overview-controls"><label class="period-control">' + icon('calendar', 17) + '<span class="sr-only">Overview period</span><select id="overview-period">' +
    Object.entries(overviewPeriods).map(([id, label]) => option(id, label, period)).join('') + '</select></label>' + payControl + '</div>';
  const caption = period === 'cycle' ? 'Since ' + shortDate(range.start) : overviewPeriods[period];
  return pageHeading('Overview', 'Balances across your accounts and activity for the selected period.', controls) +
    '<div class="metrics">' + metric('Total balance', total, 'wallet', 'green', balanceCaption,
      { first: true, hidden }) +
    metric('Income', income, 'up', 'green', caption, { hidden }) +
    metric('Expenses', expense, 'down', 'gold', caption, { hidden }) + '</div>' +
    pocketWarning(data, hidden, visibleAccountBalances) +
    (hasHoldings ? cryptoOverview(portfolio, totalBalanceVisible, cryptoVisible) : '') +
    '<section class="panel cashflow"><div class="panel-heading"><div><h2>Weekly cash flow</h2><p>' + shortDate(range.start) + ' – ' + displayDate(range.end) +
    '</p></div><div class="legend"><span><i></i>Income</span><span><i></i>Expenses</span></div></div>' +
    (income || expense ? chart(scoped, range) + '<p class="chart-note">Weeks run Monday to Sunday. The first and last week include only dates in the selected period.</p>' :
      empty('list', 'No cash flow in this period', 'Income and expenses will appear here.')) + '</section>' +
    '<div class="overview-grid">' + categoryPanel(data, scoped, breakdownKind === 'income' ? income : expense, selectedCategory, breakdownKind) +
    '<section class="panel accounts-overview"><div class="panel-heading"><div><h2>Accounts</h2><p>Where your money lives</p></div>' + link('View all', 'accounts') + '</div>' +
    (accounts.length ? '<div class="account-list">' + accounts.slice(0, 4).map(item => accountRow(item, totalByAccount, { balanceVisible: visibleAccountBalances?.has(item.id) })).join('') + '</div>' :
      empty('wallet', 'Set up your first account', 'Add a bank account, savings, or cash wallet.', button('Add account', 'new-account', { symbol: 'plus' }))) + '</section></div>' +
    subscriptionOverview(data) +
    '<section class="panel overview-transactions"><div class="panel-heading"><div><h2>Recent transactions</h2><p>Your latest activity across accounts</p></div>' + link('View all', 'transactions') +
    '</div>' + (entries.length ? transactionTable(entries.slice(0, 5), data) :
    empty('list', 'No transactions yet', 'Add your first income, expense, or transfer.', button('New transaction', 'new-transaction', { symbol: 'plus' }))) + '</section>';
}

function cryptoOverview(portfolio, cashVisible, cryptoVisible) {
  return '<section class="panel portfolio-overview"><div class="portfolio-split">' +
    '<div><span>Account balances' + (portfolio.deducted ? ' after linked amounts' : '') + '</span><strong>' +
    balanceAmount(portfolio.cash, !cashVisible) + '</strong></div>' +
    '<div><span>Crypto value</span><strong>' + balanceAmount(portfolio.value, !cryptoVisible) + '</strong>' +
    (portfolio.lastChecked ? '<small>Last checked ' + quoteTime.format(Date.parse(portfolio.lastChecked)) + '</small>' : '') + '</div>' +
    '</div><div class="portfolio-tools">' + balanceToggle('crypto amounts', cryptoVisible, '', 'toggle-crypto') +
    link('View crypto', 'crypto') + '</div></section>';
}

const quoteTime = new Intl.DateTimeFormat('en-IE', { dateStyle: 'medium', timeStyle: 'short' });

function priceStatus(portfolio, { online, busy, error }) {
  const { lastChecked, positions } = portfolio;
  const time = lastChecked ? ' Last checked ' + quoteTime.format(Date.parse(lastChecked)) + '.' : '';
  if (!online) return (lastChecked ? 'Offline. Showing saved prices.' : 'Go online to load prices.') + time;
  if (busy) return 'Checking prices on Kraken…' + time;
  if (error) return error + time;
  if (!lastChecked) return 'Waiting for prices from Kraken.';
  if (positions.some(item => !item.quote)) return 'Some prices are unavailable.' + time;
  if (Date.now() - Date.parse(lastChecked) >= quoteLifetime) return 'Showing saved prices.' + time;
  return 'Prices from Kraken.' + time;
}

function holdingCard(item, accounts, visible) {
  const { id, name, pair, quantity, cost, quote, value, gain, account, cryptoAccount } = item;
  const accountId = cryptoAccount || account;
  const symbol = pair.split('/')[0];
  const concealed = '<span aria-hidden="true">*****</span><span class="sr-only">Amount hidden</span>';
  const unitPrice = quote?.price.includes('.') ? quote.price.replace(/0+$/, '').replace(/\.$/, '') : quote?.price;
  const fields = [
    ['Quantity', visible ? escape(quantity + ' ' + symbol) : concealed],
    ['Market price', unitPrice ? '€' + escape(unitPrice) : '—'],
    ['Cost', balanceAmount(cost, !visible)],
    ['Unrealized gain / loss', visible && gain > 0 ? '+' + euros(gain) : balanceAmount(gain, !visible)]
  ];
  return '<article class="panel holding-card"><div class="holding-head"><div class="holding-title">' + badge('coins', 'green') +
    '<div><h3>' + escape(name) + '</h3><span>' + escape(pair) + '</span></div></div>' +
    button('Edit', 'edit-holding', { type: 'quiet', attrs: 'data-id="' + escape(id) + '" aria-label="Edit ' + escape(name) + ' holding"' }) +
    '</div><strong class="holding-value">' + balanceAmount(value, !visible) + '</strong><dl class="holding-details">' +
    fields.map(([label, amount]) => '<div><dt>' + label + '</dt><dd>' + amount + '</dd></div>').join('') + '</dl>' +
    (accountId ? '<p class="holding-link">' + icon(cryptoAccount ? 'coins' : 'wallet', 14) +
      escape(accounts.get(accountId)?.name ?? 'Linked account unavailable') + '</p>' : '') + '</article>';
}

export function cryptoPage(portfolio, accounts, visible, prices) {
  const add = button('Add holding', 'add-holding', { type: 'primary', symbol: 'plus' });
  const heading = pageHeading('Crypto', 'Track your crypto holdings and see what they are worth in euros.', portfolio.positions.length ? add : '');
  if (!portfolio.positions.length) return heading + '<section class="panel">' +
    empty('coins', 'No holdings yet', 'Add Bitcoin, Ethereum, or another crypto with a EUR market on Kraken.', add) + '</section>';
  const refresh = button('Refresh prices', 'crypto-refresh', {
    symbol: 'refresh', attrs: !prices.online ? 'disabled' : prices.busy ? 'aria-disabled="true"' : ''
  });
  return heading + '<section class="panel investment-summary"><div class="panel-heading"><div><h2>Portfolio value</h2>' +
    '<p role="status">' + escape(priceStatus(portfolio, prices)) + '</p></div><div class="portfolio-tools">' +
    balanceToggle('crypto amounts', visible, '', 'toggle-crypto') + refresh +
    '</div></div><div class="investment-total">' + balanceAmount(portfolio.value, !visible) + '</div></section>' +
    '<div class="holding-grid" aria-label="Crypto holdings">' +
    portfolio.positions.map(item => holdingCard(item, accounts, visible)).join('') + '</div>';
}

function transactionViewLink(label, route, symbol) {
  return '<a href="#' + route + '" class="button secondary transaction-view-link" aria-label="' + label + '" title="' + label + '">' +
    icon(symbol, 17) + '<span>' + label + '</span></a>';
}

function subscriptionAnnualCost(subscriptions) {
  return subscriptions.reduce((sum, item) => {
    const term = item.terms.at(-1);
    return sum + term.amount * (12 / subscriptionMonths[term.cadence]);
  }, 0);
}

function subscriptionOverview(data) {
  const active = [...data.subscription.values()].filter(item => !item.ended);
  if (!active.length) return '';
  const count = active.length + (active.length === 1 ? ' active plan' : ' active plans');
  const monthly = euros(Math.round(subscriptionAnnualCost(active) / 12));
  return '<section class="panel overview-subscriptions"><div class="panel-heading"><div><h2>Subscriptions</h2><p>' + count +
    ' · ' + monthly + ' estimated per month</p></div>' + link('View all', subscriptionsRoute) + '</div></section>';
}

function subscriptionRow(item, data) {
  const { title, amount, cadence, account, category, subcategory } = item.terms.at(-1);
  const caption = [data.account.get(account)?.name ?? 'Account unavailable', data.category.get(category)?.name,
    data.subcategory.get(subcategory)?.name].filter(Boolean).join(' · ');
  const charge = item.ended ? 'Ended ' + displayDate(item.ended) : 'Next ' + displayDate(item.next);
  return '<div class="subscription-row">' + badge('repeat', 'green') + '<div class="subscription-title"><strong>' + escape(title) +
    '</strong><small>' + escape(caption) + '</small></div><div class="subscription-charge"><strong>' + euros(amount) +
    '</strong><small>' + subscriptionCadences[cadence] + ' · ' + charge + '</small></div>' +
    (item.ended ? '' : button('Edit', 'edit-subscription', { type: 'quiet', attrs: 'data-id="' + escape(item.id) +
      '" aria-label="Edit ' + escape(title) + ' subscription"' })) + '</div>';
}

export function subscriptionsPage(data) {
  const items = [...data.subscription.values()];
  const active = items.filter(item => !item.ended).map(item => ({ ...item, next: subscriptionNextCharge(item) }))
    .sort((a, b) => a.next.localeCompare(b.next) || a.terms.at(-1).title.localeCompare(b.terms.at(-1).title));
  const ended = items.filter(item => item.ended).sort((a, b) => b.ended.localeCompare(a.ended));
  const add = button('Add subscription', 'add-subscription', { type: 'primary', symbol: 'plus' });
  const actions = '<div class="transaction-page-actions">' + transactionViewLink('Back to transactions', 'transactions', 'list') +
    (active.length || ended.length ? add : '') + '</div>';
  const heading = pageHeading('Subscriptions', 'Track recurring expenses and see what is due next.', actions);
  const yearly = subscriptionAnnualCost(active);
  const summary = active.length ? '<div class="subscription-metrics">' +
    metric('Estimated monthly cost', Math.round(yearly / 12), 'repeat', 'green', 'Average across active plans') +
    metric('Estimated yearly cost', yearly, 'calendar', 'gold', 'Based on current plans') + '</div>' : '';
  return heading + summary + '<section class="panel subscription-panel">' + (active.length ?
    '<div class="panel-heading"><h2>Active subscriptions</h2></div>' + active.map(item => subscriptionRow(item, data)).join('') :
    empty('repeat', 'No active subscriptions', 'Add a recurring expense and Milo will include it when each charge is due.',
      active.length || ended.length ? '' : add)) + '</section>' +
    (ended.length ? '<details class="panel subscription-panel"><summary>Ended subscriptions</summary>' +
      ended.map(item => subscriptionRow(item, data)).join('') + '</details>' : '');
}

function calendarAmount(kind, amount) {
  if (!amount) return '';
  const sign = kind === 'income' ? '+' : '−';
  return '<span class="calendar-amount ' + kind + '"><span class="calendar-exact">' + sign + euros(amount) +
    '</span><span class="calendar-compact">' + sign + compactAmount.format(amount / 100) + '</span></span>';
}

export function calendarPage(data, selectedDate, today = day()) {
  const { start, end, days } = monthGrid(selectedDate);
  const entries = inRange(orderedTransactions(data), { start, end }).map(cashFlowEntry).filter(Boolean);
  const dailyEntries = new Map();
  for (const entry of entries) {
    if (!dailyEntries.has(entry.date)) dailyEntries.set(entry.date, []);
    dailyEntries.get(entry.date).push(entry);
  }
  const month = monthFormat.format(asDate(start));
  const totals = flow(entries);
  const cells = days.map(date => {
    const outside = date < start || date > end;
    const selected = date === selectedDate;
    const { income, expense } = flow(dailyEntries.get(date) ?? []);
    const label = calendarDateFormat.format(asDate(date)) + (outside ? '. Open ' + monthFormat.format(asDate(date)) :
      '. Income ' + euros(income) + '. Expenses ' + euros(expense));
    return '<button type="button" class="calendar-day' + (outside ? ' outside' : '') + '" data-action="select-calendar-day" data-date="' + date +
      '" aria-label="' + escape(label) + '" aria-pressed="' + selected + '" tabindex="' + (selected ? 0 : -1) + '"' +
      (date === today ? ' aria-current="date"' : '') + '><span class="calendar-number">' + Number(date.slice(-2)) +
      '</span><span class="calendar-amounts" aria-hidden="true">' + calendarAmount('income', income) + calendarAmount('expense', expense) + '</span></button>';
  }).join('');
  const selectedEntries = dailyEntries.get(selectedDate) ?? [];
  const selectedHeading = calendarDateFormat.format(asDate(selectedDate));
  const add = selectedDate <= today ? button('Add transaction', 'new-transaction', {
    symbol: 'plus', attrs: 'data-date="' + selectedDate + '"'
  }) : '';
  return pageHeading('Transactions', 'See income and expenses by day.') +
    '<section class="panel calendar-panel" aria-labelledby="calendar-month"><div class="panel-heading calendar-header"><h2 id="calendar-month">' + month +
    '</h2><div class="calendar-controls">' +
    button('Previous', 'calendar-month', { attrs: 'data-step="-1" aria-label="Previous month"' }) +
    button('Today', 'calendar-month', { attrs: 'data-step="0"' }) +
    button('Next', 'calendar-month', { attrs: 'data-step="1" aria-label="Next month"' }) +
    transactionViewLink('List view', 'transactions', 'list') +
    '</div></div><div class="calendar-totals" aria-label="Month totals"><span>Income <strong class="income">' + euros(totals.income) +
    '</strong></span><span>Expenses <strong class="expense">' + euros(totals.expense) +
    '</strong></span></div><div class="calendar-weekdays" aria-hidden="true">' +
    weekdays.map(name => '<span>' + name.slice(0, 3) + '</span>').join('') +
    '</div><div class="calendar-grid" role="group" aria-labelledby="calendar-month">' + cells + '</div></section>' +
    '<section class="panel calendar-details"><div class="panel-heading"><div><h2>' + selectedHeading + '</h2>' + (selectedEntries.length ?
      '<p>' + selectedEntries.length + (selectedEntries.length === 1 ? ' transaction' : ' transactions') + '</p>' : '') + '</div>' + add + '</div>' +
    (selectedEntries.length ? transactionTable(selectedEntries, data) : '<p class="calendar-empty">No income or expenses recorded for this day.</p>') +
    '</section>';
}

export function option(value, label, selected) {
  return '<option value="' + escape(value) + '"' + (value === selected ? ' selected' : '') + '>' + escape(label) + '</option>';
}

export function transactions(data, filters, results) {
  const search = '<label class="search-control">' + icon('search', 17) + '<span class="sr-only">Search transactions</span><input id="transaction-search" type="search" placeholder="Search transactions" value="' +
    escape(filters.search) + '"></label>';
  const accountSelect = '<label class="filter-field"><span>Account</span><select id="filter-account">' + option('', 'All accounts', filters.account) +
    [...data.account.values()].map(item => option(item.id, item.name, filters.account)).join('') + '</select></label>';
  const categorySelect = '<label class="filter-field"><span>Category</span><select id="filter-category">' + option('', 'All categories', filters.category) +
    ['expense', 'income'].filter(kind => !filters.kind || kind === (filters.kind === 'income' ? 'income' : 'expense')).map(kind =>
      '<optgroup label="' + (kind === 'income' ? 'Income' : 'Expenses') + '">' +
      (kind === 'income' ? option(uncategorizedIncome, 'Uncategorized', filters.category) : '') +
      [...data.category.values()].filter(item => categoryKind(item) === kind).map(item =>
        option(item.id, item.name, filters.category)).join('') + '</optgroup>').join('') + '</select></label>';
  const tools = '<div class="transaction-page-actions">' + transactionViewLink('Subscriptions', subscriptionsRoute, 'repeat') +
    button('Export CSV', 'csv', { symbol: 'download' }) + '</div>';
  return pageHeading('Transactions', 'Find, review, and edit your financial activity.', tools) +
    '<section class="panel list-panel"><div class="list-controls"><div class="list-controls-top"><div class="list-view-controls"><div class="tabs" aria-label="Transaction type">' +
    [['', 'All'], ['expense', 'Expenses'], ['income', 'Income'], ['transfer', 'Transfers']].map(([value, name]) =>
      button(name, 'filter-type', { type: 'tab', attrs: 'data-kind="' + value + '" aria-pressed="' + (value === filters.kind) + '"' })).join('') +
    '</div>' + transactionViewLink('Calendar', calendarRoute, 'calendar') + '</div>' +
    search + '</div><div class="filters">' + accountSelect + categorySelect +
    '<label class="filter-field date-filter"><span>From</span>' + dateControl(filters.from, 'id="filter-from"') + '</label>' +
    '<label class="filter-field date-filter"><span>To</span>' + dateControl(filters.to, 'id="filter-to"') + '</label>' +
    '<div class="clear-filters">' + (Object.values(filters).some(Boolean) ? button('Clear filters', 'clear-filters', { type: 'quiet' }) : '') +
    '</div></div></div><div id="transaction-results">' + results + '</div></section>';
}

export function transactionResults(entries, data, page, filtered) {
  const limit = 20;
  const total = entries.length;
  const current = Math.min(page, Math.max(0, Math.ceil(total / limit) - 1));
  if (!total) return filtered ? empty('search', 'No matching transactions', 'Try a different search or clear the filters.') :
    empty('list', 'No transactions yet', 'Add your first income, expense, or transfer.', button('New transaction', 'new-transaction', { symbol: 'plus' }));
  return transactionTable(entries.slice(current * limit, (current + 1) * limit), data) +
    '<div class="list-footer"><span>' + (current * limit + 1) + '–' + Math.min(total, (current + 1) * limit) + ' of ' + total + '</span><div>' +
    button('Previous', 'page-prev', { attrs: current === 0 ? 'disabled' : '' }) +
    button('Next', 'page-next', { attrs: (current + 1) * limit >= total ? 'disabled' : '' }) + '</div></div>';
}

export const pocketHidden = (account, visible) => ['Savings', 'Checking'].includes(account.kind) && !visible.has(account.id);

function pocketPanel(data, account, hidden, expanded) {
  const pockets = [...data.pocket.values()].filter(p => p.account === account.id);
  if (account.kind === cryptoAccountType || (account.archived && !pockets.length)) return '';
  const attrs = 'data-account="' + escape(account.id) + '"';
  const create = button('New pocket', 'new-pocket', { symbol: 'plus', type: 'quiet', attrs });
  const start = '<div class="pockets">';
  if (!pockets.length) return '<div class="pockets pockets-empty">' + create + '</div>';
  const open = expanded.has(account.id);
  const toggle = '<button class="pocket-toggle" type="button" data-action="toggle-pockets" ' + attrs +
    ' aria-expanded="' + open + '">' + icon('chevron', 15) + ' Pockets <small>' +
    pockets.filter(p => !p.archived).length + '</small></button>';
  if (!open) return start + toggle + '</div>';
  const book = pocketBook(data, account.id);
  const rows = [...book.values()].sort((a,b) => Number(!a.id) - Number(!b.id) || a.name.localeCompare(b.name));
  const negative = rows.some(row => row.balance < 0);
  const bar = hidden || negative ? '' : '<div class="pocket-bar" aria-hidden="true">' +
    rows.filter(row => row.balance > 0).map(row => '<i class="' + row.color + '" style="flex:' + row.balance + '"></i>').join('') + '</div>';
  const rowHtml = row => {
    const goal = !hidden && row.goal;
    const percent = goal ? Math.max(0, Math.min(100, Math.floor(1000 * row.balance / goal) / 10)) : 0;
    return '<button type="button" class="pocket-row" data-action="pocket-history" ' + attrs + ' data-id="' + escape(row.id) + '">' +
      badge(row.icon, row.color, 'small') + '<span class="pocket-label">' + escape(row.name) + (row.archived ? ' (archived)' : '') +
      (goal ? '<small>' + percent + '% of ' + euros(goal) + '</small><span class="pocket-bar"><i class="' + row.color +
        '" style="width:' + percent + '%"></i></span>' : '') + '</span><strong' + (!hidden && row.balance < 0 ? ' class="deficit"' : '') + '>' +
      balanceAmount(row.balance, hidden) + '</strong>' + icon('chevron', 14) + '</button>';
  };
  const archived = rows.filter(row => row.archived && !row.balance);
  return start + toggle + '<div class="pocket-body">' + bar +
    (!hidden && negative ? '<p class="deficit">Funds are short. Move money to cover the negative balance.</p>' : '') +
    rows.filter(row => !row.archived || row.balance).map(rowHtml).join('') +
    (archived.length ? '<details><summary>Archived pockets</summary>' + archived.map(rowHtml).join('') + '</details>' : '') +
    (account.archived ? '' : '<div class="pocket-actions">' + create +
      (rows.some(row => row.id && (!row.archived || row.balance)) ? button('Move money', 'move-pocket', { symbol: 'transfer', attrs }) : '') +
      '</div>') + '</div></div>';
}

export function accountsPage(data, totalByAccount, visibleAccountBalances = new Set(), expanded = new Set()) {
  const accounts = [...data.account.values()].sort((a, b) => a.name.localeCompare(b.name));
  const group = (archived, title) => {
    const items = accounts.filter(account => account.archived === archived);
    return items.length ? '<section class="panel account-group"><div class="panel-heading"><div><h2>' + title + '</h2><p>' +
      (archived ? 'Balances still count toward your total.' : 'Cash balances follow your ledger. Crypto balances follow market prices.') +
      '</p></div></div>' + items.map(account => accountRow(account, totalByAccount, { large: true, balanceVisible: visibleAccountBalances.has(account.id) }) +
        pocketPanel(data, account, pocketHidden(account, visibleAccountBalances), expanded)).join('') + '</section>' : '';
  };
  return pageHeading('Accounts', 'Track balances across your bank accounts, cards, and wallets.', button('Add account', 'new-account', { type: 'primary', symbol: 'plus' })) +
    (accounts.length ? group(false, 'Active accounts') + group(true, 'Archived accounts') :
      '<section class="panel">' + empty('wallet', 'No accounts yet', 'Add an account for your money or crypto holdings.', button('Add account', 'new-account', { symbol: 'plus' })) + '</section>');
}

export function categoriesPage(data, kind = 'expense') {
  const cats = [...data.category.values()].filter(cat => categoryKind(cat) === kind).sort((a, b) => a.archived - b.archived || a.name.localeCompare(b.name));
  const allSubs = [...data.subcategory.values()];
  return pageHeading('Categories', 'Organize your expenses and income separately.', button('Add ' + kind + ' category', 'new-category', { type: 'primary', symbol: 'plus' })) +
    '<div class="tabs category-tabs" role="group" aria-label="Category type">' +
    ['expense', 'income'].map(key => button(key === 'income' ? 'Income' : 'Expenses', 'category-type', {
      type: 'tab', attrs: 'data-kind="' + key + '" aria-pressed="' + (key === kind) + '"'
    })).join('') + '</div>' +
    '<div class="category-grid">' + cats.map(cat => {
      const subs = allSubs.filter(item => item.category === cat.id).sort((a, b) => a.archived - b.archived || a.name.localeCompare(b.name));
      return '<section class="panel category-card"><div class="category-head">' + badge(cat.icon, cat.color) + '<div><h2>' +
        escape(cat.name) + '</h2><p>' + (cat.archived ? 'Archived' : subs.filter(item => !item.archived).length + ' active subcategories') +
        '</p></div><button type="button" class="icon-button" aria-label="Edit ' + escape(cat.name) + '" data-action="edit-record" data-type="category" data-id="' +
        escape(cat.id) + '">' + icon('edit', 16) + '</button></div><div class="subcategory-list">' +
        subs.map(sub => '<button type="button" class="sub-item" data-action="edit-record" data-type="subcategory" data-id="' + escape(sub.id) +
          '"><span>' + escape(sub.name) + (sub.archived ? ' <small>Archived</small>' : '') + '</span>' + icon('chevron', 14) + '</button>').join('') +
        '</div>' + (!cat.archived ? button('Add subcategory', 'new-subcategory', { type: 'quiet', symbol: 'plus', attrs: 'data-id="' + escape(cat.id) + '"' }) : '') + '</section>';
    }).join('') + '</div>';
}

function settingRow(symbol, title, copy, action) {
  return '<div class="setting-row">' + badge(symbol, 'green') + '<div><strong>' + title + '</strong><p>' + copy + '</p></div>' + action + '</div>';
}

function applePaySettings(accounts, autoCategorizeApplePay) {
  const guide = 'https://github.com/francescopiocirillo/milo-personal-finance-tracker/blob/main/docs/apple-pay.md';
  const accountRows = accounts.length ? accounts.map(account =>
    '<div class="setting-row apple-pay-account">' + badge(accountIcon(account.kind), account.color) +
    '<div><strong>' + escape(account.name) + '</strong><p><code>' + escape(account.id) + '</code></p></div>' +
    button('Copy ID', 'copy-apple-pay-account', { attrs: 'data-id="' + escape(account.id) +
      '" aria-label="Copy account ID for ' + escape(account.name) + '"' }) + '</div>').join('') :
    '<p class="help">Add an account in your personal workspace to see its ID here.</p>';
  return '<section class="panel settings-panel"><div class="panel-heading"><div><h2>Apple Pay</h2>' +
    '<p>Capture contactless iPhone payments with Shortcuts and Google Drive.</p></div></div>' +
    settingRow('tag', '<label for="apple-pay-auto-categories">Automatically categorize purchases</label>',
      '<span id="apple-pay-category-help">Reuse categories for new purchases from repeat merchants. This setting is saved on this device.</span>',
      '<input id="apple-pay-auto-categories" class="setting-switch" type="checkbox" role="switch" aria-describedby="apple-pay-category-help"' +
      (autoCategorizeApplePay ? ' checked' : '') + '>') +
    '<div class="drive-settings-body"><p class="help"><a href="' + guide +
    '" target="_blank" rel="noopener noreferrer">Set up Apple Pay capture</a></p>' +
    '<details class="setup"><summary>Account IDs for Shortcuts</summary>' + accountRows + '</details></div></section>';
}

export function settingsPage({ appLock = '', demo, clientId, binding, driveLine, lastSync, syncBusy, connected, driveError, conflicts, installed, origin, accounts = [], autoCategorizeApplePay = false }) {
  const disconnect = button('Disconnect', 'disconnect');
  const driveActions = connected ? button(syncBusy ? 'Syncing…' : 'Sync now', 'sync', { symbol: 'refresh', type: 'primary', attrs: syncBusy ? 'disabled' : '' }) + disconnect : clientId ?
    button('Connect Google Drive', 'connect', { symbol: 'cloud', type: 'primary', attrs: syncBusy ? 'disabled' : '' }) : '';
  return pageHeading('Settings', 'Manage your data, backups, and device access.') +
    '<div class="settings-grid"><section id="drive-settings" class="panel settings-panel"><div class="panel-heading"><div><h2>Google Drive sync</h2><p>Keep this ledger in sync across your devices.</p></div>' +
    '<span class="status-chip' + (connected ? ' live' : '') + '">' + escape(demo ? 'Sample workspace' : driveLine) + '</span></div>' +
    (demo ? settingRow('cloud', 'Sync your personal workspace', 'Switch to your own data to connect a Google account.', button('Use my data', 'personal', { type: 'primary' })) :
      '<div class="drive-settings-body">' +
      (binding ? '<p class="drive-summary">Google account: <strong>' + escape(binding.email || 'Linked') + '</strong>' + (lastSync ? '<br>Last successful sync: ' +
        escape(new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(lastSync))) : '') + '</p>' : '') +
      (driveError ? '<p class="form-error" role="alert">' + escape(driveError) + '</p>' : '') +
      '<div class="settings-actions">' + driveActions + '</div><details class="setup"' + (clientId ? '' : ' open') + '><summary>' +
      (clientId ? 'OAuth setup' : 'Set up Google Drive') + '</summary><ol><li>In <a href="https://console.cloud.google.com/" target="_blank" rel="noopener noreferrer">Google Cloud Console</a>, create or select a project and enable the <strong>Google Drive API</strong>.</li>' +
      '<li>Configure Google Auth Platform. If the audience is in testing, add your Google account under <strong>Test users</strong>. Allow the <code>drive.appdata</code> scope.</li>' +
      '<li>Create a <strong>Web application</strong> OAuth client. Add <code class="origin">' + escape(origin) + '</code> under <strong>Authorized JavaScript origins</strong>.</li>' +
      '<li>Paste the same client ID on each device, then connect the same Google account.</li></ol><form id="drive-config" class="client-form">' +
      '<label>OAuth client ID<input name="client" type="text" spellcheck="false" autocapitalize="off" autocomplete="off" placeholder="…apps.googleusercontent.com" value="' +
      escape(clientId) + '"' + (binding ? ' readonly' : ' required') + '></label>' + (binding ? '' : '<button type="submit" class="button secondary">Save client ID</button>') +
      '</form><p class="help">Sync runs while Milo is open and connected. Reconnect after the Google session expires. Keep a JSON backup for independent access to your data.</p></details></div>') + '</section>' +
    appLock + applePaySettings(accounts, autoCategorizeApplePay) +
    '<section class="panel settings-panel"><div class="panel-heading"><div><h2>Data and backups</h2><p>Keep a copy of your ledger in open formats.</p></div></div>' +
    settingRow('download', 'Export transactions', 'Download a CSV for Excel, Numbers, or a text editor.', button('Export CSV', 'csv')) +
    settingRow('archive', 'Download full backup', 'Save the personal ledger, its opening balances, and its change history as JSON.', button('Download JSON', 'backup')) +
    settingRow('upload', 'Restore a backup', 'Merge a Milo JSON backup into your personal workspace.', button('Import JSON', 'import')) +
    settingRow('alert', 'Review sync conflicts', conflicts ? conflicts + ' records have competing versions.' : 'No conflicting edits to review.', button('Review conflicts', 'conflicts', { attrs: conflicts ? '' : 'disabled' })) + '</section>' +
    '<section class="panel settings-panel"><div class="panel-heading"><div><h2>App and workspace</h2><p>Use Milo on your desktop and phone.</p></div></div>' +
    settingRow('phone', 'Install Milo', installed ? 'Milo is open as an installed app.' : 'Add Milo as an app for fast, offline access.', button('Install options', 'install')) +
    settingRow('lab', 'Sample workspace', demo ? 'You are viewing example data.' : 'Explore examples in a separate workspace.',
      button(demo ? 'Use my data' : 'View sample data', demo ? 'personal' : 'demo')) +
    settingRow('info', 'About Milo', 'Why I built Milo and where its name comes from.', button('About', 'about')) + '</section></div>';
}
