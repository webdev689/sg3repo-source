import type { Foundry } from './armory.ts';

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
  contacts: Contact[];
  fill: boolean;
  invites: boolean;
  radio: boolean;
  union: string;
  leader: boolean;
  hosted?: boolean;
  note: string;
}
