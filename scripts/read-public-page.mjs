import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { readConfiguredPublicHtml } from "./daily-support.mjs";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
try {
  if (process.argv.length !== 3) throw new Error("Usage: node scripts/read-public-page.mjs <public-url>");
  process.stdout.write(await readConfiguredPublicHtml(root, process.argv[2]));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
