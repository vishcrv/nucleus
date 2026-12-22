import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft } from "lucide-react";
import type { Space } from "../../../types";
import "./SpaceOrbitPicker.css";

interface SpaceOrbitPickerProps {
  /** Raw (unflattened) spaces — parent_space_id intact, so sub-spaces can be grouped under their parent. */
  spaces: Space[];
  submitting?: boolean;
  /** Fires with the space to file the link into directly — never a navigation. */
  onPick: (spaceId: string) => void;
}

interface OrbitNode {
  id: string;
  name: string;
  emoji: string | null;
  isLounge: boolean;
  hasChildren: boolean;
}

const BASE_SIZE = 300;
const SIZE_PER_NODE = 30;
const WHEEL_STEP_THRESHOLD = 120;
const NODE_SIZE = 112; // sized to actually fit a 2-line wrapped space name, not just the icon

/** SVG donut-wedge path: the annulus between innerR and outerR, swept from startDeg to endDeg (0deg = up). */
function wedgePath(cx: number, cy: number, innerR: number, outerR: number, startDeg: number, endDeg: number) {
  const toRad = (d: number) => ((d - 90) * Math.PI) / 180;
  const pt = (r: number, d: number) => [cx + r * Math.cos(toRad(d)), cy + r * Math.sin(toRad(d))];
  const [x1, y1] = pt(outerR, startDeg);
  const [x2, y2] = pt(outerR, endDeg);
  const [x3, y3] = pt(innerR, endDeg);
  const [x4, y4] = pt(innerR, startDeg);
  const largeArc = endDeg - startDeg > 180 ? 1 : 0;
  return `M ${x1} ${y1} A ${outerR} ${outerR} 0 ${largeArc} 1 ${x2} ${y2} L ${x3} ${y3} A ${innerR} ${innerR} 0 ${largeArc} 0 ${x4} ${y4} Z`;
}

