import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Run } from '../mission/run.ts';
import { setFrame, type Frame } from '../mission/scene/frame.ts';
import { edges, REF_SCREEN, screenOf, type Screen } from '../mission/scene/screen.ts';
import { spot, touchButtons } from '../mission/scene/touch.ts';
import type { InputEvent, Pad } from '../platform/input.ts';
import type { MenuSaid, Prefs, ScoreCommand, View } from '../platform/messages.ts';
import type { MissionAct, MissionEvent, MissionFile, MissionState, Step } from '../rules/mission.ts';
import { controls, hear, stick } from './controls.ts';
import { Shell } from './shell.ts';

const PREFS: Prefs = { steady: false, assist: true, story: false, volume: 0.78, sens: 1, saver: false };
const LOOK = { face: 0, skin: 2, hair: 1, beard: 1, color: 1, headset: 1, outfit: 1 };
const GUN = { name: 'Claret', icon: 5, mag: 24, feed: 'Fused rounds' };
const KIT = {
  guns: { Crimson: GUN, Jovian: GUN, Saturnian: GUN, Dorset: GUN, Gatling: { ...GUN, name: 'Gatling' } },
  options: { outfit: ['Flight suit', 'Salvage coat'] },
};
const VIEW = { width: 1536, height: 864, ratio: 2 };

const fileOf = (fields: Partial<MissionFile> = {}): MissionFile => ({
  version: 3,
  seenVault: false,
  tags: 0,
  alias: 'Kestrel',
  look: LOOK,
  origin: 4,
  path: 1,
  starter: 'Crimson',
  pledge: null,
  planet: 'Raum',
  save: 'search',
  cleared: false,
  ...fields,
});

/** A run at `step`, as the rules would give it, with only what the shell reads. */
const runAt = (step: Step, fields: Partial<MissionState> = {}): MissionState =>
  ({
    step,
    t: 3,
    age: 1,
    paused: false,
    dead: false,
    action: 'idle',
    ammo: { Crimson: 20 },
    gun: 'Crimson',
    p: { x: 0, z: 0, y: 1.6, yaw: 0.5, pitch: 0, hp: 90, stam: 100, tired: false },
    host: [],
    sites: [],
    note: null,
    wave: 0,
    ordnance: 'locked',
    frags: 0,
    respawn: 'search',
    aim: 0,
    profile: fileOf(),
    saved: null,
    ...fields,
  }) as unknown as MissionState;

const scene = (step: Step, prev: Step): MissionEvent => ({ kind: 'scene', step, prev });

/** Whether `got` is `want`, each number to within float rounding. */
function near(got: readonly number[] | null, want: readonly number[], what?: string): void {
  assert.ok(got && got.length === want.length && got.every((n, i) => Math.abs(n - want[i]!) < 1e-12), what);
}

/** A shell whose asks of the page and the game are kept, its run made at `step`. */
function shellAt(step: Step, fields: Partial<MissionState> = {}, online = true) {
  const said: MenuSaid[] = [];
  const score: ScoreCommand[] = [];
  const asked: string[] = [];
  const answers: (string | null)[] = [];
  const shell = new Shell(
    {
      menus: (menu) => said.push(menu),
      score: (command) => score.push(command),
      lock: (want) => asked.push(`lock ${want}`),
      film: (play) => asked.push(`film ${play}`),
      portrait: () => asked.push('portrait'),
      pauseActor: () => asked.push('actor'),
      account: !online
        ? null
        : (alias, _password, returning) => {
            asked.push(`${returning ? 'signIn' : 'register'} ${alias}`);
            return Promise.resolve(answers.shift() ?? null);
          },
      rejoin: () => asked.push('rejoin'),
      arms: (skin) => asked.push(`arms ${skin}`),
    },
    PREFS,
    KIT,
  );
  shell.made(runAt(step, fields), []);
  shell.initialized = true;
  const clear = () => [said, score, asked].forEach((kept) => (kept.length = 0));
  return { shell, said, score, asked, answers, clear };
}

const key = (name: string, down = true, repeat = false): InputEvent => ({
  kind: 'key',
  code: '',
  key: name,
  down,
  repeat,
});
const pointer = (
  phase: 'down' | 'move' | 'up',
  type: string,
  x: number,
  y: number,
  button = 0,
  id = 1,
): InputEvent => ({
  kind: 'pointer',
  phase,
  id,
  type,
  button,
  x,
  y,
});
const padOf = (pressed: number[] = [], axes: number[] = [0, 0, 0, 0]): Pad => {
  const all = [...Array(17).keys()].map((i) => pressed.includes(i));
  return { standard: true, buttons: all.map(Number), pressed: all, axes };
};

/** Binds the frame the touch controls read, as the last paint left it on `screen`. */
function painted(shell: Shell, screen: Screen = REF_SCREEN): void {
  const run = { ...shell.run, fx: [], dead: 0 } as unknown as Run;
  setFrame({ run, profile: shell.profile, touches: shell.touches, frozen: false, screen } as unknown as Frame);
}

