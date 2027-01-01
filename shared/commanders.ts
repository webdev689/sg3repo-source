import type { Foundry } from './armory.ts';

export const POPULATION = 500;
export function validPilot(value: unknown): value is string {
  return typeof value === 'string' && /^p(?:0|[1-9]\d{0,2})$/.test(value) && Number(value.slice(1)) < POPULATION;
}

export const fieldStyles = ['Guard', 'Flank', 'Support', 'Press', 'Steady'] as const;
export interface FieldDoctrine {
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

export type Tactics = Pick<FieldDoctrine, 'style' | 'resolve' | 'caution' | 'rescue' | 'focus'>;

export function validTactics(value: unknown): value is Tactics {
  if (!value || typeof value !== 'object') return false;
  const plan = value as Tactics;
  return (
    fieldStyles.includes(plan.style) &&
    [plan.resolve, plan.caution, plan.rescue, plan.focus].every((n) => Number.isInteger(n) && n >= 0 && n <= 100)
  );
}

/** The field brief and the personal comparison share the same ratings. */
export function describeTactics(plan: Tactics, detail = false) {
  if (!detail) return plan.style;
  return [
    plan.style,
    'Resolve ' + plan.resolve,
    'Caution ' + plan.caution,
    'Rescue ' + plan.rescue,
    'Focus ' + plan.focus,
  ].join(' · ');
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

/** Public temperament and service history. Never contains a human contact's record. */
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

export interface Pilot {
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
  planet: string;
  online: boolean;
  sorties: number;
  wins: number;
  modules: number;
  kit: number;
  wing: string;
  listing: string;
}

export interface Contact extends Pilot {
  approach?: Tactics;
  reference?: Connection['reference'];
  connection?: Connection;
  bond: 'none' | 'friend' | 'request' | 'blocked';
  assigned: boolean;
  available?: boolean;
  invited: boolean;
  shared: number;
  memory: string;
  line: string;
  muted: boolean;
  auxiliary: boolean;
}

export interface Watch {
  now: number;
  court: Pilot[];
  orbit: Pilot[];
  planet: string;
  party: Pilot[];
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
