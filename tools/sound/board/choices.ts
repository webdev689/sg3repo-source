// What the owner picks on the sound board, and the line of the sound sheet each pick makes. The board plays a pick by
// the same line the game gets (take.ts), so what is saved is what was heard.
import options from './options.json' with { type: 'json' };

/** The sheet's parts whose lines the board sets: `sounds.json`'s own names for them. */
export type Kind = 'sounds' | 'recorded' | 'music' | 'rooms';
/** A line of the sheet, as its JSON holds it. */
export type Line = Readonly<Record<string, unknown>> & {
  readonly use: string;
  readonly level?: number;
  readonly recording?: string;
  readonly takes?: readonly number[];
};

/** A Freesound recording and how it is cut. */
export interface Cut {
  readonly freesound?: number;
  readonly title?: string;
  readonly author?: string;
  readonly cut?: readonly number[];
  readonly mono?: boolean;
  readonly gain?: number;
  readonly fade?: number;
  readonly pace?: number;
  /** The seconds a loop's end takes to run into its start; without it, it plays once. */
  readonly loop?: number;
}
/** Something the board offers in a sound's place: a recording, or for music what plays. */
export interface Option extends Cut {
  readonly id: string;
  readonly words: string;
  /** What it sets on the sound's line. */
  readonly set: Readonly<Record<string, unknown>>;
  /** The cue (tools/freesound/cues.json) whose pick this cuts another way. */
  readonly again?: string;
  /** Its other takes, which play in turn with it. */
  readonly others?: readonly Cut[];
}
export interface Offer {
  readonly kind: Kind;
  /** The sounds one pick sets, the first the board's row. */
  readonly names: readonly string[];
  readonly query?: string;
  readonly options: readonly Option[];
}
export const OFFERS = options.offers as readonly Offer[];

/** Each take of an option: the recording's name, its cut, and its file beside the page. An MP3 would gap a loop. */
export const takesIn = (option: Option) =>
  [option, ...(option.others ?? [])].map((cut: Cut, index) => {
    const id = `${option.id}${index ? `.${index + 1}` : ''}`;
    return { id, cut, file: `options/${id}.${cut.loop ? 'wav' : 'mp3'}` };
  });

/** The owner's pick for one row of the board, as the page's database keeps it. */
export interface Pick {
  readonly kind: Kind;
  readonly name: string;
  /** The option picked, by its id; empty for the sound as it is. */
  readonly option: string;
  /** Louder or quieter than the board played it at first, dB. */
  readonly volume: number;
  /** The owner wants others to choose from, and what they should be like. */
  readonly more: boolean;
  readonly note: string;
}
export const asItIs = (kind: Kind, name: string): Pick => ({
  kind,
  name,
  option: '',
  volume: 0,
  more: false,
  note: '',
});
export const untouched = (pick: Pick): boolean => !pick.option && !pick.volume && !pick.more && !pick.note;

/** A row's key: its document's name in the page's database, which a dot would split. */
export const keyOf = (kind: Kind, name: string): string => `${kind}-${name.replaceAll('.', '-')}`;
export const offerFor = (kind: Kind, name: string): Offer | undefined =>
  OFFERS.find((offer) => offer.kind === kind && offer.names[0] === name);
/** Every sound a row sets. */
export const namesOf = (kind: Kind, name: string): readonly string[] => offerFor(kind, name)?.names ?? [name];

/** What of `line` a pick changes, so a save is known to be of the sound the game has now. */
export const settingOf = (line: Line): string =>
  ['recording', 'level', 'piece', 'plays', ...(line.sfx !== undefined ? ['sfx'] : []), ...(line.takes ? ['takes'] : [])]
    .map((key) => JSON.stringify(line[key] ?? ''))
    .join(' ');

/** Where the page finds a file of the art. claude.ai serves no FLAC and no pack to a page, so each goes as base 64. */
export const servedAs = (from: string, hash: string): string =>
  `art/${hash.slice(0, 8)}${/\.(?:flac|bin)$/.test(from) ? '.txt' : from.slice(from.lastIndexOf('.'))}`;

const cents = (value: number) => Math.round(value * 100) / 100;
/** The sheet's `line` with `option` in its place, if any, `volume` dB louder. */
export function chosen(line: Line, option: Option | undefined, volume: number): Line {
  const next: Record<string, unknown> = { ...line };
  if (option) {
    // The old recording's speed, its takes, its slow start and its wait for a pick go with it.
    if ('recording' in option.set) for (const gone of ['rate', 'takes', 'hits', 'waits', 'sfx']) delete next[gone];
    Object.assign(next, option.set);
    // Music that no longer plays has no level.
    if ('plays' in option.set) for (const gone of ['level', 'piece']) delete next[gone];
    if ('piece' in option.set) delete next['plays'];
  }
  // A volume set by ear is the owner's pick, so the sound waits for none.
  if (volume) delete next['waits'];
  for (const level of ['level', 'heard', 'sfx'])
    if (typeof next[level] === 'number') next[level] = cents(next[level] + volume);
  return next as Line;
}
