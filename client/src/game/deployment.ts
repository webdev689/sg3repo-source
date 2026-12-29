// A mission the player goes down to, played beside the campaign: a run of the same rules on ground of its own. The
// campaign's run waits where it was, and nothing the soldier does down here is written to the player's file.
import type { Start } from '../../../shared/rooms/rally.ts';
import { flightCargo } from '../../../shared/crew/flightCargo.ts';
import { ShiftLog } from '../mission/operations/expeditionLog.ts';
import { fieldRecord, type Starfarer } from '../../../shared/crew/starfarer.ts';
import { keepArmies } from '../mission/hostiles/armies.ts';
import type { FieldG } from '../mission/render/g.ts';
import { MissionField } from '../mission/operations/missionField.ts';
import type { MissionGround } from '../mission/operations/missionGround.ts';
import { difficulties } from '../platform/difficulty.ts';
import { expeditionGround } from '../mission/operations/expeditionGround.ts';
import { holdGround, holdRegion } from '../mission/operations/holdGround.ts';
import { landing, type Landing } from '../mission/operations/landings.ts';
import { conquestGround, type ConquestGround } from '../mission/operations/conquestGround.ts';
import { planConquest } from '../mission/operations/conquestPlan.ts';
import { provinces } from '../mission/operations/provinces.ts';
import { generateRegion } from '../mission/operations/regions.ts';
import { type World, worldOf } from '../mission/operations/world.ts';
import { sortieGround, type SortieGround } from '../mission/operations/sortieGround.ts';
import { firstDrop, planSortie } from '../mission/operations/sortiePlan.ts';
import { operations } from '../platform/operationOrders.ts';
import { battles } from '../platform/battle.ts';
import type { Goer, MissionKind } from '../platform/briefing.ts';
import type { Foundry } from '../../../shared/armory.ts';
import type { Sides } from '../../../shared/war/cause.ts';
import { FACTIONS } from '../../../shared/war/war.ts';
import type { MissionInput } from '../rules/input.ts';
import type { Mission, MissionEvent, MissionOptions, MissionState } from '../rules/mission.ts';
import type { Company } from '../rules/squad.ts';
import type { FieldRun } from './menuState.ts';

export interface Step {
  readonly run: FieldRun;
  readonly events: readonly MissionEvent[];
  /** What the soldier landed against, on the tick they land. */
  readonly odds?: number;
  /** The page has yet to catch up with the mission's room, and each tick takes seconds of it. */
  readonly behind?: boolean;
}

/** A mission to go on: its land, what is to be done there, and its difficulty, 0 to 4. */
export interface Place extends Omit<Landing, 'shape'>, Partial<Pick<Landing, 'shape'>> {
  readonly kind: MissionKind;
  readonly crew?: number;
  readonly battle?: number;
  readonly order?: number;
  readonly level: number;
  /** Where it is on the galaxy map, where it is one of its places. */
  readonly at?: string;
}

/** The two sides of a fight for posts that no war is about, as a page that plays alone has it: the soldier's own
 *  faction, come for ground of the next one's. */
export function drill({ pledge, starter }: { pledge?: Foundry | null; starter?: Foundry | '' }): Sides {
  const ours = pledge || starter || recruit.starter,
    theirs = FACTIONS[(FACTIONS.indexOf(ours) + 3) % FACTIONS.length]!;
  return { ours, theirs, attacks: true, garrison: null };
}

const normal = 1;
/** The mission a page's address asks for: a place to hold (`?operation=hold`), open country (`?operation=open`) or a
 *  fight for posts (`?operation=conquest`), at `&level=2` or on Normal. Its land is one of the galaxy map's places
 *  (`&at=cairn/stone-choir`), a seed's (`&seed=3`), or any. */
