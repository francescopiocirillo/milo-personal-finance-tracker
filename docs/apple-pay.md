# Capture Apple Pay purchases in Milo

Use an iPhone Shortcuts automation to record contactless Wallet purchases in euros. The shortcut sends a purchase to a Google Apps Script you deploy in your account. The script writes the purchase to Milo’s private Google Drive folder, and Milo imports it the next time it syncs. Your iPhone needs an internet connection when the automation runs. Milo can be closed at the time of payment.

[Prepare Milo](#1-prepare-milo-and-google-drive) · [Set up Apps Script](#2-set-up-google-apps-script) · [Build the iPhone automation](#3-build-the-iphone-automation) · [Test a payment](#4-test-a-payment) · [Troubleshooting](#troubleshooting)

## 1. Prepare Milo and Google Drive

1. Open your personal workspace in Milo and [connect Google Drive](./google-drive-sync.md). Use the same Google account for Drive sync and Apps Script.
2. In **Accounts**, create or find the account you want to charge when you use this Wallet card. For example, select the prepaid account you already use for that card.
3. Go to **Settings → Google Drive sync → Sync now** and wait for **Last successful sync**. This uploads the account to Drive.
4. Go to **Settings → Apple Pay → Account IDs for Shortcuts**. Find your account and tap **Copy ID** when you need its ID in Shortcuts. If you use multiple Wallet cards, set up one automation per card so each purchase goes to the correct account.

## 2. Set up Google Apps Script

### Link the Google Cloud project

1. Sign in to Google Cloud using the account you use in Milo. Select the Cloud project that contains the OAuth client ID you saved in Milo. You can confirm the client under **Google Auth Platform → Clients**. [Open OAuth clients](https://console.cloud.google.com/auth/clients)
2. With that project selected, open its Google Cloud dashboard and locate **Project info**. Copy **Project number**, the value made of digits. [Open the dashboard](https://console.cloud.google.com/home/dashboard) · [Find project information](https://docs.cloud.google.com/resource-manager/docs/view-update-projects)
3. Open Apps Script using that same Google account. Click **New project** and name it **Milo Apple Pay**. [Open Apps Script](https://script.google.com/home)
4. In the new script, click the **gear icon** in the left sidebar to open **Project Settings**. Under **Google Cloud Platform (GCP) Project**, click **Change project**.
5. Paste the numeric project number and click **Set project**. Check that the selected project is the one you use for Milo. The script and Milo use that project to access the same private app folder in your Drive. [Google’s project setup guide](https://developers.google.com/apps-script/guides/cloud-platform-projects#switch_to_a_different_standard_cloud_project) · [Private app data in Drive](https://developers.google.com/workspace/drive/api/guides/appdata)

### Copy the two files

1. In **Project Settings**, turn on **Show "appsscript.json" manifest file in editor**.
2. Click **Editor** in the left sidebar. Open `appsscript.json`, replace its contents with the repository’s manifest, and save. This selects the V8 runtime and enables the advanced Drive service with the `drive.appdata` scope. [Copy appsscript.json](../integrations/apple-pay/appsscript.json) · [Google’s V8 settings](https://developers.google.com/apps-script/guides/v8-runtime#enable_the_v8_runtime)
3. Open `Code.gs` (shown as `Codice.gs` in Italian). Replace its contents with the repository’s script and save again. [Copy Code.gs](../integrations/apple-pay/Code.gs)

### Create the capture token

The capture token is the secret shared by your Google script and your iPhone shortcut. Generate it once and use that same value in both places.

1. On a Mac, open **Terminal**, paste this command, and press Return. It generates a token and copies it to the clipboard.

   ```sh
   openssl rand -hex 32 | pbcopy
   ```

   If you are using OpenSSL on another computer, `openssl rand -hex 32` prints the token for you to copy.
2. In Apps Script, open the **gear icon → Project Settings** and scroll down to **Script properties**.
3. Click **Add script property**. If the project already has a property, choose **Edit script properties → Add script property**.
4. In **Property**, enter `MILO_CAPTURE_TOKEN`. In **Value**, paste the generated token. Click **Save script properties**. Keep the token in the script properties and your private shortcut. [Manage script properties](https://developers.google.com/apps-script/guides/properties#manage_script_properties_manually)

### Run the setup check

1. Return to **Editor**. In the function menu beside **Run**, select `checkApplePaySetup` and click **Run**.
2. If Google asks for authorization, choose the Google account you use in Milo and approve access. Google may reuse authorization you already granted. [How Apps Script authorization works](https://developers.google.com/apps-script/guides/services/authorization)
3. Open **Execution log** and look for **Execution completed** without an error. This checks that the capture token is set and that the script can access its Drive app data folder.

### Publish the web app and copy its URL

1. Click **Deploy → New deployment**. Next to **Select type**, choose **Web app**.
2. Under **Execute as**, choose **Me**. Under **Who has access**, choose **Anyone** so the shortcut can send a request without opening Google sign-in.
3. Click **Deploy** and copy the **Web app URL**. It ends in `/exec`. You will paste it into Shortcuts. [Deploy an Apps Script web app](https://developers.google.com/apps-script/guides/web)

**Anyone** makes the URL reachable. The script checks your capture token before touching Drive and lets an authorized request add a purchase. It keeps the ledger contents private. If the token is exposed, generate a new one and replace it in Script properties and your shortcuts. [Token check in Code.gs](../integrations/apple-pay/Code.gs#L15-L28)

## 3. Build the iPhone automation

The steps below use the English names shown in Shortcuts. To add an action, tap **Search Actions** at the bottom of the editor. If the search panel is collapsed, swipe up on it. If you are in the shortcut list, tap **…** on the shortcut to reopen its editor. [Find and add actions](https://support.apple.com/guide/shortcuts/create-a-custom-shortcut-apd84c576f8c/ios)

### Select your Wallet card

1. Open **Shortcuts → Automation → +**. Look for **Wallet**. Some versions label this trigger **Transaction**.
2. If the shortcut editor opens, use **Edit → Automation → Wallet**. Select the one card you want to associate with this Milo account.
3. Choose **Run Immediately** and tap **Next** if those options appear. If Shortcuts offers a blank automation or a new shortcut, choose it to open the editor. In the newer editor, turn on the **Automation** switch. You should see a trigger such as **When [card] is tapped** at the top. [Wallet transaction triggers](https://support.apple.com/en-euro/guide/shortcuts/apd65c67538a/ios) · [Automation in the shortcut editor](https://developer.apple.com/videos/play/wwdc2026/310/?time=75)

### Convert euros to whole cents

1. Tap **Search Actions**, search for **Calculate**, and add it below the Wallet trigger.
2. Tap the first input in **Calculate**. Choose **Select Variable** and select the blue **Transaction** token under the Wallet trigger. Use **Shortcut Input** if that is what your version shows.
3. Tap the inserted variable again and select **Amount**. Choose the **×** operator and enter `100` in the second input.
4. Add **Round Number** immediately below **Calculate**. Use the blue output of **Calculate** as its input and round to the nearest whole number. For example, a payment of €12.40 yields `1240` cents.

[Select variables in Shortcuts](https://support.apple.com/guide/shortcuts/use-variables-apdd02c2780c/ios)

### Format the payment timestamp

1. Add the **Date** action and select **Current Date**. Add **Format Date** below it and use the output of **Date** as its input.
2. Expand **Format Date** if needed, then select **Date Format → Custom**. A **Format String** field appears. Paste this exact pattern, including the single quotes around `T`. [Custom date formats](https://support.apple.com/en-euro/guide/shortcuts/apd8d9b19184/ios)

   ```text
   yyyy-MM-dd'T'HH:mm:ss.SSSZZZZZ
   ```

3. Leave **Locale** set to **Default**. If **Time Format** is still visible, select **None**. The custom pattern already includes the time and its UTC offset. A result can look like `2026-12-07T18:42:05.123+01:00`.

### Send the purchase to Apps Script

1. Add **Get Contents of URL** below **Format Date**. Tap the **URL** field and paste the Apps Script web app URL ending in `/exec`.
2. Expand the action using its arrow or **Show More**. Set **Method** to **POST** and **Request Body** to **JSON**. [Send JSON from Shortcuts](https://support.apple.com/guide/shortcuts/request-your-first-api-apd58d46713f/10.0/ios/27)
3. Tap **Add new field** or the **+** in **Request Body** for each row below. Choose the type, enter the key exactly as shown, and fill in its value.

| Type | Key to enter | Value |
| --- | --- | --- |
| **Text** | `token` | Paste the secret you saved as `MILO_CAPTURE_TOKEN`. |
| **Text** | `account` | In Milo, use **Settings → Apple Pay → Account IDs for Shortcuts → Copy ID** for the selected card’s account. Paste that ID here. |
| **Number** | `amountCents` | Tap the value, choose **Select Variable**, and pick the blue output under **Round Number**. If you see only the numeric keyboard, touch and hold the value to open the variable menu. |
| **Text** | `currency` | Use the currency provided by Wallet. You can enter `EUR` as a fixed value for a card that reports the payments you want to record in euros. |
| **Text** | `occurredAt` | Choose **Select Variable** and pick the blue output under **Format Date**. |
| **Text** | `merchant` | Optional. Choose **Transaction** or **Shortcut Input**, tap the inserted variable again, and select **Merchant** if Wallet offers it. |

For `amountCents` and `occurredAt`, the **key** is the text you type in the left field. The **value** is the blue output token. During a purchase Shortcuts replaces it with the amount or date. [Select variables in Shortcuts](https://support.apple.com/guide/shortcuts/use-variables-apdd02c2780c/ios)

## 4. Test a payment

1. For the first test, add **Show Content** after **Get Contents of URL**. Some versions call it **Show Result**. If **Contents of URL** is already shown in blue under **Show**, leave it selected. Otherwise tap the input, choose **Select Variable**, and select **Contents of URL** directly below **Get Contents of URL**. This displays the script’s reply when the action can show it on screen. [Apple’s Show Content example](https://developer.apple.com/videos/play/wwdc2026/310/?time=303)
2. Save the shortcut and check that the automation is enabled. At your next contactless payment with the chosen card, keep the iPhone online. If Shortcuts asks to allow a connection to your deployment, allow it.
3. Look for `ok: true` in the response. Then open **Milo → Settings → Google Drive sync**, reconnect if prompted, and press **Sync now**. Find the purchase in **Transactions**. You can search for `Captured from Apple Pay`.
4. After confirming the first purchase, you can remove **Show Content**. If you prefer a notification for testing, **Show Notification** can display the same **Contents of URL** variable. [Show Notification in Shortcuts](https://support.apple.com/guide/shortcuts/apd2175adcab/ios)

## Descriptions, categories, and retries

- When Wallet supplies a merchant name, Milo uses it as the description. Purchases without a merchant appear as **Apple Pay purchase**.
- Captured purchases start in **Apple Pay → To review**. Edit a purchase to assign its category and subcategory. To reuse categories for new purchases from repeat merchants, turn on **Settings → Apple Pay → Automatically categorize purchases**. The setting is off by default and is saved on the device where you set it. Categories already assigned stay with their transactions and sync across devices.
- Milo records the amount sent by Wallet at the time of payment. You can correct the amount if the final charge differs.
- Retrying the same payload uses the same transaction ID on every device. If a request failed and you still have its data, retry using the original values, including `occurredAt`. A response with `duplicate: true` means that capture was already accepted.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| Apps Script reports `Unexpected token ILLEGAL` when saving | Use the current `Code.gs` from the repository. Save the `appsscript.json` manifest with `runtimeVersion` set to `V8` first. |
| You cannot find the **Transaction** trigger | Look for **Wallet** in the automation list or in **Edit → Automation** inside the shortcut editor. |
| The request returns `invalid-request` | In **Get Contents of URL**, check **Method → POST** and **Request Body → JSON**. |
| The request returns `unauthorized` | Compare the shortcut’s `token` value with `MILO_CAPTURE_TOKEN` in **Script properties**. |
| The request returns `invalid-payment` | Check the account ID, enter `amountCents` as a positive **Number** with no decimals, and use `EUR` and the formatted timestamp with a UTC offset. |
| The request returns `busy-retry` or `drive-unavailable` | Retry using the original values. If the error persists, run `checkApplePaySetup` in Apps Script and check the Drive API in the linked project. |
| The script returns `ok: true` and Milo shows no purchase | Confirm Apps Script uses the same Google account and Cloud project as Milo. Complete a Drive sync and check **Transactions**. |
| Nothing appeared on screen | In Apps Script, open **Executions** and look for a run of `doPost` around the time of the purchase. Then check **Transactions** in Milo after syncing. |
| No automation ran | Confirm that the automation is enabled, the chosen card matches the card used, and the payment was contactless on the iPhone. |

To stop capturing payments, disable the Wallet automation in Shortcuts. To publish changes to the Apps Script code, open **Deploy → Manage deployments**, edit the existing web app deployment, choose **New version**, and deploy it. [Update a deployment](https://developers.google.com/apps-script/concepts/deployments#edit_a_versioned_deployment)
