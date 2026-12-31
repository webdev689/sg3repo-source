// The mission's WebAssembly (`crates/mission-wasm`) in an instance of its own, and how the page hands it bytes and
// JSON and reads what it hands over: for a run the page plays alone (`mission.ts`), and for one it shares
// (`company.ts`).
import { exportsUnlike, takeOut } from '../../../shared/doors.ts';
import type { DirectorState } from './director.ts';
import type { MissionInput } from './input.ts';
import type { MissionState } from './mission.ts';

/** The module's exports, as its doors call them. */
interface Exports {
  readonly memory: WebAssembly.Memory;
  reserve(length: number): number;
  release(address: number, length: number): void;
  mission_make(address: number, length: number): number;
  mission_tick(address: number, length: number): number;
  mission_deploy(
    ...lent: [land: number, size: number, orders: number, size: number, kits: number, size: number]
  ): number;
  mission_events(): bigint;
  mission_state(): bigint;
  mission_profile(): bigint;
  mission_fingerprint(): bigint;
  mission_agreement(): bigint;
  company_join(
    ...lent: [
      ...ground: [land: number, size: number, orders: number, size: number],
      ...squad: [manifest: number, size: number, seed: number, seat: number],
    ]
  ): number;
  company_joined(received: number): void;
  company_wants(): number;
  company_hear(address: number, length: number): number;
  company_tick(address: number, length: number): bigint;
  company_events(): bigint;
  company_state(): bigint;
  company_behind(): number;
}

interface DeveloperExports {
  mission_director(): bigint;
  company_director(): bigint;
}

/** Every export the module must have, and no other, each with its kind: the compiler holds it to `Exports`. */
const KINDS: Record<keyof Exports, 'function' | 'memory'> = {
  memory: 'memory',
  reserve: 'function',
  release: 'function',
  mission_make: 'function',
  mission_tick: 'function',
  mission_deploy: 'function',
  mission_events: 'function',
  mission_state: 'function',
  mission_profile: 'function',
  mission_fingerprint: 'function',
  mission_agreement: 'function',
  company_join: 'function',
  company_joined: 'function',
  company_wants: 'function',
  company_hear: 'function',
  company_tick: 'function',
  company_events: 'function',
  company_state: 'function',
  company_behind: 'function',
};

// Accept precisely two sets of exports. A developer build must support both kinds of deployment.
const DEVELOPER_KINDS = {
  ...KINDS,
  mission_director: 'function',
  company_director: 'function',
} satisfies Record<keyof (Exports & DeveloperExports), 'function' | 'memory'>;

const written = (value: unknown): Uint8Array => new TextEncoder().encode(JSON.stringify(value));

/** An input's JSON as the rules read it. A number that is not finite is 0, as they read it; JSON would make it a null
 *  they refuse. A look with one is no look, as the room reads it. */
export function inputJson(input: MissionInput): Uint8Array {
  const { look, ...rest } = input;
  const taken = look?.every(Number.isFinite) === false ? rest : input;
  const finite = (_key: string, value: unknown): unknown =>
    typeof value === 'number' && !Number.isFinite(value) ? 0 : value;
  return new TextEncoder().encode(JSON.stringify(taken, finite));
}

/** A new instance of the module. Throws if it is not the one its doors were written for. */
export function missionWasm(module: WebAssembly.Module, developer = false) {
  const problems = exportsUnlike(module, developer ? DEVELOPER_KINDS : KINDS);
  if (problems.length > 0) throw new Error(`mission.wasm is not the mission's door: it ${problems.join(', ')}`);
  const exports = new WebAssembly.Instance(module, {}).exports as unknown as Exports & Partial<DeveloperExports>;
  /** Hands `bytes` to `call` in memory reserved for the call: the call's answer. */
  const lent = <T>(bytes: Uint8Array, call: (address: number, length: number) => T): T => {
    const address = exports.reserve(bytes.length);
    try {
      new Uint8Array(exports.memory.buffer, address, bytes.length).set(bytes);
      return call(address, bytes.length);
    } finally {
      exports.release(address, bytes.length);
    }
  };
  const read = (packed: bigint): unknown => JSON.parse(new TextDecoder().decode(takeOut(exports, packed)));
  let marks: MissionState['marks'] = [];
  return {
    exports,
    lent,
    /** Hands `value` to `call` as JSON. */
    handed: <T>(value: unknown, call: (address: number, length: number) => T): T => lent(written(value), call),
    /** What an export handed over, as it is and parsed. */
    taken: (packed: bigint): Uint8Array => takeOut(exports, packed),
    read,
    director: (sample: (() => bigint) | undefined) => sample && (() => read(sample()) as DirectorState | null),
    /** The run's state one handed over; null before there is a run. It leaves its marks out where they are those of the
     *  state read before it, whichever run's that was. */
    state: (packed: bigint): MissionState | null => {
      const state = read(packed) as (Omit<MissionState, 'marks'> & Partial<Pick<MissionState, 'marks'>>) | null;
      if (!state) return null;
      marks = state.marks ?? marks;
      return Object.assign(state, { marks });
    },
  };
}
