import { Hono } from "hono";
import { migrate } from "../src/db/migrate.js";
migrate();

const { spaces: spacesRouter } = await import("../src/routes/spaces.js");
const { errorResponse } = await import("../src/lib/errors.js");

const app = new Hono();
app.onError((err, c) => errorResponse(c, err));
app.route("/", spacesRouter);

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
  const res = await app.request("/", { method: "POST", body: JSON.stringify(body) });
  return { status: res.status, json: res.status !== 204 ? await res.json() : null };
}

const { status: s1, json: top } = await post({ name: "ColorTest" });
check("create top-level space -> 201", s1 === 201);

const { status: s2, json: sub } = await post({ name: "Sub", parent_space_id: top.id, color: "210" });
check("create sub-space with valid color 210 -> 201", s2 === 201);
check("color stored as string '210'", sub.color === "210");

const { status: s3 } = await post({ name: "Sub2", parent_space_id: top.id, color: "360" });
check("color 360 (out of range) -> 400", s3 === 400);

const { status: s4 } = await post({ name: "Sub3", parent_space_id: top.id, color: "-1" });
check("color -1 (out of range) -> 400", s4 === 400);

const { status: s5 } = await post({ name: "Sub4", parent_space_id: top.id, color: "abc" });
check("color 'abc' (non-numeric) -> 400", s5 === 400);

const { status: s6, json: sub6 } = await post({ name: "Sub5", parent_space_id: top.id, color: "0" });
check("color 0 (boundary) -> 201", s6 === 201);
check("color 0 stored correctly", sub6.color === "0");

const { status: s7, json: sub7 } = await post({ name: "Sub6", parent_space_id: top.id, color: "359" });
check("color 359 (boundary) -> 201", s7 === 201);
check("color 359 stored correctly", sub7.color === "359");

const { status: s8, json: sub8 } = await post({ name: "Sub7", parent_space_id: top.id });
check("no color provided -> 201 with null", s8 === 201 && sub8.color === null);

const { status: s9, json: sub9 } = await post({ name: "Sub8", parent_space_id: top.id, color: null });
check("explicit null color -> 201 with null", s9 === 201 && sub9.color === null);

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exit(1);
