// The intro's own table of its steps on the page, as `tables.rs` is in the rules: the music cue of each, the steps
// the player moves in, the films' lengths, the fights and the frags, and what each step asks of the page's shared
// systems (missionStage.ts), read through stageOf.
import type { MissionStage } from './missionStage.ts';

/** The music cue of each step. */
export const phases: Readonly<Record<string, string>> = {
  title: 'title',
  crossing: 'title',
  account: 'title',
  survey: 'survey',
  descent: 'wreck',
  wake: 'wreck',
  create: 'identity',
  eyes: 'identity',
  history: 'identity',
  radio: 'signal',
  search: 'signal',
  throw: 'signal',
  inbound: 'signal',
  heavy: 'signal',
  breach: 'hunt',
  survivors: 'hunt',
  vault: 'hunt',
  awaken: 'bulwark',
  boss: 'bulwark',
  exit: 'release',
  emerge: 'sky',
  pad: 'sky',
  siege: 'siege',
  strafe: 'siege',
  repair: 'sky',
  chase: 'siege',
  tank: 'meerkat',
  axis: 'sky',
  transit: 'arrival',
  commission: 'arrival',
  boarding: 'vessel',
  meeting: 'aftermath',
  orbit: 'vessel',
  operation: 'sky',
};

/** The steps the player moves in. */
export const manual =
  'search throw inbound heavy breach survivors vault boss exit pad siege strafe repair chase tank orbit operation'.split(
    ' ',
  );

/** The films' lengths, seconds. */
export const reels: Readonly<Record<string, number>> = {
  awaken: 4.1,
  survey: 18,
  descent: 12.5,
  wake: 5,
  eyes: 1.9,
  radio: 13,
  emerge: 6,
  axis: 52,
  boarding: 6.2,
  meeting: 18.5,
};

/** The steps with fighting. */
export const combatSteps: readonly string[] = [
  'breach',
  'survivors',
  'vault',
  'boss',
  'exit',
  'pad',
  'siege',
  'strafe',
  'repair',
  'chase',
  'tank',
  'operation',
];

/** The steps a frag may be thrown in. */
export const fragSteps: readonly string[] = [
  'breach',
  'survivors',
  'vault',
  'boss',
  'pad',
  'siege',
  'repair',
  'operation',
];

const one = (step: string, ...steps: string[]) => steps.includes(step);

/** What `step` asks of the shared systems. */
function stageAt(step: string): MissionStage {
  const film = Object.hasOwn(reels, step) ? reels[step] : undefined;
  return {
    screen:
      step === 'title' || step === 'crossing' || step === 'transit'
        ? step
        : step === 'meeting'
          ? 'debrief'
          : step === 'orbit'
            ? 'hub'
            : null,
    form: step === 'commission' || step === 'account' || step === 'create' || step === 'history' ? step : null,
    play: manual.includes(step),
    field: (manual.includes(step) && step !== 'orbit') || one(step, 'awaken', 'emerge'),
    film,
    skippable: !!film && step !== 'eyes',
    cutIn: step === 'awaken',
    firstFilm: step === 'survey',
    handsSeen: one(step, 'eyes', 'search'),
    faceless: one(step, 'survey', 'descent', 'wake'),
    wardrobe: manual.includes(step) || one(step, 'radio', 'awaken', 'emerge', 'meeting'),
    combat: combatSteps.includes(step),
    frags: fragSteps.includes(step),
    outside: one(step, 'emerge', 'pad', 'siege', 'strafe', 'repair', 'chase', 'tank', 'axis', 'transit', 'operation'),
    heavy: step === 'throw',
    heavyInbound: step === 'inbound',
    heavyLanded: step === 'heavy',
    fieldSupport: one(step, 'pad', 'siege', 'repair', 'operation'),
    relay: step === 'breach',
    riflemen: one(step, 'pad', 'siege', 'repair'),
    strafe: step === 'strafe',
    boss: step === 'boss',
    rescue: step === 'search',
    uphill: step === 'search',
    usePlace: one(step, 'search', 'heavy', 'breach', 'pad', 'repair'),
    transmat: step === 'pad' ? 'power' : one(step, 'siege', 'strafe') ? 'open' : step === 'repair' ? 'cut' : null,
    mounted: one(step, 'chase', 'tank'),
    inPerson: one(step, 'boarding', 'meeting'),
    callFilm: step === 'radio',
    squadRadio: one(step, 'survey', 'descent'),
    homeward: one(step, 'axis', 'transit', 'commission', 'boarding', 'create', 'history', 'meeting', 'orbit'),
  };
}

const stages: Readonly<Record<string, MissionStage>> = Object.fromEntries(
  Object.keys(phases).map((step) => [step, stageAt(step)]),
);

/** What `step` asks of the shared systems. */
export const stageOf = (step: string): MissionStage => (Object.hasOwn(stages, step) ? stages[step]! : stageAt(step));
