import type { APIRoute } from "astro";
import { env } from "cloudflare:workers";
import english from "../../assets/welcome_speech_eng.mp3?url";
import polish from "../../assets/welcome_speech_pl.mp3?url";

export const prerender = false;

export const GET: APIRoute = async ({ params, request, url }) => {
  const { lang } = params;
  if (lang !== "en" && lang !== "pl") return new Response(null, { status: 404 });

  const source = new URL(lang === "en" ? english : polish, url);
  // Vite already supports byte ranges. Workers Static Assets returns whole files.
  if (import.meta.env.DEV) return Response.redirect(source, 307);

  const head = request.method === "HEAD";
  const asset = await env.ASSETS.fetch(source.href, { method: head ? "HEAD" : "GET" });
  if (!asset.ok) return new Response(null, { status: 502 });

  const headers = new Headers({
    "Content-Type": "audio/mpeg",
    "Accept-Ranges": "bytes",
    "Cache-Control": "public, max-age=3600",
  });
  // Only single ranges are needed for playback. Ignore unsupported ranges
  // and If-Range requests (this endpoint does not advertise an asset validator).
  const range = head || request.headers.has("if-range")
    ? null
    : /^bytes=(\d*)-(\d*)$/i.exec(request.headers.get("range")?.trim() ?? "");

  if (!range || (!range[1] && !range[2])) {
    const length = asset.headers.get("content-length");
    if (length) headers.set("Content-Length", length);
    return new Response(head ? null : asset.body, { headers });
  }

  const bytes = await asset.arrayBuffer();
  const size = bytes.byteLength;
  const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
  const end = range[1] && range[2] ? Math.min(size - 1, Number(range[2])) : size - 1;
  if (start >= size || start > end) {
    headers.set("Content-Range", `bytes */${size}`);
    headers.set("Cache-Control", "no-store");
    return new Response(null, { status: 416, headers });
  }

  headers.set("Content-Range", `bytes ${start}-${end}/${size}`);
  headers.set("Content-Length", String(end - start + 1));
  return new Response(bytes.slice(start, end + 1), { status: 206, headers });
};
