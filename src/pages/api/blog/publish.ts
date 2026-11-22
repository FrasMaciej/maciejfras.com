import type { APIRoute } from "astro";
import { blogEnv, blogKey, parseSnapshot } from "../../../data/blog";

export const POST: APIRoute = async ({ request }) => {
  const expected = blogEnv.BLOG_SYNC_SECRET;
  const auth = request.headers.get("authorization");
  if (!expected || !auth?.startsWith("Bearer ")) return new Response(null, { status: 401 });
  const encode = new TextEncoder();
  const [a, b] = await Promise.all([expected, auth.slice(7)].map((value) => crypto.subtle.digest("SHA-256", encode.encode(value))));
  if (!(crypto.subtle as SubtleCrypto & { timingSafeEqual(a: ArrayBuffer, b: ArrayBuffer): boolean }).timingSafeEqual(a, b)) {
    return new Response(null, { status: 401 });
  }
  const body = await request.text();
  if (encode.encode(body).length > 2_000_000) return new Response(null, { status: 413 });
  let posts;
  try { posts = parseSnapshot(JSON.parse(body)); } catch { posts = null; }
  if (!posts) return new Response(null, { status: 400 });
  await blogEnv.BLOG.put(blogKey, JSON.stringify(posts));
  return new Response(null, { status: 204 });
};
