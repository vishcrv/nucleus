import { useEffect, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link2, Loader2, Check, AlertCircle } from "lucide-react";
import { api } from "../../../lib/api";
import type { Item } from "../../../types";
import { ResolveSpaceModal } from "./ResolveSpaceModal";
import "./HeroSearchBar.css";

type Feedback =
  | { type: "success"; message: string }
  | { type: "pending"; message: string }
  | { type: "error"; message: string }
  | null;

export function HeroSearchBar() {
  const [url, setUrl] = useState("");
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [resolveItem, setResolveItem] = useState<Item | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const dismissTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: (value: string) => api.saveUrl(value),
    onSuccess: (item) => {
      queryClient.invalidateQueries({ queryKey: ["items"] });
      queryClient.invalidateQueries({ queryKey: ["spaces"] });
      setUrl("");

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

  useEffect(() => {
    if (!feedback) return;
    clearTimeout(dismissTimer.current);
    dismissTimer.current = setTimeout(() => setFeedback(null), 4000);
    return () => clearTimeout(dismissTimer.current);
  }, [feedback]);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!url.trim() || mutation.isPending) return;
    setFeedback(null);
    mutation.mutate(url.trim());
  }

  return (
    <div className="hero-search">
      <form
        className={`hero-search-shell${feedback?.type === "error" ? " has-error" : ""}`}
        onSubmit={handleSubmit}
      >
        <Link2 size={20} className="hero-search-icon" aria-hidden="true" />
        <input
          ref={inputRef}
          type="url"
          inputMode="url"
          autoComplete="off"
          placeholder="Paste a link to save…"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          aria-label="URL to save"
        />
        <button type="submit" disabled={mutation.isPending || !url.trim()}>
          {mutation.isPending ? <Loader2 size={16} className="spin" /> : "Save"}
        </button>
      </form>

      {/* <p className="hero-search-hint">works with ig · yt · X</p> */}

      <div className="hero-search-feedback" role="status" aria-live="polite">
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

      {resolveItem && <ResolveSpaceModal item={resolveItem} onClose={() => setResolveItem(null)} />}
    </div>
  );
}
