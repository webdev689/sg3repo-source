// A hostile's sprite standing on the world's ground, with its shadow, and the pads of the Bulwark's.
import { latticePose } from '../hostiles/assaultPose.ts';
import type { Contact } from '../hostiles/hostiles.ts';
import type { Picture } from '../render/g.ts';
import type { Host, Kind } from '../run.ts';
import { Hostiles } from './elsewhere.ts';
import { field, g, prefs, run } from './frame.ts';
import { floorUnder, grade, groundDig, footed, sloping, under } from './level.ts';
import { bulwarkTime, cos, ease, enemySize, sin } from './shared.ts';
import { floorStamp, hashFloat } from './smoke.ts';
import { severedPart, stagger } from './spatter.ts';
import { ordealOf } from './strikeScene.ts';

/** A hostile's sprite of kind `k`, posed `act` at `t`, with its shadow, standing at `x, z` raised by `y`. */
export function creature(
  k: Kind,
  act: string,
  t: number,
  mask: number,
  x: number,
  z: number,
  y = 0,
  dir = 0,
  body?: Host,
) {
  const sliced =
    body?.bladeCut && body.hp <= 0 && act === 'death' && prefs.blood !== false && (k === 'husk' || k === 'skitter')
      ? Hostiles.sever(k, t, mask, g)
      : undefined;
  const a = sliced?.body ?? Hostiles.frame(k, act, t, mask, dir, body ? g : undefined),
    h = enemySize[k];
  const posed = body ? stagger(body, y, a) : { x, y, z, picture: a };
  const attack = body?.hp && body.hp > 0 && body.assault && !body.climb ? latticePose(body.assault) : undefined;
  const leap = body?.assault && body.hp > 0 && ['ambush', 'pounce', 'latch'].includes(body.assault.move);
  const thrown = (body?.ordeal?.up ?? 0) + (attack?.rise ?? 0);
  const sole = leap ? Math.min(y, floorUnder(x, y, z)) : y;
  const airborne = body?.contact === 'vent' || body?.contact === 'scout';
  // A scout ducks into the housing beyond its nav centre. Keep the blood
  // reaction relative to the active body and project the shadow on the deck.
  const tuck = body ? x - body.x : 0;
  ({ x, y, z } = posed);
  x += tuck;
  // Nothing is under its feet for one to lie on while it hangs from a lip.
  if (!body?.climb && !(field && body && body.appearance < 1))
    Hostiles.shadow(
      g,
      k,
      x,
      airborne ? 0 : sole,
      z,
      h * (1 - 0.42 * ease((airborne ? y : thrown + y - sole) / 1.75)),
      (act === 'death' || act === 'deathR') && t > (k === 'bulwark' ? bulwarkTime.shoulder : 0.67),
      act,
      t,
      mask,
      sloping(x, z, y),
    );
  // Use the trimmed deck clearance only after emergence. The highest
  // warning rod is 0.117 m above the floor. Walls still depth-test normally.
  const grounded =
    k === 'bulwark' && act !== 'awaken' && (field ? y >= grade(x, z, y) - groundDig(x, z, y) - 0.05 : y >= 0);
  if (grounded) bulwarkPads(Hostiles.contactsAt(act, t, mask), a, x, y, z, h);
  // Keep the authored contact pads and pools. Only the body can interrupt
  // the key light, including during a fall or a leap out of a vent.
  y += thrown;
  // Curl up around the planted feet, then extend on contact.
  const badKnee = body?.limbs && body.hp > 0 && body.limbs & 2 && act === 'walk';
  const limp = badKnee ? 0.036 * (1 + sin(t * 7.31)) : 0;
  const high = h * (1 - (attack?.curl ?? 0) - limp);
  const wide = h * Hostiles.aspect[k] * (1 + (attack?.curl ?? 0) * 0.14);
  const bottom = y - high * (Hostiles.foot[k] || 0);
  g.cast(a, x, bottom, z, wide, high);
  g.sprite(
    posed.picture,
    x,
    bottom,
    z,
    wide,
    high,
    grounded
      ? field
        ? footed(x, z, y + 0.125, 1.4)
        : y + 0.125
      : body && !thrown && y - sole < 0.05
        ? under(body, x, z, y)
        : undefined,
    false,
    body && ordealOf(body),
    body && body.hp > 0 && !prefs.steady && k !== 'soldier' && k !== 'nest'
      ? (k === 'bulwark' ? 0.16 : 0.085) * (1 + sin(run.t * 3.1 + body.id * 1.9)) +
          0.29 * ease(body.hurt / 0.16) +
          (attack?.heat ?? 0)
      : 0,
  );
  if (sliced && body && (k === 'husk' || k === 'skitter')) severedPart(k, body, sliced, posed);
}
// Place each shadow on the deck along the camera ray through its native
// contact. Rasterized rear toes sit higher than the foreclaws in the image.
// Keep that parallax when the player circles the billboard or aims down.
function bulwarkPads(contacts: readonly Contact[], a: Picture, x: number, y: number, z: number, h: number) {
  const eye = g.cam,
    lean = sloping(x, z, y),
    plane = y + 0.059;
  if (eye.y <= plane) return;
  const scale = h / a.height,
    rx = cos(eye.yaw),
    rz = sin(eye.yaw);
  const edge = a.height * (1 - Hostiles.foot.bulwark);
  const ink = floorStamp('bulwarkPads', 28, 14, (b) => {
    // The material uses an alpha cutout. A fixed dither avoids a stipple
    // pattern changing each frame. Every pad shares this one GPU batch.
    for (let j = 0; j < 14; j++)
      for (let i = 0; i < 28; i++) {
        const d = ((i - 13.5) / 14) ** 2 + ((j - 6.5) / 7) ** 2;
        if (d > 0.39 + 0.61 * hashFloat(j * 28 + i + 93)) continue;
        b.fillStyle = d < 0.24 ? '#05050b' : d < 0.52 ? '#090911' : '#10111a';
        b.fillRect(i, j, 1, 1);
      }
  });
  for (const [cx, cy, load, radius] of contacts) {
    if (load < 0.04) continue;
    const half = (radius + 1) * (0.45 + 0.55 * load),
      rise = (1.16 + radius * 0.133) * (0.42 + 0.58 * load);
    const corner = (u: number, v: number): [number, number, number] => {
      const along = (cx + 0.5 - a.width * 0.5 + u * half) * scale;
      const py = y + (edge - cy - 0.5 - v * rise) * scale;
      const t = (eye.y - plane) / (eye.y - py);
      const [px, pz] = [eye.x + (x + rx * along - eye.x) * t, eye.z + (z + rz * along - eye.z) * t];
      return [px, plane + (lean?.(px, pz) ?? 0), pz];
    };
    g.tile(ink, corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1));
  }
}
