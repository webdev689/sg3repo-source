// What the game boots with, but for what its device or the player's settings decide. The page has it begun while the
// opening plays, as far as the film can spare the link, and the start waits for the rest of it.
import { loadRescueCarry } from '../mission/crew/rescueCarry.ts';
import { Arms, Crew, Hostiles, Raum } from '../mission/scene/elsewhere.ts';
import type { Film } from '../mission/scene/frame.ts';
import { prepareWrist } from '../mission/scene/wristArt.ts';
import { artPicture } from '../mission/fetch.ts';
import { artAtOnce } from '../platform/fetchArt.ts';
import { loadedFaces } from '../platform/fonts.ts';
import type { FilmSaid, Prefs } from '../platform/messages.ts';
import { defaultVolume } from '../platform/preferences.ts';
import { loadMission, type MissionOptions } from '../rules/mission.ts';

/** The settings before the page says its own: the reference's. */
export const FIRST_PREFS: Prefs = {
  steady: false,
  assist: true,
  story: false,
  volume: defaultVolume,
  sens: 1,
  saver: false,
};

/** The settings the rules read. */
export const optionsOf = ({ assist, story, steady }: Prefs): MissionOptions => ({ assist, story, steady });

/** The file a room kept, as it is read: one that is no JSON is none. */
export function fileIn(saved: string | null): unknown {
  try {
    return JSON.parse(saved ?? 'null');
  } catch {
    return null;
  }
}

/** The title film as the 2D layer reads it: before the page shows a picture, not yet ready, so the poster shows. */
export const filmOf = (film: FilmSaid | null, poster: ImageBitmap): Film => ({
  readyState: film?.frame ? film.readyState : 0,
  currentTime: film?.currentTime ?? 0,
  image: film?.frame ?? poster,
});

/** How many files come at a time beside the opening's film: two of an even link's three shares, and the film's lead is
 *  watched the while. */
const BESIDE_FILM = 2;

/** Loads the three faces into the thread's own fonts, which its 2D layer draws with. */
async function loadFonts(): Promise<void> {
  const fonts = (self as unknown as { fonts: FontFaceSet }).fonts;
  for (const face of await loadedFaces()) fonts.add(face);
}

const load = () =>
  Promise.all([
    loadMission(),
    artPicture('mission/title/poster'),
    Crew.ready,
    prepareWrist(),
    loadRescueCarry(),
    Raum.ready,
    Arms.ready,
    Hostiles.ready,
    loadFonts(),
  ]);
let loading: ReturnType<typeof load> | undefined;

/** The rules, the title's poster, and every part ready that `load` names, begun once. A failure is the start's to say:
 *  one that comes before it is let go, and the start asks again. */
function parts(): ReturnType<typeof load> {
  loading ??= load();
  loading.catch(() => (loading = undefined));
  return loading;
}

/** While the opening plays, before the start: begins the parts as the film can spare the link, and holds them back as
 *  it cannot. */
export function preload(comes: boolean): void {
  artAtOnce(comes ? BESIDE_FILM : 0);
  if (comes) void parts();
}

/** The parts, for the start, which waits on them: whatever is still to come of them, or of any art, comes at once. */
export function bootParts(): ReturnType<typeof load> {
  artAtOnce(Infinity);
  return parts();
}

/** The longest frame the reference steps whole, seconds: a longer one is let go. */
export const FRAME_MOST_S = 0.14;
