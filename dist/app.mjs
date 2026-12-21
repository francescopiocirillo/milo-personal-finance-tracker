import { initLock, lockSettings, withDriveSignIn } from './lock.mjs';
import { pocketRemovalError, pocketName, pocketBook, pocketIcons, categoryRemoval, uncategorizedIncome, categoryKind, accountColors, accountTypes, backup, balances, cashFlowEntry, centsFromInput, colors, day, defaultPayDay, demoOps, euros, kinds, lastFeeCategory, movementCsv, operation, orderedTransactions, overviewPeriods, rangeFor, readDocument, seedOps, shift, shiftMonth, subscriptionCadences, subscriptionChargeOnOrAfter, subscriptionNextCharge, isSubscriptionCharge, viewOf } from './model.mjs';
import { append, applePayPreferenceKey, migrateApplePayPreference, openLedger, read, setMeta } from './store.mjs';
import { catalogLifetime, cryptoAccountType, loadCryptoCatalog, loadCryptoQuotes, portfolioOf, quantityFromInput, quoteLifetime } from './investments.mjs';
import { googleToken, loadIdentity, syncDrive } from './drive.mjs';
import { pocketHidden, accountIcon, accountsPage, badge, button, calendarPage, calendarRoute, categoriesPage, chrome, dateCaption, dateControl, displayDate, escape, icon, cryptoPage, kindNames, labels, option, overview, settingsPage, subscriptionsPage, subscriptionsRoute, titleFor, transactionResults, transactions } from './ui.mjs';

const $ = selector => document.querySelector(selector);
const dialog = $('#dialog');
const main = $('#main');
const quickAdd = $('#quick-add');
const defaultFilters = () => ({ search: '', kind: '', account: '', category: '', from: '', to: '' });
let db;
let operations;
let data;
let ledgerDate;
let demo = true;
let anchor;
let page = 'overview';
let period = '30';
let payDay = defaultPayDay;
let categoryTab = 'expense';
let breakdownKind = 'expense';
let spendingCategory = '';
const filterKind = id => id === uncategorizedIncome ? 'income' : categoryKind(data.category.get(id));
let totalBalanceVisible = false;
let cryptoVisible = false;
let cryptoCatalog;
let catalogRequest;
let catalogError = '';
let cryptoQuotes = {};
let quoteRequest;
let quoteError = '';
const quoteAttempts = new Map();
const expandedPockets = new Set();
const visibleAccountBalances = new Set();
let autoCategorizeApplePay = false;
let calendarDate = day();
let filters = defaultFilters();
let listPage = 0;
let clientId = '';
let binding;
let lastSync;
let driveError = '';
let token;
let syncBusy = false;
let syncTimer;
let identityReady = false;
let installPrompt;
let modal;
let restoreFocus;
let workspaceChange = 0;
const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('ledger-changes') : null;
const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const personal = () => demo ? 'demo' : 'personal';
const demoPrefix = () => demo ? [...seedOps, ...demoOps(anchor)] : seedOps;
const connected = () => token && token.expires > Date.now();
const optionPlaceholder = (caption, selection) => option('', caption, selection).replace('value=""', 'value="" disabled');

function driveLine() {
  if (demo) return 'Sync off';
  if (!navigator.onLine) return 'Offline';
  if (syncBusy) return 'Syncing…';
  if (connected()) return 'Connected';
  if (binding) return 'Reconnect to sync';
  return 'Sync off';
}

function workspaceChrome() {
  const section = [calendarRoute, subscriptionsRoute].includes(page) ? 'transactions' : page;
  return chrome(section, demo, driveLine(), navigator.onLine, {
    configured: Boolean(clientId), connected: Boolean(connected()), busy: syncBusy
  });
}

function renderTopbar(html) {
  const driveFocused = document.activeElement?.id === 'drive-shortcut';
  $('#topbar').innerHTML = html;
  if (driveFocused) $('#drive-shortcut')?.focus({ preventScroll: true });
}

function render() {
  const view = workspaceChrome();
  $('#sidebar').innerHTML = view.sidebar;
  renderTopbar(view.top);
  $('#mobile-nav').innerHTML = view.mobile;
  const conflicts = data.conflicts.length ? '<div class="conflict-strip">' + icon('alert', 18) + '<span>' +
    data.conflicts.length + (data.conflicts.length === 1 ? ' record has' : ' records have') +
    ' competing versions.</span>' + button('Review conflicts', 'conflicts', { type: 'quiet' }) + '</div>' : '';
  const portfolio = pricePage() ? portfolioOf(data.holding, balances(data), cryptoQuotes, data.account) : null;
  const shown = {
    overview: () => overview(data, period, { payDay, breakdownKind, selectedCategory: spendingCategory, totalBalanceVisible, visibleAccountBalances, portfolio, cryptoVisible }),
    transactions: () => transactions(data, filters, renderResults()),
    [calendarRoute]: () => calendarPage(data, calendarDate),
    [subscriptionsRoute]: () => subscriptionsPage(data),
    crypto: () => cryptoPage(portfolio, data.account, cryptoVisible, {
      online: navigator.onLine, busy: Boolean(quoteRequest), error: quoteError
    }),
    accounts: () => accountsPage(data, portfolio.accountValues, visibleAccountBalances, expandedPockets), categories: () => categoriesPage(data, categoryTab),
    settings: () => settingsPage({ appLock: lockSettings(), demo, clientId, binding, driveLine: driveLine(), lastSync, syncBusy, connected: connected(),
      driveError, conflicts: data.conflicts.length, installed: installed(), origin: location.origin,
      accounts: demo ? [] : transactionAccounts(), autoCategorizeApplePay })
  };
  main.innerHTML = view.demo + conflicts + shown[page]();
  main.removeAttribute('aria-busy');
  const viewTitle = { [calendarRoute]: 'Transactions calendar', [subscriptionsRoute]: 'Subscriptions' };
  document.title = (viewTitle[page] ?? labels[page]) + ' · Milo';
}

function shownEntries() {
  const query = filters.search.trim().toLowerCase();
  const entries = orderedTransactions(data);
  const items = filters.kind === 'expense' ? entries.map(cashFlowEntry).filter(Boolean) : entries;
  return items.filter(item => {
    if (filters.kind && item.kind !== filters.kind) return false;
    if (filters.account && item.account !== filters.account && item.to !== filters.account) return false;
    if (filters.category === uncategorizedIncome) {
      if (item.kind !== 'income' || item.category) return false;
    } else if (filters.category && item.category !== filters.category) return false;
    if ((filters.from && item.date < filters.from) || (filters.to && item.date > filters.to)) return false;
    if (!query) return true;
    return [
      item.title, item.notes, data.account.get(item.account)?.name, data.account.get(item.to)?.name,
      data.category.get(item.category)?.name, data.subcategory.get(item.subcategory)?.name, kindNames[item.kind], item.fee ? 'Transfer fee' : ''
    ].some(value => value?.toLowerCase().includes(query));
  });
}

function renderResults() {
  return transactionResults(shownEntries(), data, listPage, Object.values(filters).some(Boolean));
}

function go(id) {
  if (location.hash === '#' + id) {
    page = id;
    render();
    refreshPrices();
  } else location.hash = id;
}

const legacyRoutes = new Map([['investments', 'crypto'], ['calendar', calendarRoute]]);

function route() {
  const fragment = location.hash.slice(1);
  const target = legacyRoutes.get(fragment) ?? fragment;
  if (target && ![calendarRoute, subscriptionsRoute].includes(target) && !Object.hasOwn(labels, target)) return false;
  if (target !== fragment) history.replaceState(null, '', '#' + target);
  page = target || 'overview';
  if (day() !== ledgerDate) rebuildLedger();
  render();
  refreshPrices();
  main.focus({ preventScroll: true });
  window.scrollTo(0, 0);
  return true;
}

function selectCalendarDate(date, focus) {
  calendarDate = date;
  render();
  main.querySelector(focus)?.focus({ preventScroll: true });
}

function toast(message) {
  const item = document.createElement('div');
  item.className = 'toast';
  item.innerHTML = icon('info', 17) + '<span>' + escape(message) + '</span>';
  $('#toasts').append(item);
  setTimeout(() => item.remove(), 4800);
}

function report(error) {
  const errorBox = $('#modal-error');
  if (errorBox && dialog.open) {
    errorBox.textContent = error.message;
    errorBox.hidden = false;
  } else toast(error.message);
}

function rebuildLedger() {
  ledgerDate = day();
  data = viewOf([...demoPrefix(), ...operations], ledgerDate);
  if (filters.category && filters.category !== uncategorizedIncome && !data.category.has(filters.category)) filters.category = '';
}

function refreshRecurringDate() {
  if (day() === ledgerDate) return;
  rebuildLedger();
  render();
}

async function refresh(expected = personal(), { rerender = true } = {}) {
  const generation = ++workspaceChange;
  const result = await read(db, expected);
  if (expected !== personal() || generation !== workspaceChange) return;
  operations = result;
  rebuildLedger();
  if (rerender) {
    render();
    refreshPrices();
  }
}

async function selectWorkspace(sample) {
  await setMeta(db, 'sample', sample);
  demo = sample;
  totalBalanceVisible = cryptoVisible = false;
  expandedPockets.clear();
  visibleAccountBalances.clear();
  spendingCategory = '';
  breakdownKind = 'expense';
  filters = defaultFilters();
  listPage = 0;
  await refresh();
  if (!demo && clientId) prepareIdentity();
  if (!demo && connected()) scheduleSync();
  channel?.postMessage({ store: 'mode' });
}

async function save(type, id, value, parents, message) {
  const options = type === 'pocket' && value === null ? { pocketRemovalBase: demoPrefix() } :
    type === 'account' && value === null ? { accountRemoval: { id, base: demoPrefix() } } : undefined;
  await saveBatch([operation(type, id, value, parents)], message, options);
}

