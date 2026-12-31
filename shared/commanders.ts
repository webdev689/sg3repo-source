import type { Foundry } from './armory.ts';

export const POPULATION = 500;
export function validPilot(value: unknown): value is string {
  return typeof value === 'string' && /^p(?:0|[1-9]\d{0,2})$/.test(value) && Number(value.slice(1)) < POPULATION;
}

export interface Pilot {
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
