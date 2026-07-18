// In-page glass toast for "Save to Nucleus". Injected on demand via
// chrome.scripting.executeScript (see background.js's showToast()) — not a
// persistent content script, so this file's top level re-runs on every
// injection. The window.__nucleusShowToast guard below makes that re-run
// idempotent instead of stacking duplicate toast roots on repeated clicks.

if (!window.__nucleusShowToast) {
  const AUTO_DISMISS_MS = 4000;

  // Lucide-style stroke icons (matches the icon set used in the Nucleus web
  // app) instead of unicode glyphs — a "✓" character renders inconsistently
  // across platform fonts and reads as an afterthought next to a real icon.
  const ICONS = {
    saved:
      '<path d="M21.801 10A10 10 0 1 1 17 3.335"/><path d="m9 11 3 3L22 4"/>',
    pending: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
    error:
      '<circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>',
  };

  const STATE_META = {
    saved: { color: "#3f9c5c" },
    pending: { color: "#d9a63f" },
    error: { color: "#d95c5c" },
  };

  const host = document.createElement("div");
  host.id = "nucleus-toast-host";
  host.style.cssText = "position:fixed;top:16px;right:16px;z-index:2147483647;";
  document.documentElement.appendChild(host);

  const shadow = host.attachShadow({ mode: "open" });
  shadow.innerHTML = `
    <style>
      .toast {
        display: flex;
        gap: 12px;
        align-items: center;
        min-width: 240px;
        max-width: 340px;
        padding: 14px 16px;
        border-radius: 14px;
        background: rgba(24, 24, 28, 0.6);
        backdrop-filter: blur(20px) saturate(1.4);
        -webkit-backdrop-filter: blur(20px) saturate(1.4);
        border: 1px solid rgba(255, 255, 255, 0.14);
        box-shadow: 0 12px 36px rgba(0, 0, 0, 0.32), inset 0 1px 0 rgba(255, 255, 255, 0.06);
        font-family: "Inter", system-ui, "Segoe UI", Roboto, sans-serif;
        color: #fff;
        opacity: 0;
        transform: translateY(-6px) scale(0.97);
        transition: opacity 200ms cubic-bezier(0.16, 1, 0.3, 1), transform 200ms cubic-bezier(0.16, 1, 0.3, 1);
        cursor: pointer;
      }
      .toast.is-visible {
        opacity: 1;
        transform: translateY(0) scale(1);
      }
      .icon-badge {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 30px;
        height: 30px;
        border-radius: 50%;
        flex-shrink: 0;
        background: color-mix(in srgb, var(--accent, #3f9c5c) 18%, transparent);
      }
      .icon-badge svg {
        width: 16px;
        height: 16px;
        stroke: var(--accent, #3f9c5c);
        fill: none;
        stroke-width: 2.25;
        stroke-linecap: round;
        stroke-linejoin: round;
      }
      .text {
        min-width: 0;
      }
      .title {
        margin: 0 0 2px;
        font-size: 13px;
        font-weight: 600;
        letter-spacing: -0.01em;
      }
      .message {
        margin: 0;
        font-size: 12px;
        font-weight: 450;
        color: rgba(255, 255, 255, 0.68);
        line-height: 1.35;
        word-break: break-word;
      }
    </style>
    <div class="toast" part="toast">
      <span class="icon-badge"><svg viewBox="0 0 24 24"></svg></span>
      <div class="text">
        <p class="title"></p>
        <p class="message"></p>
      </div>
    </div>
  `;

  const toastEl = shadow.querySelector(".toast");
  const iconSvg = shadow.querySelector(".icon-badge svg");
  const titleEl = shadow.querySelector(".title");
  const messageEl = shadow.querySelector(".message");

  let dismissTimer = null;

  function hide() {
    toastEl.classList.remove("is-visible");
  }

  toastEl.addEventListener("click", () => {
    clearTimeout(dismissTimer);
    hide();
  });

  window.__nucleusShowToast = function showToast({ state, title, message }) {
    const meta = STATE_META[state] ?? STATE_META.saved;
    toastEl.style.setProperty("--accent", meta.color);
    iconSvg.innerHTML = ICONS[state] ?? ICONS.saved;
    titleEl.textContent = title;
    messageEl.textContent = message;

    clearTimeout(dismissTimer);
    // Re-trigger the enter transition even if a toast is already visible.
    toastEl.classList.remove("is-visible");
    requestAnimationFrame(() => {
      requestAnimationFrame(() => toastEl.classList.add("is-visible"));
    });
    dismissTimer = setTimeout(hide, AUTO_DISMISS_MS);
  };
}
