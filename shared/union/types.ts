// Opaque public handles only. Never expose a sign-in token or an account key through this model.
import type { Look } from '../crew/look.ts';
import type { Foundry } from '../armory.ts';
export type Rank = 'Leader' | 'Officer' | 'Member';
export type Culture = 'Rescue' | 'Vanguard' | 'Mentors' | 'Salvage' | 'Explorers';
export type Prop = 'bench' | 'table' | 'lamp' | 'plant' | 'banner' | 'trophy' | 'partition' | 'rug' | 'shelf' | 'sofa';
export type Gear = 'insignia' | 'outfit' | 'starfarer' | 'veil' | 'shatter' | 'surge';
export type Item = Prop | Gear;
export interface Sigil {
  base: number;
  mark: number;
  tint: number;
  // A missing layer keeps the issued three-part insignia intact on old charters.
  pattern?: number;
  accent?: number;
  metal?: number;
  frame?: number;
}
export interface Placement {
  id: number;
  kind: Prop;
  x: number;
  z: number;
  turn: number;
  by: string;
}
export interface Frigate {
  foundry: Foundry;
  planet: string;
  level: number;
  paint: number;
  light: number;
  props: Placement[];
}
export interface Identity {
  id: string;
  name: string;
  foundry: Foundry;
  ai: boolean;
  credits: number;
}
export interface Person {
  vessel?: string;
  modules?: number;
  livery?: number;
  look?: Look;
  level?: number;
  equipped?: Gear[];
  id: string;
  name: string;
  foundry: Foundry;
  ai: boolean;
  tag: string;
  rank: Rank;
  aboard: string;
}
export interface Invitation {
  tag: string;
  from: string;
  day: number;
  reason: string;
}
export interface Member extends Person {
  drill?: { strength: number; last: number; origin: string };
  dress?: Record<string, { outfit: boolean; headgear: number }>;
  muted?: string[];
  credits: number;
  writs: number;
  owned: Partial<Record<Item, number>>;
  equipped: Gear[];
  approved: boolean;
  invites: Invitation[];
  refused: string[];
  open: boolean;
  tasks: number[];
  earned: number;
  spent: number;
  donated: number;
  seen: number;
  joined: number;
}
export interface UnionEvent {
  day: number;
  text: string;
}
export interface Directory {
  tag: string;
  name: string;
  sigil: Sigil;
  foundry: Foundry;
  xp: number;
  level: number;
  culture: Culture;
  size: number;
  leader: string;
  planet: string;
  allies: string[];
  rivals: string[];
}
export interface Union extends Directory {
  fund: number;
  ship: Frigate | null;
  stock: Partial<Record<Prop, number>>;
  roster: Person[];
  log: UnionEvent[];
  requests: string[];
  applications: string[];
  annals: UnionEvent[];
  founder: string;
  commanders: string[];
  born: number;
  home: string;
  goal: string;
  victories: number;
  defeats: number;
  rescues: number;
  missions: number;
}
export interface Formation {
  tag: string;
  name: string;
  sigil: Sigil;
  foundry: Foundry;
  planet: string;
  paint: number;
  level: number;
  aboard: Person[];
}
export interface UnionView {
  day: number;
  me: Member;
  union: Union | null;
  directory: Directory[];
  people: Person[];
  formations: Formation[];
  visiting: Union | null;
}
export type RoomPlan = 'Fireside' | 'Stargazer' | 'Council';
export type UnionAction =
  | { type: 'furnish'; plan: RoomPlan; cost: number; donating: number }
  | { type: 'dress'; serial: number; outfit: boolean; headgear: number }
  | { type: 'apply' }
  | { type: 'found'; name: string; tag: string; sigil: Sigil }
  | { type: 'invite' | 'promote' | 'demote' | 'transfer' | 'remove' | 'admit' | 'reject'; id: string }
  | { type: 'accept' | 'decline' | 'request' | 'ally' | 'rival' | 'truce' | 'visit'; tag: string }
  | { type: 'recruitment'; open: boolean }
  | { type: 'leave' | 'board' | 'exit' | 'frigate' | 'upgrade' }
  | { type: 'undo' }
  | { type: 'pledge'; credits: number }
  | { type: 'purchase'; item: Item }
  | { type: 'equip'; item: Gear }
  | { type: 'donate'; kind: Prop }
  | { type: 'place'; kind: Prop; x: number; z: number; turn: number }
  | { type: 'move'; id: number; x: number; z: number; turn: number }
  | { type: 'store'; id: number }
  | { type: 'style'; paint: number; light: number }
  | { type: 'jump' | 'home' | 'rally'; planet: string }
  | { type: 'sigil'; sigil: Sigil };
export interface UnionMission {
  key: string;
  members: string[];
  won: boolean;
  planet: string;
  rescues?: number;
  hard?: boolean;
}
