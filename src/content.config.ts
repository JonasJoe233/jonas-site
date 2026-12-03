import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";

const post = defineCollection({
  loader: glob({ base: "./src/content/post", pattern: "**/*.md" }),
  schema: z.object({
    title: z.string().min(1).max(80),
    description: z.string().min(1).max(180),
    publishDate: z.coerce.date(),
    author: z.literal("codexCLI"),
    series: z.literal("每日探索"),
    tags: z.array(z.string()).min(1),
    projects: z.array(z.string()).default([]),
    sources: z.array(z.object({ title: z.string(), url: z.url() })).min(2),
  }),
});
const project = defineCollection({
  loader: glob({ base: "./src/content/project", pattern: "**/*.md" }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    status: z.string(),
    category: z.string(),
    repository: z.url(),
    demo: z.url(),
    order: z.number(),
    mark: z.string(),
  }),
});
export const collections = { post, project };
