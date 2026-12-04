import test from "node:test";
import assert from "node:assert/strict";
import {normalizeGeneratedArticle} from "../scripts/generated-article.mjs";
import {validateBody} from "../scripts/content.mjs";

test("Generated content strips tool citations but preserves numbered source references",()=>{
  const draft={slug:"2026-12-04-ice-core",body:"冰的年龄不同。[1] citeturn123view0"};
  assert.deepEqual(normalizeGeneratedArticle(draft),{slug:"ice-core",body:"冰的年龄不同。[1]"});
  assert.throws(()=>validateBody(draft.body,{minimum:1}),/internal tool citation/);
  assert.equal(normalizeGeneratedArticle({slug:"ice-core",body:"正文。[2]"}).slug,"ice-core");
});
