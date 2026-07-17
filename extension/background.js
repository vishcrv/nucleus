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

// The badge is easy to miss (small, on the toolbar, only 2s) — an OS
// notification is the confirmation people actually see.
function notify(title, message) {
  chrome.notifications.create(NOTIFICATION_ID, {
    type: "basic",
    iconUrl: "icons/icon-128.png",
    title,
    message,
  });
}

chrome.action.onClicked.addListener(async (tab) => {
  try {
    const url = tab?.url;
    if (!url || !/^https?:\/\//i.test(url)) {
      // Nothing to save on chrome:// pages, the new-tab page, etc.
      flashBadge("!", "#d95c5c");
      notify("Can't save this page", "Only http(s) links can be saved to Nucleus.");
      return;
    }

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
      notify("Couldn't reach Nucleus", "Is the backend running on localhost:3000?");
      return;
    }

    if (!res.ok) {
      console.error("Nucleus save: backend returned", res.status);
      flashBadge("!", "#d95c5c");
      notify("Save failed", `Nucleus backend returned an error (${res.status}).`);
      return;
    }

    const item = await res.json().catch(() => ({}));
    if (item.duplicate) {
      flashBadge("•", "#3f9c5c");
      notify("Already saved", item.caption || url);
    } else {
      flashBadge("✓", "#3f9c5c");
      notify("Saved to Nucleus", item.caption || url);
    }
  } catch (err) {
    // Catch-all so a bug here never fails silently with no visible trace.
    console.error("Nucleus save: unexpected error", err);
    flashBadge("!", "#d95c5c");
    notify("Save failed", "Something went wrong — check the extension's service worker console.");
  }
});
