import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,mkdirSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {linksInHtml,internalLinkIssue} from "../scripts/audit-links.mjs";

test("Rendered links retain fragments and decode query parameters",()=>{
  assert.deepEqual(linksInHtml('<a href="/posts/original/#argument">Read</a><a href="https://example.org/?a=1&amp;b=2">Source</a>'),
    ["/posts/original/#argument","https://example.org/?a=1&b=2"]);
});
test("Missing article routes and anchors fail the rendered link audit",()=>{
  const dist=mkdtempSync(join(tmpdir(),"jonas-links-"));
  const source=join(dist,"index.html");writeFileSync(source,"");
  mkdirSync(join(dist,"posts/original"),{recursive:true});
  writeFileSync(join(dist,"posts/original/index.html"),'<h2 id="argument">Argument</h2>');
  const origin="https://example.org";
  assert.equal(internalLinkIssue(dist,source,"/posts/original/#argument",origin),null);
  assert.match(internalLinkIssue(dist,source,"/posts/missing/",origin),/Missing internal destination/);
  assert.match(internalLinkIssue(dist,source,"/posts/original/#missing",origin),/Missing internal anchor/);
  assert.equal(internalLinkIssue(dist,source,"https://other.example/elsewhere",origin),null);
});
