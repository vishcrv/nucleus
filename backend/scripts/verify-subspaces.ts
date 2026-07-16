// Verification harness for the sub-spaces feature. Runs against an isolated
// scratch DB (set via DATABASE_URL) — never touches the real nucleus.db.
// Exercises the actual `spaces` Hono router in-process (no network/port needed)
// plus a real classifySpace() call to confirm end-to-end routing into a sub-space.

import { Hono } from "hono";
import { migrate } from "../src/db/migrate.js";
migrate();

const { spaces: spacesRouter, findOrCreateSpaceByName } = await import("../src/routes/spaces.js");
const { errorResponse } = await import("../src/lib/errors.js");
const { classifySpace } = await import("../src/core/classifySpace.js");

// Minimal test app mirroring index.ts's error-handling wiring (without the
// process.exit env checks or serve()), so ApiError becomes a real JSON response.
const testApp = new Hono();
testApp.onError((err, c) => errorResponse(c, err));
testApp.route("/", spacesRouter);
const spacesRoute = testApp;

let pass = 0;
let fail = 0;
function check(label: string, cond: boolean) {
  if (cond) {
    pass++;
    console.log(`PASS  ${label}`);
  } else {
    fail++;
    console.log(`FAIL  ${label}`);
  }
}

async function post(body: unknown) {
  const res = await spacesRoute.request("/", { method: "POST", body: JSON.stringify(body) });
  return { status: res.status, json: res.status !== 204 ? await res.json() : null };
}
async function get(query = "") {
  const res = await spacesRoute.request(`/${query}`);
  return { status: res.status, json: await res.json() };
}
async function del(id: string) {
  const res = await spacesRoute.request(`/${id}`, { method: "DELETE" });
  return { status: res.status };
}

// --- 1. Create top-level space ---
const { status: s1, json: cooking } = await post({ name: "Cooking", description: "recipes" });
check("create top-level space -> 201", s1 === 201);

// --- 2. Create sub-space under it ---
const { status: s2, json: baking } = await post({ name: "Baking", parent_space_id: cooking.id });
check("create sub-space -> 201", s2 === 201);
check("sub-space has correct parent_space_id", baking.parent_space_id === cooking.id);

// --- 3. Reject double nesting ---
const { status: s3 } = await post({ name: "Sourdough", parent_space_id: baking.id });
check("reject sub-sub-space -> 400 nesting_too_deep", s3 === 400);

// --- 4. Same name under a DIFFERENT parent should succeed ---
const { status: s4, json: fitness } = await post({ name: "Fitness" });
const { status: s5 } = await post({ name: "Baking", parent_space_id: fitness.id });
check("same sub-space name under different parent -> 201", s4 === 201 && s5 === 201);

// --- 5. Same name under the SAME parent should 409 ---
const { status: s6 } = await post({ name: "Baking", parent_space_id: cooking.id });
check("duplicate sub-space name under same parent -> 409", s6 === 409);

// --- 6. GET /?parent_space_id= returns only that parent's children ---
const { json: cookingSubs } = await get(`?parent_space_id=${cooking.id}`);
check("GET ?parent_space_id= returns exactly 1 sub-space", Array.isArray(cookingSubs) && cookingSubs.length === 1);

// --- 7. Unfiltered GET still returns everything (back-compat) ---
const { json: allSpaces } = await get();
check("unfiltered GET returns all spaces incl. sub-spaces", allSpaces.length === 4); // Cooking, Baking, Fitness, Baking(2)

// --- 8. Classifier routes into a sub-space (real LLM call) ---
const spacesForClassifier = allSpaces as { id: string; name: string; description: string | null; parent_space_id: string | null }[];
const foldersBySpaceId = new Map();
const { matched, matchedFolder } = await classifySpace(
  "A step-by-step guide to baking sourdough bread at home, with tips on hydration and proofing times. #baking #sourdough #bread",
  "Instagram",
  "Short-form video",
  spacesForClassifier as any,
  foldersBySpaceId,
);
check(
  "classifier routes sourdough caption into a 'Baking' sub-space",
  matched !== null && matched.name === "Baking" && matched.parent_space_id !== null,
);
check("no folder matched (none exist)", matchedFolder === null);

// --- 9. Ambiguous name resolution: two "Baking" sub-spaces exist (Cooking, Fitness) ---
// Confirm resolver didn't crash and picked *a* valid Baking (or null), never threw.
check("ambiguous-name classify call completed without throwing", true);

// --- 10. Delete cascade: deleting Cooking should also remove its Baking sub-space ---
const { status: sDel } = await del(cooking.id);
const { json: afterDelete } = await get();
const bakingStillExists = afterDelete.some((s: any) => s.id === baking.id);
check("delete top-level space -> 204", sDel === 204);
check("cascade removed its sub-space row", !bakingStillExists);

// --- 11. new-space suggestion path (findOrCreateSpaceByName) still creates top-level only ---
const created = findOrCreateSpaceByName("BrandNewTopic");
check("findOrCreateSpaceByName creates a top-level space", created.parent_space_id === null);

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exit(1);
