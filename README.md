<p align="center">
  <img src="./dist/icons/icon-192.png" width="72" alt="">
</p>

<h1 align="center">Milo</h1>

<p align="center">An offline-first personal finance tracker for income, expenses, and balances across accounts.</p>
<p align="center">Installable on macOS, iPhone, Android, and Windows.</p>

<p align="center">
  <strong><a href="https://francescopiocirillo.github.io/milo-personal-finance-tracker/">Open Milo on GitHub Pages</a></strong>
</p>
<p align="center">
  <a href="#install-on-your-device">Install Milo</a> ·
  <a href="./docs/google-drive-sync.md">Set up Google Drive sync</a>
</p>

![Milo running with sample data, showing account balances, income, expenses, and weekly cash flow](./docs/images/milo-overview.jpg)

## Why I built Milo

My grandmother used to repeat this saying from Campania.

> *Astìpate ’o milo pe’ quanno te vène sete.*
>
> “Save the apple for when you get thirsty.”

When I started working, I wanted to know where my money was going, what I had in each account, and how much I could put aside. I wanted something I could open on my phone or laptop and use to record a purchase in a few seconds. I named Milo after her saying because it reminds me why I want to keep track in the first place.

I took inspiration from Notion’s clean interface and used open formats so I can still read my records years from now.

## What it does

- **Overview** shows account balances, cash flow grouped from Monday through Sunday, and an interactive category chart. Switch between **Expenses** and **Income**, select a slice and choose **View transactions** to see its movements for the selected period. Income without a category appears under **Uncategorized**. Choose **Pay cycle** to view activity from a recurring payday through today. Use the eye next to **Total balance** to show or hide all three summary amounts together. Checking and Savings balances start hidden. Use the eye next to each account in **Overview** or **Accounts** to reveal its balance.
- **Transactions** records expenses, income, and transfers. Use the floating **+** to add one from any screen. Search by description or note, or filter by type, account, category, and date.
  In **Transfer**, the optional **Transfer fee** defaults to zero. A €100 transfer with a €1.50 fee debits €101.50 from the source account and credits €100 to the destination. Choose a category and subcategory for the fee. Milo remembers that choice for future transfer fees only. Edit the transfer to change or remove the fee.
  Open **Calendar** next to the transaction type filters to see daily totals and entries. Choose **List view** next to the month controls to go back.
- **Subscriptions** shows recurring expenses, upcoming charges, and estimated monthly and yearly costs.
- **Accounts** tracks balances in euros across bank accounts, cash, credit and prepaid cards, welfare accounts, and Crypto accounts. Set an opening balance for a cash account, including a negative one, and archive accounts while keeping their history. To delete an account without linked transactions, pockets, holdings, or subscriptions, open it and choose **Delete account**.
- **Categories** keeps **Expenses** and **Income** separate. Choose **Categories → Income → Add income category** to create a source of income. Both category and subcategory are optional on income transactions. Existing income stays uncategorized until you edit it.
  Open a category or subcategory to delete it when no existing transaction, transfer fee, active subscription or unresolved conflict uses it. Moving a payment to another category frees the old one immediately if nothing else uses it. Past charges that still appear in your ledger count even after a subscription ends. Deleting a category also removes its unused subcategories after confirmation.
- **Crypto** tracks crypto holdings in euros using public Kraken prices. An eye button keeps portfolio amounts hidden until you reveal them.

## Budget with Pockets

Open **Accounts** and tap the **+** beside the account balance on mobile. On desktop, choose **New pocket** under the account. Pockets are available for all active accounts except Crypto. Choose a name, color and icon, then optionally set aside money and add a savings goal. For example, split €30,000 in Savings into €20,000 for emergencies, €5,000 for a car and €5,000 **Unallocated**. The account still holds €30,000.

