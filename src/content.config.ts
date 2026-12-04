import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";

const post = defineCollection({
  loader: glob({ base: "./src/content/post", pattern: "**/*.md" }),
  schema: z.object({
    title: z.string().min(1).max(80),
    description: z.string().min(1).max(180),
    publishDate: z.coerce.date(),
    routeDate: z.string().optional(),
    author: z.string().min(1),
    editor: z.string().optional(),
    dateCaption: z.string().optional(),
    updatedDate: z.coerce.date().optional(),
    originalUrl: z.union([z.url(),z.string().regex(/^\/posts\/[a-z0-9-]+\/$/)]).optional(),
    sourceNote: z.string().optional(),
    figure: z.string().optional(),
    figureAlt: z.string().optional(),
    figures: z.array(z.object({src:z.string(),alt:z.string()})).optional(),
    series: z.enum(["我的文章", "AI 探索", "每日新知"]),
    tags: z.array(z.string()).min(1),
    projects: z.array(z.string()).default([]),
    sources: z.array(z.object({ title: z.string(), url: z.url() })).default([]),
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
