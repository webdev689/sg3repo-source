// Puts the owner's saved picks into the game: writes each on the sound sheet as the board played it, lists its
// recording for the Freesound workflow to bring in, and takes what is settled off the board's offers.
//
//   node tools/sound/board/take.ts <saves.json>   the picks, a JSON list, as the board's database holds them
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { format, resolveConfig } from 'prettier';
import { takesOf } from '../../../client/src/platform/soundSheet.ts';
import { chosen, settingOf, untouched } from './choices.ts';
import type { Cut, Kind, Line, Offer, Pick } from './choices.ts';

type Cue = Readonly<Record<string, unknown>> & { readonly id: string; readonly cut?: readonly number[] };
type Sheet = Record<Exclude<Kind, 'sounds'>, Record<string, Line>> & { sounds: Record<string, Record<string, Line>> };
/** The files a pick is written in, as text. */
export interface Files {
  readonly sheet: string;
  readonly cues: string;
  readonly options: string;
}
/** How loud each sound is heard in the game today, from figures.json. */
export type Heards = Readonly<Record<string, { readonly heard: number } | undefined>>;

const linesOf = (sheet: Sheet, kind: Kind): Record<string, Line> =>
  kind === 'sounds' ? (Object.assign({}, ...Object.values(sheet.sounds)) as Record<string, Line>) : sheet[kind];
const cuesIn = (text: string) => (JSON.parse(text) as { cues: Cue[] }).cues;
const round = (value: number) => Math.round(value * 1000) / 1000;

/** The sheet's text with the line `name` of `kind` replaced, and no other touched. */
function withLine(text: string, kind: Kind, name: string, line: Line): string {
  const from = text.indexOf(`"${kind}": {`);
  const place = text.indexOf(`"${name}": {`, from);
  if (from < 0 || place < 0) throw Error(`the sheet has no ${kind} ${name}`);
  return text.slice(0, place) + `"${name}": ${JSON.stringify(line)}` + text.slice(text.indexOf('}', place) + 1);
}

/** How the Freesound workflow cuts `option` for the game. One cut from `again`, a pick the game has, is cut from its
 *  whole. */
function cueOf(id: string, option: Cut, again: string, use: string, query: string, cues: readonly Cue[]): Cue {
  const whole = again ? cues.find((cue) => cue.id === again) : undefined;
  if (again && !whole?.cut) throw Error(`${id}: no cue ${again} to cut again`);
  const [start = 0, seconds = 1] = option.cut ?? [];
  const pace = Number(whole?.['pace'] ?? 1);
  const gain = round(Number(whole?.['gain'] ?? 0) + (option.gain ?? 0));
  const slowed = round(pace * (option.pace ?? 1));
  return {
    id,
    use,
    query,
    seconds: [0.1, 10],
    picked: option.freesound,
    cut: [round((whole?.cut?.[0] ?? 0) + start * pace), round(seconds * pace)],
    mono: true,
    ...(whole?.['highpass'] ? { highpass: whole['highpass'] } : {}),
    ...(gain ? { gain } : {}),
    ...(option.fade ? { fade: option.fade } : {}),
    ...(option.loop ? { loop: option.loop } : {}),
    ...(slowed !== 1 ? { pace: slowed } : {}),
  };
}

