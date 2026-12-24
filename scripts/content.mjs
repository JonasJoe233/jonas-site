import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import matter from "gray-matter";
import { z } from "zod";

const safeUrl = z.url().refine(value => {
  if(!URL.canParse(value))return false;
  const url = new URL(value);
  return ["https:", "http:"].includes(url.protocol) && !url.username && !url.password &&
    !["localhost","127.0.0.1","0.0.0.0","::1","[::1]"].includes(url.hostname);
}, "Use a public HTTP(S) source");
const localArticleUrl = z.string().regex(/^\/posts\/[a-z0-9-]+\/$/);
export const metadataSchema = z.object({
  title:z.string().min(1).max(80),
  description:z.string().min(1).max(180),
  publishDate:z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+08:00$/),
  routeDate:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  author:z.string().min(1),
  editor:z.string().min(1).optional(),
  dateCaption:z.string().min(1).optional(),
  updatedDate:z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+08:00$/).optional(),
  originalUrl:z.union([safeUrl,localArticleUrl]).optional(),
  sourceNote:z.string().optional(),
  figure:z.string().regex(/^\/article-figures\/[a-z0-9-]+\.png$/).optional(),
  figureAlt:z.string().min(1).optional(),
  figures:z.array(z.object({src:z.string().regex(/^\/article-figures\/[a-z0-9-]+\.png$/),alt:z.string().min(1)})).optional(),
  series:z.enum(["我的文章","AI 探索","每日新知"]),
  tags:z.array(z.string().min(1).max(20)).min(1).max(6),
  projects:z.array(z.string().regex(/^[a-z0-9-]+$/)).default([]),
  sources:z.array(z.object({title:z.string().min(1),url:safeUrl})).max(8).default([]),
});
export const generatedSchema = metadataSchema.omit({publishDate:true,author:true,series:true}).extend({
  slug:z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(70),
  body:z.string(),
  review:z.object({
    argument:z.number().int().min(6).max(10),
    priority:z.number().int().min(6).max(10),
    evidence:z.number().int().min(6).max(10),
    directness:z.number().int().min(1).max(10),
    rhythm:z.number().int().min(1).max(10),
    voice:z.number().int().min(1).max(10),
    counterexample:z.string().min(10),
  }).refine(r=>["argument","priority","evidence","directness","rhythm","voice"].reduce((total,k)=>total+r[k],0)>=50,"Writing review below 50/60"),
});

