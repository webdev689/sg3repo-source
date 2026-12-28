import { deck, type ExpeditionPlan } from './expeditionPlan.ts';
import { elevation } from './shiftStrata.ts';
import type { XZ } from './land.ts';

// Display units for the rules in crates/mission/src/expedition.rs and expedition/encounters.rs.
// The room decides occupancy, advances the relay and resolves every breach.
export const relaySeconds = 12,
  relayRadius = 6,
  breachRadius = 4.5;

// Use the same strict vertical clearance as Run::board. A player on the
// overhead service walk is outside even when their marker covers the pad.
export function insideLanding(
  plan: ExpeditionPlan,
  at: XZ & { readonly motion?: { readonly height: number } | undefined },
  exit: XZ & { readonly radius: number },
) {
  if (Math.hypot(at.x - exit.x, at.z - exit.z) > exit.radius) return false;
  return !at.motion || at.motion.height - (deck + elevation(plan, at.z)) < 2;
}
