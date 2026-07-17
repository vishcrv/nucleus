import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search, X } from "lucide-react";
import { api } from "../lib/api";
import { ThumbImage } from "../features/items/components/ThumbImage";
import { useTransitionNavigate } from "../lib/routeTransition";
import "./CommandPalette.css";

interface CommandPaletteProps {
  onClose: () => void;
}

export function CommandPalette({ onClose }: CommandPaletteProps) {
  const [input, setInput] = useState("");
  const [query, setQuery] = useState("");
  const navigate = useTransitionNavigate();

  useEffect(() => {
    const timer = setTimeout(() => setQuery(input.trim()), 200);
    return () => clearTimeout(timer);
  }, [input]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const { data: results, isFetching } = useQuery({
    queryKey: ["items", "search", query],
    queryFn: () => api.getItems({ q: query }),
    enabled: query.length > 0,
    // Search results must always reflect the current DB state — the app-wide
    // 30s staleTime (fine for space/item lists) would let a stale cached hit
    // for a since-deleted item survive a re-search within that window.
    staleTime: 0,
    refetchOnMount: "always",
  });

  const { data: spaces } = useQuery({ queryKey: ["spaces"], queryFn: () => api.getSpaces() });

  function goTo(spaceId: string | null) {
    onClose();
    if (spaceId) navigate(`/spaces/${spaceId}`);
    else navigate("/pending");
  }

  return (
    <div className="palette-backdrop" onClick={onClose}>
      <div
        className="palette-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Search all spaces"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="palette-input-row">
          <Search size={18} className="palette-input-icon" />
          <input
            type="text"
            placeholder="Search all spaces…"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            autoFocus
          />
          <button type="button" className="palette-close" aria-label="Close" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="palette-results">
          {query.length === 0 && <p className="palette-hint">Search captions, authors, and URLs across every space.</p>}
          {query.length > 0 && !isFetching && results?.length === 0 && (
            <p className="palette-hint">No matches for "{query}".</p>
          )}
          {results?.map((item) => {
            const space = spaces?.find((s) => s.id === item.space_id);
            return (
              <button key={item.id} type="button" className="palette-result" onClick={() => goTo(item.space_id)}>
                <div className="palette-result-thumb">
                  <ThumbImage src={item.thumbnail} alt="" />
                </div>
                <div className="palette-result-body">
                  <p className="palette-result-caption">{item.caption ?? item.url ?? "Untitled note"}</p>
                  <p className="palette-result-meta">
                    {item.author && <span>{item.author}</span>}
                    <span>{space ? space.name : "Unsorted"}</span>
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
