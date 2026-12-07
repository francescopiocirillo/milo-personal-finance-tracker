# Set up Google Drive sync for Milo

Use one Google account and one OAuth client to sync the same ledger across macOS, iPhone, Android, and Windows. Each copy of Milo keeps its own browser storage and sends updates to the app’s private folder in Google Drive. Google’s Standard tier for the Drive API is available at no charge within its quotas. [Drive API quotas](https://developers.google.com/workspace/drive/api/guides/quotas)

If you already have transactions on one device, start there. You can download a copy first under **Settings → Data and backups → Download JSON**.

## 1. Create or reuse an OAuth client

If you already linked Milo to Drive, open that OAuth client in **Google Auth Platform → Clients** and add your new origin in the next step. Keep using the existing client ID and Google account.

For a first-time setup, sign in to Google Cloud with the Google account you want to use on all devices. Open **Personal mode**, create a project, and select **Web application** as the client type. This is the client type for the browser-based app on every supported platform. In Personal mode, only the Google account that creates the project can authorize it. [Personal mode setup](https://console.cloud.google.com/auth/overview/personal) · [Google Auth Platform guide](https://support.google.com/cloud/answer/15544987)

## 2. Add the origins you use

In the OAuth client, add the addresses below under **Authorized JavaScript origins**. If the setup wizard skips this field, edit the client from **Google Auth Platform → Clients**. Leave **Authorized redirect URIs** blank for Milo’s pop-up flow. [Google’s web OAuth setup](https://developers.google.com/identity/oauth2/web/guides/get-google-api-clientid)

| How you open Milo | What to add |
| --- | --- |
| [Milo on GitHub Pages](https://francescopiocirillo.github.io/milo-personal-finance-tracker/) | `https://francescopiocirillo.github.io` |
| Local development at `http://localhost:8765/` | `http://localhost` and `http://localhost:8765` |
| A custom HTTPS host | The origin shown under **Settings → Google Drive sync** |

Use the GitHub Pages origin shown above when you open Milo from this repository’s link. If you host your own copy, use the origin shown under **Settings → Google Drive sync** in that copy. An origin consists of the scheme, host, and port. Leave out paths such as `/milo-personal-finance-tracker/`, fragments such as `#settings`, and the trailing slash. If you use both the local and hosted copies, add both sets of origins to the same client. Open the hosted HTTPS address on your phone. On each device, `localhost` refers to that device itself. [Google’s rules for JavaScript origins](https://support.google.com/cloud/answer/15549257?hl=en)

## 3. Enable the Drive API

1. Select the same project in Google Cloud, open **Google Drive API**, and choose **Enable**. [Drive API in Google Cloud Console](https://console.cloud.google.com/apis/library/drive.googleapis.com)
2. If you are reusing an **External** project in **Testing**, add your Google account under **Google Auth Platform → Audience → Test users**. Under **Data Access**, add the scope `https://www.googleapis.com/auth/drive.appdata`. Milo requests this scope when you connect. It gives the app access to its own hidden data folder in Drive. [Test users](https://support.google.com/cloud/answer/15549945) · [Drive app data scope](https://developers.google.com/workspace/drive/api/guides/appdata)
3. Copy the **Client ID** ending in `.apps.googleusercontent.com`. This is the only credential you enter in Milo. Keep the client secret, downloaded OAuth credentials, and personal backups out of the repository.

## 4. Connect your devices

1. Open the copy of Milo that already has your data. In **Settings → Google Drive sync**, paste the client ID, choose **Save client ID**, then choose **Connect Google Drive**. Select the same Google account that you used to set up the client and grant access to Milo’s app data.
2. Select **Sync now** and wait for **Last successful sync**.
3. Open Milo on the other device. Choose **Use my data** if the sample workspace appears. On iPhone, open Milo from its Home Screen icon first if that is how you plan to use it.
4. Repeat the connection with the **same client ID and Google account**. Select **Sync now**, then check **Transactions** for your existing entries. This works from a supported browser or the installed web app on macOS, iPhone, Android, and Windows.

Milo syncs while it is open, online, and authorized. Once you save the client ID, the Google Drive button next to the settings gear lets you reconnect after a restart or an expired session. When connected, the same button runs a sync on demand. If you prefer to move your data manually, use **Download JSON** on the first device and **Import JSON** on the second. [Google’s access token model](https://developers.google.com/identity/oauth2/web/guides/use-token-model)

## If something goes wrong

| Symptom | What to check |
| --- | --- |
| Google reports `origin_mismatch` | Compare the address shown in Milo with **Authorized JavaScript origins**. For GitHub Pages, enter the host without the repository path. Google may take a few minutes or longer to apply a change. |
| Google rejects the account | In **Personal mode**, use the account that created the project. In **External → Testing**, check the test user list. |
| Google says the Drive API is disabled | Enable **Google Drive API** in the project that owns the client ID. |
| The iPhone sign-in pop-up fails to return | Try the same site in a Safari tab to check whether authorization works there. A Safari tab and the installed Home Screen web app have separate browser storage, so connect in the copy you intend to use. |
| Drive looks empty | Check **Last successful sync** in Milo. The app data folder is hidden from the normal Google Drive file list. |

[Google’s origin settings](https://support.google.com/cloud/answer/15549257?hl=en) · [Apple’s Home Screen web app storage](https://developer.apple.com/videos/play/wwdc2023/10120/?time=253) · [Drive app data](https://developers.google.com/workspace/drive/api/guides/appdata)
