# Relay

Share files and text from [Relay on Netlify](https://relayshare.netlify.app/) or run the original LAN server locally.

## Fast sharing on the same Wi-Fi

Pair both devices using **Add device** as described below. On the Files tab choose the recipient and tap **Nearby → Request connection**. On the second device choose **Accept nearby** and confirm. The Nearby button turns green when connected. Both devices must keep Relay open. Save received files from Activity before leaving. Tap the green button to disconnect.

Nearby uses a direct WebRTC data channel. Netlify coordinates the connection, but the file and text payloads stay between the two browsers. Some networks block local connections. Use hosted sharing when devices cannot connect directly or you want downloads after the sender leaves.

The Paste button can read screenshots in supported browsers. Use Ctrl+V or ⌘V for files copied from a file manager. If prompted, allow clipboard access or use the paste box. Text is placed in a draft. Files are sent immediately or queued if a transfer is active.

## Hosted sharing

1. Open Relay on one device and choose **Add device**. Scan the QR code on another device, or open Relay there and select **Add device → Enter a PIN**. The six-digit PIN is single use and expires in five minutes.
2. Choose **All devices** or a connected device, then drop, paste or select files. The sender can leave once the upload completes. Open **Activity → Save** on the receiver. Keep the receiving tab open while downloading. If a browser blocks automatic downloads, tap Save again.
3. Use **Clipboard** to share text. See [iPhone and Windows setup](docs/iphone-shortcut.md) to send text with Back Tap.

Relay keeps up to 100 shares accessible for an hour. All devices includes later arrivals. Device credentials stay in browser storage. Use only trusted devices and keep invitations private. Inactive rooms expire after about 24 hours. **Settings → Leave room** switches to a fresh room.

There is no fixed Relay file-size cutoff. Files are split into 3 MiB parts and encrypted with AES-GCM before upload. Netlify Blobs stores the parts and the authorized room metadata, including the file key. The service can access the content. Clipboard text is stored as text. This is not end-to-end encryption. A scheduled function removes expired data every 15 minutes. Avoid sensitive content.

Downloads use temporary browser storage where supported, with an in-memory fallback. Available space, browser limits, connectivity, Netlify requests, storage and bandwidth quotas still apply. Hosted transfers and polling consume Netlify usage. Check plan usage before sharing very large files or distributing the site widely.

Deploy from the repository root using the included Netlify configuration. Run npm run build for the hosted client. Netlify Functions and Blobs provide room state and storage. Use node test-direct.js https://relayshare.netlify.app for a live browser test. The test transfers a random file and leaves temporary activity in a dedicated test room.

## Local server mode
![Relay on desktop with file selection, paste and device pairing controls](docs/desktop.png)

> **Use a trusted private network.** Relay uses unencrypted HTTP. Anyone able to intercept local traffic could read transfers or capture access credentials. Keep the server off the public internet.

## Quick start

Install [Node.js](https://nodejs.org/) 22 or newer and Git on the host computer. Run these commands in a terminal.

```sh
git clone https://github.com/J4Y45URY4/Relay.git
cd Relay
npm ci
npm start
```

Open [Relay on the host](http://localhost:4782). Keep the terminal running. After the first installation, Windows users can double-click **Relay.cmd** to start the server and open the browser together.

### Connect a phone or another computer

1. Connect both devices to the same Wi-Fi or local network.
2. On the host, choose **Add device**. If several addresses appear, select the network the other device uses.
3. Scan the QR code with the phone camera, or open the displayed address in a browser and enter the six-digit PIN.
4. Check that both devices appear in the dock. Use **Settings** to give each a recognizable name.

The host must stay awake. Restarting Relay clears the session and changes the PIN, so other devices will need to pair again.

## Share something

<img align="right" src="docs/mobile.png" width="195" alt="Relay on a phone with a Windows computer connected">

Choose **Send to** before adding your files. Selecting or pasting files starts the upload immediately.

- **Files** — Drag and drop, choose multiple files, or paste with Ctrl+V or ⌘V. On a phone, tap **Paste**, then press and hold in the box. If the browser only offers text, use **Choose files**.
- **Clipboard** — Paste text or a link and choose **Send text**.
- **Activity** — On the receiving device, choose **Save** for files or **Copy** for text.
- **iPhone to Windows** — [Set up Back Tap](docs/iphone-shortcut.md) to send copied text directly to the Windows clipboard.

Relay preserves the bytes the browser supplies. To avoid photo conversion by a mobile picker, select the original from the Files app when available.

<br clear="right">

## Privacy and storage

- **All devices** includes devices that join while the share remains available. Choose a specific recipient for a narrower audience. The host still handles all transfers.
- Relay retains up to 100 shares for about one hour, or until the server restarts. Text and session data stay in memory. Uploaded files use the host’s temporary directory. Leave enough free space for each upload.
- Stop the server with Ctrl+C. A forced shutdown can leave temporary folders beginning with `relay-` in the system temporary directory.
- Keep the pairing PIN, QR codes, and `.relay.json` private. The optional Windows receiver lets anyone with the private shortcut link replace clipboard text while enabled. [Rotate the link](docs/iphone-shortcut.md#replace-a-private-link) if it leaks.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| Phone cannot connect | Use the address shown under **Add device**. On a phone, localhost points to the phone itself. Check that the firewall allows Node on private networks and that Wi-Fi client isolation is off. |
| Wrong address after changing Wi-Fi | Restart Relay and choose the correct interface. Update any saved shortcut URL. |
| Files disappear | Check the recipient, the one-hour retention window, and whether the host restarted. |
| Port 4782 is busy | Stop the other instance or set the `PORT` environment variable before starting. Use the address printed in the terminal. |
| iPhone shortcut reports a URL error | Check the [shortcut fields and testing steps](docs/iphone-shortcut.md). |

## Development

The Node HTTP server in [server.js](server.js) manages pairing, access checks, temporary files, and the optional Windows clipboard receiver. The browser client in [public](public/) uses JavaScript, CSS and Canvas. It respects the system reduced-motion preference. No build step is required.

Run `npm test` after `npm ci` with Google Chrome installed, port 4783 available, and a local network interface active. The [Playwright tests](test.js) use separate desktop and phone-sized browser sessions. They check pairing, download authorization, byte-for-byte transfers, multi-file paste, private shortcut routing, and liquid motion. Tests use a temporary secret and leave the system clipboard untouched. Verify Back Tap and Windows clipboard access separately on physical devices.


Run node test-storage.js to check the 513 MiB browser download path using local test data without any hosted file traffic.
