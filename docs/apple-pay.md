# Capture Apple Pay purchases in Milo

Use an iPhone Shortcuts automation to record contactless Wallet payments in euros. The shortcut sends each purchase to a Google Apps Script in your account. The script writes a change file to Milo’s private Google Drive folder, even when Milo is closed. Purchases appear the next time Milo syncs with Drive. Keep the iPhone online when paying so the shortcut can deliver the purchase.

## 1. Prepare Milo and Google Drive

1. Open your personal workspace and [connect Google Drive](./google-drive-sync.md). Keep using the Google account and Google Cloud project linked to Milo.
2. In **Accounts**, make sure the account for the Wallet card exists. Go to **Settings → Google Drive sync → Sync now** to upload it.
3. In **Settings → Apple Pay → Account IDs for Shortcuts**, copy the ID for that account. For example, copy the ID of your prepaid account for a prepaid card. Set up a separate automation for each Wallet card you want to track and use the matching account ID.

## 2. Deploy your Google Apps Script

1. Create a standalone script under the same Google account. Name it **Milo Apple Pay**. [Open Apps Script](https://script.google.com/)
2. In **Project Settings → Google Cloud Platform (GCP) Project → Change project**, enter the **project number** of the Google Cloud project already used by Milo. Find the number in the Google Cloud Console project settings. Linking the same project and using the same account gives both clients access to the same Drive app data. [Apps Script project settings](https://developers.google.com/apps-script/guides/cloud-platform-projects) · [Drive app data](https://developers.google.com/workspace/drive/api/guides/appdata)
3. In **Project Settings**, turn on **Show "appsscript.json" manifest file in editor**. In the editor, replace `appsscript.json` with the manifest from this repository and save it first. It selects the V8 runtime, enables the advanced Drive service, and requests only `drive.appdata`. Then replace the contents of `Code.gs` (or `Codice.gs` in Italian) with the script from this repository and save again. [Code.gs](../integrations/apple-pay/Code.gs) · [appsscript.json](../integrations/apple-pay/appsscript.json)
4. On your Mac, generate a capture token with `openssl rand -hex 32`. Under **Project Settings → Script properties**, add `MILO_CAPTURE_TOKEN` with that value. Keep the token in the script properties and your private shortcut.
5. In the editor, select **checkApplePaySetup** and click **Run**. Approve access with the same account used in Milo. Wait for the execution to finish successfully.
6. Choose **Deploy → New deployment → Web app**. Set **Execute as** to **Me** and **Who has access** to **Anyone** so the shortcut can call it in the background. The script checks your capture token before writing anything. Copy your deployment’s `/exec` URL. [Apps Script web app deployments](https://developers.google.com/apps-script/guides/web)

## 3. Create the iPhone automation

1. In **Shortcuts → Automation → +**, look for the **Wallet** trigger. Some iOS versions call it **Transaction**. If the shortcut editor opens, tap **Edit → Automation** to find the trigger. Select the card associated with your Milo account. Choose **Run Immediately** and tap **Next** if those options appear. In the newer editor, enable the automation using its switch. [Wallet transaction triggers](https://support.apple.com/en-euro/guide/shortcuts/apd65c67538a/ios) · [Automation in the shortcut editor](https://developer.apple.com/videos/play/wwdc2026/310/?time=75)
2. In the action editor, insert the **Transaction** or **Shortcut Input** variable from the trigger. Tap the inserted variable and select **Amount**. Multiply the numeric amount in euros by 100 and use **Round Number** to round to the nearest whole number. For example, €12.40 becomes `1240` cents.
3. Format **Current Date** using **Format Date → Custom** and `yyyy-MM-dd'T'HH:mm:ss.SSSZZZZZ`. Keep this formatted value for the request. The offset in the timestamp preserves the purchase date in your time zone. [Custom dates in Shortcuts](https://support.apple.com/guide/shortcuts/apd8d9b19184/ios)
4. Add a **URL** action with the `/exec` deployment URL and a **Get Contents of URL** action. Set the method to **POST** and the request body to **JSON**. Add the fields below. Insert the actual values for your token and account ID, and select the variables you just created for amount and time. [Make a JSON request in Shortcuts](https://support.apple.com/en-lamr/guide/shortcuts/apd58d46713f/ios)

| Key | Type | Value |
| --- | --- | --- |
| `token` | Text | The `MILO_CAPTURE_TOKEN` value you generated. |
| `account` | Text | The account ID copied from Milo for this card. |
| `amountCents` | Number | The rounded amount in cents. |
| `currency` | Text | The payment currency from Wallet when available. If you enter `EUR` as a fixed value, use this automation only for payments reported in euros. |
| `occurredAt` | Text | The formatted date from step 3. |
| `merchant` | Text | The merchant field from **Transaction** or **Shortcut Input**, if Wallet provides it. Leave this out if the field is unavailable. |

5. To see delivery failures, read the `ok` value from the response and use **Show Notification** when it is false. The action may also prompt you to allow access to the Google script on its first run.
6. After a contactless payment, open Milo, reconnect Google Drive if needed, and select **Sync now**. Find the purchase under **Transactions**. Search for `Captured from Apple Pay` to see captured purchases.

## Descriptions, categories, and retries

- The merchant name becomes the description when Wallet supplies it. Other purchases appear as **Apple Pay purchase**.
- Captured purchases start in **Apple Pay → To review**. Edit a purchase to choose its category and subcategory.
- To reuse categories for repeat merchants, turn on **Settings → Apple Pay → Automatically categorize purchases**. This option is off by default and is saved on the device where you set it. Milo applies it when importing eligible purchases made after you turned it on. The assigned category becomes part of the movement and syncs across devices. Changing the option affects newly captured purchases. Previously assigned categories stay on their movements.
- Milo records the amount sent by Wallet at the time of payment. You can correct the amount if the final charge differs.
- Retrying the same payload uses the same transaction ID on every device. If a request failed and you still have its data, retry with the same `occurredAt` value to keep the same ID.

## If something goes wrong

| Symptom | What to check |
| --- | --- |
| Apps Script reports `Unexpected token ILLEGAL` when saving | Use the current `Code.gs` from the repository and check that `runtimeVersion` is `V8` in `appsscript.json`. |
| The request returns `unauthorized` | Check `MILO_CAPTURE_TOKEN` against the `token` field. |
| The request returns `invalid-payment` | Check that `amountCents` is a positive number with no decimals, `currency` is `EUR`, and the timestamp includes a time zone. |
| The request returns `busy-retry` or `drive-unavailable` | Retry with the same fields. If the error persists, run **checkApplePaySetup** in Apps Script and check the Drive API in the linked project. |
| The script returns `ok: true` and Milo shows no purchase | Check that Apps Script runs under the same Google account and Cloud project as Milo and that Milo has finished a Drive sync. |
| No automation ran | Open the automation in Shortcuts and confirm the selected card and that the automation is enabled to run automatically. Test with a contactless purchase on the iPhone. |

To stop capturing payments, disable the Wallet automation in Shortcuts. To replace the capture token, update the script property and the shortcut together.
