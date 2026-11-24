// The rich editor can't round-trip every markdown file exactly (it re-pads tables,
// swaps list markers, escapes characters). So a save never writes the editor's
// output directly. Instead the user's edit — the difference between what the
// editor produced on load (`baseline`) and now (`current`) — is applied to the
// original text, and every line they didn't touch stays byte-for-byte as it was.

/** Same line, ignoring the formatting differences the editor introduces. */
export function canon(line: string): string {
  return line
    .replace(/\\/g, "")
    .replace(/^\s+/, "")
    .replace(/^[*+] /, "- ")
    .replace(/\s*\|\s*/g, "|")
    .replace(/-{2,}/g, "---")
    .trim();
}

/** Longest common subsequence as ascending [indexInA, indexInB] pairs. */
function lcsPairs(a: string[], b: string[], same: (x: string, y: string) => boolean): [number, number][] {
  const w = b.length + 1;
  const dp = new Uint32Array((a.length + 1) * w);
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      dp[i * w + j] = same(a[i], b[j]) ? dp[(i + 1) * w + j + 1] + 1 : Math.max(dp[(i + 1) * w + j], dp[i * w + j + 1]);
    }
  }
  const pairs: [number, number][] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (same(a[i], b[j])) pairs.push([i++, j++]);
    else if (dp[(i + 1) * w + j] >= dp[i * w + j + 1]) i++;
    else j++;
  }
  return pairs;
}

/**
 * Applies the edit baseline → current onto `original`. Returns null when it can't be
 * placed, so the caller can refuse to save instead of guessing.
 */
export function applyEdits(original: string, baseline: string, current: string): string | null {
  if (baseline === current) return original;
  const eol = original.includes("\r\n") ? "\r\n" : "\n";
  const O = original.split(/\r?\n/);
  const B = baseline.split(/\r?\n/);
  const C = current.split(/\r?\n/);

  // Where each baseline line lives in the original.
  const bToO = new Map<number, number>();
  for (const [o, b] of lcsPairs(O, B, (x, y) => canon(x) === canon(y))) bToO.set(b, o);

  // The user's edit as hunks: baseline[bi,bj) became current[ci,cj).
  const matched = lcsPairs(B, C, (x, y) => x === y);
  const hunks: { bi: number; bj: number; ci: number; cj: number }[] = [];
  let pb = 0;
  let pc = 0;
  for (const [b, c] of [...matched, [B.length, C.length] as [number, number]]) {
    if (b > pb || c > pc) hunks.push({ bi: pb, bj: b, ci: pc, cj: c });
    pb = b + 1;
    pc = c + 1;
  }

  for (const h of hunks.reverse()) {
    const mapped: number[] = [];
    for (let k = h.bi; k < h.bj; k++) {
      const o = bToO.get(k);
      if (o !== undefined) mapped.push(o);
    }
    let start: number;
    let end: number;
    if (mapped.length) {
      start = Math.min(...mapped);
      end = Math.max(...mapped) + 1;
    } else {
      // Pure insertion (or only editor-added lines): go right after the previous mapped line.
      let k = h.bi - 1;
      while (k >= 0 && !bToO.has(k)) k--;
      start = end = k >= 0 ? bToO.get(k)! + 1 : 0;
    }
    O.splice(start, end - start, ...C.slice(h.ci, h.cj));
  }
  return O.join(eol);
}
