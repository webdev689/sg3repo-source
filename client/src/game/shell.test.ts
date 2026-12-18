import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Run } from '../mission/run.ts';
import { setFrame, type Frame } from '../mission/scene/frame.ts';
import { edges, REF_SCREEN, screenOf, type Screen } from '../mission/scene/screen.ts';
import { spot, touchButtons } from '../mission/scene/touch.ts';
import type { InputEvent, Pad } from '../platform/input.ts';
import type { MenuSaid, Prefs, ScoreCommand, View } from '../platform/messages.ts';
import type { MissionEvent, MissionFile, MissionState, Step } from '../rules/mission.ts';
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
    note: null,
    wave: 0,
    ordnance: 'locked',
    frags: 0,
    evadeAt: -5,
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
function shellAt(step: Step, fields: Partial<MissionState> = {}) {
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
      account: (alias, _password, returning) => {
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
  assert.deepEqual(said.at(-1), { kind: 'menu', menu: { kind: 'account', storable: true }, prefs: PREFS });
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
  assert.deepEqual(said, [{ kind: 'announce', text: 'Throw drill. G throws a frag grenade. Q calls in a Gatling.' }]);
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
  assert.deepEqual(asked, ['lock false', 'portrait']);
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

test('the keys held are the tick’s controls', () => {
  const { shell } = shellAt('search');
  hear(shell, [key('w'), key('d'), key('Shift'), key('c'), key(' '), key('ArrowLeft')], VIEW);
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
  controls(shell, padOf([0]));
  controls(shell, padOf([0]));
  controls(shell, padOf([3, 4]));
  assert.deepEqual(shell.take(), { acts: ['use', 'ordnance'] }, 'held, a button acts once; Y with LB calls the beacon');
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
