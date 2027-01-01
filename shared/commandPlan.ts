// A maneuver is a conjunction of observable conditions followed by two actions.
// The frozen room accepts the same eighteen bits as the mission. No actor IDs travel.
export const moves = ['hold position', 'give cover', 'regroup', 'flank', 'push forward'] as const;
const signals = [
  ['under fire', 'out of fire'],
  ['split up', 'together'],
  ['someone down', 'everyone up'],
  ['extracting', 'before evac'],
  ['enemy in sight', 'no target'],
  ['hurt badly', 'still fit'],
] as const;
export const conditionMask = (plan: number) => plan & 63;
export const conditionValue = (plan: number) => (plan >>> 6) & 63;
export function steps(plan: number): [number, number] {
  return [(plan >>> 12) & 7, (plan >>> 15) & 7];
}
export function decodePlan(plan: number) {
  const [first, second] = steps(plan);
  return { mask: conditionMask(plan), value: conditionValue(plan), first, second };
}
export function validPlan(plan: unknown): plan is number {
  if (typeof plan !== 'number' || !Number.isInteger(plan) || plan <= 0 || plan >= 1 << 18) return false;
  const { mask, value, first, second } = decodePlan(plan);
  return mask !== 0 && !(value & ~mask) && first >= 1 && first <= 5 && second >= 1 && second <= 5;
}
export function encodePlan(mask: number, value: number, first: number, second: number) {
  if (
    ![mask, value, first, second].every(Number.isInteger) ||
    mask < 1 ||
    mask > 63 ||
    value < 0 ||
    value > 63 ||
    first < 1 ||
    first > 5 ||
    second < 1 ||
    second > 5 ||
    (value & ~mask) !== 0
  )
    throw new RangeError('Invalid maneuver');
  return mask | (value << 6) | (first << 12) | (second << 15);
}
export const visibleScene = (scene: number) => Number.isInteger(scene) && scene >= 0 && scene <= 63;
export function matchesPlan(plan: number, context: number) {
  return visibleScene(context) && validPlan(plan) && (context & conditionMask(plan)) === conditionValue(plan);
}
export function describeSteps(plan: number) {
  const [first, second] = steps(plan);
  return first === second ? moves[first - 1] + ' throughout' : moves[first - 1] + ', then ' + moves[second - 1];
}
export function describeConditions(plan: number) {
  const { mask, value } = decodePlan(plan);
  return signals
    .flatMap(([yes, negative], i) => (mask & (1 << i) ? [value & (1 << i) ? yes : negative] : []))
    .join(', ');
}
export function describePlanRule(plan: number) {
  return describeConditions(plan) + ' → ' + describeSteps(plan);
}
