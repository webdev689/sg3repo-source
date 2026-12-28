import type { ExpeditionState } from '../../rules/operation.ts';
// Preserve the original charts and reserve every sixth trio for standard recovery.
const contracts = [1, 3, 4, 2, 2, 1, 5, 5, 6, 6, 8, 7, 7, 7, 8, 0, 0, 0];
export function contractOf(seed: number): number {
  return seed < 109 ? 0 : contracts[(seed - 109) % contracts.length]!;
}
export { contractAction, contractNames } from '../../platform/expeditionNames.ts';
export function contractHint(c: NonNullable<ExpeditionState['contract']>, pinned?: string) {
  if (c.loss > 0) return 'Close the air valves at the relay or freight.';
  if (pinned === 'release') return 'Open the freight door to reach the entry pad.';
  if (pinned === 'box') return 'Play the recording to unlock the weapon case.';
  if (pinned === 'case') return 'Inspect the weapon or extract.';
  if (pinned === 'rescue') return 'Evacuate the survivor to speed up extraction.';
  if (c.action === 3) return 'Stay near the carriage while the winch runs.';
  if (c.alternative === 30) return 'Recover the drill head or return to the pad.';
  if (c.kind === 8 && c.completed && c.other) return 'Leave now or go deeper for more salvage.';
  if (c.completed)
    return c.survivor
      ? 'The survivor is safe and the pad will charge faster.'
      : c.rescue
        ? 'A survivor still needs a lift.'
        : 'Return to the entry pad.';
  if (c.action === 12) return 'Choose supplies or a faster, safer return.';
  if (c.action === 5) return 'Choose which deck to keep dry.';
  if (c.kind === 7 && c.phase < 3) return 'Seal all three openings before the growth spreads.';
  if (c.kind === 5 && c.phase < 3) return 'Tune three aerials in any order.';
  if (c.kind === 6 && c.rescue) return 'Check the register for a survivor.';
  if (c.kind === 3 && c.phase === 2) return 'Use freight if the intake fails.';
  if (c.kind === 1 && c.phase === 3) return 'Secure the load before calling the transmat.';
  if (c.rescue) return 'Check the circuit box for a survivor.';
  return [
    'Check the entry pad.',
    'Get the sealed load out.',
    'Move water to clear the deck.',
    'Follow the roots below the rock.',
    'Keep the observation panes intact.',
    'Find the buried transmitter.',
    'Trace the missing patrol.',
    'Keep the entry pad clear.',
    'Collect one sample to open the return route.',
  ][c.kind]!;
}

// Short station plates share the action ids that drive the hold prompts.
// Neither a live circuit nor an unlocked freight door proves its task is done.
const plates = [
  'RECORDER',
  'WINCH',
  'CARRIAGE',
  'ESCORT',
  'SECURE LOAD',
  'TO REGISTER',
  'TO FREIGHT',
  'PUMPS',
  'SEAL SUMP',
  'SOUND CAVE',
  'CUT ROOTS',
  'CORE SAMPLE',
  'ARMORY POWER',
  'PAD POWER',
  'SEAL HULL',
  'AIR SUPPLY',
  'RELAY AERIAL',
  'FIELD AERIAL',
  'ROOF AERIAL',
  'FIND SOURCE',
  'PATROL LOG',
  'FIELD TAG',
  'MATCH NAMES',
  'BURN NEST',
  'FLUSH DUCT',
  'SEAL VENT',
  'QUARANTINE',
  'SHAFT LOCK',
  'SAMPLE',
  'GO DEEPER',
  'DRILL HEAD',
  'AIR VALVES',
  'SURVIVOR',
  'OPEN FREIGHT',
];
const active = (id: number) => ({ label: plates[id] ?? 'CHECK ORDERS', status: 'active' as const });
const done = (label: string) => ({ label, status: 'done' as const });
const idle = (label: string) => ({ label, status: 'idle' as const });

export function contractReader(s: ExpeditionState, r: { role: string; x: number; z: number }) {
  const c = s.contract;
  if (!c) return;
  const here = (p?: { x: number; z: number }) => p && Math.abs(r.x - p.x) < 0.01 && Math.abs(r.z - p.z) < 0.01;
  const role = r.role;
  const panel = here(s.incident?.panel);
  if (c.action && (here(c.objective) || (c.action === 3 && role === 'roll'))) return active(c.action);
  if (c.alternative && here(c.other)) return active(c.alternative);
  // The wrist lists two of the three simultaneous stations. The remaining
  // aerial or vent is usable immediately, including after a reconnect.
  if (c.phase === 0 && c.kind === 5 && role === 'roll') return active(18);
  if (c.phase === 0 && c.kind === 7 && panel) return active(25);
  if (here(c.rescue)) return active(32);
  const working = s.exit.phase === 'locked' || s.exit.phase === 'ready';
  if (working && c.loss > 0 && (role === 'relay' || role === 'release')) return active(31);
  if (s.exit.phase === 'locked' && c.phase > 0 && !c.power) {
    if (role === 'relay') return active(12);
    if (panel) return active(13);
  }
  if (role === 'box') return s.opened ? done('PLAYED') : s.recovered ? active(0) : idle('LOCKED');
  if (role === 'release')
    return s.shortcut ? done('OPEN') : s.powered && s.exit.phase !== 'gone' ? active(33) : idle('LOCKED');
  if (panel)
    return c.power === 2 ? done('PAD ONLINE') : c.survivor && c.kind !== 6 ? done('EVACUATED') : idle('CIRCUIT');
  if (role === 'relay') {
    if (c.power === 1) return done('SUPPLIED');
    if (c.kind === 1 && c.phase > 0) return done('WINCH ON');
    if (c.kind === 5 && c.mask & 1) return done('TUNED');
    return c.phase > 0 ? done('ONLINE') : idle('STANDBY');
  }
  if (role === 'roll') {
    if (c.kind === 6 && c.survivor) return done('EVACUATED');
    if (c.kind === 5 && c.mask & 4) return done('TUNED');
    if (c.kind === 7 && c.mask & 1) return done('CLEARED');
    if (c.kind === 1 && c.phase >= 3) return done('DELIVERED');
    if (c.kind === 3 && c.phase >= 2) return done('ROOTS CUT');
    if (c.kind === 4 && c.completed) return done('AIR ONLINE');
    return idle('STANDBY');
  }
  return undefined;
}
