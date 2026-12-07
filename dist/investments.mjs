const kraken = 'https://api.kraken.com/0/public/';
const fiat = new Set('AED ARS AUD BRL CAD CHF CLP CNY CZK DKK EUR GBP HKD HUF IDR ILS INR JPY KRW MXN MYR NOK NZD PLN RON RUB SAR SEK SGD THB TRY TWD UAH USD VND ZAR'.split(' '));
const names = { BTC: 'Bitcoin', ETH: 'Ethereum', SOL: 'Solana', XRP: 'XRP', DOGE: 'Dogecoin', ADA: 'Cardano', DOT: 'Polkadot', LTC: 'Litecoin' };
const featured = ['BTC/EUR', 'ETH/EUR'];
const decimals = /^\d{1,20}(?:\.\d{1,36})?$/;

export const cryptoAccountType = 'Crypto';
export const quoteLifetime = 5 * 60 * 1000;
export const catalogLifetime = 24 * 60 * 60 * 1000;
export const validMarketPair = pair => typeof pair === 'string' && /^[A-Z0-9][A-Z0-9._-]{0,29}\/EUR$/.test(pair);

export function quantityFromInput(input) {
  const clean = input.trim().replace(',', '.').replace(/^\./, '0.').replace(/^0+(?=\d)/, '');
  if (!decimals.test(clean) || !/[1-9]/.test(clean)) return null;
  return clean.includes('.') ? clean.replace(/0+$/, '').replace(/\.$/, '') : clean;
}

function marketValue(quantity, price) {
  const [whole, fraction = ''] = quantity.split('.');
  const [priceWhole, priceFraction = ''] = price.split('.');
  const scale = 10n ** BigInt(fraction.length + priceFraction.length);
  const cents = (BigInt(whole + fraction) * BigInt(priceWhole + priceFraction) * 100n + scale / 2n) / scale;
  return cents <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(cents) : null;
}

function addValues(left, right) {
  if (left === null || right === null) return null;
  const total = left + right;
  return Number.isSafeInteger(total) ? total : null;
}

export function portfolioOf(holdings, ledgerTotals, quotes, accounts) {
  const accountValues = new Map(ledgerTotals);
  for (const [id, account] of accounts) {
    if (account.kind === cryptoAccountType) accountValues.set(id, 0);
  }
  const allocations = new Map();
  const positions = [...holdings.values()].sort((a, b) => a.name.localeCompare(b.name) || a.pair.localeCompare(b.pair)).map(holding => {
    const { account, bookValue, cryptoAccount, pair, quantity, cost } = holding;
    if (account) allocations.set(account, (allocations.get(account) ?? 0) + bookValue);
    const quote = quotes[pair];
    const value = quote ? marketValue(quantity, quote.price) : null;
    if (accounts.get(cryptoAccount)?.kind === cryptoAccountType) {
      accountValues.set(cryptoAccount, addValues(accountValues.get(cryptoAccount), value));
    }
    return { ...holding, quote, value, gain: value === null || cost === null ? null : value - cost };
  });
  // A linked amount is already included in the account. Any excess cash stays in the account balance.
  let cash = 0;
  let deducted = 0;
  for (const [id, balance] of ledgerTotals) {
    const included = Math.min(Math.max(0, balance), allocations.get(id) ?? 0);
    cash += balance - included;
    deducted += included;
  }
  const value = positions.reduce((sum, item) => addValues(sum, item.value), 0);
  const lastChecked = positions.map(item => item.quote?.at).filter(Boolean).sort()[0];
  return { positions, cash, value, accountValues, deducted, lastChecked };
}

async function request(path, params = {}) {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 12000);
  try {
    const query = new URLSearchParams({ assetVersion: '1', ...params });
    const res = await fetch(kraken + path + '?' + query, {
      signal: abort.signal, credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer'
    });
    if (!res.ok) throw new Error('Kraken is unavailable.');
    const { error, result } = await res.json();
    if (error?.length) throw new Error(error.join(', '));
    if (!result || typeof result !== 'object') throw new Error('Kraken returned an invalid response.');
    return result;
  } finally { clearTimeout(timer); }
}

export async function loadCryptoCatalog() {
  const result = await request('AssetPairs');
  const pairs = Object.entries(result).flatMap(([pair, market]) => {
    if (!validMarketPair(pair) || market.status !== 'online' || market.quote !== 'EUR' || fiat.has(market.base)) return [];
    return [{ pair, name: Object.hasOwn(names, market.base) ? names[market.base] : market.base }];
  }).sort((a, b) => Number(featured.includes(b.pair)) - Number(featured.includes(a.pair)) || a.pair.localeCompare(b.pair));
  if (!pairs.length) throw new Error('Kraken returned no EUR markets.');
  return pairs;
}

async function ticker(pairs) {
  try {
    return await request('Ticker', { pair: pairs.join(',') });
  } catch (error) {
    // A delisted pair should not prevent quotes for the rest of the portfolio.
    if (!error.message.includes('Unknown asset pair')) throw error;
    if (pairs.length === 1) return {};
    const middle = Math.floor(pairs.length / 2);
    return { ...await ticker(pairs.slice(0, middle)), ...await ticker(pairs.slice(middle)) };
  }
}

export async function loadCryptoQuotes(pairs) {
  const quotes = {};
  for (let cursor = 0; cursor < pairs.length; cursor += 40) {
    const batch = pairs.slice(cursor, cursor + 40);
    const result = await ticker(batch);
    const at = new Date().toISOString();
    for (const pair of batch) {
      const price = result[pair]?.c?.[0];
      if (typeof price === 'string' && decimals.test(price) && /[1-9]/.test(price)) quotes[pair] = { price, at };
    }
  }
  return quotes;
}
