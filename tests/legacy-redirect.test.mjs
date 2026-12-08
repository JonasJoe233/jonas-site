import test from "node:test";
import assert from "node:assert/strict";
import worker from "../scripts/legacy-redirect.mjs";

test("Legacy home and article URLs redirect permanently with their query", () => {
  for (const method of ["GET", "HEAD"]) {
    for (const path of ["/", "/posts/2026-12-07-test/?utm_source=old&tag=%E4%B8%AD%E6%96%87"]) {
      const response = worker.fetch(new Request(`https://jonas.openfield.workers.dev${path}`, { method }));
      assert.equal(response.status, 301);
      assert.equal(response.headers.get("location"), `https://heyjonas.pages.dev${path}`);
    }
  }
});

test("A path beginning with two slashes cannot change the redirect hostname", () => {
  const response = worker.fetch(new Request("https://jonas.openfield.workers.dev//example.com/path?q=1"));
  assert.equal(response.headers.get("location"), "https://heyjonas.pages.dev//example.com/path?q=1");
});
