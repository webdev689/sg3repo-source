// Outdoor mission states for the compass, field display and boarding prompts.
import type { ConquestState, HoldState, SortieState, WayOut } from '../../rules/operation.ts';

const p = { x: 0, z: 0 };
const exit: WayOut = { x: 8, z: 0, radius: 8, phase: 'locked', clock: 0, span: 0 };
const sortie: SortieState = {
  t: 0,
  level: 0,
  camps: [],
  caches: [],
  finds: [],
  hunted: false,
  call: null,
  breach: null,
  use: null,
  outcome: null,
  exit,
  jobs: [
    { task: 'machine', state: 'open', x: 60, z: 0, beside: 12, span: 60, left: 60 },
    { task: 'carry', state: 'open', x: 22, z: 0, cell: { x: 22, z: 0 }, to: { x: 90, z: 0 }, held: false },
  ],
};
const hold: HoldState = {
  t: 12,
  phase: 'held',
  clock: 225,
  span: 300,
  waves: 1,
  gates: [],
  finds: [],
  use: null,
  outcome: null,
  exit,
  core: { x: 20, z: 0, hp: 237, full: 1000, struck: 10 },
};
const army = { strength: 109.4, full: 110, sweep: 0 };
const conquest: ConquestState = {
  t: 60,
  level: 1,
  ours: 'Crimson',
  theirs: 'Dorset',
  attacks: true,
  armies: [army, army],
  friends: [],
  medics: [],
  finds: [],
  won: null,
  exit,
  hunted: false,
  use: null,
  outcome: null,
  armour: { pool: null, crews: [], falls: [], shells: [] },
  posts: [{ ...p, holder: 'theirs', hold: -0.5, near: [0, 0], radius: 12, changed: null }],
};

export { conquest, exit, hold, p, sortie };
