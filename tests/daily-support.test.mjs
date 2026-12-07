import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { formatArticle } from "../scripts/content.mjs";
import { recoverGeneratedArticle, pendingDailyArticles, requireRemoteAncestor, requirePublicationListing, readPublicHtml, githubGitOptions } from "../scripts/daily-support.mjs";

const validDraft = {
  title:"测试文章", description:"测试说明", slug:"test-article",
  body:"文".repeat(1100), tags:["自然"], projects:[],
  sources:[{title:"来源一",url:"https://example.org/a"},{title:"来源二",url:"https://example.com/b"}],
  review:{argument:9,priority:9,evidence:9,directness:9,rhythm:9,voice:9,counterexample:"已经补充可以检验结论的边界条件。"},
};

test("Reuse a valid saved draft without another model call", () => {
  const draft=recoverGeneratedArticle({readDraft:()=>validDraft,generateDraft:()=>assert.fail("Must reuse the saved draft")});
  assert.equal(draft.body.length,1100);
});

test("A 972-character draft is repaired once with its actual validation error", () => {
  const short={...validDraft,body:"文".repeat(972)};
  const retries=[];
  const draft=recoverGeneratedArticle({
    readDraft:()=>short,
    onRetry:reason=>retries.push(reason),
    generateDraft:feedback=>{
      assert.match(feedback.reason,/972.*1000/);
      assert.equal(feedback.draft,short);
      return validDraft;
    },
  });
  assert.equal(draft.body.length,1100);
  assert.equal(retries.length,1);
  assert.throws(()=>recoverGeneratedArticle({readDraft:()=>short,generateDraft:()=>short}),/972.*1000/);
});

test("A truncated saved JSON output can recover instead of blocking all reruns", () => {
  const article=recoverGeneratedArticle({
    readDraft:()=>JSON.parse(""),
    generateDraft:feedback=>{
      assert.match(feedback.reason,/JSON/);
      return validDraft;
    },
  });
  assert.equal(article.title,validDraft.title);
});

test("Recover all pending past articles without selecting published or future articles", () => {
  const root=mkdtempSync(join(tmpdir(),"jonas-pending-"));
  mkdirSync(join(root,"src/content/post"),{recursive:true});
  mkdirSync(join(root,".local"));
  for(const [day,status] of [["2026-12-04","published"],["2026-12-05","failed"],["2026-12-06","failed"],["2026-12-07","failed"],["2026-12-08","generated"]]){
    writeFileSync(join(root,"src/content/post",`${day}-test.md`),formatArticle({
      title:validDraft.title,description:validDraft.description,publishDate:`${day}T13:00:00+08:00`,
      author:"codexCLI",series:"每日新知",tags:validDraft.tags,projects:[],sources:validDraft.sources,
    },validDraft.body));
    writeFileSync(join(root,".local",`publication-${day}.json`),JSON.stringify({status}));
  }
  assert.deepEqual(pendingDailyArticles(root,"2026-12-07-test.md","2026-12-07"),
    ["2026-12-05-test.md","2026-12-06-test.md","2026-12-07-test.md"]);
});

test("An unpublished local commit is accepted; a genuinely diverged remote is rejected", () => {
  const root=mkdtempSync(join(tmpdir(),"jonas-ancestry-"));
  const git=(...args)=>execFileSync("git",args,{cwd:root,encoding:"utf8",stdio:["ignore","pipe","pipe"]}).trim();
  git("init","-b","main");
  git("config","user.name","Test");
  git("config","user.email","test@example.org");
  git("commit","--allow-empty","-m","Base");
  git("update-ref","refs/remotes/origin/main","HEAD");
  git("commit","--allow-empty","-m","Pending daily article");
  const check=(...args)=>spawnSync("git",args,{cwd:root});
  assert.doesNotThrow(()=>requireRemoteAncestor(check));
  git("checkout","-b","remote-side","origin/main");
  git("commit","--allow-empty","-m","Independent remote update");
  git("update-ref","refs/remotes/origin/main","HEAD");
  git("checkout","main");
  assert.throws(()=>requireRemoteAncestor(check),/ahead or diverged/);
});

test("GitHub requests use the helper even when the inherited credential helper fails", () => {
  const root=mkdtempSync(join(tmpdir(),"jonas-credential-"));
  writeFileSync(join(root,"gh"),'#!/bin/sh\nprintf "username=fixture\\npassword=fixture\\n"\n',{mode:0o700});
  const result=spawnSync("git",[
    "-c","credential.helper=!exit 1",...githubGitOptions,"credential","fill",
  ],{
    cwd:root,input:"protocol=https\nhost=github.com\n\n",encoding:"utf8",
    env:{...process.env,PATH:`${root}:${process.env.PATH}`,GIT_TERMINAL_PROMPT:"0"},
  });
  assert.equal(result.status,0);
  assert.match(result.stdout,/password=fixture/);
});

test("A backlog can publish even when the homepage displays only the two newest articles", () => {
  const files=["2026-12-05-a.md","2026-12-06-b.md","2026-12-07-c.md"];
  const links=files.map(file=>`<a href="/posts/${file.replace(/\.md$/,"")}/">Article</a>`);
  const listing={homepage:links.slice(1).join(""),archive:links.join(""),files,latest:files[2]};
  assert.doesNotThrow(()=>requirePublicationListing(listing));
  assert.throws(()=>requirePublicationListing({...listing,archive:links.slice(1).join("")}),/daily archive/);
  assert.throws(()=>requirePublicationListing({...listing,homepage:links[0]}),/homepage/);
});

test("A connection reset is retried and the configured proxy can verify the page", async () => {
  let calls=0;
  const html=await readPublicHtml("https://example.org/article",{
    request:async()=>{calls++;throw new Error("ECONNRESET");},
    proxyRequest:()=>"<h1>Verified article</h1>",retryDelay:0,
  });
  assert.equal(calls,3);
  assert.equal(html,"<h1>Verified article</h1>");
  await assert.rejects(()=>readPublicHtml("https://example.org/missing",{
    request:async()=>({ok:false,status:404}),
    proxyRequest:()=>{throw new Error("Proxy page returned HTTP 404");},retryDelay:0,
  }),/HTTP 404/);
});
