# Milo roadmap

## Cryptocurrency holdings

Add an **Investments** view for Bitcoin and Ethereum. Record the quantity held and, optionally, the purchase cost in euros. Update the position when holdings change.

- Refresh BTC/EUR and ETH/EUR prices when Milo is open and online. Show the last recorded price and when it was fetched while offline. [Candidate price source](https://docs.kraken.com/api-reference/market-data/get-ticker-information)
- Show the estimated value in euros and the gain or loss when the cost of the current holding is known. Price requests use the trading pairs. Quantities and costs stay in the ledger.
- Include holdings in JSON backups and optional Google Drive sync. When displaying the total balance, count each holding once alongside cash balances.

## Google Pay capture on Android

Explore using Android automation to send contactless purchases to Milo through its existing Google Apps Script and Drive sync. Start with [Google Wallet purchase notifications](https://support.google.com/wallet/answer/12059878) or a notification from the card issuer.

- Check which notifications include the amount, currency, and merchant for the cards used. Map each configured card to its Milo account.
- Identify purchases as Google Pay in Milo and prevent duplicate entries when Wallet and the bank both notify the same purchase.