- Expand **Pockets** to see the breakdown. The account eye controls the amounts and progress bars. Select a pocket for history and editing. Once its balance is zero, choose **Edit pocket → Delete pocket** and confirm. This also works for archived pockets. Reassign active subscriptions first. Past transactions retain their pocket labels. Use **Archive** instead if you want to restore the pocket later.
- **Move money** redistributes funds within the account. These moves appear in pocket history and the JSON backup, outside income, expenses and the transaction CSV.
- Pick a pocket on an expense, income or subscription. Transfers support a pocket on either side. The source pays the fee. Existing entries and Apple Pay imports start in **Unallocated**. Edit a purchase to assign it.
- Milo warns before you spend more than a pocket holds. Recurring charges and changes synced from other devices can also leave a negative balance. The **Overview** warning lists pockets below zero, including **Unallocated**, regardless of the selected period. Select a row to review its history, then choose **Move money** to cover the shortfall. The warning clears automatically once all balances are non-negative.

Update all devices before using Pockets with Google Drive. Transaction CSVs include pocket names, with blank cells for unassigned funds. Use the full JSON backup to restore allocations and goals.

## Track subscriptions

Open **Transactions → Subscriptions** and choose **Add subscription**. Set the amount, account, category, frequency, and first automatic charge. From an existing expense, **Make recurring** copies those details and proposes the next charge date.

Milo includes charges that have come due whenever you open it, including charges due while it was closed. A monthly charge on the 31st falls on the last available day in shorter months and returns to the 31st when possible. Edit a single expense in **Transactions**, or edit the subscription to apply changes to future charges. **End subscription** stops future entries and keeps past activity.

Subscriptions and edits to individual automatic charges are included in JSON backups and optional Google Drive sync. Update Milo on each device to see subscriptions there.

## Track crypto

1. In **Accounts → Add account**, choose **Crypto** and name the account after your broker or wallet.
2. Open **Crypto → Add holding**. Choose a cryptocurrency from Kraken’s EUR catalog, select the Crypto account, and enter the exact **Quantity** from your broker. The **Total purchase cost** is optional and shows your estimated unrealized gain or loss.
3. Keep any uninvested euros in a regular account. To record a purchase or sale from a tracked cash account, use **New transaction → Transfer** between the cash and Crypto accounts. Then update the holding quantity and cost in **Crypto**. Include any fee paid from a Crypto account when updating the quantity sold. Only the fee counts as spending.

A Crypto account shows the market value of its holdings in **Accounts**. **Overview** adds cash and crypto once, including any unassigned holdings. A holding that already had a cash balance adjustment keeps it when assigned to a Crypto account. You can edit that adjustment from the holding’s **Existing cash balance adjustment**.