async function saveBatch(changes, message, options) {
  const store = personal();
  await append(db, store, changes, [], options);
  await refresh(store);
  channel?.postMessage({ store });
  if (store === 'personal' && connected()) scheduleSync();
  if (dialog.open) dialog.close();
  toast(message);
}

function recordsOf(type, id) {
  return data.heads.get(type + ':' + id) ?? [];
}

function modalShell(title, caption, contents, symbol = 'edit') {
  const wasOpen = dialog.open;
  if (!wasOpen) restoreFocus = document.activeElement;
  dialog.innerHTML = '<div class="dialog-inner"><div class="dialog-heading">' + badge(symbol, 'green') + '<div><h2 id="dialog-title">' +
    escape(title) + '</h2>' + (caption ? '<p>' + escape(caption) + '</p>' : '') + '</div><button type="button" class="icon-button dialog-close" data-action="close" aria-label="Close dialog">' +
    icon('close') + '</button></div>' + contents + '</div>';
  if (!wasOpen) dialog.showModal();
}

function fieldsError() {
  return '<p id="modal-error" class="form-error" role="alert" hidden></p>';
}

function formActions(saveLabel, extra = '') {
  return fieldsError() + '<div class="form-actions"><div>' + extra + '</div><div>' +
    button('Cancel', 'close') + '<button type="submit" class="button primary">' + saveLabel + '</button></div></div>';
}

function amountValue(amount) {
  return amount === undefined ? '' : (amount / 100).toFixed(2);
}

function currencyInput(name, value, required = true) {
  return '<div class="money-input"><span>€</span><input name="' + name + '" inputmode="decimal" autocomplete="off" placeholder="0.00" maxlength="16" value="' +
    escape(value) + '"' + (required ? ' required' : '') + '></div>';
}

function activeIncluding(type, selected) {
  return [...data[type].values()].filter(item => !item.archived || item.id === selected).sort((a, b) => a.name.localeCompare(b.name));
}

function transactionAccounts(previous, includeCrypto = false) {
  return activeIncluding('account', previous).filter(item => includeCrypto || item.kind !== cryptoAccountType);
}

const pricePage = () => ['crypto', 'overview', 'accounts'].includes(page);

function renderPrices() {
  if (!pricePage()) return;
  const { action, id } = document.activeElement?.dataset ?? {};
  render();
  if (action === 'crypto-refresh' || action === 'toggle-crypto' || action === 'toggle-balance') {
    const record = id === undefined ? '' : '[data-id="' + CSS.escape(id) + '"]';
    main.querySelector('[data-action="' + action + '"]' + record)?.focus({ preventScroll: true });
  }
}

function refreshPrices(force = false) {
  if (!data || !pricePage() || !navigator.onLine || quoteRequest || (!force && document.hidden)) return;
  const now = Date.now();
  const pairs = [...new Set([...data.holding.values()].map(item => item.pair))].filter(pair =>
    force || (now - (quoteAttempts.get(pair) ?? 0) >= quoteLifetime &&
      now - (Date.parse(cryptoQuotes[pair]?.at) || 0) >= quoteLifetime));
  if (!pairs.length) return;
  pairs.forEach(pair => quoteAttempts.set(pair, now));
  quoteError = '';
  quoteRequest = loadCryptoQuotes(pairs);
  if (page === 'crypto') renderPrices();
  quoteRequest.then(quotes => {
    cryptoQuotes = { ...cryptoQuotes, ...quotes };
    if (pairs.some(pair => !quotes[pair])) quoteError = 'Some prices could not be refreshed.';
    return setMeta(db, 'cryptoQuotes', cryptoQuotes);
  }, () => {
    quoteError = 'Kraken prices could not be refreshed.';
  }).catch(report).finally(() => {
    quoteRequest = undefined;
    renderPrices();
    refreshPrices();
  });
}

function updateCryptoSearch() {
  const results = $('#crypto-results');
  if (!results) return;
  if (!cryptoCatalog) {
    results.innerHTML = catalogRequest ? '<p role="status">Loading EUR markets…</p>' :
      '<p role="status">' + escape(catalogError) + '</p>' + button('Retry search', 'retry-catalog', { type: 'quiet' });
    return;
  }
  const query = $('#crypto-search').value.trim().toLowerCase();
  const matches = cryptoCatalog.pairs.filter(({ pair, name }) =>
    pair.toLowerCase().includes(query) || name.toLowerCase().includes(query)).slice(0, 8);
  results.innerHTML = matches.length ? matches.map(({ pair, name }) =>
    '<button type="button" class="crypto-choice" data-action="pick-crypto" data-pair="' + escape(pair) +
    '" aria-pressed="' + (modal.asset?.pair === pair) + '"><strong>' + escape(name) + '</strong><span>' +
    escape(pair) + '</span></button>').join('') : '<p role="status">No matching EUR markets.</p>';
}

async function prepareCatalog(force = false) {
  if (!navigator.onLine || catalogRequest || (!force && cryptoCatalog && Date.now() - cryptoCatalog.at < catalogLifetime)) {
    if (!navigator.onLine) catalogError = 'Go online to load the crypto catalog.';
    updateCryptoSearch();
    return;
  }
  catalogError = '';
  catalogRequest = loadCryptoCatalog();
  updateCryptoSearch();
  try {
    cryptoCatalog = { pairs: await catalogRequest, at: Date.now() };
    await setMeta(db, 'cryptoCatalog', cryptoCatalog);
  } catch {
    catalogError = 'Kraken markets could not be loaded.';
  } finally {
    catalogRequest = undefined;
    updateCryptoSearch();
  }
}

function openHolding(id = '', selectedAccount = '') {
  const parents = recordsOf('holding', id);
  if (parents.length > 1) { openConflicts(); return; }
  const record = data.holding.get(id);
  if (id && !record) return;
  modal = { kind: 'holding', id, parents, asset: record };
  const selected = record?.cryptoAccount ?? selectedAccount;
  const cryptoAccounts = activeIncluding('account', selected).filter(item => item.kind === cryptoAccountType);
  const accountUnavailable = selected && !cryptoAccounts.some(item => item.id === selected);
  const accountOptions = option('', 'Unassigned', selected) +
    cryptoAccounts.map(item => option(item.id, item.name + (item.archived ? ' (archived)' : ''), selected)).join('') +
    (accountUnavailable ? option(selected, 'Previously assigned account', selected) : '');
  const asset = record ? '<p class="selected-crypto"><strong>' + escape(record.name) + '</strong> <span>' + escape(record.pair) + '</span></p>' :
    '<label class="wide"><span>Find a cryptocurrency</span><input id="crypto-search" type="search" placeholder="Search Bitcoin, ETH, or a symbol" autocomplete="off"></label>' +
    '<p class="selected-crypto" id="selected-crypto" role="status" hidden></p><div id="crypto-results" class="crypto-results" aria-label="EUR markets"></div>';
  const assignment = cryptoAccounts.length || selected ?
    '<label class="wide"><span>Crypto account <small>optional</small></span><select name="cryptoAccount">' + accountOptions + '</select></label>' : '';
  const legacy = record?.account;
  let adjustment = '';
  if (legacy) {
    const cashAccounts = transactionAccounts(legacy);
    const legacyOptions = option('', 'None', legacy) + cashAccounts.map(item => option(item.id, item.name, legacy)).join('') +
      (cashAccounts.some(item => item.id === legacy) ? '' : option(legacy, 'Previously linked account', legacy));
    adjustment = '<details class="wide holding-adjustment"><summary>Existing cash balance adjustment</summary>' +
      '<p>Milo deducts this amount from the linked account balance in Overview. Keep the adjustment while the amount is still recorded there.</p>' +
      '<label>Linked cash account<select name="legacyAccount">' + legacyOptions + '</select></label>' +
      '<label id="legacy-book-value">Amount already included' + currencyInput('bookValue', amountValue(record.bookValue), false) + '</label></details>';
  }
  modalShell(record ? 'Edit holding' : 'Add holding', 'Enter the quantity you own. Milo fetches the market price in euros.',
    '<form id="holding-form"><div class="form-grid">' + asset +
    '<label><span>Quantity</span><input id="crypto-quantity" name="quantity" inputmode="decimal" maxlength="58" autocomplete="off" placeholder="0.0000" required value="' +
    escape(record?.quantity ?? '') + '"></label>' +
    '<label><span>Total purchase cost <small>optional</small></span>' + currencyInput('cost', amountValue(record?.cost ?? undefined), false) +
    '<small>Enter what you paid for the quantity you still hold.</small></label>' + assignment +
    (accountUnavailable ? '<p class="help-wide">The previously assigned Crypto account is unavailable on this device.</p>' : '') + adjustment + '</div>' +
    formActions(record ? 'Save changes' : 'Add holding', record ?
      button('Delete', 'delete-holding', { type: 'danger-quiet', symbol: 'trash' }) : '') + '</form>', 'coins');
  if (!record) {
    $('#crypto-search').focus();
    prepareCatalog();
  }
}

function pocketField(account, selected = '', destination = false, transfer = false) {
  const name = destination ? 'toPocket' : 'pocket';
  const pockets = activeIncluding('pocket', selected).filter(p => p.account === account);
  if (selected && !data.pocket.has(selected)) pockets.push({ id: selected, name: data.deletedPockets.has(selected) ? pocketName(data, selected) + ' (deleted)' : 'Pending sync' });
  const label = destination ? 'To pocket' : transfer ? 'From pocket' : 'Pocket';
  return '<label class="wide" id="field-' + name + '"' + (pockets.length ? '' : ' hidden') + '>' + label +
    '<select name="' + name + '">' + option('', 'Unallocated', selected) +
    pockets.map(p => option(p.id, p.name + (p.archived ? ' (archived)' : ''), selected)).join('') + '</select></label>';
}