/** `files` with the owner's `picks` in them, and what was done and what is asked, in words. */
export function take(picks: readonly (Pick & { was?: string })[], files: Files, heards: Heards) {
  const said: string[] = [];
  const fresh: string[] = [];
  let sheetText = files.sheet;
  const cueList = JSON.parse(files.cues) as { cues: Cue[] };
  const offerList = JSON.parse(files.options) as { offers: Offer[] };
  for (const pick of picks) {
    const { kind, name, volume } = pick;
    const sheet = JSON.parse(sheetText) as Sheet;
    const lines = Object.hasOwn(sheet, kind) ? linesOf(sheet, kind) : {};
    const line = Object.hasOwn(lines, name) ? lines[name] : undefined;
    if (!line) {
      said.push(`${kind} ${name}: not on the sheet, so left out`);
      continue;
    }
    if (untouched(pick)) continue;
    if (pick.more)
      said.push(`${line.use}: the owner wants others. In their words: ${pick.note || '(nothing written)'}`);
    if (!pick.option && !volume) continue;
    if (pick.was !== undefined && pick.was !== settingOf(line)) {
      said.push(`${line.use}: already taken in, or changed since it was picked, so left as it is`);
      continue;
    }
    const offer = offerList.offers.find((each) => each.kind === kind && each.names[0] === name);
    const option = offer?.options.find(({ id }) => id === pick.option);
    if ((pick.option && !option) || !(Math.abs(volume) <= 40)) {
      said.push(`${line.use}: ${pick.option} at ${volume} dB is not something the board offers, so left out`);
      continue;
    }
    const recording = option?.freesound ? option.id.slice(0, option.id.lastIndexOf('.')) : '';
    // The build measures each option and writes its level and takes beside it: without them it is not what was heard.
    if (recording && typeof option!.set['level'] !== 'number')
      throw Error(`${option!.id} is not measured: build the board, or bring back the options.json it wrote`);
    const old = new Set<string>();
    for (const each of offer?.names ?? [name]) {
      const now = linesOf(sheet, kind)[each]!;
      const heard = heards[each]?.heard;
      // With its own recording kept, a sound is held to how loud it was when the owner set it.
      const from = !option && kind === 'sounds' && heard !== undefined ? { ...now, heard } : now;
      const next = chosen(from, option, volume);
      if (recording) for (const gone of takesOf(now)) old.add(gone);
      sheetText = withLine(sheetText, kind, each, recording ? { ...next, recording } : next);
    }
    if (option && recording) {
      const query = offer?.query ?? recording;
      const takes: Cut[] = [option, ...(option.others ?? [])];
      const ids = takesOf({ recording, takes: takes.map(() => 0) });
      for (const [index, id] of ids.entries()) {
        const cue = cueOf(id, takes[index]!, option.again ?? '', line.use, query, cueList.cues);
        const place = cueList.cues.findIndex((each) => each.id === id);
        if (place < 0) cueList.cues.push(cue);
        else cueList.cues[place] = cue;
        fresh.push(id);
      }
      // A recording nothing plays any more leaves the game.
      const after = JSON.parse(sheetText) as Sheet;
      const played = new Set(
        [...Object.values(linesOf(after, 'sounds')), ...Object.values(after.recorded)].flatMap(takesOf),
      );
      for (const gone of old)
        if (!ids.includes(gone) && !played.has(gone)) {
          cueList.cues = cueList.cues.filter(({ id }) => id !== gone);
          said.push(`${gone}: no sound plays it now, so its cue is gone`);
        }
    }
    if (option) offerList.offers = offerList.offers.filter((each) => each !== offer);
    said.push(`${line.use}: ${option?.words ?? 'the same sound'}${volume ? `, ${volume} dB` : ''}`);
  }
  const changed = JSON.stringify(cuesIn(files.cues)) !== JSON.stringify(cueList.cues);
  return {
    files: {
      sheet: sheetText,
      cues: changed ? withCues(files.cues, cueList.cues) : files.cues,
      options: JSON.stringify(offerList),
    },
    fresh,
    said,
  };
}

/** The cues' text with `cues` in it: one that did not change keeps its own lines. */
function withCues(text: string, cues: readonly Cue[]): string {
  const start = text.indexOf('[', text.indexOf('"cues":')) + 1;
  const own = new Map<string, string>();
  for (const [block] of text.slice(start).matchAll(/^ {4}\{$[^]*?^ {4}\}/gm))
    own.set(JSON.stringify(JSON.parse(block)), block);
  const blocks = cues.map((cue) => own.get(JSON.stringify(cue)) ?? JSON.stringify(cue));
  return `${text.slice(0, start)}\n${blocks.join(',\n')}\n  ]\n}\n`;
}

if (import.meta.main) {
  const ROOT = resolve(import.meta.dirname, '../../..');
  const paths = {
    sheet: join(ROOT, 'client/src/platform/sounds.json'),
    cues: join(ROOT, 'tools/freesound/cues.json'),
    options: join(import.meta.dirname, 'options.json'),
  };
  const [saves] = process.argv.slice(2);
  if (!saves) throw Error('usage: node tools/sound/board/take.ts <saves.json>');
  const read = (path: string) => readFileSync(path, 'utf8');
  const figures = JSON.parse(read(join(ROOT, 'tools/sound/figures.json'))) as { effects: Heards };
  const { files, fresh, said } = take(
    JSON.parse(read(saves)) as Pick[],
    { sheet: read(paths.sheet), cues: read(paths.cues), options: read(paths.options) },
    figures.effects,
  );
  for (const [which, path] of Object.entries(paths)) {
    const layout = { ...(await resolveConfig(path)), filepath: path };
    writeFileSync(path, await format(files[which as keyof Files], layout));
  }
  console.log(said.join('\n') || 'nothing to take in');
  if (fresh.length) console.log(`run the freesound workflow on this branch with only: ${fresh.join(',')}`);
}
