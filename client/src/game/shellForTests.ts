// Input and shell test fixtures. Real menu, command and tick paths with a captured page link.
import type { Run } from '../mission/run.ts';
import { setFrame, type Frame } from '../mission/scene/frame.ts';
import { REF_SCREEN, type Screen } from '../mission/scene/screen.ts';
import type { InputEvent, Pad } from '../platform/input.ts';
import type { MenuSaid, Prefs, ScoreCommand } from '../platform/messages.ts';
import type { MissionEvent, MissionFile, Step } from '../rules/mission.ts';
import type { FieldRun } from './menuState.ts';
import { aloneCommanders, type KeptCommanders } from '../net/commanders.ts';
import { Shell } from './shell.ts';

export const PREFS: Prefs = { steady: false, assist: true, story: false, volume: 0.78, sens: 1, saver: false };
export const LOOK = { face: 0, skin: 2, hair: 1, beard: 1, color: 1, headset: 1, outfit: 1 };
const GUN = { name: 'Claret', icon: 5, mag: 24, feed: 'Fused rounds' };
export const KIT = {
  guns: {
    Crimson: GUN,
    Jovian: GUN,
    Saturnian: GUN,
    Dorset: GUN,
    Gatling: { ...GUN, name: 'Gatling' },
    Flamethrower: GUN,
    Lobber: GUN,
  },
  options: { outfit: ['Flight suit', 'Salvage coat'] },
};
export const VIEW = { width: 1536, height: 864, ratio: 2 };

export const fileOf = (fields: Partial<MissionFile> = {}): MissionFile => ({
  version: 3,
  seenVault: false,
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
export const runAt = (step: Step, fields: Partial<FieldRun> = {}): FieldRun =>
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
  }) as unknown as FieldRun;

/** Commanders over a store that keeps nothing, for a shell whose commander screen is not under test. */
export const noCommanders = aloneCommanders({ read: () => Promise.resolve(null), keep: () => Promise.resolve() });

/** A shell whose asks of the page and the game are kept, its run made at `step`. */
export function shellAt(step: Step, fields: Partial<FieldRun> = {}, online = true) {
  const said: MenuSaid[] = [];
  const score: ScoreCommand[] = [];
  const asked: string[] = [];
  const answers: (string | null)[] = [];
  const figures: MissionFile[] = [];
  const kept: { now: KeptCommanders | null } = {
    now: { username: null, discord: false, files: [null, null, null, null], last: 0 },
  };
  const commanders = {
    slot: 0,
    list: () => (kept.now ? Promise.resolve(kept.now) : Promise.reject(new Error('down'))),
    remove: (slot: number) => {
      asked.push(`remove ${slot}`);
      if (kept.now) kept.now = { ...kept.now, files: kept.now.files.with(slot, null), last: commanders.slot };
      return commanders.list();
    },
    play: (slot: number) => {
      asked.push(`play ${slot}`);
      commanders.slot = slot;
    },
  };
  const shell = new Shell(
    {
      commanders,
      menus: (menu) => said.push(menu),
      score: (command) => score.push(command),
      lock: (want) => asked.push(`lock ${want}`),
      film: (play) => asked.push(`film ${play}`),
      portrait: () => asked.push('portrait'),
      pauseActor: (profile) => {
        asked.push('actor');
        figures.push(profile);
      },
      account: !online
        ? null
        : (alias, _password, returning) => {
            asked.push(`${returning ? 'signIn' : 'register'} ${alias}`);
            return Promise.resolve(answers.shift() ?? null);
          },
      askAccount: ({ does }) => asked.push(`account ${does}`),
      rejoin: () => asked.push('rejoin'),
      settled: () => true,
      land: () => asked.push('land'),
      arms: (skin) => asked.push(`arms ${skin}`),
    },
    PREFS,
    KIT,
  );
  shell.made(runAt(step, fields), []);
  shell.initialized = true;
  asked.length = 0; // The walk it begins in has asked for the pointer.
  const clear = () => [said, score, asked].forEach((kept) => (kept.length = 0));
  return { shell, said, score, asked, answers, clear, kept, figures };
}

export const key = (name: string, down = true, repeat = false): InputEvent => ({
  kind: 'key',
  code: '',
  key: name,
  down,
  repeat,
});

export const scene = (step: Step, prev: Step): MissionEvent => ({ kind: 'scene', step, prev });

export const pointer = (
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
export const padOf = (pressed: number[] = [], axes: number[] = [0, 0, 0, 0]): Pad => {
  const all = [...Array(17).keys()].map((i) => pressed.includes(i));
  return { standard: true, buttons: all.map(Number), pressed: all, axes };
};

/** Binds the frame the touch controls read, as the last paint left it on `screen`. */
export function painted(shell: Shell, screen: Screen = REF_SCREEN): void {
  const run = { ...shell.run, fx: [], dead: 0 } as unknown as Run;
  setFrame({
    run,
    profile: shell.profile,
    touches: shell.touches,
    touchMode: shell.touchMode,
    padMode: shell.padMode,
    frozen: false,
    screen,
  } as unknown as Frame);
}