test('a scene cues the score, sets the skip button, the practice keys and the canvas, and opens its menu', () => {
  const { shell, said, score, asked, clear } = shellAt('crossing');
  clear();
  shell.stepped(runAt('title'), [scene('title', 'title')]);
  assert.deepEqual(score, [{ kind: 'cue', name: 'title' }]);
  assert.deepEqual(said, [
    { kind: 'skip', label: null },
    { kind: 'practice', shown: true, pad: false },
    { kind: 'playing', where: 'title' },
  ]);
  assert.deepEqual(asked, ['film true']);
  clear();
  shell.stepped(runAt('account'), [scene('account', 'crossing')]);
  assert.equal(shell.route, 'account');
  assert.deepEqual(said.at(-1), {
    kind: 'menu',
    menu: { kind: 'account', storable: true, online: true },
    prefs: PREFS,
  });
  clear();
  shell.stepped(runAt('survey'), [scene('survey', 'account')]);
  assert.equal(shell.route, '', 'a new step closes the form');
  assert.deepEqual(said.slice(0, 2), [
    { kind: 'menu', menu: null, prefs: PREFS },
    { kind: 'skip', label: 'scene' },
  ]);
  assert.deepEqual(asked, ['film false'], 'the survey pauses the film');
  clear();
  shell.stepped(runAt('search'), [scene('search', 'radio')]);
  assert.deepEqual(asked, ['arms 2']);
  assert.deepEqual(said.at(-1), { kind: 'playing', where: 'raum' });
});

test("the run's hooks: a sound with a voice plays, the crossing's end pauses the film, the end and a defeat open their menus", () => {
  const { shell, said, score, asked, clear } = shellAt('search');
  clear();
  shell.stepped(runAt('search'), [
    { kind: 'fx', name: 'tag1', pan: -0.4, voice: 'tag1' },
    { kind: 'fx', name: 'silent', pan: 0, voice: null },
    { kind: 'announce', text: 'Tag recovered.' },
    { kind: 'save', profile: '{}' },
    { kind: 'cross' },
  ]);
  assert.deepEqual(score, [{ kind: 'fx', voice: 'tag1', pan: -0.4 }]);
  assert.deepEqual(said, [{ kind: 'announce', text: 'Tag recovered.' }]);
  assert.deepEqual(asked, ['film false']);
  clear();
  shell.stepped(runAt('search', { dead: true }), [{ kind: 'defeat' }]);
  assert.deepEqual(said, [{ kind: 'menu', menu: { kind: 'defeat', respawn: 'search' }, prefs: PREFS }]);
  clear();
  shell.stepped(runAt('meeting', { paused: true }), [{ kind: 'finish' }]);
  assert.equal(shell.route, 'complete');
  assert.deepEqual(said.at(-1), {
    kind: 'menu',
    menu: { kind: 'complete', tags: 0, practice: false },
    prefs: PREFS,
  });
});

test("keys between ticks are the next tick's acts, taken once; a key held repeats no act", () => {
  const { shell } = shellAt('search');
  hear(shell, [key('e'), key('e', true, true), key('R'), key('1'), key('Tab')], VIEW);
  assert.deepEqual(shell.take(), { acts: ['use', 'reload', 'primary', 'switch'] });
  assert.deepEqual(shell.take(), {}, 'taken once');
  hear(shell, [{ kind: 'wheel', dx: 0, dy: 40 }], VIEW);
  assert.deepEqual(shell.take(), { acts: ['switch'] }, 'the wheel switches in play');
});

test('acts past what the room takes in one tick, 256 bytes of JSON, wait for the next; one alone is taken', () => {
  const { shell } = shellAt('search');
  const asked = Array.from({ length: 60 }, (_unused, index): MissionAct => (index % 2 ? 'use' : 'reload'));
  for (const act of asked) shell.act(act);
  const first = shell.take().acts ?? [];
  assert.ok(JSON.stringify(first).length <= 256 && JSON.stringify([...first, 'use']).length > 256);
  assert.deepEqual([...first, ...(shell.take().acts ?? [])], asked, 'the rest, in order, the tick after');
  shell.act({ account: 'x'.repeat(300) });
  assert.equal(shell.take().acts?.length, 1);
});

test('Meta coming up lets every key go, as macOS sends no keyup for a key let go while Cmd is down', () => {
  const { shell } = shellAt('search');
  hear(shell, [key('w'), key('d')], VIEW);
  assert.equal(controls(shell, null).z, 1);
  hear(shell, [key('Meta', false)], VIEW);
  assert.deepEqual([controls(shell, null).x, controls(shell, null).z], [0, 0]);
});

