/**
 * Fetches every official page that a Park or Trail links to in `sameAs`,
 * compares its text with the text saved last time, and writes a report of
 * the pages that changed and the links that are dead (#76). It never changes
 * the site: a person or an agent reads the report and decides.
 *
 *   bun scripts/official-pages.ts <snapshot folder> <report file>
 *
 * The snapshot folder holds one text file for each URL and is updated in
 * place. The report file is written only when there is something to act on.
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
  snapshotName,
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

/** Map pins, not official pages. */
const SKIPPED_HOSTS = new Set(['maps.google.com', 'plus.google.com']);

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

const TIMEOUT_MS = 30_000;
/** Between two requests to one host. */
const PAUSE_MS = 1_000;

async function officialPages(): Promise<Map<string, Source[]>> {
  const pages = new Map<string, Source[]>();
  for await (const file of new Bun.Glob('**/*.md').scan('content')) {
    const { data } = matter(await readFile(join('content', file), 'utf8'));
    if (data.type !== 'park' && data.type !== 'trail') continue;
    const path = `/${file.replace(/(?:_?index)?\.md$/, '').replace(/\/?$/, '/')}`;
    for (const url of (data.sameAs ?? []) as string[]) {
      if (SKIPPED_HOSTS.has(new URL(url).host)) continue;
      const sources = pages.get(url) ?? [];
      sources.push({ title: data.title, path });
      pages.set(url, sources);
    }
  }
  return pages;
}

async function get(url: string): Promise<Response> {
  return fetch(url, {
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: {
      'User-Agent': 'Mozilla/5.0 (compatible; official-page-check/1.0)',
      Accept: 'text/html,application/pdf;q=0.9,*/*;q=0.8',
    },
  });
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

async function check(url: string, sources: Source[]): Promise<void> {
  let text: string;
  try {
    const response = await getWithRetry(url);
    const outcome = outcomeOf(url, response.status, response.url);
    if (outcome.state !== 'fine') {
      report[outcome.state].push({ url, sources, reason: outcome.reason });
      return;
    }
    if (LINK_ONLY_HOSTS.has(new URL(url).host)) return;
    text = await textOf(response);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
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

const pages = await officialPages();
const byHost = Map.groupBy(pages, ([url]) => new URL(url).host);
await Promise.all(
  [...byHost.values()].map(async (entries) => {
    for (const [url, sources] of entries) {
      await check(url, sources);
      await Bun.sleep(PAUSE_MS);
    }
  })
);

for (const list of Object.values(report) as { url: string }[][]) {
  list.sort((a, b) => a.url.localeCompare(b.url));
}
console.log(
  `${pages.size} links: ${saved} saved, ${report.changed.length} changed, ${report.dead.length} dead, ${report.unchecked.length} not checked.`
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

const body = reportBody(report);
if (body) await writeFile(reportFile, body);
