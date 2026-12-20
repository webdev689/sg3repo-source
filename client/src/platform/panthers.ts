export const brakeSeconds = 3.2;
// Seconds on the room's siege clock. The impact clock resets at the pass.
// These slots are reserved before the riflemen in mission/faction/strafe.rs.
export const siegeSpan = 23;
const lane = (x: number, z: number, start: number, stop: number, slot: number) => ({
  x,
  z,
  start,
  stop,
  slot,
  hit: 1.55 + (slot * 0.5 + 0.14) / 10.4,
});
export const pantherLine = [
  lane(0, -147, 13, 19, 0),
  lane(-10, -149, 13.7, 20, 7),
  lane(10, -149, 14.35, 21, 14),
] as const;
export const pantherTail = siegeSpan + Math.max(...pantherLine.map((lane) => lane.hit)) + 1.25;

export const passSpan = 6.3;

// The room resets age at both boundaries. A checkpoint load at
// extraction restores the disabled hulls without replaying the pass.
export function pantherClock(step: string, age: number) {
  if (step === 'siege') return age;
  if (step === 'strafe') return siegeSpan + age;
  if (step === 'extract' || step === 'transit') return siegeSpan + passSpan;
  return -1;
}
