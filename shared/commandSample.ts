// Decoded only on the server. Temporary witness pads disappear before payment.
// Scores measure the next 4.5 seconds, independently of the eventual mission result.
import { encodePlan, matchesPlan, steps, validPlan } from './commandPlan.ts';

export interface Observation {
  plan: number;
  sample: number;
}

export function unpackSample(sample: unknown) {
  if (
    typeof sample !== 'number' ||
    !Number.isInteger(sample) ||
    sample <= 0 ||
    sample >= 2 ** 30 ||
    ((sample >>> 21) & 15) > 5
  )
    return;
  const context = sample & 63;
  const first = (sample >>> 6) & 7,
    second = (sample >>> 9) & 7;
  if (first < 1 || first > 5 || second < 1 || second > 5) return;
  const autonomous = !!(sample & 4096),
    witnesses = (sample >>> 17) & 15;
  if (autonomous === !!witnesses) return;
  return { context, first, second, autonomous, witnesses };
}
export function acceptSample(
  sample: unknown,
  pad: number,
  actor: number,
  main: number | undefined,
  backup?: number,
  reserve?: number,
): Observation | undefined {
  const scene = unpackSample(sample);
  if (!scene || typeof sample !== 'number' || pad < 0 || pad >= 4 || actor < 0 || actor >= 4) return;
  const { context, first, second, autonomous, witnesses } = scene;
  if (autonomous) {
    const issued = [main, backup, reserve].find((code) => validPlan(code) && matchesPlan(code, context));
    if (actor !== pad || !validPlan(issued) || !matchesPlan(issued, context)) return;
    const [a, b] = steps(issued);
    return first === a && second === b ? { plan: issued, sample } : undefined;
  }
  if (actor === pad || !(witnesses & (1 << pad)) || witnesses & (1 << actor)) return;
  return { plan: encodePlan(63, context, first, second), sample: sample & ~(15 << 17) };
}
export function validObservation(raw: unknown): raw is Observation {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || Object.keys(raw).length !== 2) return false;
  const { plan, sample } = raw as Observation;
  if (!validPlan(plan) || !Number.isInteger(sample) || sample <= 0 || sample >= 2 ** 30 || (sample & (15 << 17)) !== 0)
    return false;
  const aided = !!(sample & 4096);
  const scene = unpackSample(aided ? sample : sample | (1 << 17));
  if (!scene || !matchesPlan(plan, scene.context) || (!aided && (plan & 63) !== 63)) return false;
  const [first, second] = steps(plan);
  return first === scene.first && second === scene.second;
}
export function observations(raw: unknown): Observation[] | undefined {
  if (!Array.isArray(raw) || !raw.length || raw.length > 4 || !raw.every(validObservation)) return;
  if (raw.filter((row) => row.sample & 4096).length > 1) return;
  return raw;
}

export function sampleScore(sample: number) {
  if (sample & (1 << 15)) return -100;
  const startedApart = !!(sample & 2);
  const endedApart = !!(sample & (1 << 14));
  const damaged = !!(sample & (1 << 13));
  const killed = !!(sample & (1 << 16));
  const cohesion = startedApart ? (endedApart ? -24 : 44) : endedApart ? -30 : 0;
  const health = damaged ? -38 : sample & 1 ? 14 : 0;
  return Math.min(100, cohesion + health + (killed ? 40 : 0));
}
