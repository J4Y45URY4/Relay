# Relay

Share files and text between computers, iPhones, and Android devices. Use [Relay in your browser](https://relayshare.netlify.app/) without installing a server, or run the local Windows version for Back Tap clipboard integration.

## Direct sharing on Netlify

1. Open Relay and choose **Add device**. Scan the QR code on the second device or send the private invitation link to it. Choose **Connect** on the second browser. Each invite works once and expires in two minutes.
2. Keep both tabs open and in the foreground. Choose a recipient and send files or text. **All devices** means browsers directly connected to this tab.
3. Open **Activity** on the receiving device and save the file before closing or reloading. Pair again after a reload.

The Netlify function exchanges encrypted WebRTC connection descriptions. The invitation key stays in the link fragment. Anyone with the link can accept it, so keep it private. The peers learn each other’s network addresses. Google STUN helps discover reachable addresses. Files and text travel over a direct encrypted data channel. There is no TURN relay. Some VPNs, firewalls or isolated networks prevent direct connections. Try the same private Wi-Fi.

The browser buffers received files in memory. The per-file limit is 512 MB and available memory may impose a lower limit. Activity is local to each tab and holds up to 100 shares for one hour. Background Windows clipboard access requires the local version below.

For deployment, connect the repository root to Netlify. The build runs `npm run build`, publishes `dist`, and uses Netlify Functions and Blobs. Run `node test-direct.js https://relayshare.netlify.app` to check pairing, a binary transfer and text in the opposite direction using two Chrome sessions.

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