function pocketContext(account) {
  const owner = data.account.get(account);
  if (!owner || owner.kind === cryptoAccountType) throw new Error('This account is unavailable.');
  return { owner, hidden: pocketHidden(owner, visibleAccountBalances), book: pocketBook(data, account) };
}

function openPocket({ account, id = '' }) {
  const { owner, hidden, book } = pocketContext(account);
  const record = data.pocket.get(id);
  if (id && !book.has(id)) throw new Error('Pocket unavailable.');
  if (recordsOf('pocket', id).length > 1) return openConflicts();
  const color = record?.color ?? accountColors[(book.size - 1) % accountColors.length];
  const options = (values, selected) => values.map(v => option(v, v[0].toUpperCase() + v.slice(1), selected)).join('');
  modal = { kind: 'pocket', account, id, record, parents: recordsOf('pocket', id) };
  const initial = id ? '' : '<label class="wide">Set aside now (optional)' + currencyInput('initial', '', false) +
    '</label><p class="help-wide">From Unallocated' + (hidden ? '' : ' · ' + euros(book.get('').balance) + ' available') + '</p>';
  const archive = record ? button(record.archived ? 'Restore' : 'Archive', 'archive-pocket', { type: 'quiet', symbol: 'archive' }) : '';
  const remove = record && book.get(id).balance === 0 ?
    button('Delete pocket', 'delete-pocket', { type: 'danger-quiet', symbol: 'trash' }) : '';
  modalShell(id ? 'Edit pocket' : 'New pocket', owner.name + ' · Divide your balance without moving money at the bank.',
    '<form id="pocket-form"><div class="form-grid"><label class="wide">Name<input required name="name" maxlength="70" placeholder="e.g. New car" value="' +
    escape(record?.name) + '"></label><label>Icon<select name="icon">' + options(pocketIcons, record?.icon) +
    '</select></label><label>Color<select name="color">' + options(accountColors, color) + '</select></label>' + initial +
    '<label class="wide">Savings goal (optional)' + currencyInput('goal', record?.goal ? amountValue(record.goal) : '', false) +
    '</label></div>' + formActions(id ? 'Save changes' : 'Create pocket', archive + remove) + '</form>', record?.icon ?? 'wallet');
}

function moveOperation(account, from, to, amount) {
  const id = crypto.randomUUID();
  return { id, record: id, type: 'pocketMove', parents: [], at: new Date().toISOString(), value: { account, from, to, amount, date: day() } };
}

async function submitPocket() {
  const { account, id, record, parents } = modal;
  const form = formData('pocket-form');
  const name = form.name.trim();
  const goal = centsFromInput(form.goal.trim() || '0');
  const initial = centsFromInput(form.initial?.trim() || '0');
  const { owner, book } = pocketContext(account);
  if (owner.archived) throw new Error('Restore this account first.');
  if (!name || [...book.values()].some(p => (!id || id !== p.id) && p.name.toLowerCase() === name.toLowerCase())) {
    throw new Error('Choose a unique pocket name for this account.');
  }
  if (goal === null || initial === null || (form.goal.trim() && !goal)) throw new Error('Enter a positive goal and a non-negative allocation.');
  const key = id || crypto.randomUUID();
  const changes = [operation('pocket', key, { account, name, goal, color: form.color, icon: form.icon, archived: record?.archived ?? false }, parents)];
  if (initial) changes.push(moveOperation(account, '', key, initial));
  expandedPockets.add(account);
  await saveBatch(changes, id ? 'Pocket updated.' : 'Pocket created.', { pocketBase: demoPrefix() });
}

function openMove({ account, id = '' }) {
  const { owner, book, hidden } = pocketContext(account);
  const rows = [...book.values()].filter(p => !p.archived || p.balance);
  if (rows.length < 2) throw new Error('Create or restore a pocket first.');
  const choices = selected => rows.map(p => option(p.id, p.name + (hidden ? '' : ' · ' + euros(p.balance)), selected)).join('');
  // A shortfall is the destination, including when Unallocated (empty ID) is negative.
  const cover = book.get(id)?.balance < 0;
  const other = rows.find(p => p.id !== id && (!cover || p.balance > 0)) ?? rows.find(p => p.id !== id);
  modal = { kind: 'move', account };
  modalShell('Move money', owner.name + ' · Your account balance stays the same.',
    '<form id="move-form"><div class="form-grid"><label class="wide">From pocket<select name="from">' + choices(cover ? other.id : id) +
    '</select></label><label class="wide">To pocket<select name="to">' + choices(cover ? id : other.id) +
    '</select></label><label class="wide">Amount' + currencyInput('amount', '') + '</label></div>' +
    formActions('Move money') + '</form>', 'transfer');
}

async function submitMove() {
  const { account } = modal;
  const { from, to, amount } = formData('move-form');
  const cents = centsFromInput(amount);
  if (from === to) throw new Error('Choose two different pockets.');
  if (!cents) throw new Error('Enter a positive amount.');
  await saveBatch([moveOperation(account, from, to, cents)], 'Money moved.', { pocketBase: demoPrefix() });
}

function openPocketHistory({ account, id }) {
  const { owner, hidden, book } = pocketContext(account);
  const row = book.get(id);
  if (!row) throw new Error('Pocket unavailable.');
  modal = { kind: 'pocket-history', id, record: row, parents: recordsOf('pocket', id) };
  const attrs = 'data-account="' + escape(account) + '" data-id="' + escape(id) + '"';
  const entries = row.history.sort((a,b) => b.date.localeCompare(a.date)).map(item => {
    const tag = item.transaction ? 'button' : 'div';
    return '<' + tag + ' class="pocket-row"' + (item.transaction ? ' type="button" data-action="edit-record" data-type="transaction" data-id="' +
      escape(item.transaction) + '"' : '') + '><span class="pocket-label">' + escape(item.title) +
      (item.date ? '<small>' + displayDate(item.date) + '</small>' : '') + '</span><strong>' +
      (hidden ? '*****' : (item.amount > 0 ? '+' : '') + euros(item.amount)) + '</strong></' + tag + '>';
  }).join('');
  modalShell(row.name, owner.name + ' · ' + (hidden ? 'Balance hidden' : euros(row.balance)),
    (owner.archived ? (id && !row.balance ? button('Delete pocket', 'delete-pocket', { type: 'danger-quiet', symbol: 'trash' }) : '') : '<div class="pocket-actions">' +
      (id ? button('Edit pocket', 'edit-pocket', { symbol: 'edit', attrs }) : '') +
      (!row.archived || row.balance ? button('Move money', 'move-pocket', { symbol: 'transfer', attrs }) : '') + '</div>') +
    '<div class="pocket-history">' + (entries || '<p>No movements yet.</p>') + '</div>' + fieldsError(), row.icon);
}

function archivePocket() {
  const { record, id, account, parents } = modal;
  if (!record.archived) {
    if (pocketBook(data, account).get(id).balance) throw new Error('Move the remaining funds or cover the shortfall first.');
    if ([...data.subscription.values()].some(s => !s.ended && s.terms.at(-1).pocket === id)) {
      throw new Error('Reassign the linked subscription first.');
    }
  }
  const { id: ignored, ...value } = record;
  return save('pocket', id, { ...value, archived: !record.archived }, parents, record.archived ? 'Pocket restored.' : 'Pocket archived.');
}

function confirmShortfall(value, previous) {
  const { account, pocket = '' } = value;
  if (value.kind === 'income' || ![...data.pocket.values()].some(p => p.account === account)) return true;
  const { book } = pocketContext(account);
  const row = book.get(pocket);
  if (!row && data.deletedPockets.has(pocket) && previous?.pocket === pocket) return true;
  if (!row) throw new Error('Choose an available pocket.');
  let available = row.balance;
  if (previous?.account === account && (previous.pocket || '') === pocket) {
    available += previous.kind === 'income' ? -previous.amount : previous.amount + (previous.fee || 0);
  }
  const cost = value.amount + (value.fee || 0);
  if (available >= cost || (previous && available - cost >= row.balance)) return true;
  const key = [account, pocket, available, cost].join(':');
  if (modal.warning === key && $('#allow-shortfall')?.checked) return true;
  modal.warning = key;
  $('#allow-shortfall')?.closest('label').remove();
  $('#modal-error').insertAdjacentHTML('beforebegin', '<label class="pocket-warning"><input type="checkbox" id="allow-shortfall">' +
    escape(row.name) + ' has insufficient funds. Allow a negative balance.</label>');
  $('#allow-shortfall').focus();
  return false;
}

function openTransaction(id, kind = 'expense', date = day()) {
  if (id && recordsOf('transaction', id).length > 1) { openConflicts(); return; }
  const entry = data.transaction.get(id);
  if (id && !entry) throw new Error('This transaction is no longer available.');
  if (!id && !transactionAccounts().length) {
    openRecord('account', '', { after: () => openTransaction('', kind, date) });
    return;
  }
  // Save against the versions visible when the editor opened so a sync can surface concurrent edits.
  const transfer = entry?.fee ? {} : lastFeeCategory(operations, data);
  modal = { kind: 'transaction', id, parents: recordsOf('transaction', id), entry, drafts: { expense: {}, income: {}, transfer } };
  const fields = entry ? { ...entry, amount: amountValue(entry.amount), fee: amountValue(entry.fee) } :
    { kind, title: '', amount: '', account: '', date, notes: '' };
  drawTransaction(fields);
}

function categoryOptionsFor(kind, original) {
  return activeIncluding('category', original).filter(cat => categoryKind(cat) === kind);
}

