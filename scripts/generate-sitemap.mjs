// Generates sitemap.xml from the static route list + blog posts so it never
// drifts as content is added. Writes to public/ (source of truth, picked up in
// dev and committed) and to dist/ (the deployed build) when it exists.
//
// lastmod is derived from git: each route declares the source files that make
// up its content, and we take the newest commit date across them. Shared chrome
// (Navbar, Footer, routeMeta) is deliberately NOT listed — a nav tweak would
// otherwise bump every URL at once, which trains crawlers to ignore lastmod.
//
// Run as part of `npm run build`.

import { readFile, writeFile, access, stat } from 'node:fs/promises'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const execFileAsync = promisify(execFile)

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = join(__dirname, '..')

const SITE_URL = 'https://filmclinicmasterclass.com'

// Used only when a file has no git history at all (fresh clone with no commits,
// tarball export, untracked new page) and its mtime is also unreadable.
const FALLBACK_DATE = '2026-05-06'

// Static routes (path → metadata). Keep in sync with the <Route>s in App.jsx.
// `sources` drives lastmod; list every file whose content renders on that page.
const staticRoutes = [
  { path: '/', changefreq: 'weekly', priority: '1.0', sources: ['src/pages/Home.jsx'] },
  { path: '/about', changefreq: 'monthly', priority: '0.8', sources: ['src/pages/About.jsx'] },
  { path: '/programs/masterclass', changefreq: 'monthly', priority: '0.9', sources: ['src/pages/Masterclass.jsx'] },
  { path: '/programs/bootcamp', changefreq: 'monthly', priority: '0.9', sources: ['src/pages/Bootcamp.jsx'] },
  { path: '/outcomes', changefreq: 'monthly', priority: '0.7', sources: ['src/pages/Outcomes.jsx'] },
  { path: '/films/soila', changefreq: 'weekly', priority: '0.9', sources: ['src/pages/Soila.jsx', 'src/data/soila.js'] },
  { path: '/gallery', changefreq: 'monthly', priority: '0.7', sources: ['src/pages/Gallery.jsx'] },
  { path: '/contact', changefreq: 'yearly', priority: '0.6', sources: ['src/pages/Contact.jsx'] },
]

// Last commit date (YYYY-MM-DD) touching `file`, or null when git can't answer:
// no git binary, not a repo, shallow clone that truncated the file's history, or
// the file is untracked.
async function gitLastModified(file) {
  try {
    const { stdout } = await execFileAsync(
      'git',
      ['log', '-1', '--format=%ad', '--date=short', '--', file],
      { cwd: root },
    )
    return stdout.trim() || null
  } catch {
    return null
  }
}

async function mtimeDate(file) {
  try {
    const { mtime } = await stat(join(root, file))
    return mtime.toISOString().slice(0, 10)
  } catch {
    return null
  }
}

// Newest date across a route's source files. Falls back per-file so one
// untracked file doesn't sink the whole route to the hardcoded default.
async function lastModifiedFor(sources) {
  const dates = await Promise.all(
    sources.map(async (file) => {
      const date = (await gitLastModified(file)) || (await mtimeDate(file))
      if (!date) {
        console.warn(`  no git history or mtime for ${file} — using ${FALLBACK_DATE}`)
        return FALLBACK_DATE
      }
      return date
    }),
  )
  // ISO dates sort lexicographically.
  return dates.sort().at(-1)
}

function urlEntry({ path, lastmod, changefreq, priority }) {
  return [
    '  <url>',
    `    <loc>${SITE_URL}${path}</loc>`,
    lastmod ? `    <lastmod>${lastmod}</lastmod>` : null,
    changefreq ? `    <changefreq>${changefreq}</changefreq>` : null,
    priority ? `    <priority>${priority}</priority>` : null,
    '  </url>',
  ]
    .filter(Boolean)
    .join('\n')
}

async function main() {
  const { default: blogPosts } = await import(
    new URL('../src/data/blogPosts.js', import.meta.url)
  )

  const resolvedStatic = await Promise.all(
    staticRoutes.map(async ({ sources, ...route }) => ({
      ...route,
      lastmod: await lastModifiedFor(sources),
    })),
  )

  // The /blog index changes when a post is published or when the index template
  // itself changes — whichever is newer.
  const latestPostDate = blogPosts
    .map((p) => p.date)
    .sort()
    .at(-1)
  const blogIndexDate = [
    latestPostDate || FALLBACK_DATE,
    await lastModifiedFor(['src/pages/Blog.jsx']),
  ]
    .sort()
    .at(-1)

  const entries = [
    ...resolvedStatic,
    {
      path: '/blog',
      changefreq: 'weekly',
      priority: '0.8',
      lastmod: blogIndexDate,
    },
    // Posts keep their editorial `date` — that's the publish date readers see,
    // not whenever the file was last touched.
    ...blogPosts.map((post) => ({
      path: `/blog/${post.slug}`,
      changefreq: 'monthly',
      priority: '0.7',
      lastmod: post.date,
    })),
  ]

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...entries.map(urlEntry),
    '</urlset>',
    '',
  ].join('\n')

  const targets = [join(root, 'public', 'sitemap.xml')]
  const distDir = join(root, 'dist')
  try {
    await access(distDir)
    targets.push(join(distDir, 'sitemap.xml'))
  } catch {
    // dist doesn't exist (e.g. running outside a build) — only update public.
  }

  for (const target of targets) {
    await writeFile(target, xml, 'utf8')
    console.log(`sitemap written: ${target} (${entries.length} urls)`)
  }
}

main().catch((err) => {
  console.error('generate-sitemap failed:', err)
  process.exit(1)
})
