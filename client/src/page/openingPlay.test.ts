// The opening's player, run on a stand-in page: what stands between Begin and the film.
import assert from 'node:assert/strict';
import { afterEach, beforeEach, test, type TestContext } from 'node:test';
import { A_END } from './openingClock.ts';
import { Opening } from './opening.ts';
import type { Picture } from './openingPicture.ts';
import type { SoundHost } from './sound.ts';

const RATE = 100;
const settle = async () => {
  for (let turn = 0; turn < 30; turn++) await new Promise((done) => setImmediate(done));
};

/** The audio, its clock turned by hand: `asleep` does not start, as with a sound device that does not answer, until the
 *  test `wake`s it. */
class Audio {
  static asleep = false;
  static wake: () => void = () => undefined;
  static voices: { offset: number }[] = [];
  state = 'suspended';
  sampleRate = RATE;
  currentTime = 5;
  resume() {
    this.state = Audio.asleep ? 'suspended' : 'running';
    if (!Audio.asleep) return Promise.resolve();
    return new Promise<void>((done) => (Audio.wake = () => ((this.state = 'running'), done())));
  }
  createGain() {
    const still = () => undefined;
    const gain = { value: 0, cancelScheduledValues: still, setValueAtTime: still, linearRampToValueAtTime: still };
    return { gain, connect: still, disconnect: still };
  }
  createBufferSource() {
    const start = (_at: number, offset: number) => Audio.voices.push({ offset });
    return { start, stop: () => undefined, connect: () => undefined, disconnect: () => undefined };
  }
  decodeAudioData() {
    const pcm = new Float32Array(A_END * RATE);
    const size = { length: pcm.length, sampleRate: RATE, numberOfChannels: 1, duration: A_END };
    return Promise.resolve({ ...size, getChannelData: () => pcm });
  }
  close = () => Promise.resolve();
}

/** A decoder whose film arrives as `arrives` says each time it is asked for. */
function decoder(arrives: () => boolean) {
  let src = '';
  const video = {
    ...{ readyState: 0, seeking: false, currentTime: 0, paused: true, ended: false, playbackRate: 1 },
    error: null as { message: string } | null,
    get src() {
      return src;
    },
    set src(address: string) {
      src = address;
      [video.error, video.readyState] = arrives() ? [null, 4] : [{ message: 'the network dropped it' }, 0];
    },
    play: () => ((video.paused = false), Promise.resolve()),
    pause: () => (video.paused = true),
    addEventListener: () => undefined,
    removeAttribute: () => undefined,
    load: () => undefined,
  };
  return video;
}

function opened(test: TestContext, load: () => Promise<ArrayBuffer>, arrives = () => true, draws = () => true) {
  test.mock.timers.enable({ apis: ['setTimeout'] });
  const parts = new Map<string, Record<string, unknown>>();
  const part = (id: string) => {
    const none = () => undefined;
    const made = {
      hidden: ['hud', 'start', 'review'].includes(id),
      classList: { add: none, remove: none, toggle: none },
    };
    const deck = id === 'front' || id === 'back';
    const element = deck ? decoder(arrives) : { ...made, setAttribute: none, blur: none, getContext: () => null };
    if (!parts.has(id)) parts.set(id, element);
    return parts.get(id)!;
  };
  const shell = { querySelector: (id: string) => part(id.slice(1)), classList: { add() {}, remove() {} } };
  const page = {
    hidden: false,
    documentElement: {},
    defaultView: new EventTarget(),
    addEventListener() {},
    removeEventListener() {},
  };
  const [painted, ended, muted]: [number[], boolean[], boolean[]] = [[], [], []];
  const paint = (video: { currentTime: number }) => {
    if (!draws()) throw new Error('the graphics card takes no frame of a film');
    painted.push(video.currentTime);
  };
  const picture = { paint, close() {} };
  const adopted: unknown[] = [];
  const player = new Opening(
    page as unknown as Document,
    shell as unknown as HTMLElement,
    picture as unknown as Picture,
    (begun, quiet) => {
      ended.push(begun);
      muted.push(quiet);
    },
    { adopt: (audio: unknown) => adopted.push(audio) } as unknown as SoundHost,
    load,
  );
  const begin = async () => {
    (part('enter')['onclick'] as () => void)();
    await settle();
  };
  const wait = async (milliseconds: number) => {
    test.mock.timers.tick(milliseconds);
    await settle();
  };
  const plays = () => painted.length > 0 && part('entry')['hidden'] === true && !part('front')['paused'];
  return { player, page, part, begin, wait, plays, ended, muted, adopted };
}