function subOptions(category, selected, original, optional = false) {
  return (optional ? option('', 'No subcategory', selected) : optionPlaceholder(category ? 'Choose a subcategory' : 'Choose a category first', selected)) +
    activeIncluding('subcategory', original).filter(sub => sub.category === category)
      .map(sub => option(sub.id, sub.name + (sub.archived ? ' (archived)' : ''), selected)).join('');
}

function openSubscription(id = '', source, originId) {
  const parents = recordsOf('subscription', id);
  if (parents.length > 1) { openConflicts(); return; }
  const record = data.subscription.get(id);
  if (id && (!record || record.ended)) return;
  if (!id && !transactionAccounts().length) {
    openRecord('account', '', { after: () => openSubscription('', source, originId) });
    return;
  }
  const term = record?.terms.at(-1);
  const today = day();
  const tomorrow = shift(today, 1);
  const first = record ? subscriptionNextCharge(record, today) : source ?
    subscriptionChargeOnOrAfter({ first: source.date, cadence: 'monthly' }, source.date < today ? tomorrow : shift(source.date, 1)) : today;
  const accounts = transactionAccounts(term?.account);
  const account = term?.account ?? source?.account ?? (accounts.length === 1 ? accounts[0].id : '');
  const categories = categoryOptionsFor('expense', term?.category);
  const category = term?.category ?? source?.category ?? (categories.some(item => item.id === 'lifestyle') ? 'lifestyle' : '');
  const sub = term?.subcategory ?? source?.subcategory ??
    (activeIncluding('subcategory').some(item => item.id === 'subscriptions' && item.category === category) ? 'subscriptions' : '');
  const allowedAccount = accounts.some(item => item.id === account) ? account : '';
  const allowedCategory = categories.some(item => item.id === category) ? category : '';
  modal = { kind: 'subscription', id, parents, record, first, originId };
  const action = record ? button('End subscription', 'end-subscription', { type: 'danger-quiet' }) : '';
  modalShell(record ? 'Edit subscription' : 'Add subscription',
    record ? 'Changes apply to future charges.' : 'Milo adds an expense each time a charge is due.',
    '<form id="subscription-form"><div class="form-grid"><label class="wide">Name<input required name="title" maxlength="120" ' +
    'placeholder="e.g. Streaming service" value="' + escape(term?.title ?? source?.title ?? '') + '"></label>' +
    '<label>Amount per charge' + currencyInput('amount', amountValue(term?.amount ?? source?.amount)) + '</label>' +
    '<label>Frequency<select name="cadence">' + Object.entries(subscriptionCadences).map(([value, name]) =>
      option(value, name, term?.cadence ?? 'monthly')).join('') + '</select></label>' +
    '<label class="date-field">' + (record ? 'Next charge' : 'First automatic charge') +
    dateControl(first, 'name="first" min="' + (record ? tomorrow : today) + '" max="9998-12-31" required') + '</label>' +
    '<label>Account<select name="account" required>' + optionPlaceholder('Choose an account', allowedAccount) +
    accounts.map(item => option(item.id, item.name + (item.archived ? ' (archived)' : ''), allowedAccount)).join('') + '</select></label>' +
    pocketField(allowedAccount, term?.pocket ?? (data.pocket.has(source?.pocket) ? source.pocket : '')) +
    '<label>Category<select name="category" required>' + optionPlaceholder('Choose a category', allowedCategory) +
    categories.map(item => option(item.id, item.name, allowedCategory)).join('') + '</select></label>' +
    '<label>Subcategory<select name="subcategory" required>' + subOptions(allowedCategory, sub, term?.subcategory) + '</select></label>' +
    '</div>' + formActions(record ? 'Save changes' : 'Add subscription', action) + '</form>', 'repeat');
}

async function makeSubscription() {
  const { entry } = modal;
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(entry.id)));
  const originId = 'expense-' + [...digest.slice(0, 24)].map(value => value.toString(16).padStart(2, '0')).join('');
  if (modal?.entry !== entry) return;
  if (recordsOf('subscription', originId).length) {
    dialog.close();
    go(subscriptionsRoute);
    toast('This expense already has a subscription.');
    return;
  }
  openSubscription('', entry, originId);
}

function drawTransaction(values) {
  const fields = { to: '', fee: '', category: '', subcategory: '', ...values, ...modal.drafts[values.kind] };
  const entry = modal.entry;
  const isTransfer = fields.kind === 'transfer';
  const makeRecurring = entry?.kind === 'expense' && !isSubscriptionCharge(entry.id) ?
    button('Make recurring', 'make-subscription', { type: 'quiet', symbol: 'repeat' }) : '';
  const accountOptions = (key, selected, previous) => optionPlaceholder(key, selected) +
    transactionAccounts(previous, isTransfer).map(item => option(item.id, item.name + (item.archived ? ' (archived)' : ''), selected)).join('');
  const original = entry?.kind === fields.kind ? entry : undefined;
  const income = fields.kind === 'income';
  const categoryOptions = (income ? option('', 'Uncategorized', fields.category) : optionPlaceholder('Choose a category', fields.category)) +
    categoryOptionsFor(income ? 'income' : 'expense', original?.category).map(cat => option(cat.id, cat.name + (cat.archived ? ' (archived)' : ''), fields.category)).join('');
  const categoryFields = income ?
    '<label>Income category<select name="category">' + categoryOptions + '</select></label>' +
    '<label>Subcategory<select name="subcategory"' + (fields.category ? '' : ' disabled') + '>' +
    subOptions(fields.category, fields.subcategory, original?.subcategory, true) + '</select></label>' :
    '<label>' + (isTransfer ? 'Fee category' : 'Category') + '<select name="category" required>' + categoryOptions +
    '</select></label><label>' + (isTransfer ? 'Fee subcategory' : 'Subcategory') + '<select name="subcategory" required>' +
    subOptions(fields.category, fields.subcategory, original?.subcategory) + '</select></label><p class="help-wide" id="subcategory-help">' +
    (fields.category && !activeIncluding('subcategory', original?.subcategory).some(sub => sub.category === fields.category) ?
      'Add an active subcategory in Categories to use this category.' : '') + '</p>';
  const destination = isTransfer ? '<label>To account<select name="to" required>' +
    accountOptions('Choose destination', fields.to, entry?.to) + '</select></label>' : '';
  const feeFields = isTransfer ? '<label>Transfer fee' + currencyInput('fee', fields.fee, false) + '</label>' +
    '<p class="fee-summary">Total from source<strong id="transfer-total" aria-live="polite"></strong></p>' +
    '<fieldset class="wide form-grid fee-categories" aria-label="Transfer fee category" hidden disabled>' + categoryFields + '</fieldset>' : '';
  const accountLabel = isTransfer ? 'From account' : 'Account';
  const dateMax = entry?.date && entry.date > day() ? entry.date : day();
  const accounts = transactionAccounts(entry?.account, isTransfer);
  const account = accounts.some(item => item.id === fields.account) ? fields.account : (accounts.length === 1 ? accounts[0].id : '');
  const transferHelp = isTransfer ? '<p class="help-wide" id="crypto-transfer-help" aria-live="polite">' +
    cryptoTransferHelp(account, fields.to) + '</p>' : '';
  modalShell(entry ? 'Edit transaction' : 'New transaction', entry ? 'Update the details of this movement.' : 'Record an expense, income, or transfer.',
    '<form id="transaction-form"><div class="tabs form-tabs" aria-label="Transaction type">' + kinds.map(kind =>
      button(kindNames[kind], 'transaction-kind', { type: 'tab', attrs: 'data-kind="' + kind + '" aria-pressed="' + (kind === fields.kind) + '"' })).join('') +
    '</div><input type="hidden" name="kind" value="' + fields.kind + '"><div class="form-grid"><label class="wide">Description<input name="title" maxlength="120" required placeholder="' +
    (fields.kind === 'income' ? 'e.g. Monthly salary' : fields.kind === 'transfer' ? 'e.g. Move to savings' : 'e.g. Weekly groceries') + '" value="' +
    escape(fields.title) + '"></label><label>Amount' + currencyInput('amount', fields.amount) + '</label><label class="date-field">Date' +
    dateControl(fields.date, 'name="date" required max="' + dateMax + '"') + '</label><label class="' + (fields.kind === 'transfer' ? '' : 'wide') + '">' + accountLabel + '<select name="account" required>' +
    accountOptions('Choose an account', account, entry?.account) + '</select></label>' + destination + transferHelp +
    pocketField(account, fields.pocket, false, isTransfer) + (isTransfer ? pocketField(fields.to, fields.toPocket, true) : '') +
    (isTransfer ? feeFields : categoryFields) + '<label class="wide">Notes <span class="optional">(optional)</span><textarea name="notes" rows="2" maxlength="2000">' +
    escape(fields.notes) + '</textarea></label></div>' + formActions(entry ? 'Save changes' : 'Add transaction', entry ?
      makeRecurring + button('Delete', 'delete-transaction', { type: 'danger-quiet', symbol: 'trash' }) : '') + '</form>', 'list');
  if (isTransfer) updateTransferFee();
}

function updateTransferFee() {
  const form = $('#transaction-form');
  const amount = centsFromInput(form.elements.amount.value);
  const fee = centsFromInput(form.elements.fee.value.trim() || '0');
  const categories = form.querySelector('.fee-categories');
  categories.hidden = categories.disabled = !(fee > 0);
  $('#transfer-total').textContent = amount > 0 && fee !== null ? euros(amount + fee) : '—';
}

function cryptoTransferHelp(from, to) {
  if (data.account.get(from)?.kind === cryptoAccountType) {
    return 'Enter the amount received. Update the quantity in Crypto to include any fee paid from your holdings.';
  }
  return data.account.get(to)?.kind === cryptoAccountType ?
    'Enter the purchase amount before fees. Update the holding quantity in Crypto after saving.' : '';
}

