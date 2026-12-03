export const site = {
  name: "Jonas",
  author: "Jonas Qiao",
  url: process.env.SITE_URL || "https://jonas.jonas-secret-mail.workers.dev",
  description: "Jonas Qiao 的阅读、探索与个人项目。",
  intro: "我是 Jonas Qiao，从事 Agent 策略产品工作。",
  interests: "我关注 AI 产品、全球市场与交互体验。",
  repository: "https://github.com/JonasJoe233/jonas-site",
  github: "https://github.com/JonasJoe233",
};

export const nav = [
  { path: "/", title: "首页" },
  { path: "/posts/", title: "文章" },
  { path: "/projects/", title: "项目" },
  { path: "/about/", title: "关于" },
];

export const dateLabel = (date: Date) =>
  new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(date).replaceAll("/", ".");
