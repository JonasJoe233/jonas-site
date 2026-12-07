export function normalizeGeneratedArticle(article) {
  const sourceUrls = new Set((article.sources || []).map(source => source.url));
  const cleanSourceLink = text => text.replace(
    /\s*\(\[[^\]\n]+\]\((https?:\/\/[^)\s]+)\)\)/g,
    (match, url) => sourceUrls.has(url) ? "" : match,
  );
  return {
    ...article,
    slug:article.slug.replace(/^(?:\d{4}-\d{2}-\d{2}-)+/,""),
    body:cleanSourceLink(article.body).replace(/cite[^]*/gu,"").replace(/[ \t]+\n/g,"\n").trim(),
    ...(article.sources ? {sources:article.sources.map(source => ({
      ...source, title:cleanSourceLink(source.title).replace(/^\[\d+\]\s*/,"").replace(/。$/,""),
    }))} : {}),
  };
}
