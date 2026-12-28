import assert from 'node:assert/strict';
import { test } from 'node:test';
import { UI_ENTER, UI_EXIT } from '../platform/uiMotion.ts';
import { activeControl, arrive, depart, fadeLine, steadyPage, turnMenu, turnPages, watchMotion } from './pageMotion.ts';
import { STYLE, visible } from './menuLook.ts';
import { STYLE as opening } from './openingLook.ts';

// An animation that lets tests send a stale completion event after a reversal.
class Clip {
  onfinish = () => {};
  oncancel = () => {};
  cancelled = false;
  cancel() {
    this.cancelled = true;
    this.oncancel();
  }
}

function scene() {
  const clips: { clip: Clip; duration: number; frames: Keyframe[] }[] = [];
  const env = { steady: false, system: false, hidden: false, opacity: '1', translate: 'none' };
  const made: HTMLElement[] = [];
  function leaf() {
    const element = {
      firstChild: {},
      childNodes: [],
      parentElement: null as HTMLElement | null,
      id: '',
      textContent: 'signal',
      hidden: false,
      inert: false,
      isConnected: true,
      offsetWidth: 200,
      offsetHeight: 80,
      offsetTop: 18,
      offsetLeft: 6,
      style: { cssText: '', setProperty() {} },
      closest: (match: string) => (match === '[inert]' ? element.inert : env.steady),
      attachShadow: () => ({ append() {} }),
      append() {},
      insertBefore() {},
      remove: () => (element.isConnected = false),
      ownerDocument: {
        get hidden() {
          return env.hidden;
        },
        createElement: leaf,
        defaultView: {
          matchMedia: () => ({ matches: env.system }),
          getComputedStyle: () => ({ display: 'grid', opacity: env.opacity, translate: env.translate }),
        },
      },
      animate(frames: Keyframe[], { duration }: { duration: number }) {
        const clip = new Clip();
        clips.push({ clip, duration, frames });
        return clip;
      },
    };
    const node = element as unknown as HTMLElement;
    made.push(node);
    return node;
  }
  return { clips, leaf, env, made };
}

test('the menu and envoy cover the edges of the canvas even on the first frame of their entrance', () => {
  for (const id of ['panel', 'envoy']) {
    const { clips, leaf } = scene();
    const shield = leaf();
    shield.id = id;
    arrive(shield);
    assert.equal(clips[0]!.frames[0]!.translate, undefined);
    assert.ok(Number(clips[0]!.frames[0]!.opacity) > 0);
    clips[0]!.clip.onfinish();
  }
});

test('motion changes settle the active tab, release the departing one and complete pending clears immediately', () => {
  for (const reason of ['device', 'system', 'background']) {
    const { clips, leaf, env } = scene();
    const a = leaf(),
      b = leaf(),
      line = leaf();
    const page = a.ownerDocument;
    Object.assign(b, { ownerDocument: page });
    Object.assign(line, { ownerDocument: page });
    let system = () => {},
      visibility = () => {};
    Object.assign(page, {
      body: { toggleAttribute: (_key: string, value: boolean) => (env.steady = value) },
      addEventListener: (_key: string, event: () => void) => (visibility = event),
    });
    watchMotion(page, {
      get matches() {
        return env.system;
      },
      addEventListener: (_key: string, event: () => void) => (system = event),
    } as unknown as MediaQueryList);
    b.hidden = true;
    turnPages([a, b], b);
    let clears = 0;
    fadeLine(line, () => clears++);
    assert.equal(clips.length, 3);
    if (reason === 'device') steadyPage(page, true);
    else if (reason === 'system') {
      env.system = true;
      system();
    } else {
      env.hidden = true;
      visibility();
    }
    assert.ok(clips.every(({ clip }) => clip.cancelled));
    assert.ok(a.hidden && !a.inert && !b.hidden);
    assert.equal(clears, 1);
    for (const { clip } of clips) clip.onfinish();
    assert.equal(clears, 1);
  }
});

