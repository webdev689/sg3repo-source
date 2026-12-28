// Rebuild damage through the same Rust contacts. No client-provided building IDs,
// collision masks or health values enter the mission. A restore deletes only this district.
import type { FieldDamage } from '../../client/src/mission/operations/fieldDamage.ts';
import type { Draw } from './messages.ts';

export type Impact = [number, number, number, number, number, number, 'shot' | 'blast' | 'ram'];
export type RecordHit = { district: string; impact: Impact | null };
export const district = (d: Pick<Draw, 'world' | 'seed' | 'shape' | 'extent' | 'held'>) =>
  [d.world, d.seed, d.shape, d.extent, d.held].join('/');
const isList = (value: unknown): value is unknown[] => Array.isArray(value);
const bounded = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && Math.abs(value) < 5000;
const eligible = (p: unknown): p is Impact => {
  if (!isList(p) || p.length !== 7) return false;
  const [x, y, z, a, b, c, kind] = p;
  return (
    (kind === 'shot' || kind === 'blast' || kind === 'ram') &&
    bounded(x) &&
    bounded(y) &&
    bounded(z) &&
    bounded(a) &&
    bounded(b) &&
    bounded(c) &&
    Math.abs(Math.hypot(a, b, c) - 1) < 0.005
  );
};
const limit = 512;
export function restoreGround(damage: FieldDamage, impacts: readonly Impact[]) {
  let t = -128;
  for (const hit of impacts.slice(0, limit)) {
    if (!eligible(hit)) continue;
    const [x, y, z, a, b, c, kind] = hit;
    damage.fire({ x, y, z }, [a, b, c], kind, (t += 0.1));
  }
}
export function historyOfGround(storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>) {
  const memory = new Map<string, Impact[]>();
  const prefix = 'stargrim/ground/r4/1/';
  function read(id: string) {
    let list = memory.get(id);
    if (!list) {
      list = [];
      try {
        const raw = storage?.getItem(prefix + id);
        if (raw && raw.length < 150000) {
          const data: unknown = JSON.parse(raw);
          if (isList(data)) list = data.slice(0, limit).filter(eligible);
        }
      } catch {
        /* Private browsing can disallow local storage. */
      }
      memory.set(id, list);
    }
    return list;
  }
  return {
    read,
    save({ district: id, impact }: RecordHit) {
      const list = read(id);
      if (impact === null) list.length = 0;
      else if (eligible(impact) && list.length < limit) list.push(impact);
      else return 'Full';
      try {
        if (!storage) return 'Session';
        if (list.length) storage.setItem(prefix + id, JSON.stringify(list));
        else storage.removeItem(prefix + id);
        return 'Saved';
      } catch {
        return 'Session';
      }
    },
  };
}
export function localGround() {
  try {
    return historyOfGround(globalThis.localStorage);
  } catch {
    return historyOfGround();
  }
}
