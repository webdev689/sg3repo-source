import { fieldIdentity } from '../../platform/fieldIdentity.ts';
import { drawCarryView } from '../arms/carryView.ts';
import { getTone, live, prepare, requested } from '../arms/sheets.ts';
import { bay, bayCarry } from '../recovery.ts';
import { ctx, edge, g, outsideView, prefs, profile, run } from './frame.ts';
import { fade, gold, ice, rect, text, white } from './draw.ts';
import { ease, hypot } from './shared.ts';

// Keep the central interaction and the room visible throughout the exchange.
export function rescueCaption(who: string, line: string) {
  const x = 384 + edge.x,
    y = edge.t + (run.rescue?.phase === 'loss' ? 52 : 25);
  ctx.font = '15px Space';
  const w = Math.ceil(ctx.measureText(line).width) + 38;
  const band = ctx.createLinearGradient(x - w / 2, y, x + w / 2, y);
  band.addColorStop(0, '#03070900');
  band.addColorStop(0.1, '#030709bb');
  band.addColorStop(0.9, '#030709bb');
  band.addColorStop(1, '#03070900');
  rect(x - w / 2, y - 13, w, 41, band);
  ctx.shadowColor = '#000';
  ctx.shadowBlur = 4;
  text(
    who === 'Venn' ? (profile.intro ? 'COMMANDER' : 'VENN') : 'YOU',
    x,
    y,
    9.5,
    who === 'Venn' ? ice : gold,
    'center',
  );
  text(line, x, y + 19, 15, white, 'center', 'Space');
}

export function rescuePaint() {
  const state = run.rescue;
  if (!state || run.step !== 'search') return;
  const { phase, age } = state,
    steady = prefs.steady;
  // Only the paired lift, carry and set-down need first-person hands.
  // The revive hold is shown by the interaction bar in rescueHud.
  const carry = bayCarry(run);
  if (!outsideView && carry) {
    const tone = getTone(profile.steel && profile.drill ? 'Bionic' : fieldIdentity(profile).look.skin);
    if (requested?.tone !== tone) void prepare(tone);
    const hands = live?.tone === tone ? live : undefined;
    const deck =
      phase === 'lift' ? g.project(bay.fallen.x, 0.012, bay.fallen.z) : g.project(bay.safe.x, 0.045, bay.safe.z);
    const heat = ease(1 - hypot(run.p.x - bay.fallen.x, run.p.z - bay.fallen.z) / 3.4);
    drawCarryView(ctx, run, carry, hands, deck, steady, edge.w, edge.h, heat);
  }
  if (steady) return;
  if (phase === 'blast') {
    fade(0.23 * (1 - ease(age / 0.17)));
    const hit = age - 0.52;
    if (hit >= 0) {
      fade(0.52 * Math.exp(-hit * 7.2), '#ffdfa5');
      fade(0.23 * ease((hit - 0.085) / 0.095) * (1 - ease((hit - 0.19) / 0.39)));
    }
  }
}
