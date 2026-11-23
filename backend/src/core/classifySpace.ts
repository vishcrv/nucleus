import type { Folder, Space } from "../types.js";

export interface ClassifyResult {
  matched: Space | null;
  matchedFolder: Folder | null;
  suggested: string | null;
}

// The backend no longer calls an LLM inline — the Azure OpenAI endpoint this
// used to hit is gone. Classification now happens externally: a Haiku
// subagent (run from Claude Code) reads pending items via the API and
// resolves them through POST /api/items/:id/resolve. This stays a no-op
// so every existing call site (save.ts, items.ts resolve/retry) keeps
// working unchanged — items just land as pending_space for the subagent
// to sort instead of being classified inline.
export async function classifySpace(
  _caption: string,
  _platform: string,
  _mediaType: string,
  _spaces: Space[],
  _foldersBySpaceId: Map<string, Folder[]>,
): Promise<ClassifyResult> {
  return { matched: null, matchedFolder: null, suggested: null };
}