Milo checks prices while Overview, Accounts, or Crypto is open and online. While offline, it uses the last available prices. Kraken receives the requested market pairs. Quantities, costs, and account details stay in Milo’s ledger and are included in JSON backups and optional Google Drive sync. [Kraken’s public market data](https://docs.kraken.com/api-reference/market-data/get-ticker-information)

## Run it locally

From the repository root, start a static server with Python 3.

```sh
python3 -m http.server 8765 --bind 127.0.0.1 --directory dist
```

Open [localhost:8765](http://localhost:8765) to explore the sample workspace. Select **Use my data** to open your own ledger with a starter set of expense and income categories.

## Install on your device

Open [Milo on GitHub Pages](https://francescopiocirillo.github.io/milo-personal-finance-tracker/) on the device where you want to use it. Install it directly from your browser using the steps below. After the first online visit, you can open Milo and record transactions offline.

To start your own ledger, choose **Use my data** if the sample workspace appears. To sync your records across devices, follow the [Google Drive setup guide](./docs/google-drive-sync.md) using your own Google account.

| Device | How to install |
| --- | --- |
| **iPhone** | In Safari, use **Share → Add to Home Screen**, then turn on **Open as Web App**. [Apple guide](https://support.apple.com/guide/iphone/iphea86e5236/ios) |
| **Android** | In Chrome, open the browser menu and select **Install** from the app or shortcut options. [Chrome guide](https://support.google.com/chrome/answer/9658361?co=GENIE.Platform%3DAndroid) |
| **macOS** | In Safari, choose **Share → Add to Dock**. [Apple guide](https://support.apple.com/guide/safari/ibrw9e991864/mac) |
| **Windows** | In Edge, select the install icon in the address bar. You can also use Chrome’s app installation option. [Edge guide](https://learn.microsoft.com/microsoft-edge/progressive-web-apps/ux) |

## App lock

Open **Settings → App lock → Set PIN** and confirm six digits. Milo locks at startup and when you leave it. Use **Lock now** to lock immediately. Each installation has its own lock. Keep your PIN and a current backup somewhere safe. Changing or removing the PIN requires the current PIN.

After setting a PIN, choose **Set up biometric unlock**, confirm your Milo PIN and select **Create passkey**. This option appears when your browser supports a built-in WebAuthn authenticator over HTTPS or localhost. With a passkey enabled, Milo tries to unlock once on launch and when returning from the background. If your browser requires a tap or you cancel, choose **Unlock with passkey** or enter your Milo PIN. **Lock now** always waits for you.

When you start Google Drive sign-in from an unlocked Milo session, Milo hides your data. If Google grants access and you return within 60 seconds, you can continue without unlocking again. Cancellation, errors, **Lock now** or a timeout require a fresh unlock. This exception applies only to Google Drive sign-in. Regular sync and other app switches keep the usual lock behavior.

On mobile, use the built-in keypad. The sixth digit submits your PIN at unlock. During setup, the keypad moves to the next field automatically. **Delete** removes one digit and **Clear** starts over.

| Device | Possible verification methods |
|---|---|
| iPhone or iPad | Face ID, Touch ID or device passcode |
| Android | Fingerprint, supported face unlock or screen lock |
| Mac | Touch ID or Mac password |
| Windows | Windows Hello face recognition, fingerprint or PIN |

Your device chooses the verification method. Milo cannot require a specific sensor or access biometric data. Your passkey provider may sync the passkey. Turning it off in Milo removes the local link.

This is a local screen lock. It does not encrypt IndexedDB, Drive data or exported files. The PIN verifier and passkey registration stay out of Milo backups and Drive sync.

## Data and backups

Milo saves your records in IndexedDB in the browser. Use the gear in the top bar to open **Settings**, then look under **Data and backups**.

| Action | When I use it |
| --- | --- |
| **Export CSV** | To review transactions in Excel, Numbers, or a text editor. |
| **Download JSON** | To keep a complete backup of my accounts, balances, categories, transactions, notes, crypto holdings, and revision history. |
| **Import JSON** | To restore a backup or move my records to another copy of the app. Imports merge revisions, so importing the same file twice keeps a single copy of each entry. |

Each browser origin has its own ledger storage. GitHub Pages projects under the same hostname share an origin. [Browser storage and origins](https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Same-origin_policy#cross-origin_data_storage_access)

The JSON backup is plain text, stores amounts in cents, and can include revisions of deleted entries. Transfer fees appear as separate expenses in the CSV. The transferred amount stays out of income and expense totals. Archived accounts still contribute to the total balance.

Update Milo on each device to sync or restore Crypto accounts and the holdings assigned to them.

## Optional Google Drive sync

I wanted to use the same ledger on multiple devices with an existing Google account. Milo uploads changes to separate files in its Google Drive app data folder, so one device’s upload can’t overwrite another’s. Changes to different records merge automatically. If two devices edit the same record before syncing, **Review conflicts** lets me choose which version to use.

[Follow the Google Drive setup guide](./docs/google-drive-sync.md) to create the OAuth client, configure local and GitHub Pages addresses, and connect your devices.

## Optional Apple Pay capture

Use an iPhone Shortcuts automation and a Google Apps Script in your own account to capture contactless Wallet payments. Milo reads the expenses from its private Google Drive folder on the next sync. [Follow the Apple Pay setup guide](./docs/apple-pay.md).

## Project structure

Milo is written in HTML, CSS, and JavaScript with native ES modules. A static host can serve `dist/` directly.

| File | Responsibility |
| --- | --- |
| [`dist/app.mjs`](./dist/app.mjs) and [`dist/ui.mjs`](./dist/ui.mjs) | Screens, forms, and interactions. |
| [`dist/model.mjs`](./dist/model.mjs) | Data model, balances, revisions, and exports. |
| [`dist/investments.mjs`](./dist/investments.mjs) | Public crypto quotes and portfolio valuation. |
| [`dist/store.mjs`](./dist/store.mjs) | Local storage and atomic writes with IndexedDB. |
| [`dist/drive.mjs`](./dist/drive.mjs) | Google authorization and synchronization. |
| [`dist/sw.js`](./dist/sw.js) and [`dist/manifest.webmanifest`](./dist/manifest.webmanifest) | Offline caching and PWA installation. |
