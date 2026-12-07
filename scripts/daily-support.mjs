import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { articleFiles, generatedSchema, parseArticle, validateBody } from "./content.mjs";
import { normalizeGeneratedArticle } from "./generated-article.mjs";

export const githubGitOptions = [
  "-c", "credential.https://github.com.helper=",
  "-c", "credential.https://github.com.helper=!gh auth git-credential",
];

export function recoverGeneratedArticle({ readDraft, generateDraft, onRetry = () => {} }) {
  let draft = readDraft() ?? generateDraft();
  try {
    return validateGenerated(draft);
  } catch (error) {
    onRetry(error.message);
    draft = generateDraft({ reason: error.message, draft });
    return validateGenerated(draft);
  }
}

function validateGenerated(draft) {
  const generated = generatedSchema.parse(normalizeGeneratedArticle(draft));
  validateBody(generated.body, { minimum: 1000, maximum: 1600 });
  return generated;
}

export function pendingDailyArticles(root, requested, today) {
  return articleFiles(root).filter(file => {
    if (file === requested) return true;
    const { data } = parseArticle(readFileSync(join(root, "src/content/post", file), "utf8"));
    const day = data.publishDate.slice(0, 10);
    if (data.series !== "每日新知" || day > today) return false;
    const path = join(root, ".local", `publication-${day}.json`);
    return existsSync(path) && JSON.parse(readFileSync(path, "utf8")).status !== "published";
  });
}

export function requireRemoteAncestor(runGit) {
  const result = runGit("merge-base", "--is-ancestor", "origin/main", "HEAD");
  if (result.status === 1) throw new Error("Remote main is ahead or diverged; stop for reconciliation");
  if (result.status !== 0) throw new Error("Could not verify remote main ancestry");
}

export function requirePublicationListing({ homepage, archive, files, latest }) {
  const route = file => `/posts/${file.replace(/\.md$/, "")}/`;
  if (!homepage.includes(route(latest))) throw new Error("Latest daily article is missing from the homepage");
  if (files.some(file => !archive.includes(route(file)))) {
    throw new Error("Published articles are missing from the daily archive");
  }
}
