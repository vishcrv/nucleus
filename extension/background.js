// Save to Nucleus — click the toolbar button to push the current tab's URL to the
// Nucleus save endpoint. That's it.

// Deliberately localhost:3000 (the backend's own port), NOT api.nucleus.local:
// the .local name only resolves through the optional Caddy proxy, while the
// backend always listens here directly — this works in every dev setup.
const SAVE_ENDPOINT = "http://localhost:3000/api/save";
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
      showToast(tab.id, {
        state: "pending",
        title: "Needs a space",
        message: "Saved — pick a space for it in Nucleus.",
      });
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
