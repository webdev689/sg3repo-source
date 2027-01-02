import assert from 'node:assert/strict';
import { test } from 'node:test';
import { UI_ENTER, UI_EXIT } from '../platform/uiMotion.ts';
import { WORDS } from '../platform/words.ts';
import { NEWS_MS, Notice, type PlayerCard, PROMOTION_MS, type PromotionCard } from './notice.ts';

/** Just enough of a document for the notice: the one element it makes, its attributes, and what the page holds. */
function pageForNotice() {
  const attributes = new Map<string, string>();
  const line = {
    textContent: '',
    style: {} as Record<string, string>,
    setAttribute: (name: string, value: string) => attributes.set(name, value),
  };
  const held: unknown[] = [];
  const page = { createElement: () => line, body: { append: (element: unknown) => held.push(element) } };
  return { page: page as unknown as Document, line, attributes, held };
}

test('the status region stands in the page from the start, empty, so a screen reader knows it before it speaks', () => {
  const { page, line, attributes, held } = pageForNotice();
  new Notice(page);
  assert.deepEqual(held, [line]);
  assert.equal(attributes.get('role'), 'status');
  assert.equal(line.textContent, '');
});

test('a line shown replaces any before it, and is taken away only by its own name', () => {
  const { page, line } = pageForNotice();
  const notice = new Notice(page);
  notice.show('lost');
  notice.show('faulted');
  assert.equal(line.textContent, WORDS.faulted);
  notice.clear('lost');
  assert.equal(line.textContent, WORDS.faulted, 'a line shown after it stays');
  notice.clear('faulted');
  assert.equal(line.textContent, '');
});

test('news is shown a while, never over a line that says what stops the game', (context) => {
  context.mock.timers.enable({ apis: ['setTimeout'] });
  const { page, line } = pageForNotice();
  const notice = new Notice(page);
  notice.news('Rey wants to be friends');
  assert.equal(line.textContent, 'Rey wants to be friends');
  context.mock.timers.tick(60_000);
  assert.equal(line.textContent, '');
  notice.news('Rey wants to be friends');
  notice.news('');
  assert.equal(line.textContent, '', 'taken away as the menu opens');
  notice.news('Rey wants to be friends');
  notice.show('rejoining');
  assert.deepEqual([line.style.top, line.style.maxWidth], ['', ''], 'the line stands at the foot, not in the card');
  context.mock.timers.tick(60_000);
  notice.news('Sol wants to be friends');
  assert.equal(line.textContent, WORDS.rejoining);
  notice.clear('rejoining');
  assert.equal(line.textContent, 'Rey wants to be friends', 'what the line cut short is told once it is gone');
  context.mock.timers.tick(NEWS_MS);
  assert.equal(line.textContent, 'Sol wants to be friends', 'then what came under it');
});

test('news that comes while other news is up waits its turn, and none is left once the menu tells it', (context) => {
  context.mock.timers.enable({ apis: ['setTimeout'] });
  const { page, line } = pageForNotice();
  const notice = new Notice(page);
  notice.news('Rey wants to be friends');
  notice.news('Aboard Ben’s vessel, Night Heron.');
  assert.equal(line.textContent, 'Rey wants to be friends');
  context.mock.timers.tick(NEWS_MS);
  assert.equal(line.textContent, 'Aboard Ben’s vessel, Night Heron.');
  notice.news('Sol wants to be friends');
  notice.news('');
  context.mock.timers.tick(60_000);
  assert.equal(line.textContent, '');
});

function card(name: string, serial?: string, ready = false): PromotionCard {
  return {
    ...(serial && { serial }),
    ready,
    paint(line) {
      line.textContent = name;
    },
  };
}

test('promotions survive a blocking line and a Social clear, without hiding ordinary news', (context) => {
  context.mock.timers.enable({ apis: ['setTimeout'] });
  const { page, line } = pageForNotice();
  const notice = new Notice(page);
  notice.promote([card('commander'), card('soldier'), card('weapon')]);
  notice.news('Friend joined');
  notice.news('');
  assert.equal(line.textContent, 'commander');
  context.mock.timers.tick(PROMOTION_MS);
  assert.equal(line.textContent, 'soldier');
  notice.show('rejoining');
  context.mock.timers.tick(PROMOTION_MS * 5);
  assert.equal(line.textContent, WORDS.rejoining);
  notice.clear('rejoining');
  assert.equal(line.textContent, 'soldier');
  notice.news('Aboard');
  context.mock.timers.tick(PROMOTION_MS);
  assert.equal(line.textContent, 'weapon');
  context.mock.timers.tick(PROMOTION_MS);
  assert.equal(line.textContent, 'Aboard');
  context.mock.timers.tick(NEWS_MS);
  assert.equal(line.textContent, '');
});

