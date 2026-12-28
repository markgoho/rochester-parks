/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import {
  changedLines,
  outcomeOf,
  pageText,
  reportBody,
  reportTitle,
  snapshotName,
} from './official-pages-report';

const sources = [{ title: 'Egypt Park', path: '/town-parks/egypt-park/' }];

describe('pageText', () => {
  test('keeps the words of main, one block to a line', () => {
    const html = `<body><header>Town</header><nav>Menu</nav><main>
      <h1>Egypt&nbsp;Park</h1><p>Open <strong>dawn</strong> to
      dusk &#8211; every day.</p></main><footer>2026</footer></body>`;
    expect(pageText(html)).toBe('Egypt Park\nOpen dawn to dusk – every day.');
  });

  test('without main, drops scripts, menus and the footer', () => {
    const html =
      '<body><nav>Menu</nav><script>let a = "<p>x</p>"</script><div>Hours</div><style>p{}</style><footer>c</footer></body>';
    expect(pageText(html)).toBe('Hours');
  });
});

describe('changedLines', () => {
  test('gives both sides of a change', () => {
    expect(changedLines('A\nOpen 7-9', 'A\nOpen 8-9')).toEqual({
      removed: ['Open 7-9'],
      added: ['Open 8-9'],
    });
  });

  test('a line that moved is not a change', () => {
    expect(changedLines('A\nB', 'B\nA')).toEqual({ removed: [], added: [] });
  });
});

test('a download count that went up is not a change', () => {
  expect(
    changedLines(
      'Policy(.docx, 1.63 MB) - 4207 download(s)',
      'Policy(.docx, 1.63 MB) - 4213 download(s)'
    )
  ).toEqual({ removed: [], added: [] });
});

describe('outcomeOf', () => {
  const url = 'https://town.example/parks/egypt';
  test('404 and 410 are dead', () => {
    expect(outcomeOf(url, 404, url).state).toBe('dead');
    expect(outcomeOf(url, 410, url).state).toBe('dead');
  });
  test('a refusal or a server error is not dead', () => {
    expect(outcomeOf(url, 403, url).state).toBe('unchecked');
    expect(outcomeOf(url, 503, url).state).toBe('unchecked');
  });
  test('a "prove you are a browser" page is not the page', () => {
    expect(outcomeOf(url, 202, url).state).toBe('unchecked');
  });
  test('a redirect to the front page is dead, another redirect is fine', () => {
    expect(outcomeOf(url, 200, 'https://town.example/').state).toBe('dead');
    expect(outcomeOf(url, 200, `${url}/`).state).toBe('fine');
    expect(
      outcomeOf('https://town.example', 200, 'https://www.town.example/').state
    ).toBe('fine');
  });
});

test('snapshotName keeps URLs that differ only in the query apart', () => {
  const a = snapshotName('https://a.example/info.aspx?FacilityID=1');
  const b = snapshotName('https://a.example/info.aspx?FacilityID=2');
  expect(a).toStartWith('a.example/info-aspx-facilityid-1-');
  expect(a).not.toBe(b);
});

describe('reportBody', () => {
  test('nothing to act on gives no report', () => {
    expect(
      reportBody({
        changed: [],
        dead: [],
        unchecked: [{ url: 'https://a.example/', sources, reason: 'HTTP 403' }],
      })
    ).toBeUndefined();
  });

  test('the title counts what there is to do', () => {
    const problem = { url: 'https://a.example/x', sources, reason: 'HTTP 404' };
    expect(
      reportTitle({ changed: [], dead: [problem], unchecked: [problem] })
    ).toBe('Check our park pages against the official ones: 1 dead link');
  });

  test('gives a site that refuses the check one line', () => {
    const refused = ['a', 'b'].map((page) => ({
      url: `https://town.example/${page}`,
      sources,
      reason: 'HTTP 403',
    }));
    const body = reportBody({
      changed: [],
      dead: [{ url: 'https://a.example/x', sources, reason: 'HTTP 404' }],
      unchecked: refused,
    });
    expect(body).toContain('- town.example: 2 links (HTTP 403)');
    expect(body).not.toContain('Changed pages');
  });

  test('another site cannot close the code block', () => {
    const body = reportBody({
      changed: [
        {
          url: 'https://a.example/p',
          sources,
          removed: ['Open 7-9'],
          added: ['``` @someone'],
        },
      ],
      dead: [],
      unchecked: [],
    });
    expect(body).toContain("- Open 7-9\n+ ''' @someone\n```");
    expect(body?.match(/```/g)).toHaveLength(2);
  });

  test('stays under the size of an issue', () => {
    const page = {
      url: 'https://a.example/p',
      sources,
      removed: Array(50).fill('x'.repeat(400)),
      added: [],
    };
    const body = reportBody({
      changed: Array(100).fill(page),
      dead: [],
      unchecked: [],
    });
    expect(body!.length).toBeLessThan(65_536);
    expect(body).toContain('(38 more lines)');
    expect(body).toContain('more changed pages do not fit here');
  });
});
