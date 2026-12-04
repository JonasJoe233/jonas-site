import { readFileSync, readdirSync, existsSync } from "node:fs";
import { resolve, relative, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const decode = value => value.replace(/&amp;/g,"&").replace(/&quot;/g,'"').replace(/&#39;/g,"'");
export function linksInHtml(html) {
  return [...html.matchAll(/<(?:a|link)\b[^>]*?\bhref=(?:"([^"]*)"|'([^']*)')/gi)]
    .map(match=>decode(match[1]??match[2]));
}
function htmlFiles(dir) {
  return readdirSync(dir,{withFileTypes:true}).flatMap(entry=>{
    const path=resolve(dir,entry.name);
    return entry.isDirectory()?htmlFiles(path):entry.name.endsWith(".html")?[path]:[];
  });
}
export function internalLinkIssue(dist, source, href, origin) {
  const sourcePath="/"+relative(dist,source).replaceAll("\\","/").replace(/index\.html$/,"");
  const url=new URL(href,new URL(sourcePath,origin));
  if(url.origin!==origin)return null;
  const path=decodeURIComponent(url.pathname);
  const candidates=[resolve(dist,"."+path),resolve(dist,"."+path,"index.html")];
  const file=candidates.find(candidate=>candidate.startsWith(resolve(dist)+"/")&&existsSync(candidate)&&!readdirSafe(candidate));
  if(!file)return `Missing internal destination: ${href}`;
  if(url.hash&&file.endsWith(".html")){
    const anchor=decodeURIComponent(url.hash.slice(1));
    const ids=[...readFileSync(file,"utf8").matchAll(/\b(?:id|name)=(?:"([^"]*)"|'([^']*)')/g)].map(m=>decode(m[1]??m[2]));
    if(!ids.includes(anchor))return `Missing internal anchor: ${href}`;
  }
  return null;
}
function readdirSafe(path) {try{readdirSync(path);return true;}catch{return false;}}

export async function auditLinks(root) {
  const dist=resolve(root,"dist");
  const site=readFileSync(resolve(root,"src/site.ts"),"utf8");
  const origin=new URL(site.match(/url:\s*process\.env\.SITE_URL\s*\|\|\s*"([^"]+)"/)[1]).origin;
  const issues=[],github=new Map();
  for(const file of htmlFiles(dist))for(const href of linksInHtml(readFileSync(file,"utf8"))){
    if(!href||/^(mailto:|tel:)/.test(href))continue;
    if(/^(javascript:|data:|file:)/i.test(href)){issues.push({file:relative(root,file),href,error:"Unsafe link scheme"});continue;}
    const error=internalLinkIssue(dist,file,href,origin);
    if(error)issues.push({file:relative(root,file),href,error});
    const url=new URL(href,origin);
    if(url.hostname==="github.com"){
      const [owner,repo]=url.pathname.split("/").filter(Boolean);
      if(owner&&repo&&!github.has(`${owner}/${repo}`))github.set(`${owner}/${repo}`,href);
    }
  }
  const repositories=[];
  for(const [name,href] of github){
    // Public reading must work without a GitHub token or the author's login.
    const response=await fetch(`https://api.github.com/repos/${name}`,{
      headers:{"User-Agent":"Jonas-public-links-audit"},signal:AbortSignal.timeout(20000),
    });
    const data=await response.json();
    if(response.status===403&&response.headers.get("x-ratelimit-remaining")==="0"){
      const publicPage=await fetch(`https://github.com/${name}`,{signal:AbortSignal.timeout(20000)});
      const html=await publicPage.text();
      const title=html.match(/<title>(.*?)<\/title>/s)?.[1]||"";
      const finalName=new URL(publicPage.url).pathname.split("/").filter(Boolean).slice(0,2).join("/");
      repositories.push({name,status:publicPage.status,canonical:finalName,verification:"anonymous web page; API rate limited"});
      if(!publicPage.ok||!title.toLowerCase().includes(`github - ${finalName.toLowerCase()}`)){
        issues.push({href,error:"Public repository verification incomplete after API rate limit"});
      }else if(finalName.toLowerCase()!==name.toLowerCase()){
        issues.push({href,error:`Use current repository name: ${finalName}`});
      }
      continue;
    }
    repositories.push({name,status:response.status,canonical:data.full_name});
    if(!response.ok||data.private!==false)issues.push({href,error:`Repository is not anonymously readable (${response.status})`});
    else if(data.full_name.toLowerCase()!==name.toLowerCase())issues.push({href,error:`Use current repository name: ${data.full_name}`});
  }
  return {origin,pages:htmlFiles(dist).length,repositories,issues};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
  try{
    const result=await auditLinks(root);
    console.log(JSON.stringify(result,null,2));
    if(result.issues.length)process.exitCode=1;
  }catch(error){console.error(`Public link audit incomplete: ${error.message}`);process.exitCode=1;}
}
