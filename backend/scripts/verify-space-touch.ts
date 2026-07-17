import { Hono } from "hono";
import { migrate } from "../src/db/migrate.js";
migrate();

const { spaces: spacesRouter } = await import("../src/routes/spaces.js");
const { save: saveRouter } = await import("../src/routes/save.js");
const { errorResponse } = await import("../src/lib/errors.js");

const app = new Hono();
app.onError((err, c) => errorResponse(c, err));
app.route("/spaces", spacesRouter);
app.route("/save", saveRouter);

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

const { json: space } = await (
  await app.request("/spaces", { method: "POST", body: JSON.stringify({ name: "TouchTest" }) })
).json()
  .then((json) => ({ json }));

const before = space.updated_at;

// Direct-save path (space_id given) bypasses classification/fetchCaption's
// network dependency entirely for the space_id branch — a fast, deterministic check.
await new Promise((r) => setTimeout(r, 20)); // ensure a distinguishable timestamp tick

const saveRes = await app.request("/save", {
  method: "POST",
  body: JSON.stringify({ url: "http://localhost:1/unreachable-test-url", space_id: space.id }),
});
check("save request -> 201", saveRes.status === 201);

const afterRes = await app.request(`/spaces?parent_space_id=`, { method: "GET" });
const allSpaces = (await (await app.request("/spaces")).json()) as { id: string; updated_at: string }[];
const updatedSpace = allSpaces.find((s) => s.id === space.id)!;

check("space.updated_at changed after save", updatedSpace.updated_at !== before);
check("space.updated_at is newer than before", new Date(updatedSpace.updated_at) > new Date(before));

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exit(1);
