import { spawnSync } from "node:child_process";
import { resolve, join } from "node:path";
import { fileURLToPath } from "node:url";

const defaultRoot = resolve(fileURLToPath(new URL("..", import.meta.url)));
const accountId = "2975b927bbfe3966fcabeb44f9c4ed1b";

export function deploySite({ root = defaultRoot, run = spawnSync } = {}) {
  const wrangler = join(root, "node_modules", ".bin", "wrangler");
  const commands = [
    ["pages", "deploy", "dist", "--project-name", "jonas-openfield", "--branch", "main"],
    ["deploy"],
  ];
  for (const args of commands) {
    const result = run(wrangler, args, {
      cwd: root, stdio: "inherit",
      env: { ...process.env, CLOUDFLARE_ACCOUNT_ID: accountId },
    });
    if (result.error) throw result.error;
    if (result.status !== 0) throw new Error(`Cloudflare ${args[0]} deployment failed (${result.status})`);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    deploySite();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