test('a live tab takes the whole space immediately and rapid turns leave no stale hit targets', () => {
  const { clips, leaf } = scene();
  const a = leaf(),
    b = leaf(),
    third = leaf();
  const pages = [a, b, third];
  b.hidden = third.hidden = true;
  a.style.cssText = '--rows: 3';
  turnPages(pages, b);
  assert.deepEqual(
    clips.map(({ duration }) => duration),
    [UI_EXIT * 1000, UI_ENTER * 1000],
  );
  assert.ok(a.hidden && a.inert && !b.hidden);
  assert.equal(a.style.position, 'absolute');
  turnPages(pages, third);
  assert.ok(!a.inert && a.hidden && b.inert && !third.hidden);
  turnPages(pages, a);
  clips[0]!.clip.onfinish();
  assert.equal(a.style.cssText, '--rows: 3');
  assert.ok(!a.hidden && !a.inert);
  for (const { clip } of clips) clip.onfinish();
  assert.deepEqual(
    pages.map((part) => part.inert),
    [false, false, false],
  );
  const count = clips.length;
  turnPages(pages, a);
  assert.equal(clips.length, count, 'a refresh does not replay the entrance');
});

test('reversals pick up the current paint of an outgoing tab or a notice partway through arrival', () => {
  const { clips, leaf, env } = scene();
  const a = leaf(),
    b = leaf();
  b.hidden = true;
  turnPages([a, b], b);
  const current = { opacity: '0.81', translate: '-0.9px' };
  Object.assign(env, current);
  turnPages([a, b], a);
  assert.deepEqual(clips.at(-1)!.frames[0], current);
  const line = leaf();
  arrive(line);
  fadeLine(line, () => {});
  assert.deepEqual(clips.at(-1)!.frames[0], current);
  for (const { clip } of clips) clip.onfinish();
});

test('a later announcement survives a pending clear and the superseded finish event', () => {
  const { clips, leaf } = scene();
  const line = leaf();
  fadeLine(line, () => {
    line.textContent = '';
  });
  line.textContent = 'Reconnected';
  arrive(line);
  assert.ok(clips[0]!.clip.cancelled);
  clips[0]!.clip.onfinish();
  assert.equal(line.textContent, 'Reconnected');
  fadeLine(line, () => {
    line.textContent = '';
  });
  clips.at(-1)!.clip.onfinish();
  assert.equal(line.textContent, '');
});

test('a full screen retires into an inert layer, releases its ids, and is cleared on completion', () => {
  const { clips, leaf, made } = scene();
  const panel = leaf();
  panel.id = 'panel';
  Object.defineProperty(panel, 'parentElement', { value: leaf() });
  turnMenu(panel, '', 'welcome');
  turnMenu(panel, 'welcome', 'welcome');
  assert.equal(clips.length, 1);
  depart(panel);
  const [host, old] = made.slice(-2);
  assert.ok(host!.inert && old!.inert && !panel.inert);
  assert.ok(!activeControl(old!) && activeControl(panel));
  clips.at(-1)!.clip.onfinish();
  assert.equal(host!.isConnected, false);
  assert.equal(panel.isConnected, true);
});

test('device, system and background motion restrictions each bypass animations and delayed cleanup', () => {
  for (const key of ['steady', 'system', 'hidden'] as const) {
    const { env, clips, leaf } = scene();
    env[key] = true;
    const a = leaf(),
      b = leaf();
    b.hidden = true;
    arrive(a);
    turnPages([a, b], b);
    fadeLine(b, () => {
      b.textContent = '';
    });
    assert.ok(a.hidden && !a.inert && !b.hidden);
    assert.equal(b.textContent, '');
    assert.equal(clips.length, 0);
  }
});

test('opening and stage controls share two-way transitions and native dialogs keep top-layer dismissal', () => {
  for (const css of [opening, STYLE]) {
    assert.ok(css.includes('@starting-style'));
    assert.ok(css.includes('display ' + UI_ENTER + 's allow-discrete'));
    assert.ok(css.includes('transition-duration:' + UI_EXIT + 's'));
    assert.ok(css.includes('body[data-steady]'));
  }
  assert.ok(STYLE.includes('overlay ' + UI_EXIT + 's allow-discrete'));
  assert.ok(STYLE.includes('#stage #loading{translate:none!important}'));
  const button = scene().leaf();
  visible(button, false);
  assert.ok(button.inert && button.hidden);
  visible(button, true);
  assert.ok(!button.inert && !button.hidden);
});
