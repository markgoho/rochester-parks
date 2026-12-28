/**
 * Fetches every official page that a Park or Trail links to in `sameAs`,
 * compares its text with the text saved last time, and writes a report of
 * the pages that changed and the links that died since then (#76). The other
 * links on those pages (reservations, Facility rental, the write-up) get a
 * link check only. It never changes
 * the site: a person or an agent reads the report and decides.
 *
 *   bun scripts/official-pages.ts <snapshot folder> <report file>
 *
 * The snapshot folder holds one text file for each URL, and the links already
 * reported as dead, and is updated in place. The report file is written only
 * when there is something new to act on. Its first line is the issue title.
 * `.github/workflows/official-pages.yml` runs this each month and keeps the
 * snapshots on the `official-pages` branch.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import matter from 'gray-matter';
import {
  changedLines,
  outcomeOf,
  pageText,
  reportBody,
  reportTitle,
  snapshotName,
  type LinkProblem,
  type Report,
  type Source,
} from './official-pages-report';

const [snapshotFolder, reportFile] = process.argv.slice(2);
if (!snapshotFolder || !reportFile) {
  console.error(
    'Usage: bun scripts/official-pages.ts <snapshot folder> <report file>'
  );
  process.exit(1);
}

/** Map pins, not official pages, and copies that do not change. */
const SKIPPED_HOSTS = new Set([
  'maps.google.com',
  'plus.google.com',
  'web.archive.org',
]);

/** News sites: the link must work, but the page around the story changes daily. */
const LINK_ONLY_HOSTS = new Set([
  '13wham.com',
  'en.elmensajerorochester.com',
  'mhflsentinel.com',
  'westsidenewsny.com',
  'www.gvpennysaver.com',
  'www.whec.com',
  'www.wxxinews.org',
]);

/**
 * We send Bun's own `User-Agent`. The Greece and Hamlin sites drop the
 * connection when a script's name starts with "Mozilla", and the PDFs on the
 * Mendon site are refused with any name but Bun's. The Rush site is the other
 * way round: it wants a name in the usual crawler form.
 */
const CRAWLER_NAME = 'Mozilla/5.0 (compatible; official-page-check/1.0)';
const CRAWLER_NAME_HOSTS = new Set(['www.townofrush.com']);

const TIMEOUT_MS = 30_000;
/** Between two requests to one host. */
const PAUSE_MS = 1_000;

const PAGE_TYPES = new Set(['park', 'trail', 'county-parks']);
const MARKDOWN_LINK = /\]\((https?:\/\/[^)\s]+)\)/g;

interface Link {
  sources: Source[];
  /** False when we only need to know that the link works. */
  watchText: boolean;
}

async function outsideLinks(): Promise<Map<string, Link>> {
  const links = new Map<string, Link>();
  for await (const file of new Bun.Glob('**/*.md').scan('content')) {
    const { data, content } = matter(
      await readFile(join('content', file), 'utf8')
    );
    if (!PAGE_TYPES.has(data.type)) continue;
    const path = `/${file.replace(/(?:_?index)?\.md$/, '').replace(/\/?$/, '/')}`;
    const source = { title: data.title, path };
    const add = (url: string | undefined, watchText: boolean) => {
      if (!url) return;
      const { host } = new URL(url);
      if (SKIPPED_HOSTS.has(host)) return;
      const link = links.get(url) ?? { sources: [], watchText: false };
      if (!link.sources.some((known) => known.path === path)) {
        link.sources.push(source);
      }
      link.watchText ||= watchText && !LINK_ONLY_HOSTS.has(host);
      links.set(url, link);
    };
    for (const url of (data.sameAs ?? []) as string[]) add(url, true);
    add(data.reservations?.url, false);
    for (const facility of data.facilities ?? []) {
      add(facility.rental?.url, false);
    }
    for (const [, url] of content.matchAll(MARKDOWN_LINK)) add(url, false);
  }
  return links;
}

