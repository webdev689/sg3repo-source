// The states of runs played here, held to the page's types by the compiler. A field `MissionState` does not have, one
// it says is always there and is not, a null and a word it does not allow are each an error. The check sees only what
// a run reaches: `RARE` names what the runs are played for, and none of them comes to the opening's `fletcher`.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import typescript from 'typescript';
import { utilities } from '../../../shared/crew/supplies.ts';
import type { MissionAct } from '../rules/input.ts';
import { type Mission, type MissionState, missionFrom } from '../rules/mission.ts';
import { flight, OPTIONS, squad } from './deploymentForTests.ts';
import { fileOf } from './shellForTests.ts';

const MODULE = new WebAssembly.Module(readFileSync(new URL('../../../generated/wasm/mission.wasm', import.meta.url)));
const placeOf = (path: string) => fileURLToPath(new URL(path, import.meta.url));

/** What only a few moments of a mission write, each of which some run below reaches. */
const RARE = [
  'allies tracer number',
  'discharge born number',
  'fire globs number',
  'front friends rifle facing number',
  'front sites progress number',
  'front crews charge number',
  'host assault born number',
  'host assault beat number',
  'host drops flight number',
  'host echo was number',
  'host firstBreak number',
  'host flicker ray number',
  'host flicker shift from number',
  'host ordeal char number',
  'host rage end number',
  'host shattered number',
  'host wounds yaw number',
  'lobs number',
  'rack near number',
  'utility item phase use',
  'utility item spin number',
  'utility item target hp number',
  'utilityConfirmation at number',
  'well radius number',
  'works shots number',
];

/** The states of the runs played, each kept only if it has at some place what none before it had there. */
const states: MissionState[] = [];
const met = new Set<string>();
function kindOf(value: unknown): string {
  // One word may be a kind of its own; what somebody says is not.
  if (typeof value === 'string') return value.includes(' ') ? 'words' : value;
  if (value === null) return 'null';
  // Which fields it has are, too: a field may be missing where nothing else is new.
  return typeof value === 'object' && !Array.isArray(value) ? Object.keys(value).join() : typeof value;
}
function isNew(value: unknown, place = ''): boolean {
  const kind = place + kindOf(value),
    first = !met.has(kind);
  met.add(kind);
  if (value === null || typeof value !== 'object') return first;
  const within = (key: string) => (Array.isArray(value) ? place : `${place}${key} `);
  return Object.entries(value).reduce((any, [key, each]) => isNew(each, within(key)) || any, first);
}

/** Plays a run with something pressed at every moment and one of `acts` every half second, `first` before them. It
 *  makes for what has landed, else for a machine to mend or to board, else for the nearest hostile, and shoots. */
function play(mission: Mission, ticks: number, first: MissionAct, acts: readonly MissionAct[]) {
  let state = mission.state();
  for (let tick = 0; tick < ticks; tick++) {
    const here = state?.p ?? { x: 0, y: 0, z: 0 },
      gap = ({ x, z }: { readonly x: number; readonly z: number }) => Math.hypot(x - here.x, z - here.z),
      foe = state?.host.filter(({ hp, t }) => hp > 0 && t >= 0).sort((a, b) => gap(a) - gap(b))[0],
      goal =
        state?.landed?.[0] ??
        // The squad follows its own deliveries. A passing field crew must not divert the rifle test.
        state?.vehicles?.find(
          (car) =>
            (!state?.front || car.side === null) && (state?.tool ? car.hp < car.full : car.running && !state?.ride),
        ) ??
        foe ??
        // Where the opening's Repair Tool is sent down.
        (state?.step === 'repair' && !state.tool ? { x: 0, z: -102.7 } : undefined),
      far = goal ? Math.max(gap(goal), 1) : 99;
    // A Bulwark is shot in one shoulder, then in the other, then in the chest they opened. The last of the second
    // shoulder waits for a lull between its blows, where the Bulwark has the time to roar.
    const { mask = 0, kind, lift = 0, cool = 0, parts = [0, 0] } = goal === foe && foe ? foe : {},
      side = kind === 'bulwark' && mask !== 3 ? (mask & 1 ? 1.28 : -1.28) : 0,
      high = lift + (kind === 'bulwark' ? (mask === 3 ? 1.44 : 2.67) : kind === 'soldier' ? 1.15 : 0.8);
    // The first tank can be delivered well before the next fight. Draw it again with a target in reach.
    const scorch =
      kind &&
      far < 18 &&
      state?.ammo.Flamethrower &&
      state.gun !== 'Flamethrower' &&
      !met.has('host ordeal char number');
    mission.tick({
      x: kind && far < 40 ? (tick % 360 < 180 ? 1 : -1) : 0,
      z: kind && far < 9 ? 0 : 1,
      sprint: far > 40 && tick % 300 < 150,
      fire: tick % 240 < 160 && (mask === 3 || kind !== 'bulwark' || parts[0] + parts[1] > 6 || cool > 1.8),
      aim: far > 12,
      interact: tick % 400 < 200,
      look: goal
        ? [Math.atan2(goal.x - here.x, here.z - goal.z) + side / far, Math.atan2(high - here.y, far)]
        : [tick / 100, 0],
      acts: tick % 30 ? [] : [scorch ? 'secondary' : tick ? acts[(tick / 30) % acts.length]! : first],
    });
    if (tick % 12) continue;
    state = mission.state();
    if (state && isNew(state)) states.push(state);
  }
}