test('a Workshop purchase retires only the superseded prompts, and changing slots clears promotion cards', (context) => {
  context.mock.timers.enable({ apis: ['setTimeout'] });
  const { page, line } = pageForNotice();
  const notice = new Notice(page);
  notice.promote([card('ready A', 'g1', true), card('ready B', 'g2', true)]);
  notice.promote([card('A upgraded', 'g1')]);
  assert.equal(line.textContent, 'ready B');
  context.mock.timers.tick(PROMOTION_MS);
  assert.equal(line.textContent, 'A upgraded');
  notice.news('Crew invitation');
  notice.promote([]);
  assert.equal(line.textContent, 'Crew invitation');
});

test('an upgrade shows over an ordinary update and returns it to the queue', (context) => {
  context.mock.timers.enable({ apis: ['setTimeout'] });
  const { page, line } = pageForNotice();
  const notice = new Notice(page);
  notice.news('Aboard');
  notice.promote([card('Horizon level 10', 'g1')]);
  assert.equal(line.textContent, 'Horizon level 10');
  context.mock.timers.tick(PROMOTION_MS);
  assert.equal(line.textContent, 'Aboard');
});

/** Let the test control visibility, the presentation clock, and even a stuck or very late browser animation. */
function timedScene() {
  const { page, line } = pageForNotice();
  let hidden = false;
  let visibility = () => {};
  let open = false;
  const clips: {
    frames: Keyframe[];
    duration: number;
    onfinish?: () => void;
    oncancel?: () => void;
    cancel: () => void;
  }[] = [];
  const props = new Map<string, string>();
  Object.assign(line.style, { setProperty: (key: string, value: string) => props.set(key, value) });
  Object.assign(page, {
    addEventListener: (key: string, listener: () => void) => {
      if (key === 'visibilitychange') visibility = listener;
    },
    defaultView: {
      matchMedia: () => ({ matches: false }),
      getComputedStyle: () => ({ opacity: '1', translate: 'none' }),
    },
  });
  Object.defineProperty(page, 'hidden', { get: () => hidden });
  Object.assign(line, {
    ownerDocument: page,
    isConnected: true,
    closest: () => null,
    showPopover: () => {
      open = true;
    },
    matches: () => open,
    animate: (frames: Keyframe[], { duration }: { duration: number }) => {
      const clip: (typeof clips)[number] = { frames, duration, cancel: () => clip.oncancel?.() };
      clips.push(clip);
      return clip;
    },
  });
  Object.defineProperty(line, 'popover', {
    get: () => (open ? 'manual' : null),
    set: (mode: string | null) => {
      if (!mode) open = false;
    },
  });
  return {
    line,
    notice: new Notice(page),
    clips,
    props,
    open: () => open,
    hidden: (value: boolean) => {
      hidden = value;
      visibility();
    },
  };
}

test('each card pops up and away, releases the top layer on deadline and ignores a stalled or stale animation', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { notice, line, clips, open } = timedScene();
  notice.promote([card('soldier'), card('commander')]);
  const out = UI_EXIT * 1000;
  assert.equal(clips[0]!.duration, UI_ENTER * 1000);
  for (const [i, subject] of ['soldier', 'commander'].entries()) {
    assert.equal(line.textContent, subject);
    assert.ok(open());
    t.mock.timers.tick(PROMOTION_MS - out - 1);
    assert.equal(clips.length, i * 2 + 1);
    t.mock.timers.tick(1);
    const leaving = clips.at(-1)!;
    assert.equal(leaving.duration, out);
    assert.match(String(leaving.frames.at(-1)!.transform), /translateY\(-.+scale/);
    assert.equal(leaving.frames.at(-1)!.opacity, 0);
    t.mock.timers.tick(out);
    leaving.onfinish?.();
    assert.equal(line.textContent, i === 0 ? 'commander' : '');
  }
  assert.ok(!open());
  assert.equal(line.style.padding, '0');
  notice.news('back on deck');
  for (const clip of clips) clip.onfinish?.();
  assert.equal(line.textContent, 'back on deck');
});

