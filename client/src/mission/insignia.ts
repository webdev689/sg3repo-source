import { emblems } from '../platform/envoys.ts';
import { artPicture } from './fetch.ts';

const held = new Map<(typeof emblems)[number], ImageBitmap>();

/** The approved transparent envoy marks, for the ship painter and the Court. One whose download fails is asked for once
 *  more now, and again the next time they are wanted. */
export function insignia(): Promise<(ImageBitmap | null)[]> {
  return Promise.all(
    emblems.map(async (id) => {
      const mark = held.get(id) ?? (await artPicture(id).catch(() => artPicture(id).catch(() => null)));
      if (mark) held.set(id, mark);
      return mark;
    }),
  );
}
