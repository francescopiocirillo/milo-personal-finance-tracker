<p align="center">
  <img src="./dist/icons/icon-192.png" width="72" alt="">
</p>

<h1 align="center">Milo</h1>

<p align="center">An offline-first personal finance tracker for income, expenses, and balances across accounts.</p>
<p align="center">Installable on macOS, iPhone, Android, and Windows.</p>

## Why I built Milo

My grandmother used to repeat this saying in dialect.

> *Astìpate ’o milo pe’ quanno te vène sete.*
>
> “Save the apple for when you get thirsty.”

When I started working, I wanted to know where my money was going, what I had in each account, and how much I could put aside. I wanted something I could open on my phone or laptop and use to record a purchase in a few seconds. I named Milo after her saying because it reminds me why I want to keep track in the first place.

I took inspiration from Notion’s clean interface and used open formats so I can still read my records years from now.

## What it does

- **Overview** shows account balances, cash flow grouped from Monday through Sunday, and an interactive spending breakdown. Choose **Pay cycle** to view activity from a recurring payday through today.
- **Transactions** records expenses, income, and transfers. Search by description or note, or filter by type, account, category, and date.
- **Calendar** shows daily income and expense totals in a monthly view. Select a day to see its transactions or add one with the date already filled in.
- **Accounts** tracks bank accounts, savings, cash, and cards in euros. Set an opening balance, including a negative one, and archive accounts while keeping their history.
- **Categories** groups expenses into editable categories and subcategories.

## Run it locally

From the repository root, start a static server with Python 3.

```sh
python3 -m http.server 8765 --bind 127.0.0.1 --directory dist
```

Open [localhost:8765](http://localhost:8765) to explore the sample workspace. Select **Use my data** to open your own ledger with a starter set of expense categories.

## Deploy to GitHub Pages

The [Pages workflow](./.github/workflows/pages.yml) publishes the contents of `dist/` directly.

1. Add the repository files to your GitHub repository’s `main` branch, including the hidden `.github` folder. GitHub Free supports Pages for public repositories. Keep personal backups and OAuth credentials out of the repository. [GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site)
2. Open **Settings → Pages**, then set **Build and deployment → Source** to **GitHub Actions**. [Configure the publishing source](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
3. Open **Actions → Deploy Milo to GitHub Pages**, choose **Run workflow**, and select `main`. Once it succeeds, open the URL listed under **Settings → Pages**. For a repository called `milo-finance`, the URL will usually look like `https://your-user.github.io/milo-finance/`. Pushes to `main` deploy future updates. [Run a workflow manually](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow)

GitHub Pages serves the app files. Milo keeps the ledger in the browser. GitHub Pages projects under the same hostname share a browser origin, so use a dedicated HTTPS hostname if you want to isolate Milo’s storage from other sites you publish there. [Browser storage and origins](https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Same-origin_policy#cross-origin_data_storage_access)

## Install on your device

Open the deployed HTTPS address on the device where you want to install Milo. The service worker caches the app after the first online visit, so you can open it and record transactions offline.

| Device | How to install |
| --- | --- |
| **iPhone** | In Safari, use **Share → Add to Home Screen**, then turn on **Open as Web App**. [Apple guide](https://support.apple.com/guide/iphone/iphea86e5236/ios) |
| **Android** | In Chrome, open the browser menu and select **Install** from the app or shortcut options. [Chrome guide](https://support.google.com/chrome/answer/9658361?co=GENIE.Platform%3DAndroid) |
| **macOS** | In Safari, choose **Share → Add to Dock**. [Apple guide](https://support.apple.com/guide/safari/ibrw9e991864/mac) |
| **Windows** | In Edge, select the install icon in the address bar. You can also use Chrome’s app installation option. [Edge guide](https://learn.microsoft.com/microsoft-edge/progressive-web-apps/ux) |

## Data and backups

Milo saves your records in IndexedDB in the browser. The following actions are available under **Settings → Data and backups**.

| Action | When I use it |
| --- | --- |
| **Export CSV** | To review transactions in Excel, Numbers, or a text editor. |
| **Download JSON** | To keep a complete backup of my accounts, balances, categories, transactions, notes, and revision history. |
| **Import JSON** | To restore a backup or move my records to another copy of the app. Imports merge revisions, so importing the same file twice keeps a single copy of each entry. |

The JSON backup is plain text, stores amounts in cents, and can include revisions of deleted entries. Transfers change the two account balances without affecting income or expense totals. Archived accounts still contribute to the total balance.

## Optional Google Drive sync

I wanted to use the same ledger on multiple devices with an existing Google account. Milo uploads changes to separate files in its Google Drive app data folder, so one device’s upload can’t overwrite another’s. Changes to different records merge automatically. If two devices edit the same record before syncing, **Review conflicts** lets me choose which version to use.

[Follow the Google Drive setup guide](./docs/google-drive-sync.md) to create the OAuth client, configure local and GitHub Pages addresses, and connect your devices.

## Project structure

Milo is written in HTML, CSS, and JavaScript with native ES modules. A static host can serve `dist/` directly.

| File | Responsibility |
| --- | --- |
| [`dist/app.mjs`](./dist/app.mjs) and [`dist/ui.mjs`](./dist/ui.mjs) | Screens, forms, and interactions. |
| [`dist/model.mjs`](./dist/model.mjs) | Data model, balances, revisions, and exports. |
| [`dist/store.mjs`](./dist/store.mjs) | Local storage and atomic writes with IndexedDB. |
| [`dist/drive.mjs`](./dist/drive.mjs) | Google authorization and synchronization. |
| [`dist/sw.js`](./dist/sw.js) and [`dist/manifest.webmanifest`](./dist/manifest.webmanifest) | Offline caching and PWA installation. |