test("the title's keys: Enter begins the crossing, V and B the practices, Escape nothing", () => {
  const { shell, score, asked, said, clear } = shellAt('title');
  clear();
  hear(shell, [key('Escape'), key('Enter')], VIEW);
  assert.deepEqual(shell.take(), { acts: ['begin'] });
  assert.deepEqual(score, [{ kind: 'volume', level: 0.78 }]);
  hear(shell, [key('v')], VIEW);
  assert.deepEqual(shell.take(), { acts: ['practiceVault'] });
  assert.deepEqual(asked, ['film false']);
  clear();
  hear(shell, [key('b')], VIEW);
  assert.deepEqual(shell.take(), { acts: ['throwDrill'] });
  assert.deepEqual(asked, ['film false', 'arms 2']);
  assert.deepEqual(said, [
    {
      kind: 'announce',
      text: 'Throw drill. G throws a frag grenade. Choose Gatling on the wrist, then press Q to throw.',
    },
  ]);
  hear(shell, [pointer('down', 'touch', 300, 200)], VIEW);
  assert.deepEqual(shell.take(), { acts: ['begin'] }, 'a press on the title starts it');
});

test('a run joined again goes on through the crossing only from the campaign, never from the title or practice', () => {
  assert.equal(shellAt('title').shell.goesOn, false);
  assert.equal(shellAt('search').shell.goesOn, true);
  assert.equal(shellAt('vault', { profile: fileOf({ practice: true, save: 'vault' }) }).shell.goesOn, false);
  const drill = fileOf({ practice: true, drill: true });
  assert.equal(shellAt('search', { profile: drill }).shell.goesOn, false, 'the throw drill');
});

test('Escape pauses at once, lets the pointer go and opens the pause menu; Escape again resumes', () => {
  const { shell, said, score, asked, clear } = shellAt('search');
  hear(shell, [{ kind: 'lock', held: true }], VIEW);
  clear();
  hear(shell, [key('Escape')], VIEW);
  assert.equal(shell.paused, true, 'paused before the tick that applies it');
  assert.equal(shell.playable(), false);
  assert.deepEqual(asked, ['lock false', 'actor']);
  assert.equal(said.at(-1)?.kind, 'menu');
  assert.equal(shell.route, 'paused');
  assert.deepEqual(score, [{ kind: 'pause', paused: true }]);
  shell.action('p');
  assert.equal(shell.paused, false);
  assert.equal(shell.route, '');
  assert.deepEqual(shell.take(), { acts: ['pause', 'pause'] }, 'the two pauses cancel on the one tick');
  hear(shell, [key('Escape')], VIEW);
  assert.deepEqual(shell.take(), { acts: ['pause'] });
  shell.stepped(runAt('search', { paused: true }), []);
  assert.equal(shell.paused, true, 'the run took the pause');
});

test('the page hidden pauses a step in play, but not the orbit', () => {
  const { shell, score } = shellAt('search');
  shell.shown(true);
  assert.equal(shell.paused, true);
  assert.deepEqual(score.at(-1), { kind: 'pause', paused: true });
  const orbit = shellAt('orbit');
  orbit.shell.shown(true);
  assert.equal(orbit.shell.paused, false);
});

test('a solo campaign names its pilot in the current room without requesting credentials or rejoining', async () => {
  const { shell, said, asked, clear } = shellAt('crossing', {}, false);
  shell.stepped(runAt('account'), [scene('account', 'crossing')]);
  assert.deepEqual(said.at(-1), {
    kind: 'menu',
    menu: { kind: 'account', storable: true, online: false },
    prefs: PREFS,
  });
  clear();
  shell.choose({ kind: 'signIn', alias: 'Orion', password: 'ignored1' });
  shell.choose({ kind: 'register', alias: 'Orion', password: 'ignored1' });
  await Promise.resolve();
  assert.deepEqual(shell.take(), {});
  shell.choose({ kind: 'localPilot', alias: 'Orion_17' });
  assert.deepEqual(shell.take(), { acts: [{ account: 'Orion_17' }] });
  assert.deepEqual(asked, []);
});

test('a solo callsign cannot be submitted online or outside registration', () => {
  for (const { shell, clear, asked } of [shellAt('account'), shellAt('search', {}, false)]) {
    clear();
    shell.choose({ kind: 'localPilot', alias: 'Orion_17' });
    assert.deepEqual(shell.take(), {});
    assert.deepEqual(asked, []);
  }
});

test("the account form's entry: refused, the accounts' words go back; taken, the alias is the run's; signed in, the room is joined again", async () => {
  const { shell, said, asked, answers, clear } = shellAt('account');
  clear();
  answers.push('That callsign is taken.');
  shell.choose({ kind: 'register', alias: 'Kestrel', password: 'hunter22' });
  await Promise.resolve();
  await Promise.resolve();
  assert.deepEqual(said, [{ kind: 'accountRefused', why: 'That callsign is taken.' }]);
  assert.deepEqual(shell.take(), {});
  shell.choose({ kind: 'signIn', alias: 'Kestrel', password: 'hunter22' });
  await Promise.resolve();
  await Promise.resolve();
  assert.deepEqual(shell.take(), { acts: [{ account: 'Kestrel' }] });
  assert.deepEqual(asked, ['register Kestrel', 'signIn Kestrel', 'rejoin']);
});

