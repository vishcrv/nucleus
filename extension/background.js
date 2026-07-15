// Save to Nucleus — click the toolbar button to push the current tab's URL to the
// Nucleus save endpoint. That's it.

const SAVE_ENDPOINT = "http://localhost:3000/api/save";
const BADGE_MS = 2000;

function flashBadge(text, color) {
  chrome.action.setBadgeBackgroundColor({ color });
  chrome.action.setBadgeText({ text });
  setTimeout(() => chrome.action.setBadgeText({ text: "" }), BADGE_MS);
}

chrome.action.onClicked.addListener(async (tab) => {
  const url = tab?.url;
  if (!url || !/^https?:\/\//i.test(url)) {
    // Nothing to save on chrome:// pages, the new-tab page, etc.
    flashBadge("!", "#d95c5c");
    return;
  }

  try {
    const res = await fetch(SAVE_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url }),
    });

    if (!res.ok) {
      flashBadge("!", "#d95c5c");
      return;
    }

    const item = await res.json().catch(() => ({}));
    // Green check for a new save; a dot if it was already saved.
    flashBadge(item.duplicate ? "•" : "✓", "#3f9c5c");
  } catch {
    // Backend not running / unreachable.
    flashBadge("!", "#d95c5c");
  }
});
