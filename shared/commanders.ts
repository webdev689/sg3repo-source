import type { Foundry } from './armory.ts';

export const POPULATION = 500;
export function validPilot(value: unknown): value is string {
  return typeof value === 'string' && /^p(?:0|[1-9]\d{0,2})$/.test(value) && Number(value.slice(1)) < POPULATION;
}

/** Public temperament and service history. Never contains a human contact's record. */
export interface PilotMind {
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
  trust: number;
  respect: number;
  resentment: number;
  episodes: string[];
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
