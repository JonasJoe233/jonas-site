import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { articleFiles, generatedSchema, parseArticle, validateBody } from "./content.mjs";
import { normalizeGeneratedArticle } from "./generated-article.mjs";

export const githubGitOptions = [
  "-c", "credential.https://github.com.helper=",
  "-c", "credential.https://github.com.helper=!gh auth git-credential",
];

export function recoverGeneratedArticle({ readDraft, generateDraft, onRetry = () => {} }) {
  let draft;
  try {
    draft = readDraft() ?? generateDraft();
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

export async function readPublicHtml(url, { request = fetch, proxyRequest, attempts = 3, retryDelay = 1000 } = {}) {
  let error;
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      const response = await request(url, { cache: "no-store", signal: AbortSignal.timeout(15000) });
      if (response.ok) return await response.text();
      error = new Error(`Public page returned HTTP ${response.status}: ${url}`);
    } catch (failure) {
      error = failure;
    }
    if (attempt < attempts - 1 && retryDelay) await new Promise(resolve => setTimeout(resolve, retryDelay));
  }
  if (proxyRequest) return proxyRequest(url);
  throw error;
}

export async function readConfiguredPublicHtml(root, address) {
  const url = new URL(address);
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password ||
      ["localhost", "127.0.0.1", "0.0.0.0", "[::1]"].includes(url.hostname)) {
    throw new Error("Use a public HTTP(S) page without credentials");
  }
  const path = join(root, ".local", "public-network.json");
  const proxy = existsSync(path) ? JSON.parse(readFileSync(path, "utf8")).proxy : undefined;
  return readPublicHtml(url.href, {
    proxyRequest: proxy ? target => {
      const parsed = new URL(proxy);
      if (!["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password) {
        throw new Error("Invalid public-page proxy");
      }
      const result = spawnSync("curl", [
        "--fail", "--silent", "--show-error", "--location", "--retry", "2", "--retry-all-errors",
        "--max-time", "30", target,
      ], { encoding: "utf8", env: { ...process.env, http_proxy: proxy, https_proxy: proxy },
        timeout: 100000, maxBuffer: 16 * 1024 * 1024 });
      if (result.error) throw result.error;
      if (result.status !== 0) throw new Error(`Public-page proxy failed (${result.status})`);
      return result.stdout;
    } : undefined,
  });
}
