// A snapshot of the developer build's open Operations scheduler. Kept out of the frame state,
// squad messages, replay inputs and ordinary WebAssembly exports.
interface Point {
  readonly x: number;
  readonly z: number;
}

export interface DirectorGroup extends Point {
  readonly id: number;
  readonly tier: 'live' | 'distant' | 'strategic';
  readonly fromX: number;
  readonly fromZ: number;
  readonly toX: number;
  readonly toZ: number;
  readonly count: number;
  readonly alert: boolean;
  readonly order: string;
}

export interface DirectorRegion extends Point {
  readonly control: 'Quiet' | 'Occupied' | 'Infested' | 'Alerted' | 'Cleared';
  readonly reserve: number;
  readonly strength: number;
}

export interface DirectorState {
  readonly groups: readonly DirectorGroup[];
  readonly regions: readonly DirectorRegion[];
  /** Each commander's remaining wait, in seconds. */
  readonly pressure: readonly (Point & { readonly seat: number; readonly value: number })[];
  readonly active: number;
  readonly limit: number;
}

export interface DirectorSource {
  /** Absent in a release. Null until an open Operation is running. */
  readonly director?: (() => DirectorState | null) | undefined;
}