export function SpaceOrbitPicker({ spaces, submitting, onPick }: SpaceOrbitPickerProps) {
  const [stack, setStack] = useState<Space[]>([]);
  const [highlight, setHighlight] = useState(0);
  const wheelAccum = useRef(0);
  const stageRef = useRef<HTMLDivElement>(null);

  const childrenOf = useMemo(() => {
    const map = new Map<string, Space[]>();
    for (const s of spaces) {
      if (!s.parent_space_id) continue;
      const list = map.get(s.parent_space_id) ?? [];
      list.push(s);
      map.set(s.parent_space_id, list);
    }
    return map;
  }, [spaces]);

  const current = stack[stack.length - 1] ?? null;

  const nodes: OrbitNode[] = useMemo(() => {
    if (current) {
      const kids = childrenOf.get(current.id) ?? [];
      return [
        { id: current.id, name: "Lounge", emoji: current.emoji, isLounge: true, hasChildren: false },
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
  }, [current, spaces, childrenOf]);

  useEffect(() => {
    setHighlight(0);
    wheelAccum.current = 0;
  }, [current]);

  const count = nodes.length;
  const stageSize = Math.max(BASE_SIZE, count * SIZE_PER_NODE);
  const cx = stageSize / 2;
  const cy = stageSize / 2;
  const outerR = stageSize * 0.46;
  const innerR = stageSize * 0.17;
  const midR = (innerR + outerR) / 2;
  const segAngle = count > 0 ? 360 / count : 0;

  function findSpace(node: OrbitNode): Space | undefined {
    const pool = current ? childrenOf.get(current.id) : spaces.filter((s) => !s.parent_space_id);
    return pool?.find((s) => s.id === node.id);
  }

  function enterSpace(space: Space) {
    setStack((s) => [...s, space]);
  }

  function activate(node: OrbitNode) {
    if (!node.isLounge && node.hasChildren) {
      const space = findSpace(node);
      if (space) enterSpace(space);
      return;
    }
    onPick(node.id);
  }

  function handleBack() {
    setStack((s) => s.slice(0, -1));
  }

  // Native, non-passive listener: React's onWheel is passive, so its
  // preventDefault() is ignored and the wheel would scroll the page behind.
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || count === 0) return;
    function onWheel(e: WheelEvent) {
      e.preventDefault();
      wheelAccum.current += e.deltaY;
      if (wheelAccum.current >= WHEEL_STEP_THRESHOLD) {
        setHighlight((h) => (h + 1) % count);
        wheelAccum.current = 0;
      } else if (wheelAccum.current <= -WHEEL_STEP_THRESHOLD) {
        setHighlight((h) => (h - 1 + count) % count);
        wheelAccum.current = 0;
      }
    }
    stage.addEventListener("wheel", onWheel, { passive: false });
    return () => stage.removeEventListener("wheel", onWheel);
  }, [count]);

  // Keyboard, page-wide while the wheel is up: ←/→ step like the scroll wheel,
  // Enter commits. Ignored while typing or when a button has focus (its own
  // Enter/Space already clicks it).
  const keyRef = useRef<(e: KeyboardEvent) => void>(() => {});
  keyRef.current = (e) => {
    const t = e.target as HTMLElement | null;
    if (t?.closest("input, textarea, button, select, [contenteditable='true']")) return;
    if (e.ctrlKey || e.shiftKey || e.altKey || e.metaKey) return; // chords are Sort-all's prev/next
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      const step = e.key === "ArrowRight" ? 1 : -1;
      setHighlight((h) => (h + step + count) % count);
    } else if (e.key === "Enter" && !submitting && nodes[highlight]) {
      e.preventDefault();
      activate(nodes[highlight]);
    }
  };
  useEffect(() => {
    if (count === 0) return;
    const onKey = (e: KeyboardEvent) => keyRef.current(e);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [count]);

  // Clicking anywhere in the stage (the hub, the gaps between wedges) commits
  // whichever node scrolling last highlighted — no need to land a precise
  // click on the small node button itself. Direct node clicks stop
  // propagation below so they don't double-fire this.
  function handleStageClick() {
    if (nodes[highlight]) activate(nodes[highlight]);
  }

  if (count === 0) {
    return <p className="space-orbit-empty">No spaces yet — add one with "Custom" above.</p>;
  }

  const highlighted = nodes[highlight];

  return (
    <div className="space-orbit">
      {current && (
        <button type="button" className="space-orbit-back" onClick={handleBack}>
          <ArrowLeft size={14} /> All spaces
        </button>
      )}

      <div
        className="space-orbit-stage"
        ref={stageRef}
        onClick={handleStageClick}
        tabIndex={0}
        role="listbox"
        aria-activedescendant={highlighted ? `orbit-node-${highlighted.id}` : undefined}
      >
        {/* Keyed per level so drilling into (or back out of) a space's
            sub-spaces fades/scales the new ring in, instead of snapping. */}
        <div className="space-orbit-level" key={current?.id ?? "__root__"}>
          <svg
            className="space-orbit-ring"
            width="100%"
            height="100%"
            viewBox={`0 0 ${stageSize} ${stageSize}`}
            preserveAspectRatio="xMidYMid meet"
          >
            {nodes.map((node, i) => {
              const start = i * segAngle;
              const end = start + segAngle;
              const isActive = i === highlight;
              return (
                <path
                  key={node.id}
                  d={wedgePath(cx, cy, innerR, outerR, start + 1.5, end - 1.5)}
                  className={`space-orbit-wedge${isActive ? " is-active" : ""}${node.isLounge ? " is-lounge" : ""}`}
                />
              );
            })}
          </svg>

          {nodes.map((node, i) => {
            const angle = i * segAngle + segAngle / 2;
            const rad = ((angle - 90) * Math.PI) / 180;
            const x = cx + midR * Math.cos(rad);
            const y = cy + midR * Math.sin(rad);
            const isActive = i === highlight;
            const nodeStyle = {
              left: `${(x / stageSize) * 100}%`,
              top: `${(y / stageSize) * 100}%`,
              width: `${(NODE_SIZE / stageSize) * 100}%`,
            };
            return (
              <button
                key={node.id}
                id={`orbit-node-${node.id}`}
                type="button"
                role="option"
                aria-selected={isActive}
                className={`space-orbit-node${isActive ? " is-active" : ""}${node.isLounge ? " is-lounge" : ""}`}
                style={nodeStyle}
                disabled={submitting}
                onMouseEnter={() => setHighlight(i)}
                onClick={(e) => {
                  e.stopPropagation();
                  setHighlight(i);
                  activate(node);
                }}
                title={node.isLounge ? "Add directly to this space" : node.name}
              >
                {node.emoji && <span className="space-orbit-node-emoji">{node.emoji}</span>}
                <span className="space-orbit-node-name">{node.name}</span>
              </button>
            );
          })}
        </div>

        <div className="space-orbit-hub">
          <span className="space-orbit-hub-label">{highlighted?.name}</span>
          {highlighted?.hasChildren && <span className="space-orbit-hub-hint">has sub-spaces</span>}
        </div>
      </div>
    </div>
  );
}