test("the forms' changes are kept until they are confirmed, and confirmed as acts", () => {
  const { shell } = shellAt('history');
  shell.choose({ kind: 'history', origin: 2, path: 3 });
  assert.equal(shell.profile?.origin, 2);
  shell.choose({ kind: 'resumeSearch' });
  assert.deepEqual(shell.take(), { acts: [{ history: { origin: 2, path: 3 } }] });
  const create = shellAt('create');
  create.shell.choose({ kind: 'look', look: { ...LOOK, hair: 4 } });
  create.shell.choose({ kind: 'confirmLook' });
  assert.deepEqual(create.shell.take(), { acts: [{ look: { ...LOOK, hair: 4 } }] });
});

test("a change of the run's settings is an act; the volume only the score's", () => {
  const { shell, score, clear } = shellAt('search');
  clear();
  shell.heardPrefs({ ...PREFS, volume: 0.5 });
  assert.deepEqual(shell.take(), {});
  shell.heardPrefs({ ...PREFS, volume: 0.5, story: true });
  assert.deepEqual(shell.take(), { acts: [{ options: { assist: true, story: true, steady: false } }] });
  assert.deepEqual(score, [
    { kind: 'volume', level: 0.5 },
    { kind: 'volume', level: 0.5 },
  ]);
});

test('speech volume stays on the page, even when muted or set to zero at startup', () => {
  const { shell, score } = shellAt('title');
  shell.heardPrefs({ ...PREFS, speech: 0 });
  shell.begin();
  assert.deepEqual(shell.take(), { acts: ['begin'] });
  shell.heardPrefs({ ...PREFS, speech: 0.3 });
  shell.action('u');
  shell.action('u');
  assert.deepEqual(shell.take(), {});
  assert.deepEqual(score, [
    { kind: 'volume', level: 0.78, speech: 0 },
    { kind: 'volume', level: 0.78, speech: 0 },
    { kind: 'volume', level: 0.78, speech: 0.3 },
    { kind: 'volume', level: 0, speech: 0.3 },
    { kind: 'volume', level: 0.78, speech: 0.3 },
  ]);
});

test('only the resolved caption speaks, once through pause and once again on a new run', () => {
  const { shell, score } = shellAt('radio', { age: 1, t: 4 });
  const calls = () => score.filter((cmd) => cmd.kind === 'blurb');
  const first = calls()[0]!;
  assert.equal(first.line?.speaker, 'Venn');
  assert.equal(first.line?.text, 'Search Four, come in. Kestrel, can you hear me?');
  assert.equal(first.line.text, shell.run?.note?.text);
  assert.ok(Math.abs(first.offset - 0.35) < 1e-6);
  shell.stepped(runAt('radio', { age: 1, t: 4, paused: true }), []);
  shell.stepped(runAt('radio', { age: 1.1, t: 4.1 }), [{ kind: 'announce', text: 'Venn · Old radio' }]);
  assert.deepEqual(calls(), [first]);
  const stop = { kind: 'blurb', line: null, offset: 0 };
  shell.made(runAt('radio', { age: 1, t: 4 }), []);
  assert.deepEqual(calls(), [first, stop, first]);
  shell.stepped(runAt('wake'), [scene('wake', 'radio')]);
  shell.stepped(runAt('wake'), []);
  assert.deepEqual(calls(), [first, stop, first, stop]);
});

test('raising the wrist interrupts the caption, lowering it rejoins at its current position', () => {
  const { shell, score } = shellAt('siege', { age: 1, t: 21 });
  shell.action('m');
  shell.stepped(runAt('siege', { age: 2, t: 22 }), []);
  shell.action('m');
  shell.stepped(runAt('siege', { age: 3, t: 23 }), []);
  shell.stepped(runAt('siege', { age: 4, t: 24, dead: true }), []);
  const voices = score.filter((cmd) => cmd.kind === 'blurb');
  assert.deepEqual(
    voices.map(({ line, offset }) => [line?.speaker, offset]),
    [
      ['Venn', 1],
      [undefined, 0],
      ['Venn', 3],
      [undefined, 0],
    ],
  );
});

test('the keys held are the tick’s controls', () => {
  const { shell } = shellAt('search');
  hear(shell, [key('w'), key('d'), key('Shift'), key('k'), key('j'), key('ArrowLeft')], VIEW);
  assert.deepEqual(controls(shell, null), { x: 1, z: 1, turn: -1, tilt: 0, sprint: true, aim: true, fire: true });
  hear(shell, [key('w', false), { kind: 'blur' }], VIEW);
  assert.deepEqual(controls(shell, null), { x: 0, z: 0, turn: 0, tilt: 0, sprint: false, aim: false, fire: false });
});

