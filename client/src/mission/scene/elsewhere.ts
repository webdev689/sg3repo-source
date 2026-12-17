// The mission's other modules, as the scene calls them: the wreck and Raum, the hostiles, the arms, the crew and the
// Keel. Each is ported on its own; until they are joined, these declarations give only the members the scene calls,
// with ChatGPT's signatures, and the joining points each at its module.
import type { Camera, G, Picture } from '../render/g.ts';
import type { Frag, Gun, Kind, Look, Thrown } from '../run.ts';
import type { Ctx } from './frame.ts';
import type { WeaponState } from './weapon.ts';

/** The wreck's interior (`wreck/wreck.js`). */
export declare const Wreck: {
  draw(g: G, t: number): void;
};

/** Raum's surface and sky (`field/field.js`). */
export declare const Raum: {
  draw(g: G, t: number, strafe: number): void;
  survey(t: number): Camera;
  height(x: number, z: number): number;
};

/** The hostiles' sprites and shadows (`hostiles/player.js`). */
export declare const Hostiles: {
  frame(kind: Kind, action?: string, timeSeconds?: number, mask?: number, dir?: number): Picture;
  shadow(
    g: G,
    kind: Kind,
    x: number,
    y: number,
    z: number,
    h: number,
    dead?: boolean,
    pose?: string | null,
    age?: number,
    variant?: number,
  ): void;
  awakenPoints(t: number): [number, number, number][];
  aspect: Record<Kind, number>;
  foot: Record<Kind, number>;
};

/** The arms: the first-person weapon and HUD, and the guns and props in the world (`arms/runtime.js`). */
export declare const Arms: {
  guns: Record<Gun, { name: string }>;
  draw(ctx: Ctx, s: WeaponState): void;
  muzzle?: (s: WeaponState) => [number, number];
  pickup(g: G, gun: Gun, x: number, y: number, z: number, t?: number, age?: number): void;
  pickupArt(key: Gun): Picture | undefined;
  beacon(
    g: G,
    x: number,
    y: number,
    z: number,
    t?: number,
    phase?: number,
    launch?: Thrown,
    land?: number,
    steady?: boolean,
  ): void;
  fragWorld(g: G, F: Frag, steady?: boolean): void;
};

/** The crew's faces and bodies (`crew/runtime.js`). */
export declare const Crew: {
  commander: Look;
  portrait(config: Look, time?: number, talking?: boolean): Picture;
  body(config: Look, time?: number, action?: string): Picture;
  meet?: (seconds?: number, tagMask?: number) => Picture;
};

/** The Keel, the vessel the mission ends aboard (`src/deck.js`). */
export declare const Keel: {
  show(c: Camera, t: number): void;
  ship(t: number): void;
  mask: Picture;
};