export function askedMission(search: string): Place | undefined {
  const asked = new URLSearchParams(search),
    kind = asked.get('operation');
  if (kind !== 'hold' && kind !== 'open' && kind !== 'conquest' && kind !== 'expedition') return undefined;
  const preview = kind === 'expedition' ? { crew: Math.min(4, Math.max(1, Number(asked.get('crew') ?? 4) | 0)) } : {};
  const level = Math.min(difficulties.length - 1, Math.max(0, Number(asked.get('level') ?? normal) | 0));
  const place = asked.get('at') ?? '',
    named = landing(place);
  const index = battles.findIndex(({ key }) => key === asked.get('battle')),
    order = operations.findIndex(({ key }) => key === asked.get('order')),
    override = kind === 'conquest' && index >= 0 ? { battle: index } : kind === 'open' && order >= 0 ? { order } : {};
  if (named) return { ...named, kind, level, at: place, ...preview, ...override };
  const given = Number(asked.get('seed') ?? NaN),
    seed = Number.isInteger(given) && given >= 0 && given < 2 ** 31 ? given : Math.floor(Math.random() * 2 ** 31);
  // In the expedition drill, keep one blueprint while inspecting another planet's windows.
  // Named landings above always take precedence.
  const host = kind === 'expedition' ? provinces.find(({ id }) => id === asked.get('planet')) : undefined;
  return { province: host ?? provinces[seed % provinces.length]!, seed, kind, level, ...preview, ...override };
}

/** Whether the address opens an Expedition by touch (`&touch=1`). It skips the menu that tells the shell which controls
 *  opened it. */
export function touchDrill(search: string): boolean {
  const asked = new URLSearchParams(search);
  return asked.get('operation') === 'expedition' && asked.get('touch') === '1';
}

/** The ground of a mission nobody chose a landing on, which takes a second to make. */
export function groundOf(
  { province, seed, shape, kind, level, at, battle, order }: Place,
  file?: unknown,
): MissionGround {
  if (kind === 'expedition') return expeditionGround(province, seed, level, at);
  if (kind === 'hold') return holdGround(holdRegion(province, seed), level);
  const region = generateRegion(province, seed, shape);
  if (kind === 'conquest')
    return conquestGround(planConquest(region, seed, level, drill(file ?? {})), seed, null, battle);
  const plan = planSortie(region, seed, level, undefined, order ?? (at ? 0 : seed % 8));
  return sortieGround(plan, seed, firstDrop(plan));
}

/** Which soldiers to load and keep on this ground, whether flown from the chart or straight from an address. */
export const forcesOn = (ground: MissionGround & Partial<ConquestGround>) => ground.conquest?.sides ?? ground.field;

/** A soldier for a player whose file has none yet. */
const recruit = { version: 3, alias: 'Kestrel', save: 'pad', starter: 'Crimson' } as const;

/** A commander serving on a vessel, for a file whose own does not yet. */
const serving = {
  ...recruit,
  save: 'orbit',
  cleared: true,
  armory: { foundry: 'Crimson', variant: 0, sight: 0 },
  intro: { seed: 1, vessel: 'Iron Vow', livery: 0, commander: true, rack: 0 },
};
type Served = { intro?: Partial<typeof serving.intro> & { ordnance?: object } };
/** `file` as a page's address has it go down: to try four pieces of ordnance there
 *  (`&bring=beam,barrage,walking,railcannon`), of any the vessel could unlock, on a vessel that has them at the
 *  ranks it bought or their first. */
export function supplied(file: unknown, search: string): unknown {
  const brought = new URLSearchParams(search).get('bring')?.split(',');
  if (brought?.length !== 4) return file;
  const { intro } = (file ?? {}) as Served,
    soldier = intro?.commander ? (file as Served) : serving,
    ordnance = { ...Object.fromEntries(brought.map((id) => [id, 1])), ...intro?.ordnance };
  return { ...soldier, intro: { ...soldier.intro, ordnance, brought } };
}