function openRecord(type, id, context = {}) {
  if (id && recordsOf(type, id).length > 1) { openConflicts(); return; }
  const record = data[type].get(id);
  if (id && !record) throw new Error('This record is no longer available.');
  const palette = type === 'account' ? accountColors : colors;
  const fields = record ?? { name: '', kind: context.accountKind ?? 'Checking', opening: 0, color: palette[data[type].size % palette.length], category: context.parent };
  const incomeGroup = type === 'category' && (record ? categoryKind(record) : categoryTab) === 'income';
  const title = incomeGroup ? 'Income category' : titleFor[type];
  modal = { kind: 'record', type, id, record, parent: fields.category, parents: recordsOf(type, id), after: context.after };
  const isCrypto = fields.kind === cryptoAccountType;
  const allowedTypes = record && isCrypto ? [cryptoAccountType] : accountTypes.filter(kind =>
    kind !== cryptoAccountType || (!record && !context.after));
  const form = type === 'account' ? '<label>Type<select name="kind">' + allowedTypes.map(value => option(value, value, fields.kind)).join('') +
    '</select></label><div id="account-opening"' + (isCrypto ? ' hidden' : '') + '><label>Opening balance' +
    currencyInput('opening', amountValue(fields.opening), !isCrypto) + '</label></div>' +
    '<p class="help-wide" id="fiat-account-help"' + (isCrypto ? ' hidden' : '') + '>Enter a negative balance for money you owe.</p>' +
    '<p class="help-wide" id="crypto-account-help"' + (isCrypto ? '' : ' hidden') + '>The balance comes from the market value of holdings assigned to this account.</p>' : '';
  const colorField = type === 'subcategory' ? '' : '<label class="wide">Color<select name="color">' +
    palette.map(value => option(value, value[0].toUpperCase() + value.slice(1), fields.color)).join('') + '</select></label>';
  const remove = record ? button(record.archived ? 'Restore' : 'Archive', 'archive-record', { type: 'quiet', symbol: 'archive' }) : '';
  const hasAccountHistory = type === 'account' && data.accountReferences.has(id);
  modal.removal = record ? categoryRemoval(data, type, id) : [];
  const deleting = modal.removal.length ?
    button('Delete ' + type, 'delete-category', { type: 'danger-quiet', symbol: 'trash' }) :
    record && type === 'account' && !hasAccountHistory ?
    button('Delete account', 'delete-account', { type: 'danger-quiet', symbol: 'trash' }) : '';
  const archiveHelp = record && type !== 'account' && !modal.removal.length ?
    '<p class="help-wide">This group is in use or has a pending conflict. Reassign linked transactions or subscriptions and resolve conflicts before deleting it.</p>' :
    record && hasAccountHistory ?
    '<p class="help-wide">Accounts with linked transactions, pockets, holdings, or subscriptions can be archived to keep their history.</p>' : '';
  const activity = record && type === 'account' ? button('View activity', 'account-history', { type: 'quiet', attrs: 'data-id="' + escape(record.id) + '"' }) : '';
  const holding = record && isCrypto && !record.archived ? button('Add holding', 'add-account-holding', {
    type: 'quiet', attrs: 'data-id="' + escape(record.id) + '"'
  }) : '';
  const caption = type === 'account' ? (context.after ? 'Create an account to record your first transaction.' : 'Set where your money is held.') :
    type === 'subcategory' ? 'Under ' + (data.category.get(fields.category)?.name ?? 'a category') : incomeGroup ? 'Group payments from the same source.' : 'Create a group for related expenses.';
  modalShell((record ? 'Edit ' : 'Add ') + title.toLowerCase(), caption, '<form id="record-form"><div class="form-grid"><label class="wide">Name<input required name="name" maxlength="70" value="' +
    escape(fields.name) + '" placeholder="' + (type === 'account' ? 'e.g. Everyday Checking' : incomeGroup ? 'e.g. Rental income' : type === 'category' ? 'e.g. Travel' : categoryKind(data.category.get(fields.category)) === 'income' ? 'e.g. Commission' : 'e.g. Hotels') + '"></label>' +
    form + colorField + archiveHelp + '</div>' + formActions(record ? 'Save changes' : 'Add ' + title.toLowerCase(), remove + activity + holding + deleting) + '</form>', type === 'account' ? accountIcon(fields.kind) : 'tag');
}

function confirmDialog(title, caption, submit, onConfirm, symbol = 'alert') {
  modal = { kind: 'confirm', onConfirm };
  modalShell(title, caption, '<form id="confirm-form">' + formActions(submit) + '</form>', symbol);
}

function conflictDetail(variant) {
  const value = variant.value;
  if (!value) return 'Deleted';
  if (variant.type === 'pocket') return [value.name, value.icon, value.color, value.archived ? 'Archived' : 'Active',
    value.goal && !pocketHidden(data.account.get(value.account) ?? {}, visibleAccountBalances) ? euros(value.goal) : ''].filter(Boolean).join(' · ');
  if (variant.type === 'transaction') {
    const account = data.account.get(value.account)?.name ?? 'Unknown account';
    const target = data.account.get(value.to)?.name;
    const sub = data.subcategory.get(value.subcategory)?.name ?? data.category.get(value.category)?.name;
    return [kindNames[value.kind] + ' · ' + euros(value.amount), displayDate(value.date), target ? account + ' → ' + target : account,
      pocketName(data, value.pocket), pocketName(data, value.toPocket), value.fee ? 'Fee ' + euros(value.fee) : '', sub ? 'Category: ' + sub : '', value.notes ? 'Notes: ' + value.notes : ''].filter(Boolean).join(' · ');
  }
  if (variant.type === 'holding') {
    const account = data.account.get(value.cryptoAccount)?.name ?? (value.cryptoAccount ? 'Crypto account unavailable' : 'Unassigned');
    const amounts = cryptoVisible ? value.quantity + (value.cost === null ? '' : ' · ' + euros(value.cost)) : 'Amounts hidden';
    return [value.pair, account, amounts].join(' · ');
  }
  if (variant.type === 'subscription') {
    const term = value.terms.at(-1);
    return [term.title, pocketName(data, term.pocket) ?? 'Unallocated', euros(term.amount), subscriptionCadences[term.cadence],
      value.ended ? 'Ended ' + displayDate(value.ended) : 'Next ' + displayDate(subscriptionNextCharge(value))].join(' · ');
  }
  if (variant.type === 'account') {
    const valuation = value.kind === cryptoAccountType ? 'Market value' : euros(value.opening) + ' opening balance';
    return value.kind + ' · ' + valuation + ' · ' + (value.archived ? 'Archived' : 'Active');
  }
  if (variant.type === 'category') return 'Color: ' + value.color + ' · ' + (value.archived ? 'Archived' : 'Active');
  return (data.category.get(value.category)?.name ?? 'Unknown category') + ' · ' + (value.archived ? 'Archived' : 'Active');
}

function openConflicts() {
  const conflicts = data.conflicts;
  if (!conflicts.length) { toast('There are no conflicting edits.'); return; }
  modal = { kind: 'conflicts', conflicts };
  const captions = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' });
  modalShell('Review conflicting edits', 'Choose the version to keep. Until then, Milo displays one provisional version.',
    '<div class="conflict-list">' + conflicts.map(({ type, record, variants }, group) => '<section><h3>' + titleFor[type] + '</h3>' +
      variants.map((variant, index) => '<div class="variant"><div><strong>' + escape(variant.value?.title ?? variant.value?.name ?? variant.value?.terms?.at(-1).title ?? 'Deleted record') +
        '</strong><p>' + escape(conflictDetail(variant)) + '</p><small>' + captions.format(new Date(variant.at)) + (index === 0 && (variant.value || !data[type].has(record)) ? ' · Currently displayed' : '') +
        '</small></div>' + button('Keep', 'keep-version', { attrs: 'data-group="' + group + '" data-index="' + index + '"' }) + '</div>').join('') +
      '</section>').join('') + '</div>' + fieldsError(), 'alert');
}

function openInstall() {
  modal = { kind: 'install' };
  const instructions = installed() ? '<p>You’re already using the installed app.</p>' : '<ul><li><strong>iPhone</strong> · In Safari, use Share, Add to Home Screen, then enable Open as Web App.</li>' +
    '<li><strong>Mac</strong> · In Safari, use Share and Add to Dock. Chrome also offers an install option.</li>' +
    '<li><strong>Windows</strong> · In Edge or Chrome, use the install icon in the address bar or look for the install option in the browser menu.</li></ul>';
  modalShell('Install Milo', 'Open your ledger from your home screen, Dock, or taskbar.',
    '<div class="install-options">' + instructions + (installPrompt ? button('Install Milo', 'prompt-install', { type: 'primary', symbol: 'download' }) : '') + '</div>', 'phone');
}

function openAbout() {
  modal = { kind: 'about' };
  modalShell('About Milo', '', '<div class="about-copy">' +
    '<p>I built Milo when I started working and wanted to see where my money went, what I had across my accounts, and how much I spent between paydays.</p>' +
    '<p>My grandmother used to repeat a saying from Campania.</p>' +
    '<blockquote><p lang="nap"><em>Astìpate ’o milo pe’ quanno te vène sete.</em></p><p>“Save the apple for when you get thirsty.”</p></blockquote>' +
    '<p>That’s where Milo gets its name. I also wanted my records to stay readable over time, so Milo can export movements as CSV and back up the full ledger as JSON.</p></div>', 'info');
}

async function saveApplePayPreference(control) {
  const enabled = control.checked;
  control.disabled = true;
  try {
    await setMeta(db, applePayPreferenceKey, enabled ? new Date().toISOString() : null);
    autoCategorizeApplePay = enabled;
    channel?.postMessage({ setting: applePayPreferenceKey });
  } catch (error) {
    report(error);
  } finally {
    const toggle = $('#apple-pay-auto-categories');
    if (toggle) {
      toggle.checked = autoCategorizeApplePay;
      toggle.disabled = false;
      toggle.focus({ preventScroll: true });
    }
  }
}

