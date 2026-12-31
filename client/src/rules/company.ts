// A page's run of a mission its Company shares: as far as the room has told it, and a moment ahead of that for the
// player to see their own soldier do at once what they ask (`crates/company`'s `Page`).
import type { FlownGround } from '../../../shared/rooms/rally.ts';
import type { DirectorSource } from './director.ts';
import type { MissionInput } from './input.ts';
import { loadModule, missionFrom, type MissionEvent, type MissionState } from './mission.ts';
import { inputJson, missionWasm } from './missionWasm.ts';

export interface SharedMission extends DirectorSource {
  /** Joins the mission the room gave everyone as the commander at `seat`, in place of any before. Throws if they make
   *  none. */
  join(ground: FlownGround, manifest: string, seed: number, seat: number): void;
  /** The next tick of the room's the page has not been told of. */
  wants(): number;
  /** The room has the page again, and last heard its turn numbered `received`. */
  joined(received: number): void;
  /** Takes in what the room took; false where it does not follow on from what the page has, which must begin again. */
  hear(stretch: Uint8Array): boolean;
  /** A tick with the player's input: what to tell the room of it, empty while the page waits for the room. */
  tick(input: MissionInput): Uint8Array;
  /** What the run said since the last call, oldest first. */
  events(): MissionEvent[];
  state(): MissionState | null;
  /** How many of the room's ticks wait to be taken, while the page catches up with it. */
  behind(): number;
}

export function companyFrom(module: WebAssembly.Module, developer = false): SharedMission {
  const { exports, lent, taken, read, state, director } = missionWasm(module, developer);
  return {
    join({ land, orders }, manifest, seed, seat) {
      const squad = new TextEncoder().encode(manifest);
      const joined = lent(land, (...ground) =>
        lent(orders, (...sent) =>
          lent(squad, (...who) => exports.company_join(...ground, ...sent, ...who, seed | 0, seat)),
        ),
      );
      if (joined !== 1) throw new Error('mission.wasm refused to join: not a mission with that seat');
    },
    // WebAssembly hands a 32-bit number to JavaScript signed.
    wants: () => exports.company_wants() >>> 0,
    joined: (received) => exports.company_joined(received | 0),
    hear: (stretch) => lent(stretch, (address, length) => exports.company_hear(address, length)) === 1,
    tick(input) {
      const turns = lent(inputJson(input), (address, length) => exports.company_tick(address, length));
      if (turns === 0n) throw new Error('mission.wasm refused a tick: no mission is joined, or not an input');
      return taken(turns);
    },
    events: () => read(exports.company_events()) as MissionEvent[],
    director: director(exports.company_director),
    state: () => state(exports.company_state()),
    behind: () => exports.company_behind(),
  };
}

/** Fetch and compile once per deployment. Never share instance memory between solo and Company. */
export async function loadFieldRules(company: boolean) {
  const module = await loadModule();
  return [missionFrom(module), company ? companyFrom(module) : undefined] as const;
}
