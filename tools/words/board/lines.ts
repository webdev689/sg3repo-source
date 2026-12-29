// The lines of the game for the owner's text board: each with an id that lasts while its words do, where a player meets
// it, who says it and what fills it in. The Discord bot's messages are edited in its own panel, so they are left out.
import { createHash } from 'node:crypto';
import { gameWords } from '../gameWords.ts';
import { areas, DIALOGUE, sectionOf } from './areas.ts';
import type { Line } from './edits.ts';
import { STORY } from './story.ts';
import { UNMET } from './unmet.ts';

const READ = /^(client|shared|desktop|crates|server\/(accounts|rooms)|site\/(?!panel))/;
/** Files whose words name sounds, poses, shaders, meshes, land and records for the code, and are drawn nowhere. */
const NEVER_DRAWN = RegExp(
  String.raw`sounds\.json$|crates/xtask|(^|/)(${[
    'gpu/(actorShadow|bridge(Axis|Shader)|chartFocus|conquest\\w+|missionShadow|raumData|start|surface)',
    'game/(attackTrack|bodySound|commanderPlates|game|menuState|shipPainter|store|thread)',
    'mission/(arms/(blade|kick|ordnanceArt)|crew/heavySoldier|field/\\w+|render/\\w+|vehicles/\\w+)',
    'mission/hostiles/(aftermath|armies|assaultDrill)',
    'mission/scene/(axisSound|draw|landed|vesselFilm|world)',
    'keel/(fittings|hangarPieces|hullPieces|parked|pressureDoors|sections|watchPieces)',
    'operations/(biomes|deployments|districts|expeditionGround|fieldDamage|geography|holdGround|landings|lanes)',
    'operations/(relief|roadside|roadWear|shiftWings)',
    'music/\\w+|net/(channels|warReport|wire)|speech/\\w+',
    'page/(blurb|commanderStorage|dialogueEffects|fittedLayers|main|score|soundThread)',
    'platform/(blurbPlan|callPlan|fetchArt|fieldEffects|fonts|postMark)',
    'war/galaxy|client/src/rules/mission|desktop/src/(graphics|preload|updater)|rooms/(front|roomObject)|shared/chat|crew/portrait',
    'actorBank|actorPose|combat|fieldAtlas|travelAtlas|nameVoice|pose|scoreTables|soldier',
  ].join('|')})\.c?ts$`,
);
/** A key's name, a model's part, a style, a font, a request or a file's place, which only the code reads. */
const FOR_THE_CODE =
  /^\((prefers-|pointer:)|^((Arrow|Page)(Up|Down|Left|Right)|Escape|Enter|Space|Backspace)$|monospace|sans-serif|^(Barlow|DM|NFK?[CD])$|^Bearer |^([A-Z][a-z]+){2,}$|^(\{\}, )?(GET|POST|OPTIONS)$|^[\w-]+\/\{\}/;

/** A name in the code as words: `introObjective` is `Intro objective`. */
export function plainly(name: string): string {
  const words = name.replace(/([a-z\d])([A-Z])/g, '$1 $2').replace(/[-_.]+/g, ' ');
  const text = words.toLowerCase().trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
}
/** What fills a value in, by the last name the code reads it by. */
const filledBy = (code: string) => {
  const name = plainly(/([A-Za-z]\w*)\W*$/.exec(code)?.[1] ?? '').toLowerCase();
  return name.length > 2 && name.length < 25 ? name : 'value';
};

const idOf = (text: string) => createHash('sha256').update(text).digest('hex').slice(0, 16);

const nameOf = (file: string) => /([^/]+)\.\w+$/.exec(file)![1]!;
/** The place in the code that holds a line, as the story names it. */
export const heldAt = ({ file, from }: { readonly file: string; readonly from?: string }) => `${nameOf(file)}/${from}`;

/** The mission's lines as a player hears them, moment by moment. */
function inStory<Held extends Line & { readonly from?: string }>(lines: readonly Held[]): Held[] {
  return STORY.flatMap(([moment, parts], index) =>
    parts.flatMap(({ from, nth, who, when }) => {
      const held = lines.filter((line) => heldAt(line) === from);
      return (nth ? nth.flatMap((each) => held[each - 1] ?? []) : held).map((line) => ({
        ...line,
        area: DIALOGUE,
        part: `${index + 1}. ${moment}`,
        ...(who && { who }),
        ...(when && { when }),
      }));
    }),
  );
}

/** Every line a player reads or hears in the repository at `root`, area by area and section by section: the mission's
 *  dialogue in the order it plays, the rest in the code's order. */
export function boardLines(root: string): Line[] {
  const counts = new Map<string, number>();
  const lines = gameWords(root).map(({ fills, ...word }) => {
    const place = counts.get(word.file) ?? 0;
    counts.set(word.file, place + 1);
    return {
      id: idOf(word.text),
      place,
      ...word,
      ...sectionOf(word.file, plainly(nameOf(word.file))),
      ...(fills && { fills: fills.map(filledBy) }),
    };
  });
  // The name of who says a line stands beside it, and the code finds the voice by it.
  const speakers = new Set(lines.flatMap(({ file, who }) => (who ? file + who : [])));
  const drawn = lines.filter(
    ({ file, text, who }) =>
      READ.test(file) &&
      !NEVER_DRAWN.test(file) &&
      !FOR_THE_CODE.test(text) &&
      !speakers.has(file + text) &&
      !UNMET.some((words) => words[file]?.includes(text)) &&
      // `OrbitDialogue.read` drops the visor's receipts before they are drawn or said.
      who !== 'Visor',
  );
  const story = inStory(drawn);
  const told = new Set(story.map(({ file, place }) => `${file}:${place}`));
  const rest = drawn
    .filter(({ file, place }) => !told.has(`${file}:${place}`))
    .sort((one, two) => one.order - two.order)
    .map(({ from, order: _order, ...line }): Line => {
      const within = plainly(from?.split('.').at(-1) ?? '');
      return { ...line, ...(within && { within }) };
    });
  const all = [...story.map(({ from: _from, order: _order, ...line }) => line), ...rest];
  return areas.flatMap((area) => all.filter((line) => line.area === area));
}
