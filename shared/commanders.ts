import { validPlan } from './commandPlan.ts';
import type { Foundry } from './armory.ts';
import type { Flight } from './rooms/rally.ts';

/** Founding roster size. An ID can be well formed before its pilot has enlisted. */
export const POPULATION = 500;
export const PILOT_LIMIT = 1500;
export function validPilot(value: unknown): value is string {
  return typeof value === 'string' && /^p(?:0|[1-9]\d{0,3})$/.test(value) && Number(value.slice(1)) < PILOT_LIMIT;
}

/** How a pilot was told to fight on this mission. A later refit must not change what they took into it. */
export const fieldStyleOf = (deployed: { style?: string | undefined } | undefined) => deployed?.style;

export const fieldStyles = ['Guard', 'Flank', 'Support', 'Press', 'Steady'] as const;
export interface FieldDoctrine {
  plan?: number;
  backup?: number;
  reserve?: number;
  priority?: number;
  drill?: Drill;
  style: (typeof fieldStyles)[number];
  reason: string;
  resolve: number;
  caution: number;
  rescue: number;
  focus: number;
  veteran?: string;
  landmark?: string;
  history?: string[];
}

// The room needs the agreed rule, never the speaker or the conversation that taught it.
export interface Drill {
  when: 'down' | 'pinned' | 'separated' | 'extract';
  act: 'rescue' | 'cover' | 'regroup' | 'flank' | 'hold' | 'push';
  by: 'nearest' | 'medic' | 'any';
  then: 'cover' | 'regroup' | 'none';
}

export function validDrill(value: unknown): value is Drill {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== 4) return false;
  const { when, act, by, then } = value as Drill;
  if (!['down', 'pinned', 'separated', 'extract'].includes(when)) return false;
  if (act === 'rescue')
    return when === 'down' && ['nearest', 'medic', 'any'].includes(by) && ['cover', 'regroup', 'none'].includes(then);
  return (
    by === 'any' &&
    then === 'none' &&
    (['cover', 'regroup', 'hold'].includes(act) || (when !== 'down' && (act === 'flank' || act === 'push')))
  );
}

export function sameDrill(first: Drill, second: Drill) {
  return first.when === second.when && first.act === second.act && first.by === second.by && first.then === second.then;
}

export type Tactics = Pick<
  FieldDoctrine,
  'style' | 'resolve' | 'caution' | 'rescue' | 'focus' | 'drill' | 'plan' | 'priority' | 'backup' | 'reserve'
>;

export function validTactics(value: unknown): value is Tactics {
  if (!value || typeof value !== 'object') return false;
  const plan = value as Tactics;
  return (
    fieldStyles.includes(plan.style) &&
    (plan.priority === undefined || (Number.isInteger(plan.priority) && plan.priority >= 1 && plan.priority <= 7)) &&
    (plan.plan === undefined || (validPlan(plan.plan) && plan.drill === undefined)) &&
    (plan.backup === undefined ||
      (plan.plan !== undefined && validPlan(plan.backup) && (plan.plan & 4095) !== (plan.backup & 4095))) &&
    (plan.reserve === undefined ||
      (plan.plan !== undefined &&
        plan.backup !== undefined &&
        validPlan(plan.reserve) &&
        (plan.plan & 4095) !== (plan.reserve & 4095) &&
        (plan.backup & 4095) !== (plan.reserve & 4095))) &&
    (plan.drill === undefined || validDrill(plan.drill)) &&
    [plan.resolve, plan.caution, plan.rescue, plan.focus].every((n) => Number.isInteger(n) && n >= 0 && n <= 100)
  );
}

export interface Campaign {
  circle?: string;
  mentor?: string;
  protege?: string;
  standing?: string;
  economy?: string;
  strategy?: string;
  rationale?: string;
  leadership?: number;
  history?: string[];
  neighbors?: string[];
}

/** Temperament and service history. Never contains a human contact's record. */
export interface PilotMind {
  field?: FieldDoctrine;
  campaign?: Campaign;
  mood: string;
  goal: string;
  nerve: number;
  warmth: number;
  loyalty: number;
  reputation: number;
  friend?: string;
  rival?: string;
  memory?: string;
  rumor?: string;
}

export const challenges = ['Easy', 'Normal', 'Hard', 'Brutal', 'Grim'] as const;
export const conditions = ['medic', 'cover', 'group', 'route', 'supplies'] as const;

