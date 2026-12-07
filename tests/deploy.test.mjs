import test from "node:test";
import assert from "node:assert/strict";
import { deploySite } from "../scripts/deploy.mjs";

test("A failed Pages upload stops before updating the secondary Worker", () => {
  const calls = [];
  assert.throws(() => deploySite({
    root: "/test-project",
    run: (_command, args) => {
      calls.push(args);
      return { status: 1 };
    },
  }), /pages deployment failed/);
  assert.equal(calls.length, 1);
});

test("A failed secondary deployment remains a failure after Pages succeeds", () => {
  let calls = 0;
  assert.throws(() => deploySite({
    root: "/test-project",
    run: () => ({ status: ++calls === 1 ? 0 : 1 }),
  }), /deploy deployment failed/);
  assert.equal(calls, 2);
});
