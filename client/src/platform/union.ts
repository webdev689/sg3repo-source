import type { UnionAction, UnionView, Prop, Sigil } from '../../../shared/union/types.ts';

export type UnionPlace = 'vendor' | 'map' | 'layout' | 'exit' | 'social' | 'equipment';
export interface UnionDraft {
  kind: Prop;
  id: number;
  x: number;
  z: number;
  turn: number;
}
export type UnionChoice = {
  kind: 'union';
  revision?: number;
  draft?: UnionDraft;
  action: 'preview' | 'close' | 'read' | 'social' | 'equipment' | UnionAction;
};
export interface Passenger {
  serial: number;
  name: string;
  seed?: number;
  faction?: string;
  bionics?: readonly string[];
  points?: number;
}
/** The Writ balance and cosmetic slots also appear outside the hall.
 * Send only the playing commander's summary on background polls. */
export interface UnionRecord {
  slot: number;
  foundry: string;
  tag: string;
  writs: number;
  owned: boolean;
  equipped: boolean;
  outfit: boolean;
  sigil?: Sigil;
}
export interface HullPortrait {
  foundry: string;
  colors: string[][];
  paths: Int16Array;
}
export interface UnionSaid {
  model?: HullPortrait;
  uniform?: ImageData;
  record?: UnionRecord | null;
  pending?: boolean;
  revision?: number;
  starfarers?: Passenger[];
  docked?: boolean;
  kind: 'union';
  place: UnionPlace | null;
  view?: UnionView;
  refused?: string;
  done?: UnionAction['type'];
  tags?: [string, string][];
}
export interface UnionPosition {
  x: number;
  z: number;
  yaw: number;
}
export interface UnionRequest {
  slot: number;
  position?: UnionPosition;
  action?: UnionAction;
  revision?: number;
  nonce?: string;
}
export interface UnionPulse {
  revision: number;
  positions: Record<string, UnionPosition>;
  pulse: true;
}
export interface UnionAnswer {
  view: UnionView;
  revision: number;
  refused: string | null;
  crew?: string;
  starfarers?: Passenger[];
  positions: Record<string, UnionPosition>;
}
