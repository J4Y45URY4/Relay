# Send iPhone clipboard text to Windows

Copy text on your iPhone, double-tap the back of the phone, then press **Ctrl+V** on Windows. The double tap runs an Apple shortcut. Copying alone does not start it.

## Hosted version

On the Windows laptop open [hosted Relay](https://relayshare.netlify.app/) and choose **Clipboard → iPhone → Windows setup**. Copy the private QR link on your iPhone and follow **Build the shortcut** below. Hosted text is available in Activity for up to an hour. The optional automatic copy switch requires an active tab and browser clipboard permission.

For background Ctrl+V on Windows, install Node.js 22 or newer and open **Clipboard.cmd** from the repository. In the setup dialog select **Copy Windows helper code**, paste it into the helper, and press Enter. Keep that window running. It checks for new shortcut text every few seconds, even after the browser closes. This uses Netlify requests. Close the window to stop. The helper code grants read access to the latest incoming shortcut text. Keep both codes private and use **Revoke both codes** if exposed.

## Local server version

1. [Start Relay](../README.md#quick-start) on Windows. Keep the server running and connect the iPhone to the same trusted network.
2. On the laptop, open [localhost:4782](http://localhost:4782) and choose **Clipboard → iPhone → Windows setup**.
3. Enable **Automatically copy shortcut text to Windows**.
4. Scan the private QR code and copy its URL. Use the code in clipboard setup, separate from the one under **Add device**. Keep the complete link private.

## Build the shortcut

On iPhone, open **Shortcuts**, tap **+**, and name the shortcut **Send to Relay**. Add these actions in order.

| Action | Input |
| --- | --- |
| Get Clipboard | Leave the default settings. |
| Get Text from Input | Select the blue **Clipboard** output of the first action. |
| Get Contents of URL | Clear the suggested variable and paste the full private link, including `http://`. |

Expand **Get Contents of URL** and set these fields.

| Field | Value |
| --- | --- |
| Method | POST |
| Headers | Leave empty |
| Request Body | JSON |
| Add new field | Text |
| Key on the left | Type `text` in lowercase |
| Value on the right | Tap **Select Variable** and select the **Text** output below the second action |

The URL stays fixed. The JSON value changes each time you copy something. If Shortcuts reports a conversion from Rich Text to URL, check the URL field first. It should start with `http://` and include the host address, port, and full private path.

## Test and assign Back Tap

1. Copy a short sample such as **Hello** on the phone. Run the shortcut once and allow the requested clipboard and network permissions.
2. Check **Activity** in Relay on Windows. Paste into Notepad with **Ctrl+V**.
3. On iPhone, open **Settings → Accessibility → Touch → Back Tap → Double Tap** and choose **Send to Relay**. See [Apple’s Back Tap guide](https://support.apple.com/en-euro/guide/shortcuts/apd897693606/ios).

The laptop browser can now be closed while the server stays running. If Activity receives text but Windows does not, check the automatic copying switch and run Relay in your signed-in Windows desktop session.

## Replace a private link

If you shared a screenshot containing the full URL, stop Relay, delete only `.relay.json` in the project folder, and restart. This resets the automatic copying preference and generates a new private link. Enable copying again and replace the URL in Shortcuts. Turning off automatic copying alone leaves the link able to submit text to Relay.

