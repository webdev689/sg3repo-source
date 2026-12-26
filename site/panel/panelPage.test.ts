import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { moduleOf } from '../../server/bot/law/modules.ts';
import { defaults } from '../../server/bot/law/settings.ts';
import { FakeElement, boxFor, buttonsNamed, settle, withDocument } from './domForTests.ts';
import { BOT_ORIGIN, TOKEN_KEY } from './panelApi.ts';
import { startPanel } from './panelMain.ts';
import { skipToPanel } from './panelPage.ts';

const SOURCE = readFileSync(new URL('index.html', import.meta.url), 'utf8');
const HOME = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const HEADERS = readFileSync(new URL('../../server/site/_headers', import.meta.url), 'utf8');

/** The policy `_headers` gives the path `path` exactly. */
function policyAt(path: string): string {
  const rule =
    HEADERS.split(/\n(?=\S)/).find((each) => each.split('\n')[0] === path) ?? assert.fail(`no rule for ${path}`);
  return /Content-Security-Policy: (.+)/.exec(rule)?.[1] ?? assert.fail(`no policy for ${path}`);
}
const SERVER_A = '900000000000000001';
const SERVER_B = '900000000000000002';

/** A storage as a browser's. */
function memoryStorage(entries: Record<string, string> = {}) {
  const items = new Map(Object.entries(entries));
  return {
    items,
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  };
}

/**
 * The browser the panel starts in: this page's address with a hash that can be moved (a `hashchange` follows, as in
 * a browser), its storages, and the bot answering each path through `answer`. Every call is kept in `calls`; every
 * question the page asks is kept in `confirms.asked` and answered `confirms.answer`.
 */
function browser(hash: string, answer: (path: string, init: RequestInit) => unknown, token = '') {
  const listeners: Record<string, (event: { oldURL?: string; preventDefault?: () => void }) => void> = {};
  const calls: Array<{ method: string; path: string; auth: string; body: unknown }> = [];
  const confirms = { answer: true, asked: [] as string[] };
  const location = {
    origin: 'https://stargrim.com',
    pathname: '/panel/',
    hostname: 'stargrim.com',
    hash,
  };
  const window = {
    Event: globalThis.Event,
    addEventListener: (type: string, listener: (typeof listeners)[string]) => void (listeners[type] = listener),
    history: {
      replaceState: (_state: unknown, _title: string, url: string) =>
        void (location.hash = new URL(url, `${location.origin}${location.pathname}`).hash),
    },
    confirm: (question: string) => {
      confirms.asked.push(question);
      return confirms.answer;
    },
  };
  const fetch = async (url: string, init: RequestInit): Promise<Response> => {
    const path = url.replace(BOT_ORIGIN, '');
    const headers = (init.headers ?? {}) as Record<string, string>;
    const body: unknown = typeof init.body === 'string' ? JSON.parse(init.body) : init.body;
    calls.push({ method: init.method ?? 'GET', path, auth: headers.authorization ?? '', body });
    const held = await answer(path, init);
    return held instanceof Response ? held : new Response(JSON.stringify(held), { status: 200 });
  };
  // the storage every tab of the site shares, and this tab's own
  const shared = memoryStorage();
  const ownTab = memoryStorage(token ? { [TOKEN_KEY]: token } : {});
  const globals: { location: typeof location; [name: string]: unknown } = {
    location,
    window,
    fetch,
    localStorage: shared,
    sessionStorage: ownTab,
  };
  const move = (next: string): void => {
    const oldURL = `${location.origin}${location.pathname}${location.hash}`;
    location.hash = next;
    listeners.hashchange?.({ oldURL });
  };
  return { globals, calls, listeners, move, confirms, shared, ownTab };
}

const textOf = (root: FakeElement): string => root.textContent;

