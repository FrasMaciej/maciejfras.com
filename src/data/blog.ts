import { env } from "cloudflare:workers";
import type { Language } from "./content";

export interface Post {
  slug: string;
  title: string;
  language: Language;
  summary: string;
  body: string;
  publishedAt: string;
}

export const blogKey = "published-posts";
export const blogEnv = env as typeof env & { BLOG: KVNamespace; BLOG_SYNC_SECRET?: string };

export async function blogPosts(lang: Language) {
  const posts = await blogEnv.BLOG.get<Post[]>(blogKey, "json") ?? [];
  return posts.filter((post) => post.language === lang).sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
}

export function blogDate(lang: Language, date: string) {
  return new Intl.DateTimeFormat(lang, { dateStyle: "long", timeZone: "UTC" }).format(new Date(date));
}

export function parseSnapshot(value: unknown): Post[] | null {
  if (!Array.isArray(value)) return null;
  const seen = new Set<string>();
  const posts: Post[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") return null;
    const { slug, title, language, summary, body, publishedAt } = item;
    if (typeof slug !== "string" || slug.length > 100 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || seen.has(slug) ||
        (language !== "en" && language !== "pl") || typeof title !== "string" || !title.trim() || title.length > 180 ||
        typeof summary !== "string" || !summary.trim() || summary.length > 400 || typeof body !== "string" || !body.trim() || body.length > 100_000 ||
        typeof publishedAt !== "string" || !Number.isFinite(Date.parse(publishedAt))) return null;
    seen.add(slug);
    posts.push({ slug, title, language, summary, body, publishedAt: new Date(publishedAt).toISOString() });
  }
  return posts;
}