test("the mouse turns the look the next tick takes: locked, by its motion; a drag, by the pointer's way", () => {
  const { shell, asked } = shellAt('search');
  hear(shell, [pointer('down', 'mouse', 10, 10)], VIEW);
  assert.deepEqual(asked, ['lock true'], 'a press in play asks for the lock');
  assert.equal(shell.held, true);
  hear(shell, [{ kind: 'move', x: 30, y: 0, dx: 99, dy: 99 }], VIEW);
  const drag = 0.0023;
  near(shell.look, [0.5 + 20 * drag, 10 * drag], 'unlocked, the pointer moved 20 right and 10 up');
  shell.take();
  hear(
    shell,
    [
      { kind: 'lock', held: true },
      { kind: 'move', x: 0, y: 0, dx: 100, dy: 0 },
    ],
    VIEW,
  );
  near(shell.look, [0.5 + 100 * drag, 0], 'locked, by its motion');
  hear(shell, [{ kind: 'move', x: 0, y: 0, dx: 600, dy: 20 }], VIEW);
  near(shell.look, [0.5 + 100 * drag, 0], 'a jump past 610 pixels is the browser’s, not the mouse’s');
  near(shell.take().look ?? null, [0.5 + 100 * drag, 0]);
  assert.equal(shell.look, null, 'taken once');
});

test('a stick past its dead zone, on its curve', () => {
  assert.equal(stick(0.14), 0);
  assert.equal(stick(1), 1);
  assert.equal(stick(-0.575), -stick(0.575));
  near([stick(0.575)], [0.5 ** 1.42]);
});

test('the pad: its sticks and triggers held, each button pressed once, and its keys at the title', () => {
  const { shell } = shellAt('search');
  const held = controls(shell, padOf([6, 7, 10], [0.575, -1, 1, 0]));
  assert.deepEqual(held, { x: stick(0.575), z: 1, turn: 0.52, tilt: 0, sprint: true, aim: true, fire: true });
  assert.equal(shell.padMode, true);
  assert.equal(shell.take().fire, true, 'the trigger press reaches the first step');
  controls(shell, padOf([0]));
  controls(shell, padOf([0]));
  controls(shell, padOf([12]));
  assert.deepEqual(shell.take(), { acts: ['use'] });
  assert.equal(shell.wrist.focus, 'orbitals');
  controls(shell, padOf([1]));
  shell.wrist.advance(0.1, shell.run!, true, true);
  controls(shell, padOf([9]));
  assert.equal(shell.route, 'paused', 'Start pauses');
  const title = shellAt('title');
  controls(title.shell, padOf([3]));
  assert.deepEqual(title.shell.take(), { acts: ['practiceVault'] });
  assert.deepEqual(title.said.at(-1), { kind: 'practice', shown: true, pad: true }, 'its keys are named for the pad');
});

test('the trigger held through the Bulwark’s wake does not fire until it is let go', () => {
  const { shell } = shellAt('boss');
  shell.stepped(runAt('awaken'), [scene('awaken', 'vault')]);
  shell.stepped(runAt('boss'), [scene('boss', 'awaken')]);
  assert.equal(controls(shell, padOf([7])).fire, false);
  controls(shell, padOf([]));
  assert.equal(controls(shell, padOf([7])).fire, true);
});

test('a finger: the left steers, the right turns, a button presses its key, the pause button pauses', () => {
  const { shell } = shellAt('search');
  painted(shell);
  hear(shell, [pointer('down', 'touch', 80, 287, 0, 1), pointer('move', 'touch', 80 + 34, 287 - 52, 0, 1)], VIEW);
  const held = controls(shell, null);
  assert.equal(shell.touchMode, true);
  assert.deepEqual([held.x, held.z, held.sprint], [1, 1, true], 'pushed up past 51 pixels, it sprints');
  hear(shell, [pointer('down', 'touch', 689, 302, 0, 2)], VIEW);
  assert.equal(controls(shell, null).fire, true, 'FIRE held');
  hear(shell, [pointer('move', 'touch', 694, 302, 0, 2)], VIEW);
  near(shell.look, [0.5 + 5 * 0.0055, 0], 'and the finger on it turns');
  hear(shell, [pointer('up', 'touch', 694, 302, 0, 2)], VIEW);
  assert.equal(controls(shell, null).fire, false);
  hear(shell, [pointer('down', 'touch', 639, 353, 0, 3)], VIEW);
  assert.deepEqual(shell.take().acts, ['reload'], 'R');
  hear(shell, [pointer('down', 'touch', 733, 79, 0, 4)], VIEW);
  assert.equal(shell.paused, true, 'II');
});

test('a canvas with no size yet places no finger, so none turns the look by NaN', () => {
  const { shell } = shellAt('search');
  painted(shell);
  const unsized = { width: 0, height: 0, ratio: 2 };
  hear(shell, [pointer('down', 'touch', 600, 200, 0, 1), pointer('move', 'touch', 640, 180, 0, 1)], unsized);
  assert.equal(shell.touches.size, 0);
  assert.equal(shell.look, null);
  assert.deepEqual(shell.take(), {});
});