test('returning to a card after a hidden tab or a warning spends only its remaining visible time', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 0 });
  t.mock.method(performance, 'now', () => Date.now());
  const { notice, line, hidden, props, open } = timedScene();
  notice.promote([card('Hinge')]);
  t.mock.timers.tick(2400);
  hidden(true);
  assert.equal(props.get('--pr-play'), 'paused');
  t.mock.timers.tick(60000);
  hidden(false);
  assert.equal(props.get('--pr-play'), 'running');
  t.mock.timers.tick(1200);
  notice.show('lost');
  t.mock.timers.tick(30000);
  assert.ok(!open());
  notice.clear('lost');
  assert.equal(props.get('--pr-delay'), '-3600ms');
  t.mock.timers.tick(PROMOTION_MS - 3600 - 1);
  assert.equal(line.textContent, 'Hinge');
  t.mock.timers.tick(1);
  assert.equal(line.textContent, '');
  assert.ok(!open());
});

test('a warning, background transition or slot change during departure cannot resurrect that card', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  for (const cause of ['warning', 'background', 'slot']) {
    const { notice, line, hidden, clips, open } = timedScene();
    notice.promote([card('first'), card('next')]);
    t.mock.timers.tick(PROMOTION_MS - 20);
    const exit = clips.at(-1)!;
    if (cause === 'warning') notice.show('rejoining');
    else if (cause === 'background') hidden(true);
    else notice.promote([]);
    exit.onfinish?.();
    assert.ok(!open());
    if (cause === 'warning') {
      assert.equal(line.textContent, WORDS.rejoining);
      notice.clear('rejoining');
    } else if (cause === 'background') {
      t.mock.timers.tick(PROMOTION_MS * 3);
      assert.equal(line.textContent, '');
      hidden(false);
    }
    exit.onfinish?.();
    assert.equal(line.textContent, cause === 'slot' ? '' : 'next');
    t.mock.timers.tick(PROMOTION_MS);
    assert.ok(!open());
  }
});

test('a broken card cannot pin the live region, and a background payout waits for the player', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { notice, line, hidden, open } = timedScene();
  hidden(true);
  notice.promote([
    {
      ready: false,
      paint() {
        throw Error('no picture');
      },
    },
    card('service'),
  ]);
  t.mock.timers.tick(60000);
  assert.equal(line.textContent, '');
  hidden(false);
  assert.equal(line.textContent, 'service');
  t.mock.timers.tick(PROMOTION_MS);
  assert.ok(!open());
  assert.equal(line.textContent, '');
});

function invitation(name: string) {
  return {
    data: { kind: 'social', requests: [{ name, action: 'company' }] },
    paint(line, data) {
      if (data.kind === 'social') line.textContent = data.requests.map((ask) => ask.name).join(' ');
    },
  } satisfies PlayerCard;
}

function preparation(phase: 'course' | 'planning' | 'locked' | 'ready' | 'departing', seconds: number | null = null) {
  return {
    data: {
      kind: 'mission',
      phase,
      by: 'Harrow',
      level: 3,
      site: 'High Kite',
      world: 'Kestrel',
      mode: 'open',
      hint: '',
      seconds,
    },
    paint(line, data) {
      if (data.kind === 'mission' && data.phase !== 'pads') line.textContent = data.phase + (data.seconds ?? '');
    },
  } satisfies PlayerCard;
}

test('player cards slide down from above the safe area and leave through the same edge without capturing input', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { notice, clips, line, open, props } = timedScene();
  notice.news('Invite', invitation('Rey'));
  assert.equal(line.textContent, 'Rey');
  assert.equal(open(), false);
  assert.equal(line.style.pointerEvents, 'none');
  assert.equal(clips[0]?.duration, UI_ENTER * 1000);
  assert.match(String(clips[0]?.frames[0]?.translate), /-100% - var\(--news-top\)/);
  assert.equal(props.get('--pr-duration'), NEWS_MS - UI_EXIT * 1000 + 'ms');
  t.mock.timers.tick(NEWS_MS - UI_EXIT * 1000);
  const exit = clips.at(-1)!;
  assert.equal(exit.duration, UI_EXIT * 1000);
  assert.deepEqual(exit.frames.at(-1), clips[0]?.frames[0]);
  t.mock.timers.tick(UI_EXIT * 1000);
  assert.equal(line.textContent, '');
  notice.news('Other');
  exit.onfinish?.();
  assert.equal(line.textContent, 'Other');
});