function formData(id) { return Object.fromEntries(new FormData($('#' + id))); }

function download(content, name, mime) {
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const anchor = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

function prepareIdentity() {
  if (identityReady || !clientId) return;
  loadIdentity().then(() => { identityReady = true; }).catch(() => {});
}

function scheduleSync(delay = 1200) {
  clearTimeout(syncTimer);
  if (!demo && connected() && navigator.onLine) syncTimer = setTimeout(() => runSync().catch(report), delay);
}

async function connect() {
  if (!clientId || demo || syncBusy) return;
  if (!navigator.onLine) throw new Error('Connect to the internet to sign in to Google Drive.');
  if (!identityReady) {
    await loadIdentity();
    identityReady = true;
    toast('Google Sign-In is ready. Click Connect Google Drive to continue.');
    return;
  }
  const access = withDriveSignIn(() => googleToken(clientId));
  driveError = '';
  syncBusy = true;
  render();
  try { token = await access; }
  catch (error) { driveError = error.message; }
  finally { syncBusy = false; }
  if (connected()) await runSync(true);
  else {
    render();
    if (driveError && page !== 'settings') toast(driveError);
  }
}

async function runSync(manual = false) {
  if (demo || !connected() || syncBusy || !navigator.onLine) return;
  syncBusy = true;
  driveError = '';
  const session = token;
  if (page === 'settings') render();
  else renderTopbar(workspaceChrome().top);
  try {
    const result = await syncDrive(db, session.value, clientId);
    binding = result.binding;
    lastSync = result.at;
    channel?.postMessage({ store: 'personal' });
    if (manual) toast('Google Drive is up to date.');
  } catch (error) {
    if (error.code === 401 || !binding) token = undefined;
    driveError = error.message;
    if (manual && page !== 'settings') toast(driveError);
  } finally {
    syncBusy = false;
    if (!demo) await refresh('personal');
  }
}

const actions = {
  'add-subscription': () => openSubscription(),
  'edit-subscription': el => openSubscription(el.dataset.id),
  'make-subscription': makeSubscription,
  'end-subscription': () => {
    const { id, parents, record } = modal;
    confirmDialog('End subscription?', 'Future charges will stop. Charges already recorded stay in your ledger.', 'End subscription',
      () => save('subscription', id, { terms: record.terms, ended: day() }, parents, 'Subscription ended.'), 'archive');
  },
  'new-transaction': el => openTransaction('', 'expense', el.dataset.date),
  'toggle-pockets': el => {
    const { account } = el.dataset;
    if (!expandedPockets.delete(account)) expandedPockets.add(account);
    render();
    main.querySelector('[data-action="toggle-pockets"][data-account="' + CSS.escape(account) + '"]')?.focus({ preventScroll: true });
  },
  'new-pocket': el => openPocket(el.dataset),
  'edit-pocket': el => openPocket(el.dataset),
  'archive-pocket': archivePocket,
  'delete-pocket': () => {
    const { id, record, parents } = modal;
    if (parents.length > 1) return openConflicts();
    const reason = pocketRemovalError(data, id);
    if (reason) throw new Error(reason);
    confirmDialog('Delete pocket?', 'Permanently remove “' + record.name +
      '” from this account. Past transactions keep their labels and your balance stays the same.',
      'Delete pocket', () => save('pocket', id, null, parents, 'Pocket deleted.'), 'trash');
  },
  'move-pocket': el => openMove(el.dataset),
  'pocket-history': el => openPocketHistory(el.dataset),
  'new-account': () => openRecord('account', ''),
  'add-holding': () => openHolding(),
  'add-account-holding': el => openHolding('', el.dataset.id),
  'edit-holding': el => openHolding(el.dataset.id),
  'retry-catalog': () => prepareCatalog(true),
  'pick-crypto': el => {
    modal.asset = cryptoCatalog.pairs.find(item => item.pair === el.dataset.pair);
    if (!modal.asset) return;
    const selection = $('#selected-crypto');
    selection.textContent = modal.asset.name + ' · ' + modal.asset.pair;
    selection.hidden = false;
    updateCryptoSearch();
    $('#crypto-quantity').focus();
  },
  'delete-holding': () => {
    const { id, parents } = modal;
    confirmDialog('Delete holding?', 'This removes the holding and its linked amount from Overview.',
      'Delete holding', () => save('holding', id, null, parents, 'Holding deleted.'), 'trash');
  },
  'crypto-refresh': () => refreshPrices(true),
  'toggle-crypto': () => {
    cryptoVisible = !cryptoVisible;
    renderPrices();
  },
  'toggle-balance': el => {
    const { id } = el.dataset;
    if (!id) totalBalanceVisible = !totalBalanceVisible;
    else if (!visibleAccountBalances.delete(id)) visibleAccountBalances.add(id);
    render();
    main.querySelector('[data-action="toggle-balance"][data-id="' + CSS.escape(id) + '"]')?.focus({ preventScroll: true });
  },
  'category-type': el => {
    categoryTab = el.dataset.kind;
    render();
    main.querySelector('.category-tabs [aria-pressed="true"]').focus({ preventScroll: true });
  },
  'new-category': () => openRecord('category', ''),
  'new-subcategory': el => openRecord('subcategory', '', { parent: el.dataset.id }),
  'edit-record': el => el.dataset.type === 'transaction' ? openTransaction(el.dataset.id) : openRecord(el.dataset.type, el.dataset.id),
  'account-history': el => {
    filters = { ...defaultFilters(), account: el.dataset.id };
    listPage = 0;
    if (dialog.open) dialog.close();
    go('transactions');
  },
  'select-calendar-day': el => selectCalendarDate(el.dataset.date, '.calendar-day[aria-pressed="true"]'),
  'calendar-month': el => {
    const step = Number(el.dataset.step);
    selectCalendarDate(step ? shiftMonth(calendarDate, step) : day(), '[data-action="calendar-month"][data-step="' + step + '"]');
  },
  'breakdown-kind': el => {
    if (breakdownKind === el.dataset.kind) return;
    breakdownKind = el.dataset.kind;
    spendingCategory = '';
    const scroll = $('.plot-scroll')?.scrollLeft;
    render();
    if (scroll) $('.plot-scroll').scrollLeft = scroll;
    main.querySelector('.spending [aria-pressed="true"]').focus({ preventScroll: true });
  },
  'select-spending': el => {
    const category = el.dataset.id;
    spendingCategory = spendingCategory === category ? '' : category;
    const listTop = $('.spend-list').scrollTop;
    const chartLeft = $('.plot-scroll').scrollLeft;
    render();
    $('.spend-list').scrollTop = listTop;
    $('.plot-scroll').scrollLeft = chartLeft;
    if (el.matches('button')) main.querySelector('.spend-row[data-id="' + CSS.escape(category) + '"]').focus({ preventScroll: true });
  },
  'category-history': el => {
    const { start, end } = rangeFor(period, undefined, payDay);
    filters = { ...defaultFilters(), kind: breakdownKind, category: el.dataset.id, from: start, to: end };
    listPage = 0;
    go('transactions');
  },
  'transaction-kind': el => {
    const { kind, account, amount, title, notes, date, to, fee, pocket, toPocket } = formData('transaction-form');
    if (kind === el.dataset.kind) return;
    // Keep selections inside their own tab, including unsaved edits.
    const draft = modal.drafts[kind];
    if (kind === 'transfer') Object.assign(draft, { to: to ?? '', fee, toPocket });
    const fields = $('#transaction-form').elements;
    draft.category = fields.category.value;
    draft.subcategory = fields.subcategory.value;
    drawTransaction({ kind: el.dataset.kind, account, amount, title, notes, date, pocket });
    dialog.querySelector('[data-kind="' + el.dataset.kind + '"]').focus();
  },
  'filter-type': el => {
    filters.kind = el.dataset.kind;
    if (filters.kind && filters.kind !== filterKind(filters.category)) filters.category = '';
    listPage = 0;
    render();
    main.querySelector('[data-action="filter-type"][aria-pressed="true"]').focus();
  },
  'clear-filters': () => {
    filters = defaultFilters();
    listPage = 0;
    render();
    $('#transaction-search').focus();
  },
  'page-prev': () => { listPage = Math.max(0, listPage - 1); $('#transaction-results').innerHTML = renderResults(); },
  'page-next': () => { listPage++; $('#transaction-results').innerHTML = renderResults(); },
  personal: () => selectWorkspace(false),
  demo: () => selectWorkspace(true),
  close: () => dialog.close(),
  'delete-transaction': () => {
    const { id, parents } = modal;
    const message = modal.entry.fee ? 'This removes both the transfer and its fee.' :
      'This removes the movement from your balances and transaction list.';
    confirmDialog('Delete transaction?', message, 'Delete transaction',
      () => save('transaction', id, null, parents, 'Transaction deleted.'), 'trash');
  },
  'delete-category': () => {
    const { type, record, removal } = modal;
    const count = removal.length - 1;
    const children = count ? ' and ' + count + ' unused ' + (count === 1 ? 'subcategory' : 'subcategories') : '';
    confirmDialog('Delete ' + type + '?', 'Remove “' + record.name + '”' + children + ' from your ledger.',
      'Delete ' + type, () => saveBatch(removal.map(item => operation(item.type, item.record, null, item.parents)),
        titleFor[type] + ' deleted.', { categoryBase: demoPrefix() }), 'trash');
  },
  'delete-account': () => {
    const { id, record, parents } = modal;
    confirmDialog('Delete account?', 'Remove “' + record.name + '” and its balance from your ledger.', 'Delete account',
      () => save('account', id, null, parents, 'Account deleted.'), 'trash');
  },
  'archive-record': () => {
    const { type, id, record, parents } = modal;
    const { id: _id, ...value } = record;
    if (record.archived) return save(type, id, { ...value, archived: false }, parents, titleFor[type] + ' restored.');
    confirmDialog('Archive ' + titleFor[type].toLowerCase() + '?',
      type === 'account' ? 'Past transactions and the balance stay in your ledger. The account is hidden from new transactions.' :
        'Past transactions keep their labels. Archived groups are hidden from new transactions.',
      'Archive ' + titleFor[type].toLowerCase(), () => save(type, id, { ...value, archived: true }, parents, titleFor[type] + ' archived.'), 'archive');
  },
  csv: async () => {
    const sample = demo && page === 'transactions';
    const exportData = demo && !sample ? viewOf([...seedOps, ...await read(db, 'personal')]) : data;
    download(movementCsv(exportData), 'milo-' + (sample ? 'sample-' : '') + 'transactions-' + day() + '.csv', 'text/csv;charset=utf-8');
    toast('CSV downloaded.');
  },
  backup: async () => {
    const operations = await read(db, 'personal');
    download(JSON.stringify(backup(operations, cryptoQuotes), null, 2), 'milo-backup-' + day() + '.json', 'application/json');
    toast('Personal backup downloaded.');
  },
  import: () => $('#backup-picker').click(),
  conflicts: openConflicts,
  'keep-version': async el => {
    const { type, record, variants } = modal.conflicts[Number(el.dataset.group)];
    const { value } = variants[Number(el.dataset.index)];
    if (!value && (data.categoryReferences.has(type + ':' + record) ||
      (type === 'category' && [...data.subcategory.values()].some(child => child.category === record)))) {
      throw new Error('This group is now linked to your ledger. Keep a named version and archive it if needed.');
    }
    await save(type, record, value, variants, 'Conflict resolved.');
    if (data.conflicts.length) openConflicts();
  },
  install: openInstall,
  about: openAbout,
  'prompt-install': async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const result = await installPrompt.userChoice;
    installPrompt = undefined;
    if (result.outcome === 'accepted') dialog.close();
    else openInstall();
  },
  'drive-settings': () => {
    go('settings');
    requestAnimationFrame(() => $('#drive-settings')?.scrollIntoView({ block: 'nearest' }));
  },
  'copy-apple-pay-account': async el => {
    await navigator.clipboard.writeText(el.dataset.id);
    toast('Account ID copied.');
  },
  connect,
  sync: () => runSync(true),
  disconnect: () => {
    if (syncBusy) { toast('Wait for the current sync to finish.'); return; }
    token = undefined;
    driveError = '';
    clearTimeout(syncTimer);
    render();
    toast('Google Drive disconnected on this device.');
  }
};