/** What plays a mission's run: the page by itself, or with the room its Company shares it in. */
export interface Play {
  /** Everyone who goes down, by their pad; nobody for the soldier of the player's file, alone. */
  readonly members: readonly Starfarer[];
  /** Whose each of them is, where more than one commander goes down. */
  readonly company?: Company;
  /** The actual flight that brought this squad down, even after the room has launched another. */
  readonly start?: Start;
  readonly sent: NonNullable<FieldRun['sent']>;
  /** Puts the soldiers down at the start, and says what they landed against. */
  land(ground: MissionGround, options: MissionOptions): number;
  tick(input: MissionInput): void;
  events(): MissionEvent[];
  state(): MissionState;
  /** Whether the page has yet to catch up with the room it shares the mission with. */
  behind?(): boolean;
}

/** The mission at `place` for the soldier of `file`, or for a `squad`, the one the player lands as first. */
export function alone(
  rules: Mission,
  { seed, at, level, province }: Place,
  file: unknown,
  squad: readonly Goer[] = [],
): Play {
  const starter = file && typeof file === 'object' && 'starter' in file && file.starter,
    [own, ...mates] = squad.map(({ gun }) => gun),
    soldiers = squad.map(({ record }) => fieldRecord(record));
  let tries = 0;
  return {
    members: squad.map(({ record }) => record),
    sent: { at: at ?? province.id, level },
    /** Each time against other odds. */
    land({ land, orders }, options) {
      const odds = (seed + tries++) >>> 0;
      rules.make(starter ? file : recruit, options, odds);
      const participants = squad.map(({ gun, record, pack }) => ({
        seat: 0,
        person: record,
        faction: gun.foundry,
        ...(pack && { pack }),
      }));
      const cargo = flightCargo(
        participants.length
          ? participants
          : [
              {
                seat: 0,
                person: { seed, traits: [] },
                faction: FACTIONS.find((faction) => faction === starter) ?? 'Crimson',
              },
            ],
        odds,
        level,
      );
      rules.deploy(land, orders, { me: own ?? null, mates, soldiers, cargo });
      return odds;
    },
    tick: (input) => void rules.tick(input),
    events: () => rules.events(),
    state: () => rules.state()!,
  };
}

export class Deployment {
  readonly transcript = new ShiftLog();
  readonly pen: FieldG;
  readonly field: MissionField;
  readonly play: Play;
  private readonly ground: MissionGround & Partial<SortieGround & ConquestGround>;
  private readonly world: World;

  constructor(pen: FieldG, play: Play, ground: MissionGround) {
    [this.pen, this.play, this.ground] = [pen, play, ground];
    this.field = new MissionField(pen, ground);
    this.world = worldOf(ground.region);
  }

  /** Puts the soldiers down at the start. */
  land(options: MissionOptions) {
    this.transcript.clear();
    keepArmies(forcesOn(this.ground));
    const odds = this.play.land(this.ground, options);
    this.field.reset();
    return { ...this.now(), odds };
  }

  /** A tick with `input`; nothing once the player has left. */
  tick(input: MissionInput): Step | undefined {
    const asks = (what: string) => input.acts?.some((act) => typeof act === 'object' && what in act);
    if (asks('title')) return undefined;
    // A shared mission is the Company's to begin again, at the pads.
    if (asks('retry') && !this.play.company) return this.land(this.play.state().options);
    this.play.tick(input);
    return this.now();
  }

  private now() {
    const state = this.play.state(),
      behind = this.play.behind?.() ?? false,
      { members, company, sent } = this.play,
      // The player goes on as another of them in Last Stand, so who they are is the rules' to say.
      pilot = members[state.squad?.me ?? 0],
      run: FieldRun = {
        ...state,
        note:
          (this.field.bunker
            ? this.transcript.pump(this.field.bunker, this.ground.region.province.name, state, behind)
            : this.transcript.read(this.field.shift, state, behind)) ?? state.note,
        ...(this.transcript.inspection && { paper: this.transcript.inspection }),
        ...{ context: 'deployment', members, sent, world: this.world, ...(company && { company }) },
        profile: { ...state.profile, ...(pilot && { pilot }) },
      };
    this.field.follow(run);
    return { run, events: this.play.events(), ...(behind && { behind: true }) };
  }
}
