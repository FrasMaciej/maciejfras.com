import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { postgresAdapter } from '@payloadcms/db-postgres';
import { buildConfig, type CollectionConfig, type Payload, type PayloadRequest } from 'payload';

const baseDir = path.dirname(fileURLToPath(import.meta.url));
const signedIn = ({ req }: { req: { user?: unknown } }) => Boolean(req.user);

export async function syncBlog(payload: Payload, req?: PayloadRequest) {
  const url = process.env.BLOG_SYNC_URL;
  const secret = process.env.BLOG_SYNC_SECRET;
  if (!url || !secret) throw new Error('Blog publishing is not configured.');
  const { docs } = await payload.find({
    collection: 'posts', pagination: false, depth: 0, draft: false, req,
    where: { _status: { equals: 'published' } },
    select: { slug: true, title: true, language: true, summary: true, body: true, publishedAt: true },
  });
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(url, {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(5000),
        headers: { authorization: `Bearer ${secret}`, 'content-type': 'application/json' },
        body: JSON.stringify(docs),
      });
      if (response.ok) return;
      if (response.status !== 429 && response.status < 500) throw new Error(`Cloudflare rejected the snapshot (${response.status}).`);
    } catch (error) {
      if (attempt === 2) throw error;
    }
    if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 1200));
  }
  throw new Error('Cloudflare did not accept the blog snapshot.');
}

const posts: CollectionConfig = {
  slug: 'posts',
  admin: { useAsTitle: 'title', defaultColumns: ['title', 'language', '_status'], description: 'Publish to the portfolio. Body supports Markdown. If sync fails, publish again.' },
  access: { read: signedIn, create: signedIn, update: signedIn, delete: signedIn },
  versions: { drafts: true },
  hooks: {
    beforeChange: [({ data, originalDoc }) => {
      if (data._status === 'published' && !data.publishedAt) data.publishedAt = originalDoc?.publishedAt ?? new Date().toISOString();
      return data;
    }],
    afterChange: [async ({ doc, previousDoc, req, context }) => {
      if (!context.skipBlogSync && (doc._status === 'published' || previousDoc?._status === 'published')) await syncBlog(req.payload, req);
    }],
    afterDelete: [async ({ req, context }) => {
      if (!context.skipBlogSync) await syncBlog(req.payload, req);
    }],
  },
  fields: [
    { name: 'title', type: 'text', required: true, maxLength: 180 },
    { name: 'slug', type: 'text', required: true, unique: true, maxLength: 100, validate: (value: unknown) => typeof value === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) || 'Use lowercase letters, numbers, and hyphens.' },
    { name: 'language', type: 'select', required: true, defaultValue: 'en', options: [{ label: 'English', value: 'en' }, { label: 'Polski', value: 'pl' }] },
    { name: 'summary', type: 'textarea', required: true, maxLength: 400 },
    { name: 'body', type: 'textarea', required: true, maxLength: 100_000 },
    { name: 'publishedAt', type: 'date', admin: { readOnly: true } },
  ],
};

export default buildConfig({
  secret: process.env.PAYLOAD_SECRET ?? '',
  db: postgresAdapter({ pool: { connectionString: process.env.DATABASE_URL }, push: false }),
  admin: { user: 'users', importMap: { baseDir } },
  collections: [
    { slug: 'users', auth: true, access: { create: signedIn, read: signedIn, update: signedIn, delete: () => false }, fields: [] },
    posts,
  ],
});
