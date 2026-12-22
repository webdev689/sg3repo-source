import { ice, ink, rect, text, white } from './draw.ts';
import { ctx, edge, padMode, playable, run, touchMode } from './frame.ts';
import { rescueStep } from './rescueGuide.ts';
import { stageOf } from '../../platform/introStage.ts';

// Keep clear of the deck transfer target above and Pause on the right.
// The camera stays available while the movement controls disappear on a lift.
function bounds(touch: boolean) {
  const key = touch ? 0 : padMode ? 52 : 23;
  const x = (touch ? 679 : 727) + edge.r;
  const y = (touch ? 83 : 69) + edge.t;
  const half = touch ? 29 : 25;
  return { x, y, key, left: x - half - key, right: x + half };
}

/** Captions share the top edge in third person and on touch screens. */
export function viewControlLeft() {
  return bounds(touchMode).left;
}

export function onViewControl(x: number, y: number, touch: boolean) {
  // Use the pointer's device even on the first tap after keyboard play.
  if (run && stageOf(run.step).screen === 'hub') return false;
  const button = bounds(touch);
  return x >= button.left && x <= button.right && Math.abs(y - button.y) <= (touch ? 26 : 11);
}

export function viewControl(thirdPerson: boolean) {
  if (!playable() || stageOf(run.step).screen === 'hub' || rescueStep(run) === 'blast') return;
  const { x, y, key } = bounds(touchMode);
  const height = touchMode ? 34 : 22;
  const width = touchMode ? 27 : 25;
  ctx.save();
  ctx.translate(x, y);
  rect(-width - key, -height / 2, width * 2 + key, height, '#07131edb');
  if (key) {
    rect(-width - key + 3, -8, key - 3, 16, '#234050');
    text(padMode ? 'D-pad ↓' : 'V', -width - key / 2 + 1.5, 3.5, 10, white, 'center');
  } else {
    ctx.strokeStyle = '#c2d7cdad';
    ctx.lineWidth = 1;
    ctx.strokeRect(-width, -height / 2, width * 2, height);
  }
  // A camera with a raised finder and a cut-out lens.
  rect(-19, -5, 16, 11, ice);
  rect(-15, -7, 8, 2, ice);
  ctx.fillStyle = ink;
  ctx.beginPath();
  ctx.arc(-11, 0.5, 4, 0, Math.PI * 2);
  ctx.fill();
  rect(-12.5, -1, 3, 3, ice);
  text(thirdPerson ? '3P' : '1P', 11, 4, 11, white, 'center');
  ctx.restore();
}
