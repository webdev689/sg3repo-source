// The mission a Company shares, as its room runs it (`crates/company`'s `Host`), in an instance of the rooms'
// WebAssembly of its own.

import { takeOut } from '../doors.ts';
import type { Sent } from '../crew/sortie.ts';
import type { FlownGround } from './rally.ts';
import { type Answer, answerOf } from './roomDoor.ts';
import { roomWasm } from './roomWasm.ts';

/** What a mission did to one who went, whom they saved by the pads those went down by. */
type Toll = Omit<Sent, 'id' | 'call' | 'name' | 'site' | 'limb' | 'rescued'> & { readonly rescued: readonly number[] };
/** What it did to everyone, by their pads, and whether its primary objective was done. */
export interface Aftermath {
  readonly primary: boolean;
  readonly team: readonly Toll[];
}

export interface CompanyDoor {
  /** A commander's newest turns, by their seat. */
  hear(seat: number, turns: Uint8Array): Answer;
  /** The number of the newest turn heard of theirs: their page goes on from it. */
  received(seat: number): number;
  /** Their page is gone, so their soldier acts for themselves. */
  leave(seat: number): void;
  /** Steps the mission a tick: how many it has had. */
  tick(): number;
  /** What everyone's turns were since this was last asked. */
  news(): Uint8Array;
  /** The stretch of the mission that holds its tick `from`; null for one yet to come. */
  piece(from: number): Uint8Array | null;
  /** Whether the squad came out with its work done, once the mission has ended. */
  ended(): boolean | null;
  /** What it did to everyone on it, as if it ended now. */
  aftermath(): Aftermath;
}

/** Opens the mission on `ground` for those `manifest` names (`squad::Manifest`); null where they make none. */
export function openCompanyDoor(
  module: WebAssembly.Module,
  { land, orders }: FlownGround,
  manifest: string,
  seed: number,
): CompanyDoor | null {
  const { exports, lend } = roomWasm(module),
    squad = new TextEncoder().encode(manifest);
  const opened = lend(land, (ground) =>
    lend(orders, (work) =>
      lend(squad, (who) => exports.company_open(ground, land.length, work, orders.length, who, squad.length, seed | 0)),
    ),
  );
  if (opened !== 1) return null;
  return {
    hear: (seat, turns) => answerOf(lend(turns, (address) => exports.company_hear(seat, address, turns.length))),
    // WebAssembly hands a 32-bit number to JavaScript signed.
    received: (seat) => exports.company_received(seat) >>> 0,
    leave: (seat) => exports.company_leave(seat),
    tick: () => exports.company_tick() >>> 0,
    news: () => takeOut(exports, exports.company_news()),
    piece: (from) => {
      const piece = exports.company_piece(from);
      return piece === 0n ? null : takeOut(exports, piece);
    },
    ended: () => [null, true, false][exports.company_ended()] ?? null,
    aftermath: () => JSON.parse(new TextDecoder().decode(takeOut(exports, exports.company_aftermath()))) as Aftermath,
  };
}
