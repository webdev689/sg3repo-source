// The projection, strike strip and Boost gauge share the station artwork at 16 by 14.
import type { Painter } from './portrait/painter.ts';
import { emblemOf } from './ordnanceEmblems.ts';
import { accent } from './ordnancePlate.ts';

export function broughtIcon({ box }: Painter, id: string, x: number, y: number, ink: string): boolean {
  const emblem = emblemOf(id, 'small');
  if (!emblem) return false;
  for (const span of emblem) {
    box(x + span.x, y + span.y, span.width, span.height, span.colour === accent ? ink : span.colour);
  }
  return true;
}
