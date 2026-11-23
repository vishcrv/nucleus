import { useEffect, useMemo, useRef, useState } from "react";
import { useQueries, useQuery } from "@tanstack/react-query";
import ForceGraph2D, { type ForceGraphMethods, type NodeObject } from "react-force-graph-2d";
import { api } from "../../lib/api";
import type { Folder } from "../../types";
import { useTransitionNavigate } from "../../lib/routeTransition";
import { buildGraphData, type GraphNode } from "./graphData";
import { loadGraphSettings, saveGraphSettings, type GraphSettings } from "./graphSettings";
import { GraphSettingsPanel } from "./GraphSettingsPanel";
import { useGraphViewStore } from "./graphViewStore";
import "./GraphPage.css";

// Two clicks on the same node within this window count as a double-click —
// the canvas has no native per-node dblclick event to hook into.
const DOUBLE_CLICK_MS = 350;

const BASE_RADIUS: Record<GraphNode["kind"], number> = { space: 16, subspace: 10, folder: 6 };

function nodeRadius(node: GraphNode, settings: GraphSettings): number {
  const base = BASE_RADIUS[node.kind];
  if (!settings.sizeByItemCount) return base;
  return base + Math.sqrt(node.itemCount) * 3 * settings.sizeScale;
}

export function GraphPage() {
  const navigate = useTransitionNavigate();
  const containerRef = useRef<HTMLDivElement>(null);
  const fgRef = useRef<ForceGraphMethods<GraphNode> | undefined>(undefined);
  const lastClickRef = useRef<{ id: string; time: number } | null>(null);
  const cameraRestoredRef = useRef(false);
  const graphDataRef = useRef<{ nodes: GraphNode[] }>({ nodes: [] });
  const { nodePositions, camera, saveView } = useGraphViewStore();

  const [size, setSize] = useState({ width: 0, height: 0 });
  const [settings, setSettings] = useState<GraphSettings>(() => loadGraphSettings());
  const [search, setSearch] = useState("");
  const [panelCollapsed, setPanelCollapsed] = useState(false);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize({ width, height });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => saveGraphSettings(settings), [settings]);

  const spacesQuery = useQuery({ queryKey: ["spaces"], queryFn: () => api.getSpaces() });
  const itemsQuery = useQuery({ queryKey: ["items"], queryFn: () => api.getItems() });

  const spaces = useMemo(() => spacesQuery.data ?? [], [spacesQuery.data]);
  const folderQueries = useQueries({
    queries: spaces.map((space) => ({
      queryKey: ["folders", space.id],
      queryFn: () => api.getFolders(space.id),
      enabled: settings.showFolders,
    })),
  });

  const foldersBySpace = useMemo(() => {
    const map = new Map<string, Folder[]>();
    spaces.forEach((space, i) => {
      const folders = folderQueries[i]?.data;
      if (folders) map.set(space.id, folders);
    });
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spaces, folderQueries.map((q) => q.data).join(",")]);

  // Resolved once from the app's actual (dark, monochrome-accent) theme so
  // canvas fills stay in sync with the CSS tokens without hardcoding colors.
  const themeColors = useMemo(() => {
    const style = getComputedStyle(document.documentElement);
    const read = (name: string, fallback: string) => style.getPropertyValue(name).trim() || fallback;
    return {
      accent: read("--nc-accent", "#ffffff"),
      neutral: read("--nc-text-secondary", "#a1a1aa"),
      folder: read("--nc-muted", "#71717a"),
      // --nc-glass-border (0.1 alpha) is meant for a solid card edge, not a
      // thin line over a busy wallpaper — it read as basically invisible.
      link: read("--nc-accent-glow", "rgba(255, 255, 255, 0.28)"),
      highlight: read("--nc-accent", "#ffffff"),
    };
  }, []);

  const graphData = useMemo(() => {
    const data = buildGraphData(
      spaces,
      foldersBySpace,
      itemsQuery.data ?? [],
      settings.showFolders,
      themeColors.accent,
      themeColors.neutral,
      themeColors.folder,
    );
    // Folders arrive one space at a time (useQueries fires one request per
    // space), so this memo reruns repeatedly during the first second or two
    // as each one settles — buildGraphData hands back fresh node objects
    // every time, and force-graph's own graphData setter does a plain
    // replace (no id-based merge), so without this, every incremental
    // arrival would snap already-simulated nodes back to unpositioned and
    // restart the whole layout from scratch. Seed from the live nodes of the
    // *previous* render first (only genuinely new nodes are unpositioned),
    // falling back to the persisted store for a first-ever mount.
    const prevById = new Map(graphDataRef.current.nodes.map((n) => [n.id, n]));
    for (const node of data.nodes) {
      const prev = prevById.get(node.id);
      const pos = prev && typeof prev.x === "number" && typeof prev.y === "number" ? prev : nodePositions[node.id];
      if (pos) {
        node.x = pos.x;
        node.y = pos.y;
      }
    }
    return data;
    // nodePositions/graphDataRef are read once as a seed, not a reactive
    // dependency — must not force a rebuild (and re-randomize unseeded
    // nodes) later.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spaces, foldersBySpace, itemsQuery.data, settings.showFolders, themeColors]);

  // Restore the camera from the last visit exactly once, after the graph has
  // actually mounted (not on every later graphData change, or toggling a
  // setting like "show folders" would keep yanking the view back).
  useEffect(() => {
    const fg = fgRef.current;
    if (!fg || cameraRestoredRef.current) return;
    if (camera) {
      fg.centerAt(camera.x, camera.y, 0);
      fg.zoom(camera.zoom, 0);
    }
    cameraRestoredRef.current = true;
  }, [graphData, camera]);

  // Snapshot node positions + camera on unmount so returning to /graph later
  // resumes from the same layout instead of re-simulating from scratch.
  // ForceGraph2D has no getter for its current data — but it mutates the same
  // node objects passed in via `graphData` in place, so the latest x/y are
  // readable straight off graphDataRef.current.nodes.
  useEffect(() => {
    graphDataRef.current = graphData;
  });

  useEffect(() => {
    return () => {
      // Intentional: we want fgRef/graphDataRef's latest value at unmount
      // time, not a value captured when this effect was set up.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      const fg = fgRef.current;
      if (!fg) return;
      const positions: Record<string, { x: number; y: number }> = {};
      for (const node of graphDataRef.current.nodes) {
        if (typeof node.x === "number" && typeof node.y === "number") {
          positions[node.id] = { x: node.x, y: node.y };
        }
      }
      // centerAt()/zoom() return null if the canvas isn't there anymore —
      // happens on a hard reload, where StrictMode's double-mount tears the
      // canvas down (child cleanup) before this cleanup runs (parent
      // cleanup). Reading .x off null here used to throw with no error
      // boundary to catch it, blanking the whole page.
      const center = fg.centerAt();
      const zoom = fg.zoom();
      if (center && typeof zoom === "number") {
        saveView(positions, { x: center.x, y: center.y, zoom });
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Live physics tuning — pushed straight into the running d3 simulation.
  useEffect(() => {
    const fg = fgRef.current;
    if (!fg) return;
    (fg.d3Force("charge") as { strength?: (v: number) => void } | undefined)?.strength?.(settings.chargeStrength);
    (fg.d3Force("link") as { distance?: (v: number) => void } | undefined)?.distance?.(settings.linkDistance);
    fg.d3ReheatSimulation();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.chargeStrength, settings.linkDistance, graphData]);

  useEffect(() => {
    const fg = fgRef.current;
    if (!fg) return;
    if (settings.running) fg.resumeAnimation();
    else fg.pauseAnimation();
  }, [settings.running, graphData]);

  function patchSettings(patch: Partial<GraphSettings>) {
    setSettings((s) => ({ ...s, ...patch }));
  }

  const query = search.trim().toLowerCase();
  const isLoading = spacesQuery.isLoading || itemsQuery.isLoading;
  const isError = spacesQuery.isError || itemsQuery.isError;

  return (
    <div className="graph-page">
      <header className="graph-header">
        <h1 className="graph-title">Graph</h1>
        <p className="graph-subtitle">Every space, sub-space, and folder, laid out as a network.</p>
      </header>

      <div className="graph-canvas-wrap" ref={containerRef}>
        {isLoading && <p className="graph-status">Loading…</p>}
        {isError && <p className="graph-status">Couldn't load spaces. Is the backend running?</p>}

        {!isLoading && !isError && graphData.nodes.length === 0 && (
          <p className="graph-status">No spaces yet — create one to see it here.</p>
        )}

        {!isLoading && !isError && graphData.nodes.length > 0 && size.width > 0 && (
          <ForceGraph2D<GraphNode, { source: string; target: string }>
            ref={fgRef as never}
            width={size.width}
            height={size.height}
            graphData={graphData}
            backgroundColor="rgba(0,0,0,0)"
            linkColor={() => themeColors.link}
            linkWidth={1.8}
            nodeRelSize={4}
            nodeLabel={(n: NodeObject<GraphNode>) => n.name}
            warmupTicks={100}
            cooldownTime={4000}
            onNodeClick={(node) => {
              const now = Date.now();
              const last = lastClickRef.current;
              const isDoubleClick = !!last && last.id === node.id && now - last.time < DOUBLE_CLICK_MS;
              lastClickRef.current = { id: node.id as string, time: now };

              if (isDoubleClick) {
                lastClickRef.current = null;
                const targetSpaceId = node.kind === "folder" ? node.parentId : node.id;
                if (!targetSpaceId) return;
                navigate(
                  node.kind === "folder" ? `/spaces/${targetSpaceId}?folder=${node.id}` : `/spaces/${targetSpaceId}`,
                  { direction: "forward" },
                );
                return;
              }

              const fg = fgRef.current;
              if (!fg || node.x == null || node.y == null) return;
              fg.centerAt(node.x, node.y, 400);
              fg.zoom(node.kind === "folder" ? 5 : 2.4, 400);
            }}
            nodeCanvasObject={(node: NodeObject<GraphNode>, ctx, globalScale) => {
              if (node.x == null || node.y == null) return;
              const radius = nodeRadius(node, settings);
              const isMatch = query.length > 0 && node.name.toLowerCase().includes(query);
              const dimmed = query.length > 0 && !isMatch;

              ctx.save();
              ctx.globalAlpha = dimmed ? 0.25 : 1;

              ctx.beginPath();
              ctx.arc(node.x, node.y, radius, 0, 2 * Math.PI);
              ctx.fillStyle = node.color;
              ctx.fill();

              if (node.kind !== "space") {
                ctx.lineWidth = 1.2;
                ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
                if (node.kind === "folder") ctx.setLineDash([2, 2]);
                ctx.stroke();
                ctx.setLineDash([]);
              }

              if (isMatch) {
                ctx.lineWidth = 2;
                ctx.strokeStyle = themeColors.highlight;
                ctx.beginPath();
                ctx.arc(node.x, node.y, radius + 3, 0, 2 * Math.PI);
                ctx.stroke();
              }

              if (settings.showLabels) {
                const fontSize = Math.max(11 / globalScale, 3);
                ctx.font = `${fontSize}px Inter, system-ui, sans-serif`;
                ctx.textAlign = "center";
                ctx.textBaseline = "top";
                ctx.fillStyle = dimmed ? "rgba(255,255,255,0.35)" : "rgba(255,255,255,0.92)";
                ctx.fillText(node.name, node.x, node.y + radius + 2);
              }

              ctx.restore();
            }}
            nodePointerAreaPaint={(node: NodeObject<GraphNode>, color, ctx) => {
              if (node.x == null || node.y == null) return;
              ctx.fillStyle = color;
              ctx.beginPath();
              ctx.arc(node.x, node.y, nodeRadius(node, settings), 0, 2 * Math.PI);
              ctx.fill();
            }}
          />
        )}
      </div>

      <GraphSettingsPanel
        settings={settings}
        onPatch={patchSettings}
        search={search}
        onSearchChange={setSearch}
        onReheat={() => fgRef.current?.d3ReheatSimulation()}
        onZoomToFit={() => fgRef.current?.zoomToFit(400, 60)}
        collapsed={panelCollapsed}
        onToggleCollapsed={() => setPanelCollapsed((c) => !c)}
      />
    </div>
  );
}
