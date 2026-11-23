// In-page space picker for "Save to Nucleus" — injected on demand (see
// background.js's showSpaceWheel()) when a save lands pending_space, so the
// user can file it without leaving the page they're on. Mirrors the GTA-style
// donut wheel in the Nucleus web app (web/src/features/items/components/
// SpaceOrbitPicker.tsx): a static ring of pie-wedges (never spins), scroll
// steps a highlight between them, click commits whichever is highlighted.
//
// Not a persistent content script — this file's top level re-runs on every
// injection, so everything is wrapped in the window.__nucleusShowWheel guard
// (same idempotency pattern as toast.js) to avoid redefining on repeat saves.

if (!window.__nucleusShowWheel) {
  const WHEEL_STEP_THRESHOLD = 120;
  const NODE_SIZE_FRAC = 112 / 680; // sized to actually fit a 2-line wrapped space name, not just the icon

  function wedgePath(cx, cy, innerR, outerR, startDeg, endDeg) {
    const toRad = (d) => ((d - 90) * Math.PI) / 180;
    const pt = (r, d) => [cx + r * Math.cos(toRad(d)), cy + r * Math.sin(toRad(d))];
    const [x1, y1] = pt(outerR, startDeg);
    const [x2, y2] = pt(outerR, endDeg);
    const [x3, y3] = pt(innerR, endDeg);
    const [x4, y4] = pt(innerR, startDeg);
    const largeArc = endDeg - startDeg > 180 ? 1 : 0;
    return `M ${x1} ${y1} A ${outerR} ${outerR} 0 ${largeArc} 1 ${x2} ${y2} L ${x3} ${y3} A ${innerR} ${innerR} 0 ${largeArc} 0 ${x4} ${y4} Z`;
  }

  const SVG_NS = "http://www.w3.org/2000/svg";

  window.__nucleusShowWheel = function showWheel({ itemId, spaces, pageTitle }) {
    // Remove any leftover overlay from a previous (unresolved) call before
    // building a fresh one — avoids stacking duplicate full-page overlays.
    document.getElementById("nucleus-wheel-host")?.remove();

    const host = document.createElement("div");
    host.id = "nucleus-wheel-host";
    host.style.cssText = "position:fixed;inset:0;z-index:2147483647;";
    document.documentElement.appendChild(host);
    const shadow = host.attachShadow({ mode: "open" });

    // Lock the underlying page's own scroll while the overlay is up — without
    // this, the host page's scrollbar stays live behind the blur, and scrolling
    // it instead of the wheel both looks broken and fights the wheel's own
    // scroll-to-highlight gesture.
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";

    shadow.innerHTML = `
      <style>
        * { box-sizing: border-box; }
        .backdrop {
          position: fixed;
          inset: 0;
          background: rgba(0, 0, 0, 0.65);
          backdrop-filter: blur(6px);
          -webkit-backdrop-filter: blur(6px);
          display: flex;
          align-items: center;
          justify-content: center;
          font-family: "Inter", system-ui, "Segoe UI", Roboto, sans-serif;
          color: #fff;
          animation: fade-in 180ms ease-out;
        }
        @keyframes fade-in { from { opacity: 0; } to { opacity: 1; } }
        .close {
          position: fixed;
          top: 20px;
          right: 24px;
          display: flex;
          align-items: center;
          justify-content: center;
          width: 40px;
          height: 40px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.1);
          background: rgba(255, 255, 255, 0.04);
          color: #a1a1aa;
          cursor: pointer;
        }
        .close:hover { background: rgba(255, 255, 255, 0.1); color: #fff; }
        .content {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 18px;
          width: 100%;
          max-width: 720px;
          max-height: calc(100dvh - 48px);
          overflow-y: auto;
          scrollbar-width: none;
          padding: 24px;
        }
        .content::-webkit-scrollbar { display: none; }
        .page-title {
          margin: 0;
          max-width: 440px;
          font-size: 13px;
          color: #a1a1aa;
          text-align: center;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .back {
          display: flex;
          align-items: center;
          align-self: flex-start;
          gap: 6px;
          height: 30px;
          padding: 0 12px 0 10px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.12);
          background: transparent;
          color: #a1a1aa;
          font-size: 12px;
          font-weight: 600;
          cursor: pointer;
        }
        .back:hover { background: rgba(255, 255, 255, 0.08); }
        .stage {
          position: relative;
          width: min(680px, 88vw, 76vh);
          aspect-ratio: 1;
          outline: none;
          cursor: pointer;
        }
        .level { position: absolute; inset: 0; animation: level-in 200ms ease-out both; }
        @keyframes level-in { from { opacity: 0; transform: scale(0.86); } to { opacity: 1; transform: scale(1); } }
        svg { display: block; }
        .wedge {
          fill: rgba(24, 24, 27, 0.6);
          stroke: rgba(255, 255, 255, 0.1);
          stroke-width: 1;
        }
        .wedge.is-lounge { fill: rgba(255, 255, 255, 0.14); }
        .wedge.is-active {
          fill: rgba(255, 255, 255, 0.14);
          stroke: #ffffff;
          stroke-width: 1.5;
          filter: drop-shadow(0 0 10px rgba(255, 255, 255, 0.55));
        }
        .node {
          position: absolute;
          aspect-ratio: 1;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 3px;
          padding: 8px;
          border-radius: 999px;
          border: none;
          background: transparent;
          color: #a1a1aa;
          cursor: pointer;
          transform: translate(-50%, -50%);
          font-family: inherit;
        }
        .node:disabled { opacity: 0.5; cursor: default; }
        .node.is-active { color: #ffffff; text-shadow: 0 0 10px rgba(255, 255, 255, 0.6); transform: translate(-50%, -50%) scale(1.14); }
        .node.is-lounge { color: #ffffff; }
        .node-emoji { font-size: 20px; line-height: 1; }
        .node-name {
          width: 100%;
          font-size: 12px;
          font-weight: 600;
          text-align: center;
          line-height: 1.25;
          overflow: hidden;
          text-overflow: ellipsis;
          display: -webkit-box;
          -webkit-line-clamp: 2;
          -webkit-box-orient: vertical;
        }
        .hub {
          position: absolute;
          top: 50%;
          left: 50%;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 2px;
          width: 38%;
          height: 38%;
          padding: 8px;
          border-radius: 999px;
          background: rgba(255, 255, 255, 0.03);
          transform: translate(-50%, -50%);
          pointer-events: none;
        }
        .hub-label { max-width: 100%; font-size: 13px; font-weight: 700; color: #fff; text-align: center; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .hub-hint { font-size: 10px; color: #71717a; }
        .custom-row { display: flex; justify-content: center; }
        .custom-toggle {
          display: flex;
          align-items: center;
          gap: 6px;
          height: 34px;
          padding: 0 14px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.12);
          background: transparent;
          color: #a1a1aa;
          font-size: 13px;
          font-weight: 600;
          cursor: pointer;
          font-family: inherit;
        }
        .custom-toggle:hover { background: rgba(255, 255, 255, 0.08); }
        .custom-form { display: flex; align-items: center; gap: 8px; }
        .custom-form input {
          height: 34px;
          padding: 0 12px;
          border-radius: 8px;
          border: 1px solid rgba(255, 255, 255, 0.12);
          background: rgba(24, 24, 27, 0.6);
          color: #fff;
          font-size: 13px;
          font-family: inherit;
        }
        .custom-form input:focus { outline: none; border-color: #ffffff; }
        .custom-form button[type="submit"] {
          height: 34px;
          padding: 0 14px;
          border-radius: 8px;
          border: none;
          background: #ffffff;
          color: #1a1a1a;
          font-size: 13px;
          font-weight: 600;
          cursor: pointer;
          font-family: inherit;
        }
        .custom-form button[type="button"] {
          height: 34px;
          padding: 0 12px;
          border-radius: 8px;
          border: none;
          background: transparent;
          color: #71717a;
          font-size: 13px;
          cursor: pointer;
          font-family: inherit;
        }
        .status {
          margin: 0;
          font-size: 13px;
          text-align: center;
        }
        .status.is-error { color: #e28888; }
        .status.is-success { color: #8fd6a3; }
        .empty { margin: 0; padding: 24px 0; font-size: 13px; color: #71717a; text-align: center; }
      </style>
      <div class="backdrop" part="backdrop">
        <button type="button" class="close" aria-label="Close" title="Close (Esc)">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
        <div class="content" part="content">
          ${pageTitle ? `<p class="page-title">${escapeHtml(pageTitle)}</p>` : ""}
          <div class="back-slot"></div>
          <div class="stage-slot"></div>
          <div class="custom-row"></div>
          <p class="status"></p>
        </div>
      </div>
    `;

    const backdropEl = shadow.querySelector(".backdrop");
    const contentEl = shadow.querySelector(".content");
    const backSlot = shadow.querySelector(".back-slot");
    const stageSlot = shadow.querySelector(".stage-slot");
    const customRow = shadow.querySelector(".custom-row");
    const statusEl = shadow.querySelector(".status");
    const closeBtn = shadow.querySelector(".close");

    let submitting = false;
    let highlight = 0;
    let wheelAccum = 0;
    const stack = []; // stack of space objects drilled into

    const childrenOf = new Map();
    for (const s of spaces) {
      if (!s.parent_space_id) continue;
      const list = childrenOf.get(s.parent_space_id) ?? [];
      list.push(s);
      childrenOf.set(s.parent_space_id, list);
    }

    function currentSpace() {
      return stack[stack.length - 1] ?? null;
    }

    function currentNodes() {
      const cur = currentSpace();
      if (cur) {
        const kids = childrenOf.get(cur.id) ?? [];
        return [
          { id: cur.id, name: "Lounge", emoji: cur.emoji, isLounge: true, hasChildren: false },
          ...kids.map((s) => ({
            id: s.id,
            name: s.name,
            emoji: s.emoji,
            isLounge: false,
            hasChildren: (childrenOf.get(s.id)?.length ?? 0) > 0,
          })),
        ];
      }
      return spaces
        .filter((s) => !s.parent_space_id)
        .map((s) => ({
          id: s.id,
          name: s.name,
          emoji: s.emoji,
          isLounge: false,
          hasChildren: (childrenOf.get(s.id)?.length ?? 0) > 0,
        }));
    }

    function findSpace(nodeId) {
      const pool = currentSpace() ? childrenOf.get(currentSpace().id) : spaces.filter((s) => !s.parent_space_id);
      return pool?.find((s) => s.id === nodeId);
    }

    function close() {
      document.removeEventListener("keydown", onKeyDown);
      document.documentElement.style.overflow = prevHtmlOverflow;
      host.remove();
    }

    function onKeyDown(e) {
      if (e.key === "Escape") close();
    }
    document.addEventListener("keydown", onKeyDown);

    closeBtn.addEventListener("click", close);
    backdropEl.addEventListener("click", (e) => {
      if (e.target === backdropEl) close();
    });
    contentEl.addEventListener("click", (e) => e.stopPropagation());

    function setStatus(text, kind) {
      statusEl.textContent = text ?? "";
      statusEl.className = `status${kind ? ` is-${kind}` : ""}`;
    }

    function setSubmitting(v) {
      submitting = v;
      for (const btn of shadow.querySelectorAll(".node, .custom-toggle, .custom-form button")) {
        btn.disabled = v;
      }
    }

    function resolve(body) {
      if (submitting) return;
      setSubmitting(true);
      setStatus("Filing…");
      chrome.runtime.sendMessage({ type: "nucleus-resolve", itemId, body }, (res) => {
        if (chrome.runtime.lastError || !res?.ok) {
          setSubmitting(false);
          setStatus("Couldn't save that. Is the backend running?", "error");
          return;
        }
        setStatus("Filed.", "success");
        setTimeout(close, 700);
      });
    }

    function activate(node) {
      if (!node.isLounge && node.hasChildren) {
        const space = findSpace(node.id);
        if (space) {
          stack.push(space);
          highlight = 0;
          wheelAccum = 0;
          render();
        }
        return;
      }
      resolve({ action: "existing", spaceId: node.id });
    }

    function renderBack() {
      backSlot.innerHTML = "";
      if (!currentSpace()) return;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "back";
      btn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg> All spaces`;
      btn.addEventListener("click", () => {
        stack.pop();
        highlight = 0;
        wheelAccum = 0;
        render();
      });
      backSlot.appendChild(btn);
    }

    function renderCustomForm() {
      customRow.innerHTML = "";
      const toggle = document.createElement("button");
      toggle.type = "button";
      toggle.className = "custom-toggle";
      toggle.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg> Custom space`;
      toggle.addEventListener("click", () => {
        customRow.innerHTML = "";
        const form = document.createElement("form");
        form.className = "custom-form";
        form.innerHTML = `<input type="text" placeholder="New space name" autocomplete="off" /><button type="submit">Add</button><button type="button">Cancel</button>`;
        const input = form.querySelector("input");
        form.addEventListener("submit", (e) => {
          e.preventDefault();
          const name = input.value.trim();
          if (!name) return;
          resolve({ action: "custom", spaceName: name });
        });
        form.querySelector('button[type="button"]').addEventListener("click", renderCustomForm);
        customRow.appendChild(form);
        input.focus();
      });
      customRow.appendChild(toggle);
    }

    function render() {
      renderBack();
      renderCustomForm();

      const nodes = currentNodes();
      stageSlot.innerHTML = "";

      if (nodes.length === 0) {
        const p = document.createElement("p");
        p.className = "empty";
        p.textContent = 'No spaces yet — add one with "Custom space" above.';
        stageSlot.appendChild(p);
        return;
      }

      const count = nodes.length;
      const stageSize = 680;
      const cx = stageSize / 2;
      const cy = stageSize / 2;
      const outerR = stageSize * 0.46;
      const innerR = stageSize * 0.17;
      const midR = (innerR + outerR) / 2;
      const segAngle = 360 / count;

      const stage = document.createElement("div");
      stage.className = "stage";
      stage.tabIndex = 0;
      stage.setAttribute("role", "listbox");

      const level = document.createElement("div");
      level.className = "level";
      stage.appendChild(level);

      const svg = document.createElementNS(SVG_NS, "svg");
      svg.setAttribute("width", "100%");
      svg.setAttribute("height", "100%");
      svg.setAttribute("viewBox", `0 0 ${stageSize} ${stageSize}`);
      svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
      level.appendChild(svg);

      nodes.forEach((node, i) => {
        const start = i * segAngle;
        const end = start + segAngle;
        const path = document.createElementNS(SVG_NS, "path");
        path.setAttribute("d", wedgePath(cx, cy, innerR, outerR, start + 1.5, end - 1.5));
        path.setAttribute(
          "class",
          `wedge${i === highlight ? " is-active" : ""}${node.isLounge ? " is-lounge" : ""}`,
        );
        svg.appendChild(path);
      });

      nodes.forEach((node, i) => {
        const angle = i * segAngle + segAngle / 2;
        const rad = ((angle - 90) * Math.PI) / 180;
        const x = cx + midR * Math.cos(rad);
        const y = cy + midR * Math.sin(rad);
        const btn = document.createElement("button");
        btn.type = "button";
        btn.id = `nucleus-wheel-node-${node.id}`;
        btn.className = `node${i === highlight ? " is-active" : ""}${node.isLounge ? " is-lounge" : ""}`;
        btn.style.left = `${(x / stageSize) * 100}%`;
        btn.style.top = `${(y / stageSize) * 100}%`;
        btn.style.width = `${NODE_SIZE_FRAC * 100}%`;
        btn.title = node.isLounge ? "Add directly to this space" : node.name;
        btn.innerHTML = `${node.emoji ? `<span class="node-emoji">${escapeHtml(node.emoji)}</span>` : ""}<span class="node-name">${escapeHtml(node.name)}</span>`;
        btn.addEventListener("mouseenter", () => {
          if (submitting) return;
          highlight = i;
          updateHighlightClasses(nodes);
        });
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          highlight = i;
          updateHighlightClasses(nodes);
          activate(node);
        });
        level.appendChild(btn);
      });

      const hub = document.createElement("div");
      hub.className = "hub";
      level.appendChild(hub);

      stage.addEventListener("wheel", (e) => {
        if (submitting) return;
        e.preventDefault();
        wheelAccum += e.deltaY;
        if (wheelAccum >= WHEEL_STEP_THRESHOLD) {
          highlight = (highlight + 1) % count;
          wheelAccum = 0;
          updateHighlightClasses(nodes);
        } else if (wheelAccum <= -WHEEL_STEP_THRESHOLD) {
          highlight = (highlight - 1 + count) % count;
          wheelAccum = 0;
          updateHighlightClasses(nodes);
        }
      }, { passive: false });

      stage.addEventListener("keydown", (e) => {
        if (!submitting && e.key === "Enter" && nodes[highlight]) {
          e.preventDefault();
          activate(nodes[highlight]);
        }
      });

      stage.addEventListener("click", () => {
        if (submitting) return;
        if (nodes[highlight]) activate(nodes[highlight]);
      });

      stageSlot.appendChild(stage);
      updateHub(nodes);
      stage.focus();
    }

    function updateHub(nodes) {
      const hub = stageSlot.querySelector(".hub");
      if (!hub) return;
      const node = nodes[highlight];
      hub.innerHTML = `<span class="hub-label">${node ? escapeHtml(node.name) : ""}</span>${node?.hasChildren ? '<span class="hub-hint">has sub-spaces</span>' : ""}`;
    }

    function updateHighlightClasses(nodes) {
      shadow.querySelectorAll(".wedge").forEach((el, i) => el.classList.toggle("is-active", i === highlight));
      shadow.querySelectorAll(".node").forEach((el, i) => el.classList.toggle("is-active", i === highlight));
      updateHub(nodes);
    }

    function escapeHtml(s) {
      return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
    }

    render();
  };
}
