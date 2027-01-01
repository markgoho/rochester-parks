/**
 * The pure half of the monthly check of official pages (#76): turns a page
 * into comparable text, sorts a response into "fine", "dead" or "not
 * checked", and writes the report. No network and no file access, so it is
 * tested with fixtures. `official-pages.ts` does the fetching.
 */

/** A Park or Trail page on this site that links to an official page. */
export interface Source {
  title: string;
  path: string;
}

export interface ChangedPage {
  url: string;
  sources: Source[];
  removed: string[];
  added: string[];
}

export interface LinkProblem {
  url: string;
  sources: Source[];
  reason: string;
}

export interface Report {
  changed: ChangedPage[];
  dead: LinkProblem[];
  /** No answer we can trust: a refusal, a server error or a timeout. */
  unchecked: LinkProblem[];
}

const SITE = 'https://rochesterparks.org';

/** Lines shown for each side of one page's change. */
const MAX_LINES = 12;
const MAX_LINE_LENGTH = 240;
/** GitHub refuses an issue body over 65,536 characters. */
const MAX_BODY = 60_000;

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  hellip: '…',
};

function decodeEntities(text: string): string {
  return text.replace(
    /&(?:#x([\da-f]+)|#(\d+)|([a-z]+));/gi,
    (entity, hex, decimal, name) => {
      if (name) return NAMED_ENTITIES[name.toLowerCase()] ?? entity;
      const code = hex ? parseInt(hex, 16) : Number(decimal);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : entity;
    }
  );
}

/** Parts that are not the page's own words, and that change by themselves. */
const NOT_CONTENT =
  'script, style, noscript, template, svg, iframe, nav, footer';

const INLINE_TAG =
  /<\/?(?:a|abbr|b|bdi|bdo|cite|code|em|font|i|kbd|mark|q|s|small|span|strong|sub|sup|time|u|wbr)(?:\s[^>]*)?>/gi;

/**
 * The words of a page, one block to a line. Only `<main>` when the page has
 * one, so a new menu item or banner is not a change.
 */
export function pageText(html: string): string {
  const kept = new HTMLRewriter()
    .on(NOT_CONTENT, {
      element(element) {
        element.remove();
      },
    })
    .transform(html)
    .replace(/<!--[\s\S]*?-->/g, '');
  const main = /<main[\s>][\s\S]*<\/main>/i.exec(kept)?.[0];
  const body = main ?? /<body[\s>][\s\S]*/i.exec(kept)?.[0] ?? kept;
  return decodeEntities(
    body
      .replace(/\s+/g, ' ')
      .replace(INLINE_TAG, '')
      .replace(/<[^>]*>/g, '\n')
  )
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

/**
 * Parts of a page that change by themselves and say nothing about the park.
 * They are left out of the comparison only; the saved text keeps them. A
 * block whose start or end line is not there is compared as usual.
 */
const NOISE: RegExp[] = [
  // A counter beside a file.
  / - \d+ download\(s\)/g,
  // The year in a copyright line.
  /(?<=(?:©|&copy;)(?: Copyright)? )\d{4}\b/gi,
  // MyRec: the bookings of a shelter or cabin.
  /^Event\nTeams\nDate\nTime\n[\s\S]*?^View All Facilities$/gm,
  // State parks: coming events, and a changing choice of other parks.
  /^Upcoming Events at .*\n[\s\S]*?^View all events$/gm,
  /^Nearby Properties\n[\s\S]*?(?=^Support the Places You Love$)/gm,
  // RecDesk: the number of programs for each age group, in the menu.
  /^\d+ (?:Adult|Community|Senior|Tot|Youth)$/gm,
];

function comparedLines(text: string): string[] {
  return NOISE.reduce((rest, noise) => rest.replace(noise, ''), text)
    .split('\n')
    .filter(Boolean);
}

/** The lines on one side only. A line that only moved is not a change. */
export function changedLines(
  before: string,
  after: string
): { removed: string[]; added: string[] } {
  const was = comparedLines(before);
  const is = comparedLines(after);
  const wasSet = new Set(was);
  const isSet = new Set(is);
  return {
    removed: was.filter((line) => !isSet.has(line)),
    added: is.filter((line) => !wasSet.has(line)),
  };
}

export type Outcome =
  { state: 'fine' } | { state: 'dead' | 'unchecked'; reason: string };

/**
 * What a response says about the link. Only a clear "not here" is dead: many
 * town sites refuse a script with a 403 while the page works for a reader.
 */
export function outcomeOf(
  requested: string,
  status: number,
  finalUrl: string
): Outcome {
  if (status === 404 || status === 410) {
    return { state: 'dead', reason: `HTTP ${status}` };
  }
  // 202 is a "prove you are a browser" page, not the page we asked for.
  if (status < 200 || status >= 300 || status === 202) {
    return { state: 'unchecked', reason: `HTTP ${status}` };
  }
  if (
    new URL(finalUrl).pathname === '/' &&
    new URL(requested).pathname !== '/'
  ) {
    return { state: 'dead', reason: "redirects to the site's front page" };
  }
  return { state: 'fine' };
}

/** A file name for a URL's saved text. The hash keeps two URLs apart. */
export function snapshotName(url: string): string {
  const { host, pathname, search } = new URL(url);
  const slug = `${pathname}${search}`
    .toLowerCase()
    .replace(/[^a-z\d]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80);
  const hash = Bun.hash(url).toString(16).slice(0, 8);
  return `${host}/${slug || 'index'}-${hash}.txt`;
}

function sourceLinks(sources: Source[]): string {
  return sources
    .map(({ title, path }) => `[${title}](${SITE}${path})`)
    .join(', ');
}

/** The other site's words go in a code block, so none of it is live Markdown. */
function diffBlock({ removed, added }: ChangedPage): string {
  const side = (sign: string, lines: string[]) => [
    ...lines
      .slice(0, MAX_LINES)
      .map((line) => `${sign} ${line.slice(0, MAX_LINE_LENGTH)}`),
    ...(lines.length > MAX_LINES
      ? [`${sign} (${lines.length - MAX_LINES} more lines)`]
      : []),
  ];
  const text = [...side('-', removed), ...side('+', added)]
    .join('\n')
    .replaceAll('```', "'''");
  return `\`\`\`diff\n${text}\n\`\`\``;
}

function problemList(problems: LinkProblem[]): string {
  return problems
    .map(
      ({ url, sources, reason }) =>
        `- ${sourceLinks(sources)}: <${url}> (${reason})`
    )
    .join('\n');
}

/** One line for each site: a site that refuses one page refuses them all. */
function uncheckedSites(problems: LinkProblem[]): string {
  const bySite = Map.groupBy(problems, ({ url }) => new URL(url).host);
  return [...bySite]
    .map(([host, links]) => {
      const reasons = [...new Set(links.map(({ reason }) => reason))];
      return `- ${host}: ${count(links.length, 'link')} (${reasons.join('; ')})`;
    })
    .join('\n');
}

function count(n: number, noun: string): string {
  return `${n} ${noun}${n === 1 ? '' : 's'}`;
}

export function reportTitle({ changed, dead }: Report): string {
  const parts = [
    ...(dead.length ? [count(dead.length, 'dead link')] : []),
    ...(changed.length ? [count(changed.length, 'changed page')] : []),
  ];
  return `Check our park pages against the official ones: ${parts.join(', ')}`;
}

/**
 * The issue body, or `undefined` when there is nothing to act on. Sites we
 * could not check are listed, but do not open an issue by themselves.
 */
export function reportBody(report: Report): string | undefined {
  const { changed, dead, unchecked } = report;
  if (!changed.length && !dead.length) return undefined;

  const steps = [
    ...(dead.length
      ? [
          '**Dead links:** replace each one with the current official page, or remove it if there is none.',
        ]
      : []),
    ...(changed.length
      ? [
          '**Changed pages:** compare each change with the facts on our page (hours, acres, address, amenities, Facilities) and correct ours where it is now wrong. Many changes are news or wording and need nothing.',
        ]
      : []),
    'Close this issue.',
  ];
  const parts = [
    'The monthly check found new differences between our park pages and the official ones. It changed nothing on the site. An agent can do all of this.',
    '## What to do',
    steps.map((step, index) => `${index + 1}. ${step}`).join('\n'),
  ];
  if (dead.length) {
    parts.push(`## Dead links (${dead.length})`, problemList(dead));
  }
  if (changed.length) {
    parts.push(`## Changed pages (${changed.length})`);
    let length = parts.join('\n\n').length;
    for (const [index, page] of changed.entries()) {
      const section = `### ${sourceLinks(page.sources)}\n\n<${page.url}>\n\n${diffBlock(page)}`;
      if (length + section.length > MAX_BODY) {
        parts.push(
          `${changed.length - index} more changed pages do not fit here. See the last commit on the \`official-pages\` branch.`
        );
        break;
      }
      parts.push(section);
      length += section.length + 2;
    }
  }
  if (unchecked.length) {
    parts.push(
      '## For information: sites that refuse the check',
      'These links may well work for a reader. Nothing to do here.',
      uncheckedSites(unchecked)
    );
  }
  return `${parts.join('\n\n')}\n`;
}