test('on every screen a finger where a control is drawn takes that control', () => {
  const shapes: View[] = [
    { width: 1280, height: 720, ratio: 1 },
    { width: 2532, height: 1170, ratio: 3, safe: [0, 47, 21, 47] },
    { width: 2048, height: 1536, ratio: 2, safe: [24, 0, 20, 0] },
    { width: 2560, height: 1080, ratio: 1 },
  ];
  for (const view of shapes) {
    const shape = `${view.width}×${view.height}`;
    const { shell } = shellAt('search');
    const screen = screenOf(view);
    painted(shell, screen);
    const moved = edges(screen);
    // A place on the layer where the page hears it, in CSS pixels.
    const css = ([x, y]: readonly [number, number]): [number, number] => [
      (x * view.width) / view.ratio / screen.width,
      (y * view.height) / view.ratio / screen.height,
    ];
    const spotOf = (k: string) => css(spot(touchButtons().find((b) => b[4] === k)!));
    const [x, y] = spotOf('fire');
    hear(shell, [pointer('down', 'touch', x, y, 0, 2)], view);
    assert.equal(controls(shell, null).fire, true, `FIRE on ${shape}`);
    hear(shell, [pointer('down', 'touch', ...spotOf('r'), 0, 3)], view);
    assert.deepEqual(shell.take().acts, ['reload'], `R on ${shape}`);
    const stick = css([80 + moved.l, 287 + moved.b]);
    hear(shell, [pointer('down', 'touch', ...stick, 0, 1)], view);
    assert.equal(shell.touches.get(1)?.k, 'move', `the stick on ${shape}`);
    hear(shell, [pointer('down', 'touch', ...css([screen.width * 0.6, screen.height * 0.4]), 0, 5)], view);
    assert.equal(shell.touches.get(5)?.k, 'turn', `right of the middle turns on ${shape}`);
    hear(shell, [pointer('down', 'touch', ...spotOf('pause'), 0, 4)], view);
    assert.equal(shell.paused, true, `II on ${shape}`);
  }
});

test('jump and crouch act once from a key, gamepad or touch while sprint remains held', () => {
  const { shell } = shellAt('breach');
  hear(shell, [key('w'), key('Shift'), key(' '), key(' ', true, true), key('C')], VIEW);
  assert.deepEqual(shell.take().acts, ['jump', 'crouch']);
  const held = controls(shell, null);
  assert.equal(held.sprint, true);
  assert.equal(held.aim || held.fire, false);
  const buttons = padOf([4, 10, 11], [0, -1, 0, 0]);
  assert.equal(controls(shell, buttons).sprint, true);
  controls(shell, buttons);
  assert.deepEqual(shell.take().acts, ['jump', 'crouch']);
  const touch = shellAt('breach').shell;
  painted(touch);
  hear(touch, [pointer('down', 'touch', 80, 287, 0, 1), pointer('move', 'touch', 80, 220, 0, 1)], VIEW);
  for (const [i, k] of [' ', 'c', 'e'].entries()) {
    const button = touchButtons().find((b) => b[4] === k)!;
    hear(touch, [pointer('down', 'touch', ...spot(button), 0, i + 2)], VIEW);
  }
  assert.equal(controls(touch, null).sprint, true);
  assert.deepEqual(touch.take().acts, ['jump', 'crouch', 'use']);
});

test('a second trigger can fire through held sights on desktop, touch and gamepad', () => {
  const { shell } = shellAt('breach');
  painted(shell);
  for (const type of ['mouse', 'touch'] as const) {
    const aim = type === 'touch' ? 0 : 2;
    const id = type === 'touch' ? 2 : 1;
    hear(shell, [pointer('down', type, 713, 231, aim, 1)], VIEW);
    assert.equal(controls(shell, null).aim, true);
    hear(shell, [pointer('down', type, 689, 302, 0, id)], VIEW);
    const input = { ...controls(shell, null), ...shell.take() };
    assert.equal(input.aim && input.fire, true);
    hear(shell, [pointer('up', type, 689, 302, 0, id)], VIEW);
    const after = { ...controls(shell, null), ...shell.take() };
    assert.equal(after.aim && !after.fire, true);
    hear(shell, [pointer('up', type, 713, 231, aim, 1)], VIEW);
    assert.equal(controls(shell, null).aim, false);
  }
  const pressed = controls(shell, padOf([6, 7]));
  shell.take();
  const off = controls(shell, padOf([6]));
  assert.ok(pressed.aim && pressed.fire && off.aim && !off.fire);
});

