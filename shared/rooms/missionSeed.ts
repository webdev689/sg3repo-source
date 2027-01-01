// The chart, the flying room and the background watch must choose the same assignment
// without requiring the accounts worker to build a terrain mesh for every flight.
import { After } from '../war/aftermath.ts';

export function landingSeed(region: string): number {
  let mark = 0x811c9dc5;
  for (const letter of region) mark = Math.imul(mark ^ letter.charCodeAt(0), 0x01000193);
  return mark >>> 1;
}

/** Freeze the UTC day and the leader's number of victories when the mission is chosen. */
export function missionSeed(site: { seed: number }, day: number, won: number): number {
  return (Math.imul(site.seed ^ Math.imul(day + 1, 0x9e3779b1), 0x85ebca6b) ^ Math.imul(won + 1, 0xc2b2ae35)) >>> 1;
}

/** A raw named survey stays classic. Recovered intelligence takes precedence over the rotation. */
export function operationOrder(seed: number, siteSeed: number, after: number, drill?: number): number {
  return (after & After.intel) !== 0 ? 7 : (drill ?? (seed === siteSeed ? 0 : seed % 8));
}

// Preserve the original charts and reserve every sixth trio for standard recovery.
// Mirrors crates/mission/src/expedition/contract.rs for generated charts with a circuit panel.
const contracts = [1, 3, 4, 2, 2, 1, 5, 5, 6, 6, 8, 7, 7, 7, 8, 0, 0, 0];
export function contractOf(seed: number): number {
  return seed < 109 ? 0 : contracts[(seed - 109) % contracts.length]!;
}
