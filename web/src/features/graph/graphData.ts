import { parseSubSpaceColor, subSpaceHslToCss } from "../../lib/subSpaceColor";
import type { Folder, Item, Space } from "../../types";

export type GraphNodeKind = "space" | "subspace" | "folder";

export interface GraphNode {
  id: string;
  name: string;
  kind: GraphNodeKind;
  itemCount: number;
  color: string;
  parentId?: string;
  // Seed position from a prior visit (see graphViewStore) so the simulation
  // resumes near where the user left it instead of re-laying out from scratch.
  x?: number;
  y?: number;
}

export interface GraphLink {
  source: string;
  target: string;
}

export interface GraphData {
  nodes: GraphNode[];
  links: GraphLink[];
}

/**
 * Turns spaces + (optional) folders + items into a node/link graph.
 * - One node per space (top-level or sub-space) and, when `showFolders`,
 *   one node per folder.
 * - One link per parent_space_id relationship, and one per space -> folder.
 * - Item counts are per-node: an item with a folder_id counts toward that
 *   folder only, otherwise toward its space.
 */
export function buildGraphData(
  spaces: Space[],
  foldersBySpace: Map<string, Folder[]>,
  items: Item[],
  showFolders: boolean,
  accentColor: string,
  neutralColor: string,
  folderColor: string,
): GraphData {
  const itemCountBySpace = new Map<string, number>();
  const itemCountByFolder = new Map<string, number>();
  for (const item of items) {
    // Archived items are hidden by default in the space/folder views — counting
    // them here would make the graph's bubble sizes disagree with what you
    // actually see when you open the space.
    if (item.status === "archived") continue;
    // An item inside a folder always carries both ids (the backend enforces
    // folder.space_id === item.space_id) — count it toward both, so a
    // space's node size matches the total item count shown everywhere else
    // in the app, not just the items that aren't organized into a folder.
    if (item.folder_id) {
      itemCountByFolder.set(item.folder_id, (itemCountByFolder.get(item.folder_id) ?? 0) + 1);
    }
    if (item.space_id) {
      itemCountBySpace.set(item.space_id, (itemCountBySpace.get(item.space_id) ?? 0) + 1);
    }
  }

  const nodes: GraphNode[] = [];
  const links: GraphLink[] = [];

  for (const space of spaces) {
    const isSub = !!space.parent_space_id;
    const parsed = parseSubSpaceColor(space.color);
    nodes.push({
      id: space.id,
      name: space.name,
      kind: isSub ? "subspace" : "space",
      itemCount: itemCountBySpace.get(space.id) ?? 0,
      color: parsed ? subSpaceHslToCss(parsed) : isSub ? neutralColor : accentColor,
      parentId: space.parent_space_id ?? undefined,
    });
    if (space.parent_space_id) {
      links.push({ source: space.parent_space_id, target: space.id });
    }
  }

  if (showFolders) {
    for (const [spaceId, folders] of foldersBySpace) {
      for (const folder of folders) {
        nodes.push({
          id: folder.id,
          name: folder.name,
          kind: "folder",
          itemCount: itemCountByFolder.get(folder.id) ?? 0,
          color: folderColor,
          parentId: spaceId,
        });
        links.push({ source: spaceId, target: folder.id });
      }
    }
  }

  return { nodes, links };
}

// ponytail: no test framework in this repo — smallest self-check that fails
// loudly in dev if the counting/linking logic regresses.
if (import.meta.env.DEV) {
  const spaces: Space[] = [
    { id: "a", name: "A", emoji: null, created_at: "", parent_space_id: null },
    { id: "b", name: "B", emoji: null, created_at: "", parent_space_id: "a", color: "200,50,40" },
  ];
  const folders = new Map([["a", [{ id: "f1", space_id: "a", name: "F1", description: null, created_at: "", updated_at: "" }]]]);
  const items: Item[] = [
    { id: "i1", url: null, type: "note", platform: "", media_type: "", caption: null, author: null, description: null, notes: null, space_id: "a", folder_id: null, thumbnail: null, suggested_space: null, status: "saved", sort_order: null, saved_at: "", updated_at: null },
    // A folder item always carries its parent space's id too (enforced by
    // the backend) — this fixture mirrors that real invariant.
    { id: "i2", url: null, type: "note", platform: "", media_type: "", caption: null, author: null, description: null, notes: null, space_id: "a", folder_id: "f1", thumbnail: null, suggested_space: null, status: "saved", sort_order: null, saved_at: "", updated_at: null },
    // Archived items are hidden by default in the space view — must not
    // inflate the bubble size shown here.
    { id: "i3", url: null, type: "note", platform: "", media_type: "", caption: null, author: null, description: null, notes: null, space_id: "a", folder_id: null, thumbnail: null, suggested_space: null, status: "archived", sort_order: null, saved_at: "", updated_at: null },
  ];
  const result = buildGraphData(spaces, folders, items, true, "#fff", "#888", "#666");
  console.assert(result.nodes.length === 3, "buildGraphData: expected 3 nodes (2 spaces + 1 folder)");
  console.assert(result.links.length === 2, "buildGraphData: expected 2 links (a->b, a->f1)");
  const nodeA = result.nodes.find((n) => n.id === "a");
  console.assert(nodeA?.itemCount === 2, "buildGraphData: space 'a' should count its own item plus its folder's item, excluding archived");
  const nodeF1 = result.nodes.find((n) => n.id === "f1");
  console.assert(nodeF1?.itemCount === 1, "buildGraphData: folder 'f1' should count its item");
  const nodeB = result.nodes.find((n) => n.id === "b");
  console.assert(nodeB?.color === subSpaceHslToCss({ h: 200, s: 50, l: 40 }), "buildGraphData: custom sub-space color should win over neutral default");
}