document.addEventListener('click', event => {
  const target = event.target.closest('[data-action]');
  const action = actions[target?.dataset.action];
  if (!db || $('#app-lock').open || !action || target.disabled || target.getAttribute('aria-disabled') === 'true') return;
  event.preventDefault();
  Promise.resolve().then(() => action(target)).catch(report);
});

function refreshDateCaption(event) {
  const input = event.target;
  if (input.matches('.date-control input')) {
    input.nextElementSibling.firstElementChild.textContent = dateCaption(input.value);
  }
}

document.addEventListener('input', refreshDateCaption);
document.addEventListener('change', refreshDateCaption);

document.addEventListener('input', event => {
  if (['account', 'pocket', 'amount', 'fee', 'first'].includes(event.target.name)) {
    $('#allow-shortfall')?.closest('label').remove();
  }
  if (['amount', 'fee'].includes(event.target.name) && $('#transfer-total')) updateTransferFee();
  if (event.target.id === 'crypto-search') updateCryptoSearch();
  if (event.target.id === 'transaction-search') {
    filters.search = event.target.value;
    listPage = 0;
    $('#transaction-results').innerHTML = renderResults();
    const clear = $('.clear-filters');
    if (Object.values(filters).some(Boolean) !== !!clear.firstChild) clear.innerHTML = Object.values(filters).some(Boolean) ?
      button('Clear filters', 'clear-filters', { type: 'quiet' }) : '';
  }
});

document.addEventListener('change', event => {
  const { id, value, name } = event.target;
  if (modal?.kind === 'move' && ['from', 'to'].includes(name)) {
    const other = event.target.form.elements[name === 'from' ? 'to' : 'from'];
    if (other.value === value) other.value = [...other.options].find(option => option.value !== value).value;
  }
  if (['account', 'to'].includes(name) && ['transaction', 'subscription'].includes(modal?.kind)) {
    const field = name === 'to' ? 'toPocket' : 'pocket';
    $('#field-' + field).outerHTML = pocketField(value, '', name === 'to', !!$('#crypto-transfer-help'));
  }
  if (name === 'kind' && modal?.kind === 'record' && modal.type === 'account') {
    const isCrypto = value === cryptoAccountType;
    $('#account-opening').hidden = isCrypto;
    $('#account-opening input').required = !isCrypto;
    $('#fiat-account-help').hidden = isCrypto;
    $('#crypto-account-help').hidden = !isCrypto;
  } else if (name === 'legacyAccount' && modal?.kind === 'holding') {
    $('#legacy-book-value').hidden = !value;
  } else if (['account', 'to'].includes(name) && $('#crypto-transfer-help')) {
    const { account, to } = formData('transaction-form');
    $('#crypto-transfer-help').textContent = cryptoTransferHelp(account, to);
  } else if (id === 'overview-period' || id === 'pay-day') {
    if (id === 'overview-period') period = value;
    else payDay = Number(value);
    spendingCategory = '';
    render();
    $('#' + id).focus();
    setMeta(db, 'overviewPreferences', { period, payDay }).catch(report);
  } else if (id === 'apple-pay-auto-categories') {
    saveApplePayPreference(event.target);
  } else if (['filter-account', 'filter-category', 'filter-from', 'filter-to'].includes(id)) {
    const key = id.slice(7);
    filters[key] = value;
    if (key === 'category' && value && filters.kind !== 'transfer') filters.kind = filterKind(value);
    listPage = 0;
    render();
    $('#' + id).focus();
  } else if (name === 'category' && modal?.kind === 'subscription') {
    dialog.querySelector('[name="subcategory"]').innerHTML = subOptions(value, '', modal.record?.terms.at(-1).subcategory);
  } else if (name === 'category' && modal?.kind === 'transaction') {
    const original = modal.entry?.kind === event.target.form.elements.kind.value ? modal.entry.subcategory : undefined;
    const sub = event.target.form.elements.subcategory;
    const income = event.target.form.elements.kind.value === 'income';
    sub.innerHTML = subOptions(value, '', original, income);
    if (income) {
      sub.disabled = !value;
      return;
    }
    $('#subcategory-help').textContent = activeIncluding('subcategory', original).some(sub => sub.category === value) ?
      '' : 'Add an active subcategory in Categories to use this category.';
  }
});

async function submitHolding() {
  const { id, parents, asset } = modal;
  const { quantity: rawQuantity, cost: rawCost, cryptoAccount = '', legacyAccount: account = '', bookValue: rawBookValue } = formData('holding-form');
  const quantity = quantityFromInput(rawQuantity);
  const cost = rawCost.trim() ? centsFromInput(rawCost) : null;
  const bookValue = account ? centsFromInput(rawBookValue) : 0;
  if (!asset) throw new Error('Choose a cryptocurrency from the search results.');
  if (bookValue === null) {
    $('.holding-adjustment').open = true;
    throw new Error('Enter the amount already included in the linked cash account.');
  }
  if (!quantity) throw new Error('Enter a positive quantity with up to 36 decimal places.');
  if (rawCost.trim() && cost === null) throw new Error('Enter a purchase cost with up to two decimal places.');
  if (cryptoAccount && data.account.get(cryptoAccount)?.kind !== cryptoAccountType && cryptoAccount !== asset.cryptoAccount) {
    throw new Error('Choose a Crypto account.');
  }
  const { name, pair } = asset;
  await save('holding', id || crypto.randomUUID(), { name, pair, quantity, cost, account, bookValue, cryptoAccount }, parents,
    id ? 'Holding updated.' : 'Holding added.');
}

async function submitSubscription() {
  const { id, parents, record, first: previousNext, originId } = modal;
  const form = formData('subscription-form');
  const title = form.title.trim();
  const amount = centsFromInput(form.amount);
  const effective = id ? shift(day(), 1) : day();
  if (!title) throw new Error('Enter a subscription name.');
  if (amount === null || amount <= 0) throw new Error('Enter a positive amount with up to two decimal places.');
  if (form.first < effective) throw new Error('Choose a date on or after ' + displayDate(effective) + '.');
  if (!transactionAccounts(record?.terms.at(-1).account).some(item => item.id === form.account)) {
    throw new Error('Choose an account for the subscription.');
  }
  if (categoryKind(data.category.get(form.category)) !== 'expense' || data.subcategory.get(form.subcategory)?.category !== form.category) {
    throw new Error('Choose a subcategory that belongs to the selected category.');
  }
  if (originId && recordsOf('subscription', originId).length) throw new Error('This expense already has a subscription.');
  const previous = record?.terms.at(-1);
  const first = previous?.cadence === form.cadence && previousNext === form.first ? previous.first : form.first;
  const term = { since: id ? effective : first, first, cadence: form.cadence, title, amount, account: form.account,
    category: form.category, subcategory: form.subcategory };
  if (form.pocket) term.pocket = form.pocket;
  if (!id && first === day() && !confirmShortfall(term)) return;
  const history = record?.terms.filter(item => item.since < effective) ?? [];
  await save('subscription', id || originId || crypto.randomUUID(), { terms: [...history, term], ended: '' }, parents,
    id ? 'Subscription updated.' : 'Subscription added.');
  if (!id && page !== subscriptionsRoute) go(subscriptionsRoute);
}

