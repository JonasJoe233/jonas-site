export function normalizeGeneratedArticle(article) {
  return {
    ...article,
    slug:article.slug.replace(/^(?:\d{4}-\d{2}-\d{2}-)+/,""),
    body:article.body.replace(/cite[^]*/gu,"").replace(/[ \t]+\n/g,"\n").trim(),
  };
}
