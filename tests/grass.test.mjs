import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mountGrass } from "../src/components/grass.js";
import { site } from "../src/site.ts";

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("Both homepage credits name Leaf Shadow and link to the original study", () => {
  assert.equal(site.leafShadow, "https://koshish.dev/ranch/leaf-shadow");
  for (const source of ["src/pages/index.astro", "src/components/HomeAtmosphere.astro"]) {
    const link = read(source).match(/<a [^>]*href=\{site\.leafShadow\}[^>]*>[\s\S]*?<\/a>/)?.[0];
    assert.ok(link, source);
    assert.match(link, /Koshish Shrestha/);
    assert.match(link, /Leaf Shadow/);
  }
  assert.ok(read("README.md").includes(site.leafShadow));
  assert.match(read("public/lucide-license.txt"), /Lucide Icons and Contributors[\s\S]*Cole Bemis/);
});

test("Without WebGL the cover, reading area and replay stay usable across navigation", context => {
  const elements = new Map();
  function element(selector) {
    if (!elements.has(selector)) {
      elements.set(selector, Object.assign(new EventTarget(), {
        dataset: {}, hidden: false, querySelector: element, getContext: () => null,
        setAttribute(name, value) { this[name] = value; },
        append(child) { child.parentNode = this; },
        prepend(child) { child.parentNode = this; },
      }));
    }
    return elements.get(selector);
  }
  let sync;
  const media = new EventTarget();
  const mocks = {
    document: { querySelector: element },
    matchMedia: () => media,
    MutationObserver: class {
      constructor(callback) { sync = callback; }
      observe() {}
      disconnect() { sync = undefined; }
    },
  };
  for (const [key, value] of Object.entries(mocks)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    context.after(() => original ? Object.defineProperty(globalThis, key, original) : delete globalThis[key]);
    globalThis[key] = value;
  }
  const entrance = element("#site-entrance");
  const cleanup = mountGrass(entrance);
  const tools = element(".field-tools");
  const replay = element("#replay-entrance");
  assert.equal(element("#grass-canvas").hidden, true);
  assert.equal(element("#wind-toggle").hidden, true);
  assert.equal(element("#grass-toggle").hidden, true);
  assert.equal(entrance.hidden, false);
  assert.equal(replay.hidden, true);
  entrance.hidden = true;
  sync();
  assert.equal(element(".meadow").hidden, true);
  assert.equal(tools.parentNode, element(".intro-links"));
  assert.equal(replay.hidden, false);
  entrance.hidden = false;
  sync();
  assert.equal(tools.parentNode, element(".cover-foot"));
  assert.equal(replay.hidden, true);
  cleanup();
  assert.equal(sync, undefined);
  tools.parentNode = null;
  media.dispatchEvent(new Event("change"));
  assert.equal(tools.parentNode, null);
});
