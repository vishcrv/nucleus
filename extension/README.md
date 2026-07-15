# Save to Nucleus — browser extension

A one-button Chrome/Edge extension: while browsing any page, click the toolbar icon to
push that page's URL to Nucleus (`POST http://localhost:3000/api/save`), where it gets a
preview and is auto-sorted into your spaces. Nothing else.

## Install (load unpacked)

1. Make sure the Nucleus **backend is running** on `http://localhost:3000`.
2. Open `chrome://extensions` (or `edge://extensions`).
3. Toggle **Developer mode** on (top-right).
4. Click **Load unpacked** and select this `extension/` folder.
5. Pin the **Save to Nucleus** icon to the toolbar (optional).

## Use

Browse to any `http(s)` page → click the toolbar icon.

The icon shows a brief badge:
- **✓** (green) — saved
- **•** (green) — already saved (duplicate)
- **!** (red) — nothing to save (e.g. a `chrome://` page) or the backend is unreachable

## Notes

- The endpoint is hardcoded to `http://localhost:3000`. If you change the backend port,
  update `SAVE_ENDPOINT` in `background.js` and the `host_permissions` in `manifest.json`.
- No CORS change is needed on the backend: the extension declares
  `host_permissions` for `localhost:3000`, which lets its service worker POST there
  directly.
- No custom toolbar icon is bundled (Chrome shows a default). Drop `icon16/48/128.png`
  files in and add an `"icons"` / `action.default_icon` block to `manifest.json` if you
  want a branded button.