/** What the compiler says of the states where each is a `MissionState`. */
function misfits(): string[] {
  const file = placeOf('./written.ts'),
    lines = states.map((state) => `(${JSON.stringify(state)}) satisfies MissionState;`),
    text = ["import type { MissionState } from '../rules/mission.ts';", ...lines].join('\n'),
    written = typescript.createSourceFile(file, text, typescript.ScriptTarget.Latest);
  const { sys } = typescript,
    base = typescript.readConfigFile(placeOf('../../../tsconfig.base.json'), (path) => sys.readFile(path)),
    config = { ...(base.config as object), files: [file] },
    options = {
      ...typescript.parseJsonConfigFileContent(config, sys, placeOf('.')).options,
      types: [],
      lib: ['lib.es2023.d.ts'],
    },
    host = typescript.createCompilerHost(options),
    read = host.getSourceFile.bind(host);
  host.getSourceFile = (name, ...how) => (name === file ? written : read(name, ...how));
  const said = typescript.createProgram([file], options, host).getSemanticDiagnostics(written);
  return [...new Set(said.map(({ messageText }) => typescript.flattenDiagnosticMessageText(messageText, '\n')))];
}

/** Assisted, and hurt by half: whoever plays here lives longer. */
const EASY = { ...OPTIONS, assist: true, story: true };

test('every state of the runs played, in the opening and on each kind of mission, is a `MissionState`', () => {
  const opening = (file: unknown, ticks: number, first: MissionAct, acts: readonly MissionAct[]) => {
    const mission = missionFrom(MODULE);
    mission.make(file, EASY, 7);
    play(mission, ticks, first, acts);
  };
  const moves: MissionAct[] = ['frag', 'jump', 'utility', 'crouch', 'use'],
    keys: MissionAct[] = [...moves, 'blade', 'ordnance', 'quick', 'reload', 'switch'];
  for (const save of ['search', 'breach', 'survivors', 'vault', 'exit', 'pad', 'chase', 'tank', 'axis'] as const)
    opening(fileOf({ save }), 900, 'begin', keys);
  // The armory's wall, blown open and nothing taken from it.
  const intro = { seed: 7, vessel: '', livery: 0, commander: false, intakeOpen: true } as const,
    searched = fileOf({ rescueDone: true, intro, starter: '' });
  opening(searched, 900, 'begin', keys);
  opening(fileOf({ save: 'repair' }), 3000, 'begin', ['use', 'utility', ...Array<MissionAct>(8).fill('jump')]);
  // Keep the Gatling on target and let it reload when empty. Repeated manual reloads
  // interrupt the bursts before the exposed core and its death discharge can be recorded.
  opening(null, 4600, 'practiceVault', [{ retry: false }]);
  opening(null, 900, 'throwDrill', keys);

  const pack = { credits: 5, alloy: 2, plate: [0, 0, 0, 0, 0], medkit: [2, 1, 0, 0, 1] },
    file = fileOf({ save: 'orbit', haul: { bank: pack, field: pack } }),
    gun = { foundry: 'Crimson', variant: 0, sight: 0, perks: ['Red Planet', 'Momentum'] } as const,
    // Three kills in a row with this gun open a gravity well.
    chained = squad.map((goer) => ({ ...goer, gun })),
    menders = squad.map(({ record, gun }) => ({ record: { ...record, utility: utilities.repairTool }, gun }));
  // Healing is easiest to reach in the breach with a stocked medkit, without crew interference.
  opening(
    fileOf({ save: 'breach', starter: 'Dorset', armory: gun, haul: { bank: pack, field: pack } }),
    1500,
    'begin',
    ['primary', 'utility', 'utility'],
  );
  for (const [place, ticks, goers, brought] of [
    // The sweep's camp fight exercises the Flicker shift, flame damage and the three-kill gravity well.
    // Pin the assignment as well as the terrain. Seed 52 now rotates to Missing garrison.
    ['open&seed=52&level=5&order=classic', 6000, chained, ['strafe', 'lobber', 'beam', 'flamethrower']],
    ['open&seed=52&level=5', 6000, chained, ['strafe', 'lobber', 'beam', 'flamethrower']],
    ['hold&seed=7031&level=4', 1800, menders, ['panther', 'barrage', 'railcannon', 'meerkatLauncher']],
    ['conquest&at=calyx/battle-reef&level=2', 2400, menders, ['walking', 'meerkatAuto', 'pantherSupply', 'gatling']],
  ] as const) {
    const { mission, rules } = flight(MODULE, `?operation=${place}&bring=${brought.join(',')}`, file, goers),
      between: MissionAct[] = ['reload', 'utility', 'use', 'frag', 'use', 'primary'];
    mission.land(EASY);
    play(
      rules,
      ticks,
      'reload',
      brought.flatMap((call) => [...between, { call }, 'ordnance'] as const),
    );
  }
  assert.deepEqual(
    RARE.filter((kind) => !met.has(kind)),
    [],
    'no run played here reaches these any more: play one that does',
  );
  assert.deepEqual(misfits(), []);
});
