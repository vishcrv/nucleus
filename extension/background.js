// Save to Nucleus — click the toolbar button to push the current tab's URL to the
// Nucleus save endpoint. That's it.

// Deliberately localhost:3000 (the backend's own port), NOT api.nucleus.local:
// the .local name only resolves through the optional Caddy proxy, while the
// backend always listens here directly — this works in every dev setup.
const API_BASE = "http://localhost:3000";
const SAVE_ENDPOINT = `${API_BASE}/api/save`;
const BADGE_MS = 2000;
const NOTIFICATION_ID = "nucleus-save-status";

function flashBadge(text, color) {
  chrome.action.setBadgeBackgroundColor({ color });
  chrome.action.setBadgeText({ text });
  setTimeout(() => chrome.action.setBadgeText({ text: "" }), BADGE_MS);
}

// Persistent (no auto-clear) badge for while the save request is in flight —
// flashBadge() overwrites it with the final result once the request settles.
function setBadge(text, color) {
  chrome.action.setBadgeBackgroundColor({ color });
  chrome.action.setBadgeText({ text });
}

// The badge is easy to miss (small, on the toolbar, only 2s) — an OS
// notification is the fallback for pages where the in-page toast can't be
// injected (chrome:// pages, the Web Store, CSP-locked sites).
function notify(title, message) {
  chrome.notifications.create(NOTIFICATION_ID, {
    type: "basic",
    iconUrl: "icons/icon-128.png",
    title,
    message,
  });
}

// Shows the in-page glass toast (see toast.js) by injecting it into the
// clicked tab, then falls back to the OS notification if injection fails.
async function showToast(tabId, payload) {
  try {
    await chrome.scripting.executeScript({ target: { tabId }, files: ["toast.js"] });
    await chrome.scripting.executeScript({
      target: { tabId },
      func: (p) => window.__nucleusShowToast(p),
      args: [payload],
    });
  } catch (err) {
    console.error("Nucleus save: toast injection failed, falling back to OS notification", err);
    notify(payload.title, payload.message);
  }
}

// Shows the full-page space wheel (see wheel.js) over the current tab so a
// pending item can be filed without switching to the Nucleus app. Needs the
// space list up front — fetched here (not inside the injected script) so the
// request stays in the service worker, same as every other backend call in
// this file, rather than relying on an injected page-context fetch to behave
// the same way across every site's CSP. Falls back to the plain "pick a
// space in Nucleus" toast if either the fetch or the injection fails.
async function showSpaceWheel(tabId, { itemId, pageTitle }) {
  try {
    const res = await fetch(`${API_BASE}/api/spaces`);
    if (!res.ok) throw new Error(`spaces fetch returned ${res.status}`);
    const spaces = await res.json();

    await chrome.scripting.executeScript({ target: { tabId }, files: ["wheel.js"] });
    await chrome.scripting.executeScript({
      target: { tabId },
      func: (p) => window.__nucleusShowWheel(p),
      args: [{ itemId, spaces, pageTitle }],
    });
  } catch (err) {
    console.error("Nucleus save: space wheel failed, falling back to toast", err);
    showToast(tabId, {
      state: "pending",
      title: "Needs a space",
      message: "Saved — pick a space for it in Nucleus.",
    });
  }
}

// The wheel runs in the page's own context (see wheel.js) and talks back to
// this service worker for the actual resolve call, rather than fetching
// localhost:3000 directly from the injected script — keeps every backend
// request on the one fetch path this file already uses successfully.
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type !== "nucleus-resolve") return;
  fetch(`${API_BASE}/api/items/${msg.itemId}/resolve`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(msg.body),
  })
    .then(async (res) => {
      if (!res.ok) throw new Error(`resolve returned ${res.status}`);
      sendResponse({ ok: true, item: await res.json() });
    })
    .catch((err) => {
      console.error("Nucleus resolve: failed", err);
      sendResponse({ ok: false });
    });
  return true; // keep the message channel open for the async sendResponse above
});

chrome.action.onClicked.addListener(async (tab) => {
  try {
    const url = tab?.url;
    if (!url || !/^https?:\/\//i.test(url)) {
      // Nothing to save on chrome:// pages, the new-tab page, etc. — and
      // nothing to inject a toast into either, so this stays an OS notification.
      flashBadge("!", "#d95c5c");
      notify("Can't save this page", "Only http(s) links can be saved to Nucleus.");
      return;
    }

    setBadge("…", "#4a90d9");

    let res;
    try {
      res = await fetch(SAVE_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
    } catch (networkErr) {
      console.error("Nucleus save: network error", networkErr);
      flashBadge("!", "#d95c5c");
      showToast(tab.id, { state: "error", title: "Couldn't reach Nucleus", message: "Is the backend running on localhost:3000?" });
      return;
    }

    if (!res.ok) {
      console.error("Nucleus save: backend returned", res.status);
      flashBadge("!", "#d95c5c");
      showToast(tab.id, { state: "error", title: "Save failed", message: `Nucleus backend returned an error (${res.status}).` });
      return;
    }

    const item = await res.json().catch(() => ({}));
    if (item.duplicate) {
      flashBadge("•", "#3f9c5c");
      showToast(tab.id, {
        state: "saved",
        title: "Already saved",
        message: item.space_path ? `Saved to ${item.space_path}` : item.caption || url,
      });
    } else if (item.status === "pending_space") {
      flashBadge("✓", "#3f9c5c");
      showSpaceWheel(tab.id, { itemId: item.id, pageTitle: tab.title });
    } else {
      flashBadge("✓", "#3f9c5c");
      showToast(tab.id, {
        state: "saved",
        title: "Saved to Nucleus",
        message: item.space_path ? `Saved to ${item.space_path}` : item.caption || url,
      });
    }
  } catch (err) {
    // Catch-all so a bug here never fails silently with no visible trace.
    console.error("Nucleus save: unexpected error", err);
    flashBadge("!", "#d95c5c");
    const payload = {
      state: "error",
      title: "Save failed",
      message: "Something went wrong — check the extension's service worker console.",
    };
    if (tab?.id) showToast(tab.id, payload);
    else notify(payload.title, payload.message);
  }
});
