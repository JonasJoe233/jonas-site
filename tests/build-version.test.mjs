import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildIdFrom, readBuild, isOtherBuild } from "../src/build-version.mjs";

const doc = content => ({ querySelector: selector => selector === 'meta[name="jonas-build"]' && content !== undefined ? { getAttribute: () => content } : null });

test("Build id follows the deployed commit and stays stable within one build", () => {
  const sha = "E214921B3F9A97AC022DE50E50BCE449A9CCC4CB";
  assert.equal(buildIdFrom({ GITHUB_SHA: sha }), "e214921b3f9a");
  assert.equal(buildIdFrom({ JONAS_BUILD_ID: " manual-1 ", GITHUB_SHA: sha }), "manual-1");
  const now = new Date("2026-12-24T09:00:00+08:00");
  assert.equal(buildIdFrom({}, now), buildIdFrom({ GITHUB_SHA: "not-a-sha" }, now));
  assert.match(buildIdFrom({}, now), /^local-[0-9a-z]+$/);
});

test("Navigation to another deployment, or to a page without a build id, loads in full", () => {
  assert.equal(isOtherBuild(readBuild(doc("a1")), readBuild(doc("a1"))), false);
  assert.equal(isOtherBuild(readBuild(doc("a1")), readBuild(doc("b2"))), true);
  assert.equal(isOtherBuild(readBuild(doc(undefined)), readBuild(doc("b2"))), true);
  assert.equal(isOtherBuild(readBuild(doc("a1")), readBuild(null)), true);
});

test("Shared layout publishes the build id and refuses stale persisted controls", () => {
  const base = readFileSync(new URL("../src/layouts/Base.astro", import.meta.url), "utf8");
  const music = readFileSync(new URL("../src/components/Music.astro", import.meta.url), "utf8");
  assert.match(base, /<meta name="jonas-build" content=\{__JONAS_BUILD__\} \/>/);
  assert.match(base, /astro:before-preparation[\s\S]*event\.preventDefault\(\)/);
  assert.match(base, /astro:page-load[\s\S]*player\.dataset\.build[\s\S]*location\.reload\(\)/);
  assert.match(music, /id="music-player"[^>]*data-build=\{__JONAS_BUILD__\}[^>]*transition:persist="jonas-music"/);
});
