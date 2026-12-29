// The intro's own table of its steps on the page, as `tables.rs` is in the rules: the music cue of each, the steps
// the player moves in, the films' lengths, the fights and the frags, and what each step asks of the page's shared
// systems (missionStage.ts), read through stageOf.
import type { VoiceMood } from './messages.ts';
import type { Form, MissionStage } from './missionStage.ts';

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
  repair: 'mend',
  depart: 'depart',
  chase: 'chase',
  tank: 'tank',
  axis: 'axis',
  boarding: 'elegy',
  commission: 'vessel',
  foundries: 'terms',
  pledge: 'terms',
  meeting: 'vessel',
  orbit: 'vessel',
  operation: 'sky',
};

/** The steps the player moves in. */
export const manual =
  'search throw inbound heavy breach survivors vault boss exit pad siege strafe repair chase tank orbit operation'.split(
    ' ',
  );

/** Film time in seconds. Both the mission and the page's wind envelope use this clock. */
export const AXIS = {
  parks: 4.4,
  dims: 16.6,
  shows: 17.8,
  strikes: 31,
  takes: 34,
  struck: 35.4,
  ends: 56,
} as const;
/** The Axis is 290 m from the ring. The report travels at 340 m/s. */
export const STRIKE = 290;
export const HEARD = AXIS.strikes + STRIKE / 340;

/** The films' lengths, seconds. */
export const reels: Readonly<Record<string, number>> = {
  awaken: 4.1,
  survey: 18,
  descent: 12.5,
  wake: 5,
  eyes: 1.9,
  radio: 13,
  emerge: 6,
  depart: 13,
  axis: AXIS.ends,
  boarding: 42,
  foundries: 30,
  meeting: 8.5,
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

const forms: readonly Form[] = ['account', 'create', 'history', 'commission', 'pledge'];
const homeward: readonly string[] = [
  'axis',
  'boarding',
  'create',
  'history',
  'commission',
  'foundries',
  'pledge',
  'meeting',
  'orbit',
];

const one = (step: string, ...steps: string[]) => steps.includes(step);

/** What `step` asks of the shared systems. */
function stageAt(step: string): MissionStage {
  const film = Object.hasOwn(reels, step) ? reels[step] : undefined;
  return {
    screen:
      step === 'title' || step === 'crossing' ? step : step === 'meeting' ? 'debrief' : step === 'orbit' ? 'hub' : null,
    form: forms.find((form) => form === step) ?? null,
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
    outside: one(step, 'emerge', 'pad', 'siege', 'strafe', 'repair', 'depart', 'chase', 'tank', 'axis', 'operation'),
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
    inPerson: one(step, 'boarding', 'foundries', 'meeting'),
    squadRadio: one(step, 'survey', 'descent'),
    homeward: homeward.includes(step),
  };
}

const stages: Readonly<Record<string, MissionStage>> = Object.fromEntries(
  Object.keys(phases).map((step) => [step, stageAt(step)]),
);

/** What `step` asks of the shared systems. */
export const stageOf = (step: string): MissionStage => (Object.hasOwn(stages, step) ? stages[step]! : stageAt(step));

const sceneStyles: Readonly<Record<string, VoiceMood>> = {
  vault: 'nervous',
  boss: 'aggressive',
  siege: 'aggressive',
  tank: 'aggressive',
  chase: 'aggressive',
  exit: 'relieved',
  strafe: 'relieved',
  meeting: 'relieved',
};

/** The director owns the beats. The voice and the portrait get only the resulting delivery. */
export function introDelivery(step: string, speaker: string, emphatic: boolean, rescue?: string): VoiceMood {
  if (step === 'survey') return speaker === 'Reyes' || emphatic ? 'nervous' : 'relaxed';
  if (step === 'descent') return speaker === 'Venn' ? 'nervous' : 'panicked';
  if (step === 'radio') return speaker === 'You' ? 'injured' : 'nervous';
  if (step === 'axis') {
    if (emphatic) return 'panicked';
    if (speaker === 'Moss' || speaker === 'Venn') return 'nervous';
    return speaker === 'Adair' ? 'relieved' : 'exhausted';
  }
  if (step === 'search') {
    if (rescue === 'loss' && speaker === 'You') return 'exhausted';
    if (rescue === 'revive' || rescue === 'blast') return 'panicked';
    return speaker === 'You' ? 'nervous' : 'relaxed';
  }
  if (step === 'breach' || step === 'survivors') return emphatic ? 'aggressive' : 'nervous';
  if (step === 'emerge') return speaker === 'You' ? 'nervous' : 'aggressive';
  if (step === 'repair') {
    if (speaker === 'You') return 'exhausted';
    return emphatic ? 'aggressive' : 'nervous';
  }
  // The crew shout over the engine. The commander explains the opening over the radio.
  if (step === 'tank' && speaker === 'Venn' && !emphatic) return 'relaxed';
  if (step === 'boarding') return speaker === 'Venn' ? 'exhausted' : 'nervous';
  return Object.hasOwn(sceneStyles, step) ? sceneStyles[step]! : emphatic ? 'aggressive' : 'relaxed';
}

/** Use the line's onset so scrubbing or resuming a caption cannot change its reception. */
export function introInterference(step: string, speaker: string, onset = 0): number | undefined {
  if (step === 'descent') return speaker === 'Venn' ? 0.34 : 0.84;
  if (speaker !== 'Venn') return undefined;
  if (step === 'tank') return 0.11;
  if (step === 'axis') return onset >= AXIS.struck ? 1 : onset >= AXIS.dims ? 0.57 : 0.22;
  return undefined;
}
