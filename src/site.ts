export const site = {
  name: "Jonas",
  author: "Jonas Qiao",
  url: process.env.SITE_URL || "https://jonas-openfield.pages.dev",
  secondaryUrl: "https://jonas.openfield.workers.dev",
  description: "Jonas Qiao 的阅读、探索与个人项目。",
  intro: "我是 Jonas Qiao，从事 Agent 策略产品工作。",
  interests: "我关注 AI 产品、全球市场与交互体验。",
  repository: "https://github.com/JonasJoe233/jonas-site",
  github: "https://github.com/JonasJoe233",
};

export const nav = [
  { path: "/", title: "首页" },
  { path: "/posts/", title: "BLOG" },
  { path: "/projects/", title: "项目" },
  { path: "/about/", title: "关于" },
];

export const blogCategories = [
  { id: "writing", title: "我的文章", description: "我自己写下的观点、随笔与记录。" },
  { id: "ai-exploration", title: "AI 探索", description: "尝试 AI 能力、做项目时留下的过程与发现。" },
  { id: "daily-discoveries", title: "每日新知", description: "Agent 根据我的兴趣，寻找我可能好奇的新知识。" },
] as const;

export const dateLabel = (date: Date) =>
  new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(date).replaceAll("/", ".");