test('a click shorter than a worker frame is taken for just one tick and blur cancels it', () => {
  const { shell } = shellAt('breach');
  painted(shell);
  const tap = [pointer('down', 'mouse', 80, 80), pointer('up', 'mouse', 80, 80)];
  const input = () => ({ ...controls(shell, null), ...shell.take() });
  hear(shell, [pointer('down', 'mouse', 80, 80, 2), ...tap], VIEW);
  const shot = input();
  assert.ok(shot.aim && shot.fire);
  assert.equal(input().fire, false);
  hear(shell, [...tap, { kind: 'blur' }], VIEW);
  const clear = input();
  assert.ok(!clear.aim && !clear.fire);
});

test('wrist takes both mouse buttons off the weapon, mutes only on U and hands inventory to the pause menu', () => {
  const { shell, asked } = shellAt('breach');
  painted(shell);
  const run = shell.run!,
    wrist = shell.wrist;
  hear(
    shell,
    [{ kind: 'lock', held: true }, pointer('down', 'mouse', 310, 240, 2), pointer('down', 'mouse', 310, 240), key('M')],
    VIEW,
  );
  assert.equal(wrist.focus, 'map');
  assert.equal(shell.prefs.volume, PREFS.volume);
  assert.ok(asked.includes('lock false'));
  assert.deepEqual(shell.take(), {});
  assert.equal(controls(shell, null).fire, false);
  assert.equal(controls(shell, null).aim, false);
  hear(shell, [key('u'), key('Enter')], VIEW);
  assert.equal(shell.prefs.volume, 0);
  assert.equal(wrist.zoom, true);
  for (let i = 0; i < 5; i++) wrist.advance(0.1, run, true, false);
  assert.equal(wrist.progress, 1);

  hear(shell, [key('i')], VIEW);
  assert.equal(shell.route, 'paused');
  assert.equal(wrist.active, false);
  assert.deepEqual(shell.take(), { acts: ['pause'] });
  shell.stepped(runAt('breach', { paused: true }), []);
  shell.choose({ kind: 'turnCommander', direction: 1 });
  assert.equal(asked.at(-1), 'actor');
  shell.choose({ kind: 'packAction', action: 'secondary' });
  assert.equal(shell.route, 'paused');
  shell.choose({ kind: 'packAction', action: 'reload' });
  assert.deepEqual(shell.take(), { acts: ['pause', 'reload'] });
  assert.equal(shell.route, '');
  assert.equal(controls(shell, null).fire, false);
});
test('ordinary movement has no dodge command for keyboard, pad or touch', () => {
  const { shell } = shellAt('boss');
  painted(shell);
  hear(shell, [key('f')], VIEW);
  controls(shell, padOf([1]));
  assert.deepEqual(shell.take(), {});
  assert.equal(
    touchButtons().some((b) => b[4] === 'f'),
    false,
  );
});
test('selecting an objective on glass persists on its own deck, orbital touches never leak fire', () => {
  const { shell } = shellAt('breach', {
    sites: [-26, 26].map((x) => ({ x, z: -24, linked: false, progress: 0, radius: 2.8, alerted: false })),
  });
  painted(shell);
  const run = shell.run!,
    wrist = shell.wrist;
  const touch = (x: number, y: number) =>
    hear(shell, [pointer('down', 'touch', x, y), pointer('up', 'touch', x, y)], VIEW);
  touch(384, 24);
  wrist.advance(0.1, run, true, true);
  assert.equal(wrist.progress, 1);
  touch(589, 139);
  assert.equal(wrist.tracked(run), 1);
  touch(220, 132);
  assert.equal(wrist.zoom, true);

  touch(564, 228);
  assert.equal(wrist.focus, 'orbitals');
  assert.equal(wrist.slot, 1);
  touch(580, 313);
  assert.equal(wrist.raised, true, 'support is locked');
  touch(689, 49);
  wrist.advance(0.01, run, true, true);
  assert.equal(wrist.active, false);
  assert.equal(wrist.tracked(run), 1);
  assert.equal(wrist.tracked(runAt('survivors')), -1);
  assert.deepEqual(shell.take(), {});
  assert.equal(shell.touches.size, 0);
});

