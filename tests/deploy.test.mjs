import test from "node:test";
import assert from "node:assert/strict";
import { deploySite } from "../scripts/deploy.mjs";

test("A failed primary Pages upload is reported", () => {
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

test("Daily deployment updates heyjonas without publishing legacy content", () => {
  const calls = [];
  deploySite({
    root: "/test-project",
    run: (_command, args) => {
      calls.push(args);
      return { status: 0 };
    },
  });
  assert.deepEqual(calls, [
    ["pages", "deploy", "dist", "--project-name", "heyjonas", "--branch", "main"],
  ]);
});
