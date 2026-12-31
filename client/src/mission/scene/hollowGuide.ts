// The wrist and the field use the same live objective. A nearby membrane is
// not necessarily in the arc of a cut. Only the room can offer the strike.
import type { Run } from '../run.ts';
import { soundCaption } from '../hollowCues.ts';
import { fieldKeys, type FieldControls } from '../../platform/keyBindings.ts';

type State = Pick<Run, 'hollow' | 'blade' | 'p'> & Partial<Pick<Run, 'host'>>;

export function hollowGuide({ hollow, blade, p, host }: State, touch: boolean, pad: boolean, prefs?: FieldControls) {
  if (!hollow || hollow.beat >= 8) return;
  const { target, beat, pickup, threats, taken, canCut, since, cuts } = hollow;
  const use = touch ? 'Use' : pad ? 'A' : fieldKeys(prefs).interact;
  const key = pad ? 'B' : fieldKeys(prefs).melee;
  const strike = touch ? (blade?.drawn ? 'Strike' : 'Quick cut') : pad || !blade?.drawn ? key : 'Click';
  const press = touch ? 'Tap ' + strike : pad || !blade?.drawn ? 'Press ' + key : 'Click';
  if (!taken)
    return {
      ...target,
      waiting: false,
      order: 'Take the Honorblade',
      label: 'Honorblade',
      detail: 'Beside the conduit',
      action: 'Look for the amber light on the deck.',
      hint: 'Take the blade to cut through the growth.',
      field: pickup ? use + '   Take Honorblade' : 'Find the blade by the conduit',
    };
  if (threats > 0) {
    const present = host?.filter((enemy) => enemy.t >= 0 && enemy.hp > 0).length ?? threats;
    return {
      ...target,
      waiting: !present,
      order: beat === 4 ? 'Clear the ward' : 'Survive the breach',
      label: beat === 4 ? 'Ward' : 'Observation bay',
      detail: present === 1 ? 'One hostile' : present + ' hostiles',
      action: present ? press + ' to attack at close range.' : 'Listen for movement.',
      hint: present ? 'Keep moving between strikes.' : 'Stay clear of the walls.',
      field: present ? strike + '   Attack at close range' : '',
    };
  }
  if (beat === 7 || beat === 3)
    return {
      ...target,
      waiting: false,
      order: beat === 3 ? 'Reach the ward' : 'Reach the intake',
      label: beat === 3 ? 'Ward' : 'Intake',
      detail: 'Triage passage',
      action: 'Follow the amber route.',
      hint: beat === 3 ? 'Watch the beds ahead.' : 'Follow the slope down to the intake.',
      field: '',
    };
  const close = Math.hypot(p.x - target.x, p.z - target.z) < 4;
  return {
    ...target,
    waiting: false,
    order: 'Cut through the growth',
    label: 'Membrane',
    detail: cuts + ' of ' + hollow.seals.length + ' cut',
    action: press + ' to cut the red strands.',
    hint: 'Move close and face the seam.',
    field: canCut
      ? strike + '   Cut through the growth'
      : close
        ? 'Move close and face the red seam'
        : beat === 1 && since < 4
          ? 'Approach the red strands'
          : '',
  };
}

// Leave the existing radio plate to the actors. The dead suit reports on
// the instrument strip, where it can also identify sounds on a muted bus.
export function hollowCaption(hollow: State['hollow']) {
  if (!hollow) return;
  const { signal } = hollow;
  if (signal) {
    const split = signal.indexOf('. ');
    if (split > 0) return [signal.slice(0, split), signal.slice(split + 2)] as const;
    if (signal.length > 38) {
      const gap = signal.indexOf(' ', Math.floor(signal.length * 0.42));
      if (gap > 0) return [signal.slice(0, gap), signal.slice(gap + 1)] as const;
    }
    return ['SUIT LINK', signal] as const;
  }
  return soundCaption(hollow);
}

// The suit signal lasts longer than the glass and can overlap all three knocks.
// Keep the sound on a separate line only when both channels are occupied.
export function hollowSound(hollow: State['hollow']) {
  return hollow?.signal ? soundCaption(hollow)?.[1] : undefined;
}
