// The lines of the game for the owner's text board: each with an id that lasts while its words do, where a player meets
// it, who says it and what fills it in. The Discord bot's messages are edited in its own panel, so they are left out.
import { createHash } from 'node:crypto';
import { gameWords } from '../gameWords.ts';
import type { Line } from './edits.ts';
import { STORY } from './story.ts';

const READ = /^(client|shared|desktop|crates|server\/(accounts|rooms)|site\/(?!panel))/;
/** Files whose words name sounds, poses, shaders and records for the code, and are drawn nowhere. */
const NEVER_DRAWN =
  /sounds\.json$|crates\/xtask|src\/gpu\/(chartFocus|conquest\w+|start|surface)\.ts$|\/(actorBank|actorPose|combat|fieldAtlas|travelAtlas|nameVoice|pose|scoreTables|soldier)\.ts$/;
/** A key's name, a model's part, a style, a request or a file's place, which only the code reads. */
const FOR_THE_CODE =
  /^\((prefers-|pointer:)|^((Arrow|Page)(Up|Down|Left|Right)|Escape|Enter|Space|Backspace)$|monospace|sans-serif|^Barlow$|^([A-Z][a-z]+){2,}$|^(\{\}, )?(GET|POST|OPTIONS)$|^[\w-]+\/\{\}/;

const DIALOGUE = 'Mission dialogue';
const WEBSITE = 'Website and launcher';
/** Where a player meets the words of a file. The first that fits is its area; the board lists them in this order. The
 *  mission's dialogue is set out by the story, whatever file holds it. */
const AREAS: readonly (readonly [string, RegExp])[] = [
  [
    'Expeditions',
    /(game\/contractBrief|platform\/expeditionNames|mission\/(operations\/(expedition(Log|Plan)|shift(Radio|Papers|Manifest|ReturnLine|Contract))|scene\/expeditionHud))\.ts$/,
  ],
  [DIALOGUE, /mission\/(dialogue|passageDialogue|rescueDialogue)\.ts$/],
  [
    'Galaxy map, briefings and missions',
    /game\/(conquest|galaxy|frontWords|planetWords|brief|transmatPads|companyCall|departure|expedition)|page\/(briefing|menuOutcome)|warWords|operations\/(regions|provinces|sortiePlan|townPlan|conquestPlan)|scene\/(hold|sortie|conquest|way)Hud/,
  ],
  ['Sol Court voices', /courtResidents|crew\/marketStock|recruitIdentity|recruitRoster/],
  ['Practice and backup lines', /^crates\//],
  ['Mission objectives', /introObjective|mission\/repairs/],
  ['HUD and field prompts', /src\/mission\/(scene|arms|crew|hostiles|recovery)|page\/recovery/],
  ['Signs in the world', /src\/(gpu|mission)\//],
  ['Menus and settings', /page\/(menu|settings|opening|notice|perf|inspect\.)|client\/index\.html/],
  ['Gear, items and shops', /market|foundry|armory|item|weapon|loot|pauseInventory|fieldSources|liveries/i],
  ['Commander, crew and friends', /commander|starfarer|social|friends|envoy|recruit|serviceRank|crew\/|vesselName/i],
  ['Sol Court and your vessel', /src\/game\/|page\/(console|operations)|platform\/(ordnance|vesselModules)/],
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

const nameOf = (file: string) => /([^/]+)\.\w+$/.exec(file)![1]!;
/** The place in the code that holds a line, as the story names it. */
export const heldAt = ({ file, from }: { readonly file: string; readonly from?: string }) => `${nameOf(file)}/${from}`;

/** The mission's lines as a player hears them, moment by moment. */
function inStory(lines: readonly (Line & { readonly from?: string })[]): Line[] {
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

/** Every line a player reads or hears in the repository at `root`, area by area: the mission's dialogue in the order it
 *  plays, the rest in the code's order. */
export function boardLines(root: string): Line[] {
  const counts = new Map<string, number>();
  const lines = gameWords(root).map(({ fills, ...word }) => {
    const place = counts.get(word.file) ?? 0;
    counts.set(word.file, place + 1);
    return {
      id: idOf(word.text),
      place,
      ...word,
      area: areaOf(word.file),
      part: plainly(word.file.replace(/^(?!site).*\/|\.\w+$/g, '').replace(/\//g, ' ')),
      ...(fills && { fills: fills.map(filledBy) }),
    };
  });
  // The name of who says a line stands beside it, and the code finds the voice by it.
  const speakers = new Set(lines.flatMap(({ file, who }) => (who ? file + who : [])));
  const drawn = lines.filter(
    ({ file, text }) =>
      READ.test(file) && !NEVER_DRAWN.test(file) && !FOR_THE_CODE.test(text) && !speakers.has(file + text),
  );
  const story = inStory(drawn);
  const told = new Set(story.map(({ file, place }) => `${file}:${place}`));
  const rest = drawn
    .filter(({ file, place }) => !told.has(`${file}:${place}`))
    .map(({ from, ...line }): Line => {
      const within = plainly(from?.split('.').at(-1) ?? '');
      return { ...line, ...(within && { within }) };
    });
  const all = [...story.map(({ from: _from, ...line }: Line & { from?: string }) => line), ...rest];
  return areas.flatMap((area) => all.filter((line) => line.area === area));
}