test('the panel is a page of the website, named in its foot as Discord bot, with its own sheet and script', () => {
  assert.match(HOME, /<nav aria-label="Footer">[\s\S]*<a href="\/panel\/">Discord bot<\/a>[\s\S]*<\/nav>/);
  assert.match(SOURCE, /<link rel="stylesheet" href="\.\/panel\.css" \/>/);
  assert.match(SOURCE, /<main id="main">[\s\S]*<div class="bot-panel" id="app" tabindex="-1">[\s\S]*<\/main>/);
  assert.match(SOURCE, /<meta name="referrer" content="no-referrer" \/>/, "a picture's host is not told the page");
  assert.equal([...SOURCE.matchAll(/<script\b/g)].length, 1, 'one script, its own');
  assert.match(SOURCE, /<script type="module" src="\.\/panelPage\.ts"><\/script>/);
  assert.doesNotMatch(
    SOURCE,
    /aria-live/,
    'a page redrawn whole is not read out whole: its status lines say what changed',
  );
});

test("the panel's policy is the website's but for the bot to talk to and pictures from https", () => {
  const part = (policy: string, name: string): string | undefined =>
    policy.split('; ').find((one) => one.startsWith(`${name} `));
  const panel = policyAt('/panel/');
  assert.equal(part(panel, 'script-src'), part(policyAt('/'), 'script-src'));
  assert.equal(part(panel, 'connect-src'), `connect-src 'self' ${BOT_ORIGIN}`);
  assert.equal(part(panel, 'img-src'), "img-src 'self' https:");
  for (const name of ['default-src', 'style-src', 'font-src', 'base-uri', 'form-action'])
    assert.equal(part(panel, name), part(policyAt('/'), name), name);
  assert.doesNotMatch(panel, /localhost|127\.0\.0\.1|http:|'unsafe/);
});

test("the skip link takes the focus to the panel and leaves the panel's hash alone", () =>
  withDocument(() => {
    const page = new FakeElement('body');
    const skip = new FakeElement('a');
    skip.setAttribute('class', 'skip');
    const app = new FakeElement('div');
    let focused = false;
    app.focus = () => void (focused = true);
    page.append(skip, app);
    const lookup = { querySelector: (name: string) => page.querySelector(name), getElementById: () => app };
    assert.equal(skipToPanel(lookup as unknown as Document), true);
    let stopped = false;
    skip.dispatchEvent({ type: 'click', preventDefault: () => void (stopped = true) });
    assert.deepEqual([stopped, focused], [true, true]);
    const empty = { querySelector: () => null, getElementById: () => null };
    assert.equal(skipToPanel(empty as unknown as Document), false);
  }));

test('signed out, the panel offers Discord and asks to come back to this page; the ticket it brings is traded', async () => {
  const token = 'T'.repeat(43);
  const world = browser('', (path) =>
    path === '/v1/auth/exchange' ? { token } : { user: { globalName: 'Mara' }, guilds: [], owner: false },
  );
  await withDocument(async () => {
    const root = new FakeElement('div');
    startPanel(root as unknown as HTMLElement);
    await settle();
    assert.deepEqual(Object.keys(world.listeners).sort(), ['beforeunload', 'hashchange']);
    const door = root.find((node) => node.tagName === 'A' && node.textContent === 'Sign in with Discord');
    const signIn = new URL(door?.attrs.href ?? '');
    assert.equal(`${signIn.origin}${signIn.pathname}`, `${BOT_ORIGIN}/v1/auth/discord`);
    assert.equal(signIn.searchParams.get('to'), 'https://stargrim.com/panel/');
    door?.click();
    // Discord's round trip comes back with a ticket in the hash: it is traded for a session, then the servers read
    world.move('#ticket=abc');
    await settle(10);
    const asked = world.calls.map((call) => `${call.method} ${call.path}`);
    assert.deepEqual(asked.slice(-2), ['POST /v1/auth/exchange', 'GET /v1/panel/me']);
    assert.equal(world.calls.at(-1)?.auth, `Bearer ${token}`);
    assert.match(textOf(root), /Signed in as Mara/);
    assert.match(textOf(root), /Your servers/);
    assert.equal(world.ownTab.items.get(TOKEN_KEY), token, "the session is kept in this tab's own storage");
    assert.equal(world.shared.items.size, 0, "and nothing of it where the site's other pages could read it");
  }, world.globals);
});

test('a tab whose storage the browser blocks trades no ticket, and the page says what sign-in needs', async () => {
  const world = browser('', () => ({ token: 'T'.repeat(43) }));
  const refuse = (): never => {
    throw new Error('denied');
  };
  world.globals.sessionStorage = { getItem: refuse, setItem: refuse, removeItem: refuse };
  await withDocument(async () => {
    const root = new FakeElement('div');
    startPanel(root as unknown as HTMLElement);
    await settle();
    root.find((node) => node.tagName === 'A' && node.textContent === 'Sign in with Discord')?.click();
    world.move('#ticket=abc');
    await settle();
    assert.deepEqual(world.calls, [], 'the ticket is never sent');
    assert.equal(
      root.find((node) => node.attrs.role === 'alert')?.textContent,
      'Your browser blocks site data: allow it here, then sign in again.',
    );
  }, world.globals);
});

test("an answer that comes back after the person moved on draws nothing, so one server's page never stands under another's address", async () => {
  let releaseA = (): void => {};
  const entry = (who: string) => ({
    id: 1,
    at: 1,
    actorName: who,
    actorId: '1',
    action: 'module.save',
    target: 'welcome',
  });
  const world = browser(
    `#g=${SERVER_A}&audit`,
    async (path) => {
      if (path === '/v1/panel/me') return { user: { username: 'ann' }, guilds: [] };
      if (path === `/v1/panel/g/${SERVER_A}/audit`) {
        await new Promise<void>((resolve) => (releaseA = resolve));
        return { entries: [entry('from server A')] };
      }
      return { entries: [entry('from server B')] };
    },
    'panel-token',
  );
  await withDocument(async () => {
    const root = new FakeElement('div');
    startPanel(root as unknown as HTMLElement);
    await settle();
    world.move(`#g=${SERVER_B}&audit`);
    await settle();
    assert.ok(
      root.find((node) => node.textContent === 'from server B'),
      'the page moved to is drawn',
    );
    releaseA();
    await settle();
    assert.ok(!root.find((node) => node.textContent === 'from server A'), 'the slow answer draws nothing');
    assert.ok(root.find((node) => node.textContent === 'from server B'));
  }, world.globals);
});

test("a module's page saves its settings with their revision, and the bot's refusal lands on its field", async () => {
  let refuse = false;
  const overview = {
    guild: { id: SERVER_A, name: 'Raum Station', icon: null, memberCount: 12 },
    level: 'owner',
    modules: [],
    channels: [{ id: '900000000000000030', name: 'general', type: 0, parentId: null, position: 1 }],
    roles: [],
    emojis: [],
  };
  const saved = {
    config: { panelGrants: [], accent: '#ffc880' },
    enabled: true,
    rev: 4,
    canEdit: true,
  };
  const world = browser(
    `#g=${SERVER_A}&m=core`,
    (path, init) => {
      if (path === '/v1/panel/me') return { user: { username: 'ann' }, guilds: [], owner: true };
      if (path === `/v1/panel/g/${SERVER_A}`) return overview;
      if (init.method === 'PUT' && refuse) {
        const refusal = { error: 'invalid', errors: [{ path: 'accent', message: 'Use a # and six hex digits.' }] };
        return new Response(JSON.stringify(refusal), { status: 400 });
      }
      if (init.method === 'PUT') return { rev: 5, config: saved.config, enabled: true };
      return saved;
    },
    'panel-token',
  );
  await withDocument(async () => {
    const root = new FakeElement('div');
    startPanel(root as unknown as HTMLElement);
    await settle(10);
    assert.match(textOf(root), /Bot settings/);
    buttonsNamed(root, 'Save')[0]?.click();
    await settle();
    const put = world.calls.find((call) => call.method === 'PUT');
    assert.equal(put?.path, `/v1/panel/g/${SERVER_A}/m/core`);
    assert.deepEqual(put?.body, { config: saved.config, enabled: true, rev: 4 });
    assert.ok(root.find((node) => node.attrs.role === 'status' && node.textContent === 'Saved.'));
    refuse = true;
    buttonsNamed(root, 'Save')[0]?.click();
    await settle();
    assert.equal(
      (world.calls.filter((call) => call.method === 'PUT').at(-1)?.body as { rev?: number } | undefined)?.rev,
      5,
      'the next save names the new revision',
    );
    const errors = root
      .querySelectorAll('.field-error')
      .map((node) => node.textContent)
      .filter(Boolean);
    assert.deepEqual(errors, ['Use a # and six hex digits.']);
  }, world.globals);
});

test("the server layout's page is its plan and its build, with no settings to save", async () => {
  const overview = {
    guild: { id: SERVER_A, name: 'Stargrim', icon: null, memberCount: 3 },
    level: 'owner',
    modules: [],
    channels: [],
    roles: [],
    emojis: [],
  };
  const plan = { rows: [{ part: 'Role', name: 'Moderator', state: 'Will be made' }] };
  const world = browser(
    `#g=${SERVER_A}&m=layout`,
    (path, init) => {
      if (path === '/v1/panel/me') return { user: { username: 'ann' }, guilds: [], owner: true };
      if (path === `/v1/panel/g/${SERVER_A}`) return overview;
      if (path.endsWith('/m/layout/v/plan')) return plan;
      if (init.method === 'POST') return { ok: true, message: 'Made 8 roles and 22 channels.' };
      return { config: {}, enabled: true, rev: 0, canEdit: true };
    },
    'panel-token',
  );
  await withDocument(async () => {
    const root = new FakeElement('div');
    startPanel(root as unknown as HTMLElement);
    await settle(10);
    assert.match(textOf(root), /Server layout/);
    assert.equal(buttonsNamed(root, 'Save').length, 0, 'nothing to save');
    assert.doesNotMatch(textOf(root), /Never saved/);
    buttonsNamed(root, 'Show')[0]?.click();
    await settle();
    assert.match(textOf(root), /Moderator.*Will be made/);
    buttonsNamed(root, 'Build the Stargrim layout')[0]?.click();
    await settle();
    assert.match(world.confirms.asked[0] ?? '', /changes nothing made or saved by hand/);
    const build = world.calls.find((call) => call.method === 'POST');
    assert.equal(build?.path, `/v1/panel/g/${SERVER_A}/m/layout/a/build`);
    assert.match(textOf(root), /Made 8 roles and 22 channels\./);
  }, world.globals);
});

test("the servers' list says how many Discord did not answer for, so a server left out is not taken for lost", async () => {
  let unchecked = 2;
  const guilds = [{ id: SERVER_A, name: 'Raum Station', level: 'moderator' }];
  const world = browser('', () => ({ user: { username: 'ann' }, guilds, unchecked }), 'panel-token');
  await withDocument(async () => {
    const root = new FakeElement('div');
    startPanel(root as unknown as HTMLElement);
    await settle();
    assert.match(textOf(root), /Raum Station.*Discord did not answer for 2 more servers\. Try again in a minute\./);
    unchecked = 0;
    world.move('#');
    await settle();
    assert.match(textOf(root), /Raum Station/);
    assert.doesNotMatch(textOf(root), /did not answer/);
  }, world.globals);
});

test('a sign-in that came back refused says why in words and clears the address', async () => {
  const world = browser('#error=denied', () => ({}));
  await withDocument(async () => {
    const root = new FakeElement('div');
    startPanel(root as unknown as HTMLElement);
    await settle();
    assert.equal(root.find((node) => node.attrs.role === 'alert')?.textContent, 'Discord sign-in was canceled.');
    assert.equal(world.globals.location.hash, '');
    world.move('#error=<b>made-up</b>');
    await settle();
    assert.equal(root.find((node) => node.attrs.role === 'alert')?.textContent, 'Sign-in did not finish. Try again.');
  }, world.globals);
});

test("a save the bot refuses for any other reason shows the bot's own words", async () => {
  const overview = {
    guild: { id: SERVER_A, name: 'Raum Station', icon: null, memberCount: 12 },
    level: 'owner',
    modules: [],
    channels: [],
    roles: [],
  };
  const saved = {
    config: { panelGrants: [], accent: '#ffc880' },
    enabled: true,
    rev: 4,
    canEdit: true,
  };
  const world = browser(
    `#g=${SERVER_A}&m=core`,
    (path, init) => {
      if (path === '/v1/panel/me') return { user: { username: 'ann' }, guilds: [] };
      if (path === `/v1/panel/g/${SERVER_A}`) return overview;
      if (init.method === 'PUT')
        return new Response(JSON.stringify({ error: 'stale', message: 'Someone saved this first.' }), { status: 409 });
      return saved;
    },
    'panel-token',
  );
  await withDocument(async () => {
    const root = new FakeElement('div');
    startPanel(root as unknown as HTMLElement);
    await settle(10);
    const save = buttonsNamed(root, 'Save')[0];
    save?.click();
    assert.equal(save?.disabled, true, 'one save at a time');
    await settle();
    assert.equal(save?.disabled, false);
    assert.ok(root.find((node) => node.attrs.role === 'status' && node.textContent === 'Someone saved this first.'));
  }, world.globals);
});

test('a page with changes not saved asks before it is left or signed out of, and stays where the person says no', async () => {
  const overview = {
    guild: { id: SERVER_A, name: 'Raum Station', icon: null, memberCount: 12 },
    level: 'owner',
    modules: [],
    channels: [],
    roles: [],
  };
  const saved = {
    config: { panelGrants: [], accent: '#ffc880' },
    enabled: true,
    rev: 4,
    canEdit: true,
  };
  const page = `#g=${SERVER_A}&m=core`;
  const world = browser(
    page,
    (path, init) => {
      if (path === '/v1/panel/me') return { user: { username: 'ann' }, guilds: [] };
      if (path === `/v1/panel/g/${SERVER_A}`) return overview;
      if (init.method === 'PUT') return { rev: 5, config: saved.config, enabled: true };
      return saved;
    },
    'panel-token',
  );
  await withDocument(async () => {
    const root = new FakeElement('div');
    startPanel(root as unknown as HTMLElement);
    await settle(10);
    const closingAsks = (): boolean => {
      let stopped = false;
      world.listeners.beforeunload?.({ preventDefault: () => void (stopped = true) });
      return stopped;
    };
    const colour = (): FakeElement | undefined => boxFor(root, 'Card color');
    assert.equal(closingAsks(), false, 'nothing changed: the tab closes without a question');
    colour()?.type('#123456');
    assert.equal(closingAsks(), true, 'a change not saved: the browser asks before the tab closes');
    buttonsNamed(root, 'Save')[0]?.click();
    await settle();
    assert.equal(closingAsks(), false, 'once saved, it does not');
    colour()?.type('#654321');
    world.confirms.answer = false;
    world.move('#');
    await settle();
    assert.deepEqual(world.confirms.asked, ['This page has changes that are not saved. Leave it?']);
    assert.equal(world.globals.location.hash, page, 'a no puts the address back');
    assert.equal(colour()?.value, '#654321', 'and the change is still there');
    buttonsNamed(root, 'Sign out')[0]?.click();
    await settle();
    assert.equal(world.confirms.asked.length, 2, 'signing out asks too');
    assert.ok(!world.calls.some((call) => call.path === '/v1/auth/logout'), 'and a no keeps the person signed in');
    assert.equal(colour()?.value, '#654321');
    world.confirms.answer = true;
    world.move('#');
    await settle(10);
    assert.equal(world.confirms.asked.length, 3);
    assert.match(textOf(root), /Your servers/, 'a yes leaves');
  }, world.globals);
});

/** What the bot answers for a server page, and for a module's page with its settings at their defaults. */
const OVERVIEW = {
  guild: { id: SERVER_A, name: 'Raum Station', icon: null, memberCount: 12 },
  level: 'owner',
  modules: [],
  channels: [],
  roles: [],
};
const savedOf = (moduleId: string) => ({
  config: defaults(moduleOf(moduleId)?.schema ?? assert.fail(moduleId)),
  enabled: true,
  rev: 0,
  canEdit: true,
});

test('a restart that answers after the owner moved on to a module leaves what they typed there', async () => {
  let release: ((answer: unknown) => void) | undefined;
  const world = browser(
    '',
    (path) => {
      if (path === '/v1/panel/me') return { user: { username: 'ann' }, owner: true, guilds: [] };
      if (path === '/v1/panel/gateway') return new Promise((resolve) => (release = resolve));
      return path === `/v1/panel/g/${SERVER_A}` ? OVERVIEW : savedOf('core');
    },
    'panel-token',
  );
  await withDocument(async () => {
    const root = new FakeElement('div');
    startPanel(root as unknown as HTMLElement);
    await settle();
    world.move(`#g=${SERVER_A}`);
    await settle(10);
    buttonsNamed(root, 'Restart')[0]?.click();
    world.move(`#g=${SERVER_A}&m=core`);
    await settle(10);
    boxFor(root, 'Card color')?.type('#123456');
    assert.ok(release, 'the restart is on its way');
    release({ ok: true });
    await settle(10);
    assert.equal(boxFor(root, 'Card color')?.value, '#123456');
  }, world.globals);
});

test("a table can be read again, an act that works reads the open ones again, and a save is told in the page's note", async () => {
  let state = 'Ends soon';
  let answers = true;
  const older = { rows: [{ prize: 'Second', state: 'Ended' }] };
  let late: ((answer: unknown) => void) | undefined;
  let slow = false;
  const listed = `/v1/panel/g/${SERVER_A}/m/giveaways/v/list`;
  const world = browser(
    `#g=${SERVER_A}&m=giveaways`,
    (path, init) => {
      if (path === '/v1/panel/me') return { user: { username: 'ann' }, guilds: [] };
      if (path === `/v1/panel/g/${SERVER_A}`) return OVERVIEW;
      if (path === listed) return { rows: [{ prize: 'First', state }], next: 'before=1' };
      if (path === `${listed}?before=1`) return slow ? new Promise((resolve) => (late = resolve)) : older;
      if (path.includes('/a/')) {
        if (!answers) return new Response(JSON.stringify({ ok: false, message: 'Not now.' }), { status: 400 });
        state = 'Ended';
        return { ok: true, message: 'Drawn: 1 winner.' };
      }
      return init.method === 'PUT' ? { ...savedOf('giveaways'), rev: 1 } : savedOf('giveaways');
    },
    'panel-token',
  );
  await withDocument(async () => {
    const root = new FakeElement('div');
    startPanel(root as unknown as HTMLElement);
    await settle(10);
    const press = async (name: string): Promise<void> => {
      buttonsNamed(root, name)[0]?.click();
      await settle();
    };
    const reads = (): number => world.calls.filter((call) => call.path.startsWith(listed)).length;
    const rows = (): string[] =>
      root.findAll((node) => node.tagName === 'TR' && node.children[0]?.tagName === 'TD').map(textOf);
    const end = moduleOf('giveaways')?.actions?.find((action) => action.id === 'end')?.label ?? assert.fail();
    await press(end);
    assert.equal(reads(), 0, 'a table no one opened is not read');
    state = 'Ends soon';
    await press('Show');
    await press('More');
    assert.deepEqual([rows().length, buttonsNamed(root, 'More').length], [2, 0]);
    await press('Refresh');
    assert.deepEqual([rows().length, reads()], [1, 3], 'read again from its start');
    assert.match(rows()[0] ?? '', /Ends soon/);
    await press(end);
    assert.match(rows()[0] ?? '', /Ended/);
    assert.deepEqual([rows().length, reads()], [1, 4]);
    slow = true;
    await press('More');
    await press(end);
    assert.ok(late, 'the older page is on its way');
    late(older);
    await settle();
    assert.deepEqual([rows().length, reads()], [1, 6], 'an older answer is not added to the table read since');
    answers = false;
    await press(end);
    assert.equal(reads(), 6, 'an act refused changes nothing to read');
    assert.match(textOf(root), /Never saved: these are the defaults\./);
    await press('Save');
    assert.doesNotMatch(textOf(root), /Never saved/);
    assert.match(textOf(root), /Last saved /);
  }, world.globals);
});

test('the audit log offers older entries only from a full page', async () => {
  const entries = (from: number, count: number) =>
    Array.from({ length: count }, (_entry, i) => ({ id: from - i, at: 1, actorId: '7', action: 'module.save' }));
  const world = browser(
    `#g=${SERVER_A}&audit`,
    (path) => {
      if (path === '/v1/panel/me') return { user: { username: 'ann' }, guilds: [] };
      return { entries: path.endsWith('?before=51') ? entries(50, 49) : entries(100, 50) };
    },
    'panel-token',
  );
  await withDocument(async () => {
    const root = new FakeElement('div');
    startPanel(root as unknown as HTMLElement);
    await settle(10);
    buttonsNamed(root, 'Older')[0]?.click();
    await settle(10);
    assert.equal(root.findAll((node) => node.tagName === 'TR').length, 50, 'the head and the last forty-nine');
    assert.deepEqual(buttonsNamed(root, 'Older'), []);
  }, world.globals);
});

test('a public leaderboard needs no sign-in, offers more while a page of a hundred comes back full, and says when it is not public', async () => {
  const rows = (from: number, count: number) =>
    Array.from({ length: count }, (_row, i) => ({ rank: from + i, name: `Sailor ${from + i}`, level: 3, xp: 120 }));
  const world = browser(`#lb=${SERVER_A}`, (path) => {
    if (path === `/v1/public/levels/${SERVER_A}?offset=0`)
      return { guild: { name: 'Raum Station' }, rows: rows(1, 100) };
    if (path === `/v1/public/levels/${SERVER_A}?offset=100`)
      return { guild: { name: 'Raum Station' }, rows: rows(101, 3) };
    return new Response(JSON.stringify({ error: 'board' }), { status: 404 });
  });
  await withDocument(async () => {
    const root = new FakeElement('div');
    startPanel(root as unknown as HTMLElement);
    await settle();
    const cellsOf = (rank: number): string[] | undefined =>
      root
        .findAll((node) => node.tagName === 'TR')
        .map((line) => line.children.map((cell) => cell.textContent))
        .find((cells) => cells[0] === String(rank));
    assert.equal(root.querySelector('h2')?.textContent, 'Raum Station: leaderboard');
    assert.deepEqual(cellsOf(1), ['1', 'Sailor 1', '3', '120']);
    assert.ok(!root.find((node) => node.textContent === 'Sign in with Discord'), 'no sign-in is asked for');
    const more = buttonsNamed(root, 'More')[0];
    assert.equal(more?.hidden, false, 'a full page: there may be more');
    more?.click();
    more?.click();
    await settle();
    assert.deepEqual(cellsOf(103), ['103', 'Sailor 103', '3', '120']);
    assert.equal(root.findAll((node) => node.tagName === 'TR').length, 104, 'the head and every row, each once');
    assert.equal(more?.hidden, true, 'fewer than a hundred: the last page');
    assert.deepEqual(
      world.calls.map((call) => call.path),
      [`/v1/public/levels/${SERVER_A}?offset=0`, `/v1/public/levels/${SERVER_A}?offset=100`],
    );
    world.move(`#lb=${SERVER_B}`);
    await settle();
    assert.equal(root.find((node) => node.attrs.role === 'status')?.textContent, 'This leaderboard is not public.');
    assert.equal(buttonsNamed(root, 'More')[0]?.hidden, true);
    world.move('#lb=not-a-server');
    await settle();
    assert.ok(
      root.find((node) => node.textContent === 'Sign in with Discord'),
      'only a server id opens a board',
    );
  }, world.globals);
});