test('one current call interrupts an invitation, loses stale plans and updates the clock without another entrance', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { notice, clips, line, hidden } = timedScene();
  notice.news('Invite', invitation('Cal'));
  notice.news('Prep', preparation('planning'));
  assert.equal(line.textContent, 'planning');
  notice.show('rejoining');
  notice.news('Locked', preparation('locked'));
  hidden(true);
  notice.news('Ready', preparation('ready', 30));
  notice.amend('mission', preparation('ready', 24).data);
  notice.clear('rejoining');
  hidden(false);
  assert.equal(line.textContent, 'ready24');
  const count = clips.length;
  t.mock.timers.tick(NEWS_MS + 1000);
  notice.amend('mission', preparation('ready', 14).data);
  assert.equal(line.textContent, 'ready14');
  assert.equal(clips.length, count);
  notice.amend('mission', null);
  assert.equal(line.textContent, 'Cal');
  notice.news('');
  assert.equal(line.textContent, '');
  notice.amend('mission', preparation('ready', 12).data);
  assert.equal(line.textContent, '');
});

test('a withdrawal removes only the matching requests on screen or behind a promotion', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { notice, line } = timedScene();
  const group = invitation('Rey');
  group.data.requests.push({ name: 'Ada', action: 'company' });
  notice.news('Invitations', group);
  assert.equal(line.textContent, 'Rey Ada');
  notice.amend('social', invitation('Ada').data);
  assert.equal(line.textContent, 'Ada');
  notice.promote([card('Commander level')]);
  notice.amend('social', null);
  notice.news('Prep', preparation('planning'));
  assert.equal(line.textContent, 'Commander level');
  t.mock.timers.tick(PROMOTION_MS);
  assert.equal(line.textContent, 'planning');
  notice.amend('mission', null);
  assert.equal(line.textContent, '');
});

test('a covered HUD holds requests and clock changes while ordinary lines can still speak', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { notice, line, props, clips } = timedScene();
  notice.cover(true);
  notice.area({ top: 105, start: 280, end: 680 });
  notice.news('Invite', invitation('Rey'));
  assert.equal(line.textContent, '');
  notice.news('');
  notice.news('Planning', preparation('planning'));
  assert.equal(line.textContent, 'Planning', 'only the words of a plan, never its card');
  t.mock.timers.tick(30_000);
  clips.at(-1)?.onfinish?.();
  assert.equal(line.textContent, '');
  notice.news('System message');
  assert.equal(line.textContent, 'System message');
  t.mock.timers.tick(NEWS_MS + 1000);
  notice.news('Ready', preparation('ready', 12));
  notice.amend('mission', preparation('ready', 8).data);
  notice.cover(false);
  assert.equal(line.textContent, 'ready8');
  assert.equal(props.get('--news-top'), '105px');
  notice.cover(true);
  assert.equal(line.textContent, '');
  notice.amend('mission', null);
  notice.cover(false);
  assert.equal(line.textContent, '');
});

test('a card with unavailable artwork can still be read as ordinary news', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { notice, line } = timedScene();
  notice.news('Read this', {
    data: invitation('Ada').data,
    paint() {
      throw new Error('offline');
    },
  });
  assert.equal(line.textContent, 'Read this');
  notice.amend('social', null);
  assert.equal(line.textContent, '');
});

test('a countdown preempts an ordinary line on uncover, even after a warning, then lets it finish', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 0 });
  t.mock.method(performance, 'now', () => Date.now());
  const { notice, line, clips } = timedScene();
  notice.cover(true);
  notice.news('System message');
  t.mock.timers.tick(2000);
  notice.news('Ready', preparation('ready', 12));
  assert.equal(line.textContent, 'System message');
  notice.show('rejoining');
  notice.amend('mission', preparation('ready', 4).data);
  notice.clear('rejoining');
  assert.equal(line.textContent, 'System message');
  notice.cover(false);
  assert.equal(line.textContent, 'ready4');
  notice.amend('mission', null);
  assert.equal(line.textContent, 'System message');
  t.mock.timers.tick(NEWS_MS - 2000);
  clips.at(-1)?.onfinish?.();
  assert.equal(line.textContent, '');
});

test('cancelling a live or queued countdown releases the following invitation on the normal deadline', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  for (const covered of [false, true]) {
    const { notice, line, props } = timedScene();
    notice.cover(covered);
    notice.news('Ready', preparation('ready', 30));
    notice.news('Invite', invitation('Rey'));
    notice.amend('mission', preparation('locked').data);
    notice.cover(false);
    assert.equal(line.textContent, 'locked');
    assert.equal(props.get('--pr-duration'), NEWS_MS - UI_EXIT * 1000 + 'ms');
    t.mock.timers.tick(NEWS_MS);
    assert.equal(line.textContent, 'Rey');
    notice.news('');
  }
});