export interface Plan {
  difficulty: (typeof challenges)[number] | '';
  condition: (typeof conditions)[number];
  state: 'asked' | 'agreed' | 'declined';
}

export function describePlan(plan: Plan) {
  const details = {
    medic: 'with a medic',
    cover: 'with covering fire',
    group: 'as a group',
    route: 'with a way out marked',
    supplies: 'with extra supplies',
  };
  return (plan.difficulty || 'A run') + ' ' + details[plan.condition];
}

/** Private to the signed-in commander. Scores range from zero to one hundred. */
export interface Connection {
  reference?: 'endorsed' | 'wary';
  trust: number;
  respect: number;
  resentment: number;
  episodes: string[];
  soldier?: string;
  /** A verified recruit from the last shared mission, independent of the strongest memory. */
  lastSoldier?: string;
  lesson?: string;
  lastMission?: number;
  missionSite?: string;
  latest?: string;
  promise?: Plan;
  outcome?: string;
}

/** What brings a commander to Sol Court. The last is how they leave it. */
export const onCourt = [
  'Visiting the market',
  'Recruiting',
  'Checking Sol Relay',
  'On leave',
  'Meeting the squad',
  'Paying respects',
  'Returning to ship',
];

export interface Pilot {
  /** For the services alone: no page is told it. */
  mind?: PilotMind;
  id: string;
  seed: number;
  name: string;
  level: number;
  pledge: Foundry;
  vessel: string;
  role: 'Medic' | 'Scout' | 'Gunner' | 'Engineer';
  trait: 'Careful' | 'Bold' | 'Loyal' | 'Restless' | 'Quiet';
  union: string;
  task: string;
  /** Physical meeting or seating position for the current errand only. */
  courtStop?: number;
  /** Equipped items only. The collection and the progress towards them stay with the vessel. */
  title?: number;
  outfit?: number;
  glyph?: number;
  planet: string;
  online: boolean;
  sorties: number;
  wins: number;
  modules: number;
  kit: number;
  wing: string;
  listing: string;
}

// An occupied pad can say "Standing by" on the deck. The same label on an
// unassigned vessel is a pilot who is taking time off between patrols.
export function takingCalls(person: Pilot, attached = false) {
  return (
    person.online &&
    !['Taking a break', 'On attachment', 'Attached to another crew', 'Retired', 'Off duty'].includes(person.task) &&
    (attached || person.task !== 'Standing by')
  );
}

export interface Contact extends Pilot {
  /** These two are for the services alone, as `mind` is. */
  reference?: Connection['reference'];
  connection?: Connection;
  /** They have agreed a next run with the player. */
  agreed?: boolean;
  bond: 'none' | 'friend' | 'request' | 'blocked';
  assigned: boolean;
  available?: boolean;
  invited: boolean;
  shared: number;
  line: string;
  muted: boolean;
  auxiliary: boolean;
}

/** The mission an AI commander plans, for the player who answered their listing. */
export interface Lead extends Omit<Flight, 'drop'> {
  /** The pilot, and when they made it, milliseconds. */
  by: string;
  made: number;
  /** They have chosen: the pads are open to it. */
  ready: boolean;
}

export interface Watch {
  registered?: boolean;
  now: number;
  court: Pilot[];
  orbit: Pilot[];
  planet: string;
  party: Pilot[];
  /** Who of the party plans its mission, for the player who leads the Company. */
  lead?: Lead;
  /** Absent between flights. An empty array means people took every deployed AI seat. */
  deployed?: Pilot[];
  contacts: Contact[];
  fill: boolean;
  invites: boolean;
  radio: boolean;
  union: string;
  leader: boolean;
  hosted?: boolean;
  note: string;
}

const occasions = {
  down: 'when someone goes down',
  pinned: 'when pinned',
  separated: 'when separated',
  extract: 'at extraction',
};
const moves = { cover: 'give cover', regroup: 'regroup', flank: 'flank', hold: 'hold position', push: 'push forward' };
const roles = { nearest: 'nearest', medic: 'medic', any: 'one of us' };
const backup = { cover: 'suppress first', regroup: 'regroup first', none: 'go straight in' };

export function describeDrill(drill: Drill) {
  if (drill.act !== 'rescue') return moves[drill.act] + ' ' + occasions[drill.when];
  const pinned = drill.then === 'none' ? '' : ', ' + backup[drill.then] + ' if pinned';
  return roles[drill.by] + ' rescues, others cover' + pinned;
}
