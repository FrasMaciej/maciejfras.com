# Maciej Fras — personal website

A bilingual Astro portfolio for Maciej Fras, a software engineer in Wrocław. `maciejfras.com` serves English; `maciejfras.pl` serves Polish. Switching languages keeps the current page. Legacy `/en/` and `/pl/` URLs permanently redirect to the corresponding domain and page.

- `/` introduces Maciej’s work and interests, with an optional audio welcome.
- `/projects/` has a filterable project collection, research and build notes, and public GitHub links.
- `/about/` covers experience and education. All three pages link to LinkedIn and GitHub in the footer; the Projects page also includes the recording below the project list.

## Development

Requires Node.js 22.23.4 or newer.

```sh
npm install
npm run dev -- --background
```

The development server runs at `http://localhost:4321`. Manage it with `npm run astro -- dev status`, `npm run astro -- dev logs`, and `npm run astro -- dev stop`.

Locally, use `http://localhost:4321/?lang=pl` to preview Polish. The local language switch keeps you on localhost; production selects the language by hostname, not a query parameter.

```sh
npm run build    # Production build
npm run preview  # Build and preview with Wrangler
npm run deploy   # Build and deploy to Cloudflare
```

Run `npm run generate-types` before type-checking code that uses Cloudflare bindings.

## Maintaining the site

### Thesis PDFs

The project cards link to the original Polish StarJobs submission and an edited Polish cloud security edition in `src/assets/theses/`. To replace a PDF, keep its filename:

| Thesis | Polish PDF |
| --- | --- |
| Cloud security | `cloud-security-pl.pdf` |
| StarJobs | `starjobs-pl.pdf` |

Links appear in both languages for the Polish PDFs present at build time. Before replacing an edition, review it for private contact information, infrastructure identifiers, and sensitive screenshots or technical details. Preview `/projects/` locally before deploying.

### Blog and admin

The `/blog/` page uses the domain’s language, or `?lang=pl` locally. Posts are managed in the separate `cms/` Payload app, hosted on Vercel with its own Neon PostgreSQL database. Create an English or Polish post in **Posts**, write the body in Markdown, and click **Publish**. Drafts are not sent to the public site. Translations can be published as separate posts with distinct slugs.

Payload sends the published collection to the authenticated `/api/blog/publish/` endpoint on the Cloudflare Worker. The Worker stores the latest successful snapshot in KV and renders blog pages from it without contacting Payload. Updates can take up to about a minute to propagate. If publishing reports a sync error, try publishing again. No portfolio rebuild is needed for new posts.

For a new environment, configure `cms/.env.example` variables in Vercel, set the same `BLOG_SYNC_SECRET` with Wrangler, and provision the Worker’s `BLOG` KV binding. From `cms/`, install dependencies and run `npm run payload -- migrate` against the target database before deploying. Create the first administrator privately using `scripts/admin.ts` before exposing the admin route.

### Site content

- **Copy and projects:** `src/data/content.ts` contains both languages, page metadata, experience dates, and project entries. Project filter counts are calculated from the entries.
- **Welcome audio:** `src/components/AudioWelcome.astro` pairs the English and Polish MP3 files with their transcripts in `src/data/content.ts` and uses native audio controls. `src/pages/audio/[lang].mp3.ts` serves byte ranges so seeking works on Cloudflare Workers.
- **Look and feel:** `src/styles/global.css` contains the responsive design, using system fonts. `public/social-card.jpg` is the shared social preview.
- **Page structure:** `src/components/Portfolio.astro` provides the shared page composition. The three root pages select their language using `src/data/domains.ts`; `src/pages/[lang]/[...page].astro` handles legacy redirects. `src/layouts/Layout.astro` supplies canonical URLs, language alternates, and Open Graph tags.

Pages render on demand in a Cloudflare Worker so the same path can display the correct language for each domain. CSS, scripts, recordings, and the social image remain static assets. `wrangler.jsonc` connects `.com` as a Custom Domain and `.pl` using a Worker route, preserving its existing DNS record. Keep the `.pl` DNS record proxied through Cloudflare (orange cloud) so its Worker route runs; do not configure a `.pl → .com` redirect.
- **Contact form:** Uses Resend to deliver plain-text messages with the visitor’s address set as Reply-To. Verify a sending domain in Resend, then configure `RESEND_API_KEY`, `CONTACT_FROM_EMAIL` (on that verified domain), and `CONTACT_TO_EMAIL` as Cloudflare Worker secrets using `wrangler secret put`. For local testing, set the same variables in an untracked `.dev.vars` file. Without them the form reports that it could not send, and the LinkedIn link remains available.
