// The light of the blast in the bay, over the world.
import { prefs, run } from './frame.ts';
import { fade } from './draw.ts';
import { ease } from './shared.ts';

export function rescuePaint() {
  const state = run.rescue;
  if (state?.phase !== 'blast' || run.step !== 'search' || prefs.steady) return;
  const { age } = state;
  fade(0.23 * (1 - ease(age / 0.17)));
  const hit = age - 0.52;
  if (hit < 0) return;
  fade(0.52 * Math.exp(-hit * 7.2), '#ffdfa5');
  fade(0.23 * ease((hit - 0.085) / 0.095) * (1 - ease((hit - 0.19) / 0.39)));
}
