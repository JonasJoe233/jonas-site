// One id per build. A persisted element from another build may rely on CSS that no longer exists.
export const BUILD_META = "jonas-build";

export function buildIdFrom(env = {}, now = new Date()) {
  const explicit = env.JONAS_BUILD_ID?.trim();
  if (explicit) return explicit;
  if (/^[0-9a-f]{12,40}$/i.test(env.GITHUB_SHA || "")) return env.GITHUB_SHA.slice(0, 12).toLowerCase();
  return "local-" + now.getTime().toString(36);
}

export function readBuild(doc) {
  return doc?.querySelector?.(`meta[name="${BUILD_META}"]`)?.getAttribute("content") || "";
}

// Missing ids on either side count as different: pages from before this guard have no meta.
export function isOtherBuild(current, next) {
  return !current || !next || current !== next;
}
