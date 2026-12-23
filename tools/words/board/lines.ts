// The lines of the game for the owner's text board: each with an id that lasts while its words do, where a player meets
// it, who says it and what fills it in. The Discord bot's messages are edited in its own panel, so they are left out.
import { createHash } from 'node:crypto';
import { gameWords } from '../gameWords.ts';
import type { Line } from './edits.ts';

const READ = /^(client|shared|desktop|crates|server\/(accounts|rooms)|site\/(?!panel))/;
/** Files whose words name sounds, poses, shaders and records for the code, and are drawn nowhere. */
const NEVER_DRAWN =
  /sounds\.json$|crates\/xtask|src\/gpu\/(chartFocus|conquest\w+|start|surface)\.ts$|\/(actorBank|actorPose|combat|fieldAtlas|travelAtlas|nameVoice|pose|scoreTables|soldier)\.ts$/;
/** A key's name, a style, a request or a file's place, which only the code reads. */
const FOR_THE_CODE =
  /^\((prefers-|pointer:)|^((Arrow|Page)(Up|Down|Left|Right)|Escape|Enter|Space|Backspace)$|monospace|sans-serif|^(\{\}, )?(GET|POST|OPTIONS)$|^[\w-]+\/\{\}/;

const WEBSITE = 'Website and launcher';
/** Where a player meets the words of a file. The first that fits is its area; the board lists them in this order. */
const AREAS: readonly (readonly [string, RegExp])[] = [
  ['Mission dialogue', /mission\/(dialogue|passageDialogue|rescueDialogue)\.ts$/],
  ['Sol Court voices', /courtResidents|crew\/marketStock|recruitIdentity|recruitRoster/],
  ['Practice and backup lines', /^crates\//],
  ['Mission objectives and HUD', /src\/mission\/(scene|arms|crew|hostiles|recovery)|introObjective|page\/recovery/],
  ['Signs in the world', /src\/(gpu|mission)\//],
  ['Menus and settings', /page\/(menu|settings|opening|notice|perf|inspect\.)|client\/index\.html/],
  ['Gear, items and shops', /market|foundry|armory|item|weapon|loot|pauseInventory|fieldSources|liveries/i],
  ['Commander, crew and friends', /commander|starfarer|social|friends|envoy|recruit|serviceRank|crew\/|vesselName/i],
  ['Sol Court, your vessel and the galaxy', /src\/game\//],
  ['Accounts, connection and errors', /./],
];
export const areas = [...AREAS.map(([name]) => name), WEBSITE];
const areaOf = (file: string) => (file.startsWith('site/') ? WEBSITE : AREAS.find(([, files]) => files.test(file))![0]);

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

/** Every line a player reads or hears in the repository at `root`, in the code's order, area by area. */
export function boardLines(root: string): Line[] {
  const counts = new Map<string, number>();
  const lines = gameWords(root).map(({ within, fills, ...word }): Line => {
    const place = counts.get(word.file) ?? 0;
    counts.set(word.file, place + 1);
    return {
      id: idOf(word.text),
      place,
      ...word,
      area: areaOf(word.file),
      part: plainly(word.file.replace(/^(?!site).*\/|\.\w+$/g, '').replace(/\//g, ' ')),
      ...(within && { within: plainly(within) }),
      ...(fills && { fills: fills.map(filledBy) }),
    };
  });
  // The name of who says a line stands beside it, and the code finds the voice by it.
  const speakers = new Set(lines.flatMap(({ file, who }) => (who ? file + who : [])));
  const drawn = lines.filter(
    ({ file, text }) =>
      READ.test(file) && !NEVER_DRAWN.test(file) && !FOR_THE_CODE.test(text) && !speakers.has(file + text),
  );
  return areas.flatMap((area) => drawn.filter((line) => line.area === area));
}
