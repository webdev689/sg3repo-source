// Command deck. Walk in from port, open out across the chart table, then
// settle on the commander's mark with the right half free for the form.
// The round bridge opens at z -6.6, and its aft wall is solid past 1.5 m either side: the lens stays forward of it.
import { stageOf } from '../../platform/introStage.ts';
import type { Camera } from '../render/g.ts';
import { ease, mix } from './shared.ts';

type Scene = 'arrival' | 'portrait' | 'report';
export function onDeck(s: string): Scene | undefined {
  const stage = stageOf(s);
  if (stage.inPerson) return stage.screen === 'debrief' ? 'report' : 'arrival';
  if (stage.form === 'create' || stage.form === 'history') return 'portrait';
  return undefined;
}

export function bridgeView(scene: Scene, t: number, steady: boolean): Camera {
  if (scene === 'report') {
    // Keep feet and contact shadows clear of the caption box through both lines.
    const push = steady ? 0 : ease(t / 8.4);
    return {
      x: -0.11 + 0.17 * push,
      y: 1.33,
      z: -6.42 - 0.12 * push,
      yaw: 0.022,
      pitch: -0.171 - 0.006 * push,
      fov: 0.84,
    };
  }
  const preview = scene === 'portrait';
  // Steady camera uses two locked shots in place of the tracking shot. Editing and
  // resuming start on exactly the same frame as the end of the film.
  const track = preview || steady ? 1 : ease(t / 2.6);
  const pan = preview ? 1 : steady ? Number(t >= 3.78) : ease((t - 1.65) / 4.38);
  const wide = Math.sin(Math.PI * pan);
  return {
    x: mix(steady ? -1.75 : -1.92 + 0.68 * track, 2, pan),
    y: mix(1.44 - 0.09 * track, 1.36, pan),
    z: mix(-7.12 + 0.03 * track, -6.9, pan) + 0.12 * wide,
    yaw: 0.08 - 0.17 * wide,
    pitch: mix(-0.174 + 0.012 * track, -0.145, pan),
    fov: 0.8 + 0.04 * track + 0.025 * wide + 0.055 * pan,
  };
}