const kept = { AudioContext: globalThis.AudioContext, requestAnimationFrame: globalThis.requestAnimationFrame };
beforeEach(() => {
  [Audio.asleep, Audio.voices] = [false, []];
  Object.assign(globalThis, { AudioContext: Audio, requestAnimationFrame: () => 0, cancelAnimationFrame: () => 0 });
});
afterEach(() => void Object.assign(globalThis, kept));

const score = () => Promise.resolve(new ArrayBuffer(8));

test('Begin plays the film with its score from the start', async (context) => {
  const { begin, plays, ended } = opened(context, score);
  await begin();
  assert.ok(plays());
  assert.deepEqual([Audio.voices, ended], [[{ offset: 0 }], []]);
});

test('a score still downloading holds the film up a moment at most, and joins it in its place', async (context) => {
  let arrive: (bytes: ArrayBuffer) => void = () => undefined;
  const { begin, wait, plays } = opened(context, () => new Promise((done) => (arrive = done)));
  let now = 40_000;
  context.mock.method(performance, 'now', () => now);
  await begin();
  await wait(2000);
  assert.ok(plays(), 'the film does not wait for the score');
  assert.deepEqual(Audio.voices, []);
  now += 12_000;
  arrive(new ArrayBuffer(8));
  await settle();
  assert.deepEqual(Audio.voices, [{ offset: 12 }]);
});

test('a score that cannot be had, or a sound device that never answers, leaves the film playing', async (context) => {
  for (const asleep of [false, true]) {
    context.mock.timers.reset();
    Audio.asleep = asleep;
    const { begin, wait, plays, ended } = opened(context, asleep ? score : () => Promise.reject(new Error('gone')));
    await begin();
    await wait(2000);
    assert.ok(plays());
    assert.deepEqual(ended, []);
  }
});

test('a film whose download drops is asked for again; the game starts without it only once that fails', async (context) => {
  let asked = 0;
  const once = opened(context, score, () => ++asked > 1);
  await once.begin();
  await once.wait(50);
  assert.ok(once.plays());
  assert.deepEqual(once.ended, []);
  context.mock.timers.reset();
  const never = opened(context, score, () => false);
  await never.begin();
  await never.wait(50);
  assert.deepEqual(never.ended, [false]);
});

test('the game starts without a film whose frames the graphics card stops taking', async (context) => {
  let next: () => void = () => undefined;
  globalThis.requestAnimationFrame = (then) => ((next = () => then(0)), 0);
  let taken = 3;
  const { begin, plays, ended } = opened(context, score, undefined, () => taken-- > 0);
  await begin();
  next();
  assert.ok(plays());
  assert.deepEqual(ended, []);
  next();
  assert.deepEqual(ended, [false]);
});

test('a film refused because the player looked at another tab as it loaded plays as they come back', async (context) => {
  const { player, page, part, begin, plays, ended } = opened(context, score);
  const video = part('front') as { play: () => Promise<void>; paused: boolean };
  const { play } = video;
  video.play = () => (page.hidden ? Promise.reject(new Error('background media was paused')) : play());
  page.hidden = true;
  await begin();
  assert.deepEqual(ended, [], 'the game does not start without its film');
  page.hidden = false;
  await (player as unknown as { show(): Promise<void> }).show();
  assert.ok(plays());
});

test('losing the audio clock with the film visible cannot strand the player before the title', async (context) => {
  let now = 40_000;
  context.mock.method(performance, 'now', () => now);
  const { player, begin, part, ended, wait } = opened(context, score);
  const film = player as unknown as { advance(): void; audio: Audio };
  await begin();
  film.audio.currentTime += 8;
  film.audio.state = 'interrupted';
  film.advance();
  now += 30_000;
  film.advance();
  assert.equal(part('front')['currentTime'], 38);
  film.audio.state = 'running';
  film.advance();
  assert.deepEqual(Audio.voices, [{ offset: 0 }, { offset: 38 }]);
  film.audio.currentTime += 32;
  film.audio.state = 'suspended';
  film.advance();
  assert.equal(part('skip')['hidden'], true);
  now += 5000;
  film.advance();
  assert.equal(part('start')['hidden'], false);
  (part('start')['onclick'] as () => void)();
  await wait(1000);
  assert.deepEqual(ended, [true]);
});

