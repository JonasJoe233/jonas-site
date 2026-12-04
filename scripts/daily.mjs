import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync, existsSync, appendFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { articleFiles, checkContent, parseArticle, generatedSchema, validateBody, formatArticle } from "./content.mjs";
import { normalizeGeneratedArticle } from "./generated-article.mjs";

const root=resolve(fileURLToPath(new URL("..",import.meta.url)));
const day=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Shanghai",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
const local=join(root,".local");mkdirSync(local,{recursive:true});
const statePath=join(local,`publication-${day}.json`);
const state=existsSync(statePath)?JSON.parse(readFileSync(statePath,"utf8")):{day};
const event=(status,extra={})=>{
 if(status!=="failed"){delete state.reason;delete state.failedStage;}
 Object.assign(state,{status,...extra,updatedAt:new Date().toISOString()});
 writeFileSync(statePath,JSON.stringify(state,null,2)+"\n");
 console.log(JSON.stringify({day,status,...extra}));
};
function run(command,args,{input,log,allowFailure=false,timeout=600000}={}) {
 const result=spawnSync(command,args,{cwd:root,input,encoding:"utf8",timeout,maxBuffer:16*1024*1024,env:process.env});
 if(log)appendFileSync(log,(result.stdout||"")+(result.stderr||""));
 if(result.error)throw result.error;
 if(result.status!==0&&!allowFailure){
  const detail=(result.stderr||result.stdout||"").trim().split("\n").slice(-5).join("\n")
   .replace(/https?:\/\/[^\s/@]+:[^\s/@]+@/g,"https://[redacted]@")
   .replace(/(?:gh[pousr]_[A-Za-z0-9_]+|sk-[A-Za-z0-9_-]{12,})/g,"[redacted]").slice(0,1000);
  throw new Error(`${command} ${args[0]||""} failed (${result.status})${detail?": "+detail:""}`);
 }
 return result;
}
function git(...args){return run("git",args,{log:join(local,`git-${day}.log`)}).stdout.trim();}
async function main(){
 checkContent(root);
 if(process.argv.includes("--check")){
  console.log("Content, schema and runner ready");return;
 }
 let name=articleFiles(root).find(file=>{const data=parseArticle(readFileSync(join(root,"src/content/post",file),"utf8")).data;return data.series==="每日新知"&&data.publishDate.startsWith(day);});
 if(!name){
  const prompt=readFileSync(join(root,"scripts/daily-prompt.txt"),"utf8");
  const history=articleFiles(root).map(file=>parseArticle(readFileSync(join(root,"src/content/post",file),"utf8")).data).filter(data=>data.series==="每日新知").slice(-30).map(data=>data.title);
  const output=join(local,`generated-${day}.json`),log=join(local,`generation-${day}.log`);
  event("generating");
  run(process.env.CODEX_BIN||"codex",["--search","-a","never","exec","-s","workspace-write","-c","sandbox_workspace_write.network_access=true","--skip-git-repo-check","-C",root,"--output-schema",join(root,"scripts/article.schema.json"),"-o",output,"-"],{input:prompt+`\n日期：${day}\n近 30 篇标题：\n`+history.join("\n"),log,timeout:1800000});
  const generated=generatedSchema.parse(normalizeGeneratedArticle(JSON.parse(readFileSync(output,"utf8"))));
  validateBody(generated.body,{minimum:1000,maximum:1600});
  name=`${day}-${generated.slug}.md`;
  const metadata={title:generated.title,description:generated.description,publishDate:`${day}T13:00:00+08:00`,author:"codexCLI",series:"每日新知",tags:generated.tags,projects:generated.projects,sources:generated.sources};
  const text=formatArticle(metadata,generated.body);
  // Never overwrite an existing article.
  writeFileSync(join(root,"src/content/post",name),text,{flag:"wx"});
  event("generated",{file:name});
 }
 checkContent(root);
 const relative=`src/content/post/${name}`;
 if(process.argv.includes("--generate-only")){event("generated",{file:name});return;}
 const expectedBranch=git("branch","--show-current");
 if(expectedBranch!=="main")throw new Error("Publish only from main");
 if(git("diff","--cached","--name-only"))throw new Error("Existing staged changes; cannot publish");
 const trackedDirty=git("diff","--name-only");
 if(trackedDirty)throw new Error("Tracked files have local changes; cannot publish");
 if(state.status==="published"&&state.head===git("rev-parse","HEAD")){
  console.log(JSON.stringify({day,status:"already-published",url:state.url}));return;
 }
 event("building",{file:name});
 run("npm",["run","build"],{log:join(local,`build-${day}.log`)});
 const pathStatus=git("status","--porcelain","--",relative);
 if(pathStatus){
  git("fetch","origin","main");
  if(git("rev-parse","origin/main")!==git("rev-parse","HEAD"))throw new Error("Remote main changed; stop for reconciliation");
  git("add","--",relative);
  git("commit","-m",`Add daily exploration for ${day}`,"--",relative);
 }
 const head=git("rev-parse","HEAD");
 event("pushing",{head,file:name});
 git("push","origin","main");
 if(git("ls-remote","origin","refs/heads/main").split(/\s/)[0]!==head)throw new Error("Remote revision verification failed");
 event("deploying",{head});
 run("npm",["run","deploy"],{log:join(local,`deploy-${day}.log`)});
 const config=readFileSync(join(root,"src/site.ts"),"utf8");
 const url=config.match(/url:\s*process\.env\.SITE_URL\s*\|\|\s*"([^"]+)"/)?.[1];
 if(!url||url.includes("example.com"))throw new Error("Production URL is not configured");
 const articleUrl=new URL(`/posts/${name.replace(/\.md$/,"")}/`,url).href;
 let verified=false;
 for(let attempt=0;attempt<4;attempt++){
  const response=await fetch(articleUrl,{cache:"no-store",signal:AbortSignal.timeout(30000)});
  if(response.ok){
   const page=await response.text();
   const title=parseArticle(readFileSync(join(root,relative),"utf8")).data.title;
   if(page.includes(title)&&page.includes("codexCLI")){verified=true;break;}
  }
  await new Promise(r=>setTimeout(r,2000));
 }
 if(!verified)throw new Error("Published article could not be verified");
 event("published",{head,url:articleUrl});
 if(process.platform==="darwin")run("open",[articleUrl],{allowFailure:true});
}
try{await main();}catch(error){event("failed",{failedStage:state.status,reason:error.message});process.exitCode=1;}
