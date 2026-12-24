import { defineConfig } from "astro/config";
import sitemap from "@astrojs/sitemap";
import { site } from "./src/site";
import { buildIdFrom } from "./src/build-version.mjs";

const buildId = buildIdFrom(process.env);

export default defineConfig({
  site: site.url,
  output: "static",
  integrations: [sitemap()],
  vite: { define: { __JONAS_BUILD__: JSON.stringify(buildId) } },
  markdown: { syntaxHighlight: "shiki", shikiConfig: { themes: { light: "github-light", dark: "github-dark" } } },
});
