import { defineConfig } from "astro/config";
import sitemap from "@astrojs/sitemap";
import { site } from "./src/site";

export default defineConfig({
  site: site.url,
  output: "static",
  integrations: [sitemap()],
  markdown: { syntaxHighlight: "shiki", shikiConfig: { themes: { light: "github-light", dark: "github-dark" } } },
});