test('a rejected audio resume cannot keep the film behind the Resume prompt', async (context) => {
  const { player, page, begin, plays, part, adopted } = opened(context, score);
  const film = player as unknown as { hide(): void; show(): Promise<void>; audio: Audio };
  await begin();
  page.hidden = true;
  film.hide();
  film.audio.state = 'closed';
  film.audio.resume = () => Promise.reject(new Error('The audio device was lost'));
  page.hidden = false;
  await film.show();
  assert.ok(plays());
  assert.equal(Audio.voices.length, 1);
  Object.assign(player, { phase: 'title' });
  (part('start')['onclick'] as () => void)();
  assert.deepEqual(adopted, [], 'let the game open a working context on its next gesture');
});

test('a successful foreground retry dismisses the old video Resume prompt', async (context) => {
  const { player, page, part, begin, plays } = opened(context, score);
  const film = player as unknown as { hide(): void; show(): Promise<void> };
  await begin();
  const video = part('front') as { play: () => Promise<void> };
  const { play } = video;
  page.hidden = true;
  film.hide();
  page.hidden = false;
  video.play = () => Promise.reject(new Error('another gesture required'));
  await film.show();
  assert.equal(part('entry')['hidden'], false);
  assert.equal(part('label')['textContent'], 'Resume');
  page.hidden = true;
  film.hide();
  page.hidden = false;
  video.play = play;
  await film.show();
  assert.ok(plays());
});

test('sound that does not answer as the player comes back does not hold the film, and joins it when it does', async (context) => {
  const { player, page, begin, wait, plays } = opened(context, score);
  const film = player as unknown as { hide(): void; show(): Promise<void> };
  let now = 40_000;
  context.mock.method(performance, 'now', () => now);
  await begin();
  [Audio.asleep, page.hidden] = [true, true];
  film.hide();
  assert.ok(!plays());
  page.hidden = false;
  void film.show();
  await wait(2000);
  assert.ok(plays(), 'the film plays on');
  assert.equal(Audio.voices.length, 1, 'without its score');
  now += 12_000;
  Audio.wake();
  await settle();
  assert.deepEqual(Audio.voices.at(-1), { offset: 12 });
});

test('the sound turned off in the opening is off as the game starts, and turned on again, on', async (context) => {
  for (const presses of [0, 1, 2]) {
    context.mock.timers.reset();
    const { player, part, begin, wait, ended, muted } = opened(context, score);
    await begin();
    for (let press = 0; press < presses; press++) (part('mute')['onclick'] as (event: object) => void)({});
    (player as unknown as { phase: string }).phase = 'title';
    (part('start')['onclick'] as () => void)();
    await wait(1000);
    assert.deepEqual([ended, muted], [[true], [presses === 1]]);
  }
});

test('a pad alone reaches the game: A begins, B skips, and A at the title starts, each once a press', async (context) => {
  let buttons: number[] = [];
  const pad = () => ({
    connected: true,
    mapping: 'standard',
    axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, (_none, i) => ({ pressed: buttons.includes(i), value: 0 })),
  });
  Object.assign(globalThis.navigator, { getGamepads: () => [pad()] });
  context.after(() => Reflect.deleteProperty(globalThis.navigator, 'getGamepads'));
  const { player, part, plays, ended, wait } = opened(context, score);
  const hearPad = () => (player as unknown as { hearPad(): void }).hearPad();
  const press = async (button: number) => {
    buttons = [button];
    hearPad();
    hearPad();
    await settle();
    buttons = [];
    hearPad();
  };
  part('enter')['click'] = part('enter')['onclick'];
  await press(0);
  assert.ok(plays());
  const phase = () => (player as unknown as { phase: string }).phase;
  assert.equal(phase(), 'film');
  await press(1);
  assert.equal(part('skip')['hidden'], true, 'B skips');
  Object.assign(player, { phase: 'title' });
  await press(0);
  assert.equal(phase(), 'leaving');
  await wait(700);
  assert.deepEqual(ended, [true]);
});