export function validateBody(body, {minimum=800,maximum=1800}={}) {
  const count=(body.match(/[\u4e00-\u9fff]/g)||[]).length;
  if(count<minimum||count>maximum)throw new Error(`Article length ${count} is outside ${minimum}–${maximum}`);
  if(/<[A-Za-z/!][^>]*>|!\[|javascript:|data:|file:\/\/|\/Users\/|sk-[A-Za-z0-9_-]{12}/i.test(body))
    throw new Error("Article must contain text Markdown without HTML, embedded assets or secrets");
  if(/[\u{E200}\u{E201}\u{E202}]/u.test(body))throw new Error("Article contains internal tool citation markers");
  return count;
}
// Daily columns: 每日新知 is always daily; AI 探索 is daily only when written by a scheduled author.
// Historical articles keep their original byline; the allowlist keeps them under daily rules
// and makes same-day duplicate detection work across authors.
export const DAILY_EXPLORATION_AUTHORS=new Set(["Claude","Muse"]);
export function dailyKind(data) {
  if(data.series==="每日新知")return "每日新知";
  if(data.series==="AI 探索"&&DAILY_EXPLORATION_AUTHORS.has(data.author))return "AI 探索";
  return null;
}
export function validateCitations(body,sources) {
  const cited=new Set([...body.matchAll(/\[(\d+)\]/g)].map(match=>Number(match[1])));
  for(const index of cited)
    if(index<1||index>sources.length)throw new Error(`Citation [${index}] has no matching source`);
  for(let index=1;index<=sources.length;index++)
    if(!cited.has(index))throw new Error(`Source ${index} is never cited in the body`);
  return cited.size;
}
const DAILY_RULES={
  "每日新知":{minimum:800,maximum:1800,sources:2},
  "AI 探索":{minimum:1200,maximum:3000,sources:3},
};
export function validateQuiz(body) {
  const section=body.split(/^## 检验问题[ \t]*$/m);
  if(section.length!==2)throw new Error("Daily exploration needs one 「## 检验问题」 section");
  const questions=section[1].split(/^## /m)[0].match(/^\d+\.\s+\S.*$/gm)||[];
  if(questions.length!==3)throw new Error(`Daily exploration needs exactly three questions, found ${questions.length}`);
  return questions.length;
}
export function parseArticle(text) {
  const parsed=matter(text);
  // gray-matter parses plain YAML timestamps as Dates; the public contract is explicit offset strings.
  const data=metadataSchema.parse(parsed.data);
  const kind=dailyKind(data);
  const daily=!!kind;
  if(kind==="每日新知"&&data.author!=="codexCLI")throw new Error("Daily articles require the actual generation agent");
  const rules=DAILY_RULES[kind]||{minimum:40,maximum:50000,sources:0};
  const count=validateBody(parsed.content,rules);
  if(kind==="AI 探索")validateQuiz(parsed.content);
  for(const value of [data.publishDate,data.updatedDate].filter(Boolean)){
    const date=new Date(value);
    const localDate=Number.isFinite(date.valueOf())?new Date(date.valueOf()+8*60*60*1000).toISOString().slice(0,19):null;
    if(localDate!==value.slice(0,19))throw new Error("Invalid publication date");
  }
  const urls=new Set(data.sources.map(s=>s.url));
  if(daily&&urls.size<rules.sources)throw new Error(`At least ${rules.sources} distinct sources are required`);
  if(kind==="AI 探索")validateCitations(parsed.content,data.sources);
  return {data,body:parsed.content,count};
}
export function articleFiles(root) {
  return readdirSync(join(root,"src/content/post")).filter(name=>name.endsWith(".md")).sort();
}
export function checkContent(root) {
  const dates=new Set();
  const titles=new Set();
  const slugs=new Set();
  let count=0;
  const projects=new Set(readdirSync(join(root,"src/content/project")).map(name=>name.replace(/\.md$/,"")));
  const posts=new Set(articleFiles(root).map(name=>name.replace(/\.md$/,"")));
  for(const name of articleFiles(root)) {
    const parsed=parseArticle(readFileSync(join(root,"src/content/post",name),"utf8"));
    const day=parsed.data.publishDate.slice(0,10);
    const kind=dailyKind(parsed.data);
    const daily=!!kind;
    if(daily&&dates.has(kind+day))throw new Error(`Duplicate daily article: ${kind} ${day}`);
    if(daily&&parsed.data.routeDate)throw new Error("Daily articles cannot override their route date");
    if(!name.startsWith((parsed.data.routeDate||day)+"-"))throw new Error(`Filename date mismatch: ${name}`);
    if(daily)dates.add(kind+day);
    if(titles.has(parsed.data.title))throw new Error(`Duplicate article title: ${parsed.data.title}`);
    titles.add(parsed.data.title);
    const slug=name.replace(/^\d{4}-\d{2}-\d{2}-/,"").replace(/\.md$/,"");
    if(slugs.has(slug))throw new Error(`Duplicate article slug: ${slug}`);
    slugs.add(slug);
    count++;
    for(const project of parsed.data.projects)if(!projects.has(project))throw new Error(`Unknown project: ${project}`);
    if(parsed.data.originalUrl?.startsWith("/")){
      const original=parsed.data.originalUrl.split("/")[2];
      if(!posts.has(original))throw new Error(`Unknown original article: ${original}`);
      if(name===original+".md")throw new Error(`Original article points to itself: ${original}`);
    }
  }
  return count;
}
export function formatArticle(data,body) {
  const safe=metadataSchema.parse(data);
  const text=matter.stringify(body.trim()+"\n",safe);
  parseArticle(text);
  return text;
}
