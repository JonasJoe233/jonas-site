import rss from "@astrojs/rss";
import { getCollection } from "astro:content";
import { site } from "../site";
export async function GET() {
  const posts=(await getCollection("post")).sort((a,b)=>b.data.publishDate.valueOf()-a.data.publishDate.valueOf());
  return rss({title:"Jonas · 每日探索",description:site.description,site:site.url,items:posts.map(p=>({title:p.data.title,description:p.data.description,pubDate:p.data.publishDate,link:`/posts/${p.id}/`,author:p.data.author})),customData:"<language>zh-cn</language>"});
}
