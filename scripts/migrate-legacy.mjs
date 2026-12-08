import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const directory = join(root, ".local", "legacy-pages");
mkdirSync(directory, { recursive: true });
writeFileSync(join(directory, "_redirects"), "/* https://heyjonas.pages.dev/:splat 301\n");
writeFileSync(join(directory, "index.html"),
  '<!doctype html><html lang="en"><meta charset="utf-8"><title>Jonas has moved</title><a href="https://heyjonas.pages.dev/">Visit heyjonas.pages.dev</a></html>\n');

const commands = [
  ["pages", "deploy", directory, "--project-name", "jonas-openfield", "--branch", "main"],
  ["deploy", "--config", "wrangler.jsonc", "--name", "jonas"],
  ["deploy", "--config", "wrangler.jsonc", "--name", "jonas-openfield"],
];
for (const args of commands) {
  const result = spawnSync(join(root, "node_modules", ".bin", "wrangler"), args, {
    cwd: root,
    stdio: "inherit",
    env: { ...process.env, CLOUDFLARE_ACCOUNT_ID: "2975b927bbfe3966fcabeb44f9c4ed1b" },
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`Legacy redirect deployment failed (${result.status})`);
}
