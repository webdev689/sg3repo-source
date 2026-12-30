import type { Foundry } from '../armory.ts';
import { roll } from './recruitIdentity.ts';

// Save format: permanent block number plus position. Freeze existing rows, including both halves
// of a paired list. Extend the catalogs with new block numbers so no old name changes.
// Keep each little sentence together. Pairs within a row are written to work in any combination.
const catalogs = new Map<number, readonly string[]>();
const issued = new Set<string>();
function block(id: number, words: string, ends?: string) {
  const stems = words.split('|');
  const names = ends ? stems.flatMap((left) => ends.split('|').map((right) => left + ' ' + right)) : stems;
  catalogs.set(id, names);
  for (const name of names) issued.add(name);
}

block(
  1,
  'Back Pay|Final Notice|Cold Comfort|House Call|Rain Check|Sick Leave|Overtime|Bad Penny|Hard Bargain|Small Mercy',
);
block(
  2,
  'Long Weekend|Thin Ice|Last Straw|No Vacancy|Split Decision|Paper Trail|Half Measures|No Hard Feelings|Coffin Nail|Day Job',
);
block(
  3,
  'Out of Order|Good Company|Duck Soup|No Returns|Fine Print|Loose Change|Parting Gift|Borrowed Time|Well Enough|Safe Passage',
);
block(
  4,
  'Wrong Address|Line of Credit|Odd Job|Late Fee|Down Payment|Fair Warning|Old Habit|Pocket Money|One More Try|Unpaid Leave',
);
block(5, 'Bad News|First Aid|Dog Watch|Last Laugh|Plan B|Lucky Break|Open Secret|Clean Record|No Comment|Bear Trap');

// The four original foundries.
block(
  10,
  'Red Letter|Afterglow|Burn Notice|Glass Furnace|Heat Debt|Bright Side|Hot Streak|Cinder Ward|Daybreak|Solar Flare|White Heat|Hot Iron|Black Glass|Flash Burn|Ember Line|Sundown',
);
block(
  11,
  'High Water|Slack Tide|Deep End|Salt Line|Flood Mark|Still Water|Pressure Drop|Dry Dock|Sea Change|Old Salt|Bilge Rat|High Tide|Storm Drain|Ballast|Slow Leak|Cold Current',
);
block(
  12,
  'Thin Air|Third Ring|Parallax|Narrow Band|Dead Channel|Low Light|Quiet Hours|Blind Spot|Fine Focus|Blue Shift|Night Signal|Afterimage|Cold Light|True North|White Noise|Far Side',
);
block(
  13,
  'Spent Brass|Case Closed|Lead Weight|Hammer Fall|Iron Ration|Hard Count|Loose Bolt|Bastion Row|Double Time|Worn Steel|Tin Roof|Hot Rivet|Scrap Value|Steel Toe|Bad Bearing|Rail Yard',
);

// Carbines, heavy carbines, sniper rifles, shotguns and handguns.
block(
  20,
  'Early Warning|Daily Bread|Workhorse|Street Sweep|Round Trip|Standard Rate|Shoulder Tap|Short Cut|Fast Track|Mail Run|Walk Home|Point Man|First Move|Front Row|On Call|Routine Check',
);
block(
  21,
  'Heavy Weather|Drum Roll|Full Shift|Crowd Control|Long Story|Overhead|Hold Music|Freight Train|Dead Weight|Steady Work|Hard Rain|Roadblock|Cover Charge|All Day|Open Tab|Long Haul',
);
block(
  22,
  'Long Division|Distant Bell|Deep Breath|Still Life|Fine Line|Patience|Eye Test|Quiet Word|One Witness|Second Opinion|Long Distance|Cold Bore|Clear View|High Ground|Far Shore|Straight Answer',
);
block(
  23,
  'Door Prize|Welcome Mat|Close Call|Knock Twice|Room Service|Latchkey|Short Notice|Hard Stop|Doorman|Breach Fee|Small Talk|Personal Space|Open House|Front Desk|Night Visitor|Spare Key',
);
block(
  24,
  'Last Word|Side Bet|Pocket Lint|Second Chance|Little Favor|Spare Change|Insurance|Short Story|Back Pocket|Exit Clause|Plus One|Old Friend|Last Resort|Backup Plan|Cheap Date|Final Say',
);

// Places and memories a crew might scratch onto a receiver.
block(30, 'Black|White|Red|Grey|Blue|Pale|Rust|Amber', 'Rain|Smoke|Dust|Frost|Sky|Dawn|Snow|Lightning');
block(31, 'West|North|South|East|Lower|Upper|Old|New', 'Gate|Quay|Yard|Station|Crossing|Junction|Bridge|Depot');
block(32, 'Iron|Brass|Copper|Silver|Tin|Steel|Lead|Glass', 'Halo|Saint|Rose|Crown|Jack|Heart|Horse|Wings');
block(
  33,
  'Late|Early|Night|Morning|Evening|Midnight|Dawn|Graveyard',
  'Shift|Patrol|Run|Train|Detail|Crew|Rotation|Relief',
);
block(34, 'Burnt|Broken|Bent|Lost|Stolen|Battered|Buried|Cracked', 'Compass|Badge|Key|Locket|Mirror|Medal|Watch|Bell');
block(35, 'Old|Blind|Lucky|Mad|Lonely|Hungry|Stray|Quiet', 'Dog|Fox|Crow|Wolf|Mule|Hound|Jackal|Rat');

const foundryBlock = { Crimson: 10, Jovian: 11, Saturnian: 12, Dorset: 13 } as const;
const common = [1, 2, 3, 4, 5, 30, 31, 32, 33, 34, 35];
const stride = 1000;

export function nameOfMark(mark: unknown) {
  if (typeof mark !== 'number' || !Number.isSafeInteger(mark) || mark < stride) return;
  return catalogs.get(Math.floor(mark / stride))?.[mark % stride];
}

/** A source key survives inspection and issue, and is independent of perks, kills and the current carrier. */
export function weaponMark(
  faction: Foundry,
  variant: number,
  source: 'recruit' | 'lot' | 'field' | 'serial',
  key: string,
  used?: ReadonlySet<number>,
) {
  if (!knownFoundry(faction) || !Number.isInteger(variant) || variant < 0 || variant > 9)
    throw Error('Unknown weapon model.');
  const model = Math.floor(variant / 2);
  const pick = (stream: string) => roll('weapon name v1', faction, model, source, key, stream);
  const flavor = pick('inscription');
  const first = Math.floor(pick('common') * common.length);
  const local = flavor < 0.13 ? foundryBlock[faction] : flavor < 0.26 ? 20 + model : undefined;
  for (let i = local === undefined ? 0 : -1; i < common.length; i++) {
    const bank = i < 0 ? local! : common[(first + i) % common.length]!;
    const names = catalogs.get(bank)!;
    const offset = Math.floor(pick('word ' + bank) * names.length);
    for (let step = 0; step < names.length; step++) {
      const mark = bank * stride + ((offset + step) % names.length);
      if (!used?.has(mark)) return mark;
    }
  }
  throw Error('No unused weapon name.');
}

/** Art and progression always use the base model. The nickname is a display label only. */
export function weaponLabel(model: string, copy?: { readonly nickname?: string }) {
  const name = copy?.nickname;
  return name && issued.has(name) ? model + ' “' + name + '”' : model;
}

export const knownFoundry = (value: unknown): value is Foundry =>
  typeof value === 'string' && Object.hasOwn(foundryBlock, value);
