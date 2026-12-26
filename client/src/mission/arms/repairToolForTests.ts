// The Repair Tool at rest, as the rules send it before it is first held to anything, for the tests of what draws it.
import type { RepairView } from './repairTool.ts';

export function repairIdle(grade: number): RepairView {
  return { grade, target: null, approved: false, advance: 0, rest: 1, spin: 0, braced: 0 };
}