async function submitTransaction() {
  const form = formData('transaction-form');
  const amount = centsFromInput(form.amount);
  if (!form.title.trim()) throw new Error('Enter a description.');
  if (amount === null || amount <= 0) throw new Error('Enter a positive amount with up to two decimal places.');
  if (form.kind === 'transfer' && form.account === form.to) throw new Error('Choose a different destination account.');
  const fee = form.kind === 'transfer' ? centsFromInput(form.fee.trim() || '0') : 0;
  if (fee === null) throw new Error('Enter a non-negative fee with up to two decimal places.');
  const income = form.kind === 'income';
  const categorized = income || form.kind === 'expense' || fee > 0;
  const fromCrypto = data.account.get(form.account)?.kind === cryptoAccountType;
  const toCrypto = data.account.get(form.to)?.kind === cryptoAccountType;
  if (fromCrypto && form.kind !== 'transfer') throw new Error('Choose a cash account for income or expenses.');
  if (fromCrypto && toCrypto) throw new Error('Choose a cash account for one side of the transfer.');
  const value = {
    title: form.title.trim(), kind: form.kind, amount, date: form.date, account: form.account,
    to: form.kind === 'transfer' ? form.to : '', category: categorized ? form.category : '',
    subcategory: categorized ? form.subcategory || '' : '', notes: form.notes.trim()
  };
  if (fee) value.fee = fee;
  if (form.pocket) value.pocket = form.pocket;
  if (form.toPocket) value.toPocket = form.toPocket;
  const group = data.category.get(value.category);
  if (categorized && value.category && (!group || categoryKind(group) !== (income ? 'income' : 'expense'))) {
    throw new Error('Choose a category for this transaction type.');
  }
  if (categorized && (!income || value.subcategory) && (!value.category || data.subcategory.get(value.subcategory)?.category !== value.category)) {
    throw new Error('Choose a subcategory that belongs to the selected category.');
  }
  if (!fromCrypto && !confirmShortfall(value, modal.entry)) return;
  await save('transaction', modal.id || crypto.randomUUID(), value, modal.parents, modal.id ? 'Transaction updated.' : 'Transaction added.');
}

async function submitRecord() {
  const { type, id, record, parent, parents, after } = modal;
  const form = formData('record-form');
  const name = form.name.trim();
  if (!name) throw new Error('Enter a name.');
  const archived = record?.archived ?? false;
  let value = { name, archived };
  if (type === 'account') {
    const isCrypto = form.kind === cryptoAccountType;
    if (record && isCrypto !== (record.kind === cryptoAccountType)) throw new Error('Create a separate account to change how its balance is calculated.');
    const opening = isCrypto ? 0 : centsFromInput(form.opening, true);
    if (opening === null) throw new Error('Enter a balance with up to two decimal places.');
    value = { ...value, kind: form.kind, color: form.color, opening };
  } else if (type === 'category') {
    value = { ...value, color: form.color, icon: record?.icon ?? 'tag' };
    if ((record ? categoryKind(record) : categoryTab) === 'income') value.kind = 'income';
  } else value = { ...value, category: parent };
  await save(type, id || crypto.randomUUID(), value, parents, titleFor[type] + (id ? ' updated.' : ' added.'));
  if (after) after();
}

async function saveClient() {
  const proposed = formData('drive-config').client.trim();
  if (!/^[a-z0-9-]+\.apps\.googleusercontent\.com$/i.test(proposed)) {
    throw new Error('Enter a Google OAuth client ID ending in .apps.googleusercontent.com.');
  }
  binding = await read(db, 'meta', 'driveBinding');
  if (binding && binding.client !== proposed) throw new Error('This ledger is already linked to a different OAuth client.');
  await setMeta(db, 'metaClient', proposed);
  clientId = proposed;
  token = undefined;
  driveError = '';
  render();
  prepareIdentity();
  toast('OAuth client saved. Connect Google Drive to continue.');
}

let submitting = false;
document.addEventListener('submit', event => {
  const submit = {
    'move-form': submitMove, 'pocket-form': submitPocket,
    'holding-form': submitHolding, 'subscription-form': submitSubscription, 'transaction-form': submitTransaction, 'record-form': submitRecord,
    'confirm-form': () => modal.onConfirm(), 'drive-config': saveClient
  }[event.target.id];
  if (!submit) return;
  event.preventDefault();
  if (submitting) return;
  submitting = true;
  const control = event.submitter;
  if (control) control.disabled = true;
  Promise.resolve().then(submit).catch(report).finally(() => {
    submitting = false;
    if (control) control.disabled = false;
  });
});

$('#backup-picker').addEventListener('change', async event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  try {
    const doc = JSON.parse(await file.text());
    const additions = readDocument(doc, 'ledger-backup');
    confirmDialog('Import this backup?', 'Merge ' + additions.length + ' saved changes into your personal ledger. Existing versions are preserved.',
      'Import backup', async () => {
        const result = await append(db, 'personal', additions);
        await selectWorkspace(false);
        channel?.postMessage({ store: 'personal' });
        if (dialog.open) dialog.close();
        toast(result.inserted ? 'Backup merged into your personal ledger.' : 'Your personal ledger already contains these changes.');
      }, 'upload');
  } catch (error) {
    toast(error instanceof SyntaxError ? 'This file is not valid JSON.' : error.message);
  }
});

dialog.addEventListener('close', () => {
  if (dialog.open) return;
  modal = undefined;
  if (restoreFocus?.isConnected) restoreFocus.focus();
  else if (db) main.focus({ preventScroll: true });
});

document.addEventListener('keydown', event => {
  if (!db || dialog.open || $('#app-lock').open || event.altKey || event.ctrlKey || event.metaKey ||
    event.target.closest?.('input, textarea, select, [contenteditable="true"]')) return;
  const calendarOffset = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key];
  if (calendarOffset && event.target.matches?.('.calendar-day')) {
    event.preventDefault();
    selectCalendarDate(shift(calendarDate, calendarOffset), '.calendar-day[aria-pressed="true"]');
  } else if (event.key.toLowerCase() === 'n') {
    event.preventDefault();
    openTransaction('');
  } else if (event.key === '/' && page === 'transactions') {
    event.preventDefault();
    $('#transaction-search').focus();
  }
});

window.addEventListener('hashchange', () => { if (data) route(); });
window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  installPrompt = event;
});
window.addEventListener('appinstalled', () => {
  installPrompt = undefined;
  if (data) render();
});
window.addEventListener('online', () => {
  if (!data) return;
  render();
  scheduleSync(150);
  quoteAttempts.clear();
  refreshPrices();
  if ($('#crypto-search')) prepareCatalog();
});
window.addEventListener('offline', () => { if (data) render(); });
document.addEventListener('visibilitychange', () => {
  if (!data) return;
  if (document.visibilityState !== 'visible' && ['move', 'pocket-history', 'pocket'].includes(modal?.kind)) dialog.close();
  if (document.visibilityState === 'visible') {
    refreshRecurringDate();
    scheduleSync(150);
    refreshPrices();
  } else if (totalBalanceVisible || cryptoVisible || visibleAccountBalances.size) {
    totalBalanceVisible = cryptoVisible = false;
    visibleAccountBalances.clear();
    if (pricePage()) render();
  }
});

async function init() {
  db = await openLedger();
  await initLock(db, () => { if (data && page === 'settings') render(); });
  const [savedAnchor, sample, savedClientId, savedBinding, savedSync, preferences, savedAutoCategories, savedCatalog, savedQuotes] = await Promise.all(
    ['anchor', 'sample', 'metaClient', 'driveBinding', 'lastSync', 'overviewPreferences', applePayPreferenceKey, 'cryptoCatalog', 'cryptoQuotes'].map(key => read(db, 'meta', key))
  );
  anchor = savedAnchor ?? await setMeta(db, 'anchor', day());
  demo = sample !== false;
  clientId = savedClientId ?? '';
  binding = savedBinding;
  lastSync = savedSync;
  cryptoCatalog = savedCatalog;
  cryptoQuotes = savedQuotes ?? {};
  autoCategorizeApplePay = savedAutoCategories === true
    ? await migrateApplePayPreference(db)
    : typeof savedAutoCategories === 'string';
  if (preferences && Object.hasOwn(overviewPeriods, preferences.period)) period = preferences.period;
  if (Number.isInteger(preferences?.payDay) && preferences.payDay >= 1 && preferences.payDay <= 31) payDay = preferences.payDay;
  await refresh(personal(), { rerender: false });
  if (!demo && clientId) prepareIdentity();
  if (!route()) {
    render();
    refreshPrices();
  }
  quickAdd.innerHTML = icon('plus', 26);
  quickAdd.hidden = false;
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
}

channel?.addEventListener('message', async event => {
  if (!data) return;
  try {
    if (event.data?.setting === applePayPreferenceKey) {
      autoCategorizeApplePay = typeof (await read(db, 'meta', applePayPreferenceKey)) === 'string';
      if (page === 'settings') render();
    } else if (event.data?.store === personal()) await refresh();
  } catch (error) {
    report(error);
  }
});

setInterval(() => {
  if (!data || document.visibilityState !== 'visible') return;
  refreshRecurringDate();
  if (connected()) runSync().catch(report);
  else if (token) { token = undefined; render(); }
  refreshPrices();
}, 45000);

init().catch(error => {
  db = undefined;
  main.removeAttribute('aria-busy');
  main.innerHTML = '<div class="panel fatal"><h1>Milo could not open</h1><p>' + escape(error.message) +
    '</p><button class="button primary" type="button" id="retry">Try again</button></div>';
  $('#retry').addEventListener('click', () => location.reload());
});