test('opening Social clears invitations but preserves the live Company clock behind the menu', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { notice, line } = timedScene();
  notice.news('Invite', invitation('Rey'));
  notice.news('Ready', preparation('ready', 30));
  notice.news('');
  notice.cover(true);
  notice.news('');
  notice.amend('mission', preparation('ready', 21).data);
  assert.equal(line.textContent, '');
  notice.cover(false);
  assert.equal(line.textContent, 'ready21');
  notice.amend('mission', null);
  assert.equal(line.textContent, '');
});

test('withdrawing a friend request never removes a namesake or leaves the wrong badge', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { notice, line } = timedScene();
  const human = { action: 'friend', name: 'Pike' } as const;
  const pilot = { ...human, pilot: 'p7' };
  notice.news('Requests', {
    data: { kind: 'social', requests: [pilot, human] },
    paint(place, news) {
      if (news.kind === 'social') place.textContent = news.requests.map((row) => row.pilot ?? 'player').join(' ');
    },
  });
  assert.equal(line.textContent, 'p7 player');
  notice.amend('social', { kind: 'social', requests: [human] });
  assert.equal(line.textContent, 'player');
  notice.amend('social', { kind: 'social', requests: [pilot] });
  assert.equal(line.textContent, '');
});

test('withdrawing one Union offer leaves the other active and queued offers intact', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { notice, line } = timedScene();
  for (const tag of ['LAKE', 'TIDE', 'FIRE'])
    notice.news(tag, {
      data: { kind: 'union', tag },
      paint(place, data) {
        if (data.kind === 'union') place.textContent = data.tag;
      },
    });
  assert.equal(line.textContent, 'LAKE');
  notice.amend('union', null, 'TIDE');
  assert.equal(line.textContent, 'LAKE');
  notice.amend('union', null, 'LAKE');
  assert.equal(line.textContent, 'FIRE');
  notice.amend('union', null);
  assert.equal(line.textContent, '');
});

test('a menu never hides that the Company goes: the words show over it, and the card waits for it to close', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { notice, line, clips } = timedScene();
  notice.cover(true);
  notice.news('Ready in 30', preparation('ready', 30));
  assert.equal(line.textContent, 'Ready in 30');
  notice.amend('mission', preparation('ready', 27).data);
  assert.equal(line.textContent, 'Ready in 30', 'a tick is not told again');
  notice.news('System message');
  notice.news('Going', preparation('departing', 3));
  assert.equal(line.textContent, 'Going', 'the newer call waits for neither the older nor what came between');
  notice.cover(false);
  assert.equal(line.textContent, 'departing3');
  t.mock.timers.tick(NEWS_MS);
  assert.equal(line.textContent, 'System message');
  t.mock.timers.tick(NEWS_MS);
  clips.at(-1)?.onfinish?.();
  assert.equal(line.textContent, '', 'neither line of words comes back after the card');
  notice.cover(true);
  notice.news('Ready in 9', preparation('ready', 9));
  notice.amend('mission', null);
  notice.cover(false);
  clips.at(-1)?.onfinish?.();
  assert.equal(line.textContent, '', 'a call withdrawn under the menu leaves with it');
});

test('a course is told through the jump it explains', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { notice, line } = timedScene();
  notice.news('Pike set a course for Kestrel.', preparation('course'));
  assert.equal(line.textContent, 'course');
  notice.cover(true);
  assert.equal(line.textContent, 'Pike set a course for Kestrel.');
  notice.cover(false);
  assert.equal(line.textContent, 'course');
});

test('opening the menu keeps a Union offer nobody has seen, as only the Union hall answers it', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { notice, line } = timedScene();
  notice.cover(true);
  notice.news('[LAKE] invited you', {
    data: { kind: 'union', tag: 'LAKE' },
    paint: (place) => (place.textContent = 'LAKE'),
  });
  notice.news('');
  notice.cover(false);
  assert.equal(line.textContent, 'LAKE');
});

test('a plan that changes on screen keeps the time it has left', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 0 });
  t.mock.method(performance, 'now', () => Date.now());
  const { notice, line, props } = timedScene();
  notice.news('Prep', preparation('planning'));
  t.mock.timers.tick(4000);
  notice.amend('mission', { ...preparation('planning').data, site: 'Low Kite' });
  assert.equal(props.get('--pr-delay'), '-4000ms');
  t.mock.timers.tick(NEWS_MS - 4000);
  assert.equal(line.textContent, '');
});
