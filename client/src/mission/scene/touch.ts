// The touch controls' drawing half (`touch.js`): which buttons show, where a finger lands on the 768×432 layer, and
// the sticks and buttons drawn over the HUD.
// Optional dual-zone touch controls. The left thumb steers, the right turns.
// Action buttons keep their own pointer ids so looking and firing can overlap.
import { text, white } from './draw.ts';
import { ctx, playable, profile, readTag, run, touches } from './frame.ts';
import { clamp, combatSteps, fragSteps, pi } from './shared.ts';

/** A button: its label, centre, radius, and the key it presses. */
export type Button = [string, number, number, number, string];

/** The buttons of this moment. */
export const touchButtons = () => {
  const arr: Button[] = [['II', 733, 79, 18, 'pause']];
  if (!playable() || run.step === 'orbit') return arr;
  if (run.gun) arr.push(['FIRE', 689, 302, 31, 'fire'], ['AIM', 713, 231, 22, 'aim'], ['R', 639, 353, 20, 'r']);
  if ((run.ammo.Gatling ?? null) !== null) arr.push(['SWAP', 589, 351, 20, 'x']);
  if (combatSteps.includes(run.step)) arr.push(['EVADE', 554, 289, 22, 'f']);
  const repeat = profile.drill && run.step === 'heavy';
  if (run.step === 'throw' || repeat) arr.push(['CAST', 633, 251, 24, 'q']);
  if (fragSteps.includes(run.step) || (profile.drill && ['throw', 'heavy'].includes(run.step)))
    arr.push(['FRAG', 653, 189, 23, 'g']);
  if (profile.drill && run.step !== 'inbound') arr.push(['HAND', 553, 227, 22, 'h']);
  if (readTag() || ['search', 'heavy', 'pad', 'extract'].includes(run.step))
    arr.push(['USE', repeat ? 578 : 620, repeat ? 282 : 255, 26, 'e']);
  return arr;
};
/** Where a pointer event lands on the 768×432 layer, given the overlay's box on the page `b`. */
export function coordinates(
  e: { clientX: number; clientY: number },
  b: { left: number; top: number; width: number; height: number },
) {
  return [((e.clientX - b.left) * 768) / b.width, ((e.clientY - b.top) * 432) / b.height] as const;
}
/** The move stick and the buttons. */
export function touchHud() {
  const disk = (x: number, y: number, r: number, t: string) => {
    ctx.fillStyle = 'rgba(7,17,26,.6)';
    ctx.strokeStyle = '#c2d7cdad';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, pi * 2);
    ctx.fill();
    ctx.stroke();
    if (t) text(t, x, y + 3.5, 10.5, white, 'center', 'Space');
  };
  const a = Array.from(touches.values()).find((t) => t.k === 'move'),
    x = a ? a.x : 80,
    y = a ? a.y : 287;
  disk(x, y, 34, '');
  disk(a ? x + clamp(a.u - x, -30, 30) : x, a ? y + clamp(a.v - y, -30, 30) : y, 13, '');
  for (const [t, x, y, r] of touchButtons()) disk(x, y, r, t);
}