test('pad moves focus within one projection, damage and checkpoint changes cancel arming', () => {
  const { shell } = shellAt('pad', { support: orbitalState([false, true, true, false]) });
  const run = shell.run!,
    wrist = shell.wrist;
  painted(shell);
  controls(shell, padOf([8]));
  wrist.advance(0.1, run, true, false);
  controls(shell, padOf([5]));
  assert.equal(wrist.focus, 'orbitals');
  controls(shell, padOf([13]));
  assert.equal(wrist.slot, 2);
  controls(shell, padOf([0]));
  assert.equal(wrist.raised, false);
  assert.equal(wrist.advance(0.1, { ...run, hurt: 1 }, true, false), null);
  assert.equal(wrist.active, false);
  assert.equal(wrist.input('o', { ...run, hurt: 1 }), false);
  for (const stage of ['pad', 'siege'] as const) {
    wrist.input('o', run);
    wrist.input('down', run);
    wrist.input('enter', run);
    assert.equal(wrist.advance(0.01, { ...run, step: stage }, true, true), stage === 'pad' ? 'selectStrike' : null);
  }
  assert.equal(wrist.input('m', runAt('orbit')), false);
  assert.equal(wrist.input('m', runAt('breach', { action: 'frag' })), false);
});
function orbitalState(available: boolean[], selected: 0 | 1 | 2 | 3 = 0) {
  return {
    available,
    selected,
    cooldown: [0, 0, 0, 0],
    strikes: 2,
    flight: null,
    crate: null,
    impact: null,
    target: null,
  };
}
test('orbital key focuses the beacon controls, arming and casting use two distinct inputs', () => {
  const available = [true, false, false, false];
  const { shell } = shellAt('throw', { support: orbitalState(available) });
  const wrist = shell.wrist;
  hear(shell, [key('o')], VIEW);
  assert.equal(wrist.focus, 'orbitals');
  assert.equal(wrist.advance(0, shell.run!, true, true), null);
  hear(shell, [key('Enter')], VIEW);
  assert.equal(wrist.advance(0, shell.run!, true, true), 'selectGatling');
  assert.deepEqual(shell.take(), {});
  shell.stepped(runAt('throw', { ordnance: 'ready', support: orbitalState(available, 1) }), []);
  hear(shell, [key('q'), key('q', true, true)], VIEW);
  assert.deepEqual(shell.take(), { acts: ['ordnance'] });
  assert.equal(wrist.active, false);
});
test('orbital hotkey is safe when unarmed, locked slots cannot be equipped, and a preselected kit can be disarmed', () => {
  const available = [false, true, true, false];
  const { shell } = shellAt('pad', { support: orbitalState(available) });
  painted(shell);
  const run = shell.run!,
    wrist = shell.wrist;
  hear(shell, [key('q')], VIEW);
  assert.equal(wrist.focus, 'orbitals');
  assert.equal(wrist.slot, 1);
  assert.deepEqual(shell.take(), {});
  wrist.advance(0.04, run, true, true);
  const tap = (x: number, y: number) =>
    hear(shell, [pointer('down', 'touch', x, y), pointer('up', 'touch', x, y)], VIEW);
  tap(689, 225);
  tap(580, 300);
  assert.equal(wrist.slot, 3);
  assert.equal(wrist.raised, true);
  tap(625, 221);
  tap(580, 300);
  assert.equal(wrist.advance(0.05, run, true, true), 'selectStrike');
  assert.deepEqual(shell.take(), {});
  shell.stepped(runAt('pad', { ordnance: 'ready', support: orbitalState(available, 3) }), []);
  hear(shell, [key('o'), key('Enter')], VIEW);
  assert.equal(wrist.advance(0.1, shell.run!, true, true), 'cancelOrbital');
  assert.deepEqual(shell.take(), {});
});
test('gamepad D-pad opens the selector before arming and casts only after confirmation', () => {
  const available = [false, true, true, false];
  const { shell } = shellAt('siege', { support: orbitalState(available) });
  painted(shell);
  controls(shell, padOf([12]));
  assert.equal(shell.wrist.focus, 'orbitals');
  assert.deepEqual(shell.take(), {});
  controls(shell, padOf([0]));
  assert.equal(shell.wrist.advance(0.01, shell.run!, true, true), 'selectSupply');
  shell.stepped(runAt('siege', { ordnance: 'ready', support: orbitalState(available, 2) }), []);
  controls(shell, padOf([12]));
  controls(shell, padOf([12]));
  assert.deepEqual(shell.take(), { acts: ['ordnance'] });
});

test('Court boarding asks the room for the deck only from the finished meeting', () => {
  const meeting = { age: 10, paused: true, profile: fileOf({ save: 'orbit', cleared: true }) };
  const { shell } = shellAt('meeting', meeting);
  shell.act({ account: 'x'.repeat(240) });
  assert.equal(shell.boardVessel(), true);
  assert.equal(shell.boardVessel(), true);
  assert.ok(!shell.take().acts?.includes('boardVessel'));
  assert.equal(shell.boarding, true);
  assert.deepEqual(shell.take().acts, ['boardVessel']);
  assert.equal(shell.boarding, false);
  shell.boardVessel();
  shell.made(runAt('title'), []);
  assert.equal(shell.boarding, false);
  for (const fields of [
    { paused: false },
    { age: 7 },
    { dead: true },
    { profile: fileOf() },
    { profile: fileOf({ ...meeting.profile, save: 'search' }) },
    { profile: fileOf({ ...meeting.profile, practice: true }) },
  ]) {
    const denied = shellAt('meeting', { ...meeting, ...fields }).shell;
    assert.equal(denied.boardVessel(), false);
    assert.equal(denied.take().acts, undefined);
  }
  const deck = shellAt('orbit', { ...meeting, paused: false }).shell;
  assert.equal(deck.boardVessel(), true);
  assert.equal(deck.take().acts, undefined);
});
