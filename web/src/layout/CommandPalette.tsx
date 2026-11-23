import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search, X, Layers, FolderInput } from "lucide-react";
import { api } from "../lib/api";
import { ThumbImage } from "../features/items/components/ThumbImage";
import { useTransitionNavigate } from "../lib/routeTransition";
import { useEscapeKey } from "../lib/useEscapeKey";
import "./CommandPalette.css";

interface CommandPaletteProps {
  onClose: () => void;
}

type PaletteMode = "items" | "spaces";

interface SpaceResult {
  key: string;
  label: string;
  breadcrumb?: string;
  to: string;
  isFolder: boolean;
}

export function CommandPalette({ onClose }: CommandPaletteProps) {
  const [mode, setMode] = useState<PaletteMode>("items");
  const [input, setInput] = useState("");
  const [query, setQuery] = useState("");
  const navigate = useTransitionNavigate();

  useEffect(() => {
    const timer = setTimeout(() => setQuery(input.trim()), 200);
    return () => clearTimeout(timer);
  }, [input]);

  useEscapeKey(onClose);

  // Ctrl+/ flips the search mode without needing the toggle button — works
  // even while the input is focused. (Alt+Space was tried first, but Windows
  // claims it as the window's system-menu shortcut before any page JS sees it.)
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.ctrlKey && e.key === "/") {
        e.preventDefault();
        setMode((m) => (m === "items" ? "spaces" : "items"));
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const { data: itemResults, isFetching: itemsFetching } = useQuery({
    queryKey: ["items", "search", query],
    queryFn: () => api.getItems({ q: query }),
    enabled: mode === "items" && query.length > 0,
    // Search results must always reflect the current DB state — the app-wide
    // 30s staleTime (fine for space/item lists) would let a stale cached hit
    // for a since-deleted item survive a re-search within that window.
    staleTime: 0,
    refetchOnMount: "always",
  });

  const { data: spaces } = useQuery({ queryKey: ["spaces"], queryFn: () => api.getSpaces() });
  const { data: folders } = useQuery({
    queryKey: ["folders", "all"],
    queryFn: () => api.getAllFolders(),
    enabled: mode === "spaces",
  });

  const spaceResults = useMemo<SpaceResult[]>(() => {
    const q = query.toLowerCase();
    if (mode !== "spaces" || !q) return [];
    const spaceById = new Map((spaces ?? []).map((s) => [s.id, s]));

    const spaceMatches: SpaceResult[] = (spaces ?? [])
      .filter((s) => s.name.toLowerCase().includes(q))
      .map((s) => ({
        key: `space-${s.id}`,
        label: s.name,
        breadcrumb: s.parent_space_id ? spaceById.get(s.parent_space_id)?.name : undefined,
        to: `/spaces/${s.id}`,
        isFolder: false,
      }));

    const folderMatches: SpaceResult[] = (folders ?? [])
      .filter((f) => f.name.toLowerCase().includes(q))
      .map((f) => ({
        key: `folder-${f.id}`,
        label: f.name,
        breadcrumb: spaceById.get(f.space_id)?.name,
        to: `/spaces/${f.space_id}?folder=${f.id}`,
        isFolder: true,
      }));

    return [...spaceMatches, ...folderMatches].slice(0, 8);
  }, [mode, query, spaces, folders]);

  function goToItem(spaceId: string | null) {
    onClose();
    if (spaceId) navigate(`/spaces/${spaceId}`);
    else navigate("/pending");
  }

  function goToSpaceResult(result: SpaceResult) {
    onClose();
    navigate(result.to);
  }

  return (
    <div className="palette-backdrop" onClick={onClose}>
      <div
        className="palette-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Search"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="palette-input-row">
          <button
            type="button"
            className={`palette-mode-toggle${mode === "spaces" ? " is-active" : ""}`}
            aria-pressed={mode === "spaces"}
            title={mode === "items" ? "Switch to spaces & folders (Ctrl+/)" : "Switch to items (Ctrl+/)"}
            onClick={() => setMode((m) => (m === "items" ? "spaces" : "items"))}
          >
            <Search size={16} />
          </button>
          <input
            type="text"
            placeholder={mode === "items" ? "Search items…" : "Search spaces, sub-spaces, folders…"}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            autoFocus
          />
          <button type="button" className="palette-close" aria-label="Close" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        {mode === "items" && (
          <div className="palette-results">
            {query.length === 0 && <p className="palette-hint">Search captions, authors, and URLs across every space.</p>}
            {query.length > 0 && !itemsFetching && itemResults?.length === 0 && (
              <p className="palette-hint">No matches for "{query}".</p>
            )}
            {itemResults?.map((item) => {
              const space = spaces?.find((s) => s.id === item.space_id);
              return (
                <button key={item.id} type="button" className="palette-result" onClick={() => goToItem(item.space_id)}>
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
        )}

        {mode === "spaces" && (
          <div className="palette-results">
            {query.length === 0 && <p className="palette-hint">Search spaces, sub-spaces, and folders.</p>}
            {query.length > 0 && spaceResults.length === 0 && (
              <p className="palette-hint">No matches for "{query}".</p>
            )}
            {spaceResults.map((r) => (
              <button key={r.key} type="button" className="palette-result palette-result-space" onClick={() => goToSpaceResult(r)}>
                {r.isFolder ? <FolderInput size={16} /> : <Layers size={16} />}
                <div className="palette-result-body">
                  <p className="palette-result-caption">{r.label}</p>
                  {r.breadcrumb && <p className="palette-result-meta"><span>{r.breadcrumb}</span></p>}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
