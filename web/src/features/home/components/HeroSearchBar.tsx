import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link2, Loader2, Check, AlertCircle } from "lucide-react";
import { api } from "../../../lib/api";
import type { Item } from "../../../types";
import { isTypingTarget } from "../../../lib/isTypingTarget";
import { useTransitionNavigate } from "../../../lib/routeTransition";
import { ResolveSpaceModal } from "./ResolveSpaceModal";
import "./HeroSearchBar.css";

type Feedback =
  | { type: "success"; message: string }
  | { type: "pending"; message: string }
  | { type: "error"; message: string }
  | null;

// Pulls every link out of arbitrary text, so a pasted WhatsApp export
// ("[28/10, 3:32 am] name: https://…") works without parsing its line format.
function extractUrls(text: string): string[] {
  const found = text.match(/https?:\/\/[^\s<>"']+/g) ?? text.split(/[\s,]+/).filter(Boolean);
  return [...new Set(found)];
}

export function HeroSearchBar() {
  const [text, setText] = useState("");
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [resolveItem, setResolveItem] = useState<Item | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const belowInnerRef = useRef<HTMLDivElement>(null);
  const [belowHeight, setBelowHeight] = useState(28);
  const dismissTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const queryClient = useQueryClient();
  const navigate = useTransitionNavigate();

  const mutation = useMutation({
    mutationFn: (value: string) => api.saveUrl(value),
    onSuccess: (item) => {
      queryClient.invalidateQueries({ queryKey: ["items"] });
      queryClient.invalidateQueries({ queryKey: ["spaces"] });
      setText("");

      if (item.duplicate) {
        setFeedback({ type: "pending", message: "Already saved — it's in your spaces." });
      } else if (item.status === "pending_space") {
        setResolveItem(item);
      } else {
        setFeedback({ type: "success", message: "Saved." });
      }
    },
    onError: () => {
      setFeedback({ type: "error", message: "Couldn't save that link. Is the backend running?" });
    },
  });

  // Several links: save them all, then open Pending to sort that batch one by one.
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const bulkMutation = useMutation({
    mutationFn: (urls: string[]) => {
      setProgress({ done: 0, total: urls.length });
      return Promise.allSettled(
        urls.map((u) =>
          api.saveUrl(u).finally(() => setProgress((p) => p && { ...p, done: p.done + 1 })),
        ),
      );
    },
    onSettled: () => setProgress(null),
    onSuccess: (results) => {
      queryClient.invalidateQueries({ queryKey: ["items"] });
      queryClient.invalidateQueries({ queryKey: ["spaces"] });
      const saved = results.filter((r) => r.status === "fulfilled" && !r.value.duplicate).length;
      const dupes = results.filter((r) => r.status === "fulfilled" && r.value.duplicate).length;
      const failed = results.length - saved - dupes;
      if (failed === results.length) {
        setFeedback({ type: "error", message: "Couldn't save those links. Is the backend running?" });
        return;
      }
      setText("");
      const batch = results.flatMap((r) =>
        r.status === "fulfilled" && !r.value.duplicate && r.value.status === "pending_space"
          ? [r.value.id]
          : [],
      );
      if (batch.length) {
        navigate("/pending", { state: { batch } });
        return;
      }
      const parts = [`${saved} moved to Pending`];
      if (dupes) parts.push(`${dupes} already saved`);
      if (failed) parts.push(`${failed} failed`);
      setFeedback({ type: failed ? "error" : "success", message: parts.join(" · ") + "." });
    },
  });
  const isPending = mutation.isPending || bulkMutation.isPending;

  useEffect(() => {
    if (!feedback) return;
    clearTimeout(dismissTimer.current);
    dismissTimer.current = setTimeout(() => setFeedback(null), 4000);
    return () => clearTimeout(dismissTimer.current);
  }, [feedback]);

  // Measure the actual content height so the row below the bar can transition
  // to it smoothly instead of jumping as feedback appears/disappears.
  useLayoutEffect(() => {
    const height = belowInnerRef.current?.scrollHeight ?? 0;
    setBelowHeight(Math.min(Math.max(height, 28), 320));
  }, [feedback, progress]);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim() || isPending) return;
    setFeedback(null);
    const urls = extractUrls(text);
    if (urls.length > 1) bulkMutation.mutate(urls);
    else mutation.mutate(urls[0]);
  }

  // Pasting several links (e.g. a WhatsApp chat) queues them straight away.
  function handlePaste(e: React.ClipboardEvent<HTMLInputElement>) {
    const urls = extractUrls(e.clipboardData.getData("text"));
    if (urls.length < 2 || isPending) return;
    e.preventDefault();
    setFeedback(null);
    bulkMutation.mutate(urls);
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey || isTypingTarget(e.target)) return;
      if (e.key === "/") {
        e.preventDefault();
        inputRef.current?.focus();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="hero-search">
      <form
        className={`hero-search-shell${feedback?.type === "error" ? " has-error" : ""}`}
        onSubmit={handleSubmit}
      >
        <Link2 size={20} className="hero-search-icon" aria-hidden="true" />
        <input
          ref={inputRef}
          type="text"
          inputMode="url"
          autoComplete="off"
          placeholder="Paste a link to save…"
          value={text}
          readOnly={isPending}
          onChange={(e) => setText(e.target.value)}
          onPaste={handlePaste}
          aria-label="URL to save"
        />
        <button type="submit" disabled={isPending || !text.trim()}>
          {isPending ?<Loader2 size={16} className="spin" /> : "Save"}
        </button>
      </form>

      <div className="hero-search-below" style={{ height: belowHeight }}>
        <div ref={belowInnerRef} className="hero-search-below-inner">
          <div className="hero-search-feedback" role="status" aria-live="polite">
            {progress && (
              <span className="feedback-pill is-pending">
                <Loader2 size={14} className="spin" /> Saving {progress.done} of {progress.total}…
              </span>
            )}
            {feedback?.type === "success" && (
              <span className="feedback-pill is-success">
                <Check size={14} /> {feedback.message}
              </span>
            )}
            {feedback?.type === "pending" && (
              <span className="feedback-pill is-pending">
                <Check size={14} /> {feedback.message}
              </span>
            )}
            {feedback?.type === "error" && (
              <span className="feedback-pill is-error">
                <AlertCircle size={14} /> {feedback.message}
              </span>
            )}
          </div>
        </div>
      </div>

      {resolveItem && <ResolveSpaceModal item={resolveItem} onClose={() => setResolveItem(null)} />}
    </div>
  );
}