async function get(url: string): Promise<Response> {
  const headers: Record<string, string> = {
    Accept: 'text/html,application/pdf;q=0.9,*/*;q=0.8',
  };
  if (CRAWLER_NAME_HOSTS.has(new URL(url).host)) {
    headers['User-Agent'] = CRAWLER_NAME;
  }
  return fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS), headers });
}

/** One retry, for a dropped connection or a server that was busy. */
async function getWithRetry(url: string): Promise<Response> {
  try {
    const response = await get(url);
    if (response.status < 500) return response;
  } catch {
    // The second try decides.
  }
  await Bun.sleep(5 * PAUSE_MS);
  return get(url);
}

/** A PDF's words are not read; its hash still shows that it was replaced. */
async function textOf(response: Response): Promise<string> {
  const type = response.headers.get('content-type') ?? '';
  if (type.includes('html')) return pageText(await response.text());
  const hash = new Bun.CryptoHasher('sha256')
    .update(await response.arrayBuffer())
    .digest('hex');
  return `file ${hash}`;
}

async function savedText(file: string): Promise<string | undefined> {
  try {
    return (await readFile(file, 'utf8')).trimEnd();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw error;
  }
}

const report: Report = { changed: [], dead: [], unchecked: [] };
let saved = 0;

async function check(url: string, { sources, watchText }: Link): Promise<void> {
  let text: string;
  try {
    const response = await getWithRetry(url);
    const outcome = outcomeOf(url, response.status, response.url);
    if (outcome.state !== 'fine') {
      report[outcome.state].push({ url, sources, reason: outcome.reason });
      return;
    }
    if (!watchText) return;
    text = await textOf(response);
  } catch (error) {
    // The first sentence; Bun adds advice about its own options after it.
    const message = error instanceof Error ? error.message : String(error);
    const reason = message.split('. ')[0];
    report.unchecked.push({ url, sources, reason });
    return;
  }
  // A page drawn by a script has no words here. Keep the last text instead
  // of reporting that everything was removed.
  if (!text) {
    report.unchecked.push({ url, sources, reason: 'no text in the page' });
    return;
  }

  const file = join(snapshotFolder, snapshotName(url));
  const before = await savedText(file);
  if (before !== undefined && before !== text) {
    const { removed, added } = changedLines(before, text);
    if (removed.length || added.length) {
      report.changed.push({ url, sources, removed, added });
    }
  }
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, `${text}\n`);
  saved++;
}

const links = await outsideLinks();
const byHost = Map.groupBy(links, ([url]) => new URL(url).host);
await Promise.all(
  [...byHost.values()].map(async (entries) => {
    for (const [url, link] of entries) {
      await check(url, link);
      await Bun.sleep(PAUSE_MS);
    }
  })
);

for (const list of Object.values(report) as { url: string }[][]) {
  list.sort((a, b) => a.url.localeCompare(b.url));
}
console.log(
  `${links.size} links: ${saved} saved, ${report.changed.length} changed, ${report.dead.length} dead, ${report.unchecked.length} not checked.`
);
for (const state of ['dead', 'unchecked'] as const) {
  for (const { url, reason } of report[state]) {
    console.log(`${state}\t${reason}\t${url}`);
  }
}

// Every site refusing at once is our problem, not theirs.
if (saved === 0) {
  console.error('No page could be read.');
  process.exit(1);
}

// A dead link is news once. It stays on this list while it is dead, or while
// its site does not answer, so the next report leaves it out.
const deadFile = join(snapshotFolder, 'dead-links.json');
const known = new Set<string>(JSON.parse((await savedText(deadFile)) ?? '[]'));
const urls = (problems: LinkProblem[]) => problems.map(({ url }) => url);
const stillDead = [
  ...urls(report.dead),
  ...urls(report.unchecked).filter((url) => known.has(url)),
].sort();
await writeFile(deadFile, `${JSON.stringify(stillDead, null, 2)}\n`);
report.dead = report.dead.filter(({ url }) => !known.has(url));

const body = reportBody(report);
if (body) {
  await writeFile(reportFile, `${reportTitle(report)}\n\n${body}`);
}
