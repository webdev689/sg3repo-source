// The state the rules write, held to the page's types by the compiler. A field `MissionState` does not have, one it
// says is always there and is not, a null and a word it does not allow are each an error.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import typescript from 'typescript';
import type { MissionAct, MissionInput } from '../rules/input.ts';
import { type Mission, missionFrom } from '../rules/mission.ts';
import { flight, OPTIONS, squad } from './deploymentForTests.ts';
import { fileOf } from './shellForTests.ts';

const MODULE = new WebAssembly.Module(readFileSync(new URL('../../../generated/wasm/mission.wasm', import.meta.url)));
const placeOf = (path: string) => fileURLToPath(new URL(path, import.meta.url));

/** The states of the runs played, each kept only if it has at some place what none before it had there. */
const states: unknown[] = [];
const met = new Set<string>();
function isNew(value: unknown, place = ''): boolean {
  const kind = `${place} ${value === null || typeof value === 'string' ? value : typeof value}`;
  const first = !met.has(kind);
  met.add(kind);
  if (value === null || typeof value !== 'object') return first;
  const inner = Object.entries(value).map(([key, each]) => isNew(each, `${place} ${Array.isArray(value) ? '' : key}`));
  return first || inner.includes(true);
}

/** Plays a run that makes for a vehicle, else for the first hostile, with something pressed at every moment and now
 *  and then one of `acts`. */
function play(mission: Mission, ticks: number, acts: readonly MissionAct[]) {
  let state = mission.state();
  for (let tick = 0; tick < ticks; tick++) {
    const goal =
        state?.vehicles?.find(({ running }) => running && !state?.ride) ?? state?.host.find(({ hp }) => hp > 0),
      yaw = goal && state ? Math.atan2(goal.x - state.p.x, state.p.z - goal.z) : tick / 100;
    const input: MissionInput = {
      z: 1,
      sprint: tick % 300 < 150,
      fire: tick % 60 > 20,
      aim: tick % 200 > 100,
      interact: tick % 400 < 200,
      look: [yaw, tick % 90 < 30 ? -0.4 : 0],
      acts: tick % 40 ? [] : [acts[(tick / 40) % acts.length]!],
    };
    mission.tick(input);
    if (tick % 6) continue;
    state = mission.state();
    if (isNew(state)) states.push(state);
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
    options = { ...typescript.parseJsonConfigFileContent(config, sys, placeOf('.')).options, types: [] },
    host = typescript.createCompilerHost(options),
    read = host.getSourceFile.bind(host);
  host.getSourceFile = (name, ...how) => (name === file ? written : read(name, ...how));
  const said = typescript.createProgram([file], options, host).getSemanticDiagnostics(written);
  return [...new Set(said.map(({ messageText }) => typescript.flattenDiagnosticMessageText(messageText, '\n')))];
}

test('every state the rules write is a `MissionState`, in the opening and on each kind of mission', () => {
  const acts: MissionAct[] = [
    'frag',
    'jump',
    'utility',
    'crouch',
    'use',
    'blade',
    'ordnance',
    'quick',
    'reload',
    'switch',
  ];
  for (const save of [
    'search',
    'breach',
    'survivors',
    'vault',
    'exit',
    'pad',
    'repair',
    'chase',
    'tank',
    'axis',
  ] as const) {
    const mission = missionFrom(MODULE);
    mission.make(fileOf({ save }), OPTIONS, 7);
    play(mission, 900, ['begin', ...acts]);
  }
  for (const act of ['practiceVault', 'throwDrill'] as const) {
    const mission = missionFrom(MODULE);
    mission.make(null, OPTIONS, 7);
    play(mission, 1500, [act, ...acts]);
  }
  const pack = { credits: 5, alloy: 2, plate: [0, 0, 0, 0, 0], medkit: [2, 1, 0, 0, 1] },
    file = fileOf({ save: 'orbit', haul: { bank: pack, field: pack } });
  for (const [place, brought] of [
    ['hold&seed=7031&level=4', ['beam', 'barrage', 'railcannon', 'strafe']],
    ['open&at=juniper/sower-fen&level=3', ['panther', 'meerkatAuto', 'pantherSupply', 'gatling']],
    ['conquest&at=calyx/battle-reef&level=2', ['walking', 'flamethrower', 'lobber', 'meerkatLauncher']],
  ] as const) {
    const { mission, rules } = flight(MODULE, `?operation=${place}&bring=${brought.join(',')}`, file, squad);
    mission.land(OPTIONS);
    play(rules, 2400, [...brought.map((call) => ({ call })), ...acts]);
  }
  assert.deepEqual(misfits(), []);
});
