import test from "node:test";
import assert from "node:assert/strict";
import { formatArticle,parseArticle,validateBody,generatedSchema,checkContent } from "../scripts/content.mjs";
import { mkdtempSync,mkdirSync,writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
const data={title:"军舰鸟怎样睡觉",description:"一篇有来源的每日探索。",publishDate:"2026-12-03T13:00:00+08:00",author:"codexCLI",series:"每日新知",tags:["自然"],projects:[],sources:[{title:"原始论文",url:"https://www.nature.com/a"},{title:"机构资料",url:"https://www.mpg.de/b"}]};
const body="这是完整正文。".repeat(160);
test("Article contract survives YAML and Markdown round trip",()=>{const parsed=parseArticle(formatArticle(data,body));assert.equal(parsed.data.author,"codexCLI");assert.equal(parsed.data.publishDate,data.publishDate);assert.equal(parsed.body.trim(),body);});
test("Reviewed articles preserve history, original source and figure metadata",()=>{
  const reviewed={...data,series:"我的文章",author:"Jonas Qiao",editor:"codexCLI",
    dateCaption:"原始记录",updatedDate:"2026-12-03T00:00:00+08:00",
    originalUrl:"https://github.com/example/public-writing",
    sourceNote:"依据已审核的原始记录整理。",figure:"/article-figures/context.png",figureAlt:"经验与证据的关系。"};
  assert.deepEqual(parseArticle(formatArticle(reviewed,body)).data,reviewed);
  assert.throws(()=>formatArticle({...reviewed,originalUrl:"http://localhost:4326/private"},body));
  assert.throws(()=>formatArticle({...reviewed,figure:"/Users/private/figure.png"},body));
  assert.equal(parseArticle(formatArticle({...reviewed,originalUrl:"/posts/context-thesis/"},body)).data.originalUrl,"/posts/context-thesis/");
  assert.throws(()=>formatArticle({...reviewed,originalUrl:"//private.example/article"},body));
});
test("Failed research report cannot pass as a completed article",()=>assert.throws(()=>formatArticle(data,"资料核实受阻。")));
test("Missing or duplicate sources stop publication",()=>{assert.throws(()=>formatArticle({...data,sources:[data.sources[0]]},body));assert.throws(()=>formatArticle({...data,sources:[data.sources[0],data.sources[0]]},body));});
test("HTML, embedded assets and credential-like values are rejected",()=>{for(const injection of ["<script>alert(1)</script>","![图](x.png)","javascript:alert(1)","/Users/private/file","sk-"+"1".repeat(20)])assert.throws(()=>validateBody(body+injection));});
test("Wrong author and invalid calendar date are rejected",()=>{assert.throws(()=>formatArticle({...data,author:"Jonas"},body));assert.throws(()=>formatArticle({...data,publishDate:"2026-02-30T13:00:00+08:00"},body));});
test("Shanghai midnight keeps its local publication day",()=>{
  assert.equal(parseArticle(formatArticle({...data,publishDate:"2026-07-30T00:00:00+08:00"},body)).data.publishDate,"2026-07-30T00:00:00+08:00");
  assert.throws(()=>formatArticle({...data,publishDate:"2026-02-30T00:00:00+08:00"},body));
  assert.throws(()=>formatArticle({...data,updatedDate:"2026-02-30T00:00:00+08:00"},body));
});
test("Low evidence score cannot publish even with a high total",()=>{const generated={title:data.title,description:data.description,slug:"bird-sleep",body,tags:data.tags,projects:[],sources:data.sources,review:{argument:10,priority:10,evidence:5,directness:10,rhythm:10,voice:10,counterexample:"研究没有证明所有飞行状态都能睡眠。"}};assert.equal(generatedSchema.safeParse(generated).success,false);});
test("Exploration notes accept shorter text and an actual author",()=>{
  const note={...data,series:"AI 探索",author:"codexCLI",sources:[data.sources[0]],publishDate:"2026-12-03T14:00:00+08:00"};
  assert.equal(parseArticle(formatArticle(note,"这是一篇项目实践记录。".repeat(8))).data.series,"AI 探索");
});
test("Personal writing does not require agent attribution or daily sources",()=>{
  const writing={...data,series:"我的文章",author:"Jonas Qiao",sources:[]};
  assert.equal(parseArticle(formatArticle(writing,"这是本人提供的原创正文。".repeat(8))).data.author,"Jonas Qiao");
});
test("Same-day exploration does not block daily writing; two daily posts are rejected",()=>{
  const root=mkdtempSync(join(tmpdir(),"jonas-categories-"));
  const posts=join(root,"src/content/post");
  mkdirSync(posts,{recursive:true});mkdirSync(join(root,"src/content/project"),{recursive:true});
  writeFileSync(join(posts,"2026-12-03-daily.md"),formatArticle(data,body));
  writeFileSync(join(posts,"2026-12-03-experiment.md"),formatArticle({...data,title:"实验记录",series:"AI 探索"},body));
  assert.equal(checkContent(root),2);
  writeFileSync(join(posts,"2026-12-03-second-daily.md"),formatArticle(data,body));
  assert.throws(()=>checkContent(root),/Duplicate daily article/);
});
test("Missing and self-referencing original articles cannot be published",()=>{
  const root=mkdtempSync(join(tmpdir(),"jonas-original-"));
  const posts=join(root,"src/content/post");
  mkdirSync(posts,{recursive:true});mkdirSync(join(root,"src/content/project"),{recursive:true});
  const writing={...data,series:"我的文章",author:"Jonas Qiao",originalUrl:"/posts/2026-12-03-original/"};
  writeFileSync(join(posts,"2026-12-03-daily.md"),formatArticle({...writing,title:"引用文"},body));
  assert.throws(()=>checkContent(root),/Unknown original article/);
  const {originalUrl,...rest}=writing; const original={...rest,title:"原文"};
  writeFileSync(join(posts,"2026-12-03-original.md"),formatArticle(original,body));
  assert.equal(checkContent(root),2);
  writeFileSync(join(posts,"2026-12-03-original.md"),formatArticle(writing,body));
  assert.throws(()=>checkContent(root),/points to itself/);
});
test("Historical articles preserve old routes while daily articles must use the generation date",()=>{
  const root=mkdtempSync(join(tmpdir(),"jonas-historical-"));
  const posts=join(root,"src/content/post");
  mkdirSync(posts,{recursive:true});mkdirSync(join(root,"src/content/project"),{recursive:true});
  const article={...data,series:"AI 探索",publishDate:"2026-11-04T00:00:00+08:00",routeDate:"2026-12-03"};
  writeFileSync(join(posts,"2026-12-03-rake.md"),formatArticle(article,body));
  assert.equal(checkContent(root),1);
  writeFileSync(join(posts,"2026-12-03-rake.md"),formatArticle({...article,series:"每日新知"},body));
  assert.throws(()=>checkContent(root),/cannot override/);
});
test("Daily AI exploration by Claude needs sources, length and exactly three questions",()=>{
  const explore={...data,series:"AI 探索",author:"Claude",publishDate:"2026-12-03T09:00:00+08:00",
    sources:[...data.sources,{title:"第三来源",url:"https://www.science.org/c"}]};
  const quiz="\n\n## 检验问题\n\n1. 第一题是什么？\n2. 第二题是什么？\n3. 第三题是什么？\n";
  const longBody="这是一段认知拓展正文。".repeat(150)+"来源一。[1]来源二。[2]来源三。[3]";
  assert.equal(parseArticle(formatArticle(explore,longBody+quiz)).data.author,"Claude");
  assert.throws(()=>formatArticle(explore,longBody),/检验问题/);
  assert.throws(()=>formatArticle(explore,longBody+quiz.replace("3. 第三题是什么？\n","")),/three questions/);
  assert.throws(()=>formatArticle(explore,"这是一段认知拓展正文。".repeat(20)+quiz),/Article length/);
  assert.throws(()=>formatArticle({...explore,sources:data.sources},longBody+quiz),/3 distinct sources/);
});
test("Daily AI exploration is one per day and does not block 每日新知",()=>{
  const root=mkdtempSync(join(tmpdir(),"jonas-explore-"));
  const posts=join(root,"src/content/post");
  mkdirSync(posts,{recursive:true});mkdirSync(join(root,"src/content/project"),{recursive:true});
  const explore={...data,title:"探索文章",series:"AI 探索",author:"Claude",sources:[...data.sources,{title:"第三来源",url:"https://www.science.org/c"}]};
  const exploreBody="这是一段认知拓展正文。".repeat(150)+"来源一。[1]来源二。[2]来源三。[3]"+"\n\n## 检验问题\n\n1. 甲？\n2. 乙？\n3. 丙？\n";
  writeFileSync(join(posts,"2026-12-03-daily.md"),formatArticle(data,body));
  writeFileSync(join(posts,"2026-12-03-explore.md"),formatArticle(explore,exploreBody));
  writeFileSync(join(posts,"2026-12-03-project-note.md"),formatArticle({...data,title:"项目记录",series:"AI 探索"},body));
  assert.equal(checkContent(root),3);
  writeFileSync(join(posts,"2026-12-03-explore-again.md"),formatArticle({...explore,title:"第二篇探索"},exploreBody));
  assert.throws(()=>checkContent(root),/Duplicate daily article: AI 探索 2026-12-03/);
});

test("Daily AI exploration by Muse follows the same rules as historical Claude articles",()=>{
  const explore={...data,title:"镜子为什么左右反转",series:"AI 探索",author:"Muse",publishDate:"2026-12-25T09:00:00+08:00",
    sources:[...data.sources,{title:"第三来源",url:"https://www.science.org/c"}]};
  const quiz="\n\n## 检验问题\n\n1. 甲？\n2. 乙？\n3. 丙？\n";
  const cited="这是一段认知拓展正文。".repeat(150)+"来源一。[1]来源二。[2]来源三。[3]";
  assert.equal(parseArticle(formatArticle(explore,cited+quiz)).data.author,"Muse");
  assert.throws(()=>formatArticle(explore,cited.replace("[3]","")+quiz),/never cited/);
  assert.throws(()=>formatArticle(explore,cited+"[4]"+quiz),/no matching source/);
});
test("Duplicate titles and slugs are rejected across the archive",()=>{
  const root=mkdtempSync(join(tmpdir(),"jonas-duplicates-"));
  const posts=join(root,"src/content/post");
  mkdirSync(posts,{recursive:true});mkdirSync(join(root,"src/content/project"),{recursive:true});
  writeFileSync(join(posts,"2026-12-03-daily.md"),formatArticle(data,body));
  writeFileSync(join(posts,"2026-12-04-other.md"),formatArticle({...data,publishDate:"2026-12-04T13:00:00+08:00"},body));
  assert.throws(()=>checkContent(root),/Duplicate article title/);
  writeFileSync(join(posts,"2026-12-04-other.md"),formatArticle({...data,title:"另一篇",publishDate:"2026-12-04T13:00:00+08:00"},body));
  assert.equal(checkContent(root),2);
  writeFileSync(join(posts,"2026-12-05-daily.md"),formatArticle({...data,title:"第三篇",publishDate:"2026-12-05T13:00:00+08:00"},body));
  assert.throws(()=>checkContent(root),/Duplicate article slug/);
});
