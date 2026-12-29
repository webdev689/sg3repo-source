// What each of The Hollow Orbit's menus shows of the run, as `src/interface.js` reads it when it opens one: the
// pause menu's one look at the run, the forms' fields, and defeat's checkpoint. The page builds
// the menu from it.
import type { Starfarer } from '../../../shared/crew/starfarer.ts';
import { DEFAULT_VESSEL, vesselName } from '../platform/vesselName.ts';
import { foundryMenu } from './foundry.ts';
import { issuedPieces } from '../platform/ordnance.ts';
import type { CargoView, Choice, Gun as MenuGun, GunCarried, Menu, Paused } from '../platform/messages.ts';
import type { Gun, MissionFile, MissionState } from '../rules/mission.ts';
import { carriedHeavy, isHeavy } from '../rules/ordnance.ts';
import type { Company } from '../rules/squad.ts';
import { currentEffects, type WeaponEffectSnapshot } from '../platform/weaponEffects.ts';
import type { World } from '../mission/operations/world.ts';
import { soloRoster, type SocialSnapshot } from '../platform/social.ts';
import { fieldIdentity } from '../platform/fieldIdentity.ts';
import { serviceReadings } from '../platform/fieldSoldier.ts';
import type { ShellOut } from './shellOut.ts';
import { debriefed, pauseContext, returnReading, type Deployment } from '../platform/missionAccess.ts';
import { cargoView } from './cargoView.ts';
import { missionOf } from '../mission/activeMission.ts';
import { commands } from '../mission/scene/squadHud.ts';
import { rescueGuide, rescueStep } from '../mission/scene/rescueGuide.ts';
import { intakeGuide } from '../mission/scene/intake.ts';
import { yardGuide } from '../mission/repairs.ts';
import { transmatGuide } from '../mission/scene/guidance.ts';
import { factionKeys } from '../mission/scene/shared.ts';
import { stageOf } from '../platform/introStage.ts';
import { missionNames } from '../platform/warWords.ts';
import { resultOf } from './missionResult.ts';
import { careerOf, noTitle } from '../../../shared/crew/commanderCareer.ts';
import { wardrobeOf } from '../platform/wardrobe.ts';

/** Where the player plays, as the canvas's name says it. */
export function playedAt(run: FieldRun | null) {
  if (run && missionOf(run)) return 'mission';
  if (run?.profile.drill) return 'drill';
  return run && stageOf(run.step).screen === 'hub' ? 'orbit' : 'raum';
}

/** What the menus show of the mission's parts: each gun as the arms name it, and the crew's options for a look. */
export interface Kit {
  readonly guns: Readonly<Record<Gun, MenuGun & Pick<GunCarried, 'interval' | 'reload'>>>;
  readonly options: Readonly<Record<string, readonly string[]>>;
}

/** A gun as the menus name it. */
function named(kit: Kit, gun: Gun): MenuGun {
  const { name, icon, mag, feed } = kit.guns[gun];
  return { name, icon, mag, feed };
}

// A presentation snapshot travels alongside the run. It is never written back to the rules.
export type FieldRun = MissionState &
  Deployment & {
    readonly paper?: CargoView['paper'];
    readonly weaponEffects?: WeaponEffectSnapshot;
    /** Who is on each pad of a mission, by the places its rules give them, and whose they are on a shared one. */
    readonly members?: readonly Starfarer[];
    readonly company?: Company;
    /** The planet a mission is on, and the place on the galaxy map the squad was sent to, with its difficulty. */
    readonly world?: World;
    readonly sent?: { readonly at: string; readonly level: number };
  };

/** `pauseGun(k)`'s reading of the gun `k`: null where it is not carried. */
function carried(kit: Kit, run: FieldRun, k: Gun | ''): GunCarried | null {
  if (!k || run.ammo[k] === undefined) return null;
  const active = run.gun === k;
  const effects = active ? currentEffects(run.weaponEffects, k) : undefined;
  const armory = run.armory?.foundry === k ? run.armory : undefined;
  const { interval, reload } = armory ?? kit.guns[k];
  return {
    ...named(kit, k),
    ...(!isHeavy(k) && { foundry: k }),
    ...(armory && { armory, name: armory.weapon, mag: armory.mag }),
    ...(interval && reload ? { interval, reload } : {}),
    ammo: run.ammo[k],
    active,
    ...(effects && { effects }),
    action: run.action,
  };
}

export function canOperate(run: FieldRun): boolean {
  const motion = run.p.motion?.kind;
  return (
    pauseContext(run, run.profile) === 'deployment' &&
    stageOf(run.step).play &&
    !!run.gun &&
    !run.dead &&
    !run.blade &&
    !run.armory?.queue &&
    motion !== 'climb' &&
    motion !== 'mantle' &&
    (run.action === 'idle' || run.action === 'fire')
  );
}

/** Resolve the paused pack action against the chamber state at the time of the click. */
export function packAction(kit: Kit, run: FieldRun, choice: Extract<Choice, { kind: 'packAction' | 'armory' }>) {
  const { profile } = run;
  if (!canOperate(run) || !run.gun) return;
  // The rules of a shared mission take no other gun in the field.
  if (choice.kind === 'armory') return run.company ? undefined : { armory: choice.selection };
  const { action } = choice;
  const gun = action === 'primary' ? profile.starter : run.gun;
  if (!gun || run.ammo[gun] === undefined) return;
  if (action === 'reload') {
    const mag = run.armory?.foundry === gun ? run.armory.mag : kit.guns[gun].mag;
    if (run.ammo[gun] >= mag) return;
  } else if (gun === run.gun) return;
  return action;
}

/** How the player last played, as the pause menu words its keys. */
export interface Played {
  readonly insignia?: Pick<Paused, 'glyph' | 'earnedGlyphs'>;
  readonly touch: boolean;
  readonly pad: boolean;
  readonly localCrew?: boolean;
}

/** The wreck's opening and the identity forms always use the original militia kit. */
export function canDress(run: FieldRun): boolean {
  const { step, profile } = run;
  if (run.dead || !profile.alias || profile.intro?.commander === false || profile.practice || profile.drill)
    return false;
  const { screen, wardrobe } = stageOf(step);
  if (!wardrobe) return false;
  if (screen === 'hub' || screen === 'debrief')
    return (
      profile.cleared && stageOf(profile.save).screen === 'hub' && (screen === 'hub' || (run.paused && debriefed(run)))
    );
  return pauseContext(run, profile) === 'deployment';
}

/** Only a Company with another commander keeps playing under the pause menu. */
function returnIn(run: FieldRun | null): string | null {
  return run?.returnToArea && !run.dead && run.p.hp > 0 && run.company && run.company.names.length > 1
    ? returnReading(run.returnToArea.left)
    : null;
}

export function syncReturn(out: ShellOut, previous: FieldRun | null, run: FieldRun) {
  const reading = returnIn(run);
  if (reading !== returnIn(previous)) out.menus({ kind: 'returnClock', reading });
}

/** The pause menu's look at `run`, played on `profile` as `played`, its parts named from `kit`. */
export function pausedOf(
  kit: Kit,
  run: FieldRun,
  profile: MissionFile,
  played: Played,
  focus?: 'utility' | 'buffs',
  court?: SocialSnapshot,
): Paused {
  // The court visit is live on the game thread. The same checkpoint can also be on deck.
  const { screen } = stageOf(run.step);
  const home = screen === 'debrief' || screen === 'hub';
  const visit = court ? (home ? 'city' : 'intro') : screen === 'hub' ? 'vessel' : run.context;
  const context = pauseContext({ step: run.step, context: visit ?? 'intro' }, profile);
  const field = context === 'deployment';
  const commander = context !== 'intro';
  const member = fieldIdentity(profile);
  const anonymous = profile.intro?.commander === false;
  const vessel = vesselName(profile.intro);
  const cargo = field && cargoView(run);
  const haul = field ? profile.haul : undefined;
  const bank = profile.haul?.bank;
  const live = run.host.filter((enemy) => enemy.hp > 0);
  const linked = run.sites.filter((site) => site.linked).length;
  const rescue = rescueStep(run);
  const intake = intakeGuide(run, played.touch, played.pad);
  const ring =
    (stageOf(run.step).transmat === 'power' && linked === 2 && !live.length) || stageOf(run.step).transmat === 'open';
  return {
    kind: 'paused',
    context,
    ...(field && focus === 'utility' && { focus }),
    ...(field && focus === 'buffs' && { inspectBuffs: true }),
    ...(context === 'city' &&
      court && { social: court, ...((court.openBoard || court.inspectId) && { openSocial: true }) }),
    ...(context === 'vessel' && { social: soloRoster(profile.alias, 'orbit', vessel) }),
    ...(played.localCrew === false && { online: true }),
    ...played.insignia,
    ...(run.furthestZ !== undefined && { furthestZ: run.furthestZ }),
    step: run.step,
    alias: profile.alias,
    ...(profile.intro && { vesselName: vessel }),
    ...(anonymous && { anonymous }),
    ...(commander &&
      !anonymous && { commanderLook: { ...profile.look }, wardrobe: wardrobeOf(profile), canDress: canDress(run) }),
    ...(commander &&
      !anonymous && { commanderProgress: careerOf(bank?.credits ?? 0), title: profile.title ?? noTitle }),
    ...(commander && !anonymous && profile.pledge && { pledge: profile.pledge }),
    ...(field && member.soldier && { soldier: member.soldier, fieldTeam: 'Search Four' }),
    save: profile.save,
    practice: !!profile.practice,
    drill: !!profile.drill,
    touch: played.touch,
    pad: played.pad,
    starter: profile.starter,
    origin: profile.origin,
    path: profile.path,
    live: live.length,
    linked,
    ...(intake && { intake }),
    ...(missionOf(run) && {
      place: missionNames[run.expedition ? 'expedition' : run.hold ? 'hold' : run.conquest ? 'conquest' : 'open'],
    }),
    ...(run.company && { shared: true as const }),
    ...(run.returnToArea && { returnIn: returnIn(run) }),
    ...(run.company?.names.length === 1 && { alone: true as const }),
    ...(rescue && rescue !== 'loss' && { rescue: rescueGuide(rescue, played.touch, played.pad) }),
    ...(ring && { transmat: transmatGuide(run, played.touch, played.pad) }),
    ...(stageOf(run.step).transmat === 'cut' && { transmat: yardGuide(run, played.touch, played.pad) }),
    mask: live.find((enemy) => enemy.kind === 'bulwark')?.mask || 0,
    wave: run.wave,
    note: run.note && {
      who: profile.intro && run.step !== 'operation' && run.note.who === 'Venn' ? 'Commander' : run.note.who,
      text: run.note.text,
    },
    primary: field ? carried(kit, run, profile.starter) : null,
    support: field ? carried(kit, run, carriedHeavy(run.ammo) ?? '') : null,
    ...(run.support && {
      orbital: run.support.flight?.slot ?? run.support.selected,
      ...(run.support.flight && { flightAge: run.support.flight.age }),
    }),
    ...(run.brought && { brought: run.brought.map(({ slot }) => slot) }),
    ...(run.tool && { tool: true as const }),
    ordnance: run.ordnance,
    ...(run.squad?.mates.length && { squad: true, canOrder: commands(run) }),
    frags: run.frags,
    ...(run.grenade && { grenade: run.grenade }),
    age: run.age,
    time: run.t,
    canOperate: field && canOperate(run),
    ...(cargo && { cargo }),
    ...(haul && { haul: { bank: haul.bank, field: haul.field } }),
    ...(commander &&
      !haul && {
        commandBank: { credits: bank?.credits ?? 0, alloy: bank?.alloy ?? 0 },
      }),
    boost: profile.boostPack ? Math.round((run.p.motion?.charge ?? 0) * 100) : null,
    hp: run.p.hp,
    stamina: run.p.stam,
    tired: run.p.tired,
    ...(field && {
      ...serviceReadings(run),
      hurt: run.hurt,
      aim: run.aim,
      dead: Number(run.dead),
      repair: run.repair,
      amount: (run.incoming?.at(-1)?.born ?? -1) < run.repair ? (run.amount ?? 0) : 0,
    }),
  };
}

/** The menu `kind` opens on, of `run` played on `profile`, its parts named from `kit`; `how` says how they last
 *  played, and whether they are online and by Discord. */
export function menuOf(
  kit: Kit,
  kind: Exclude<Menu['kind'], 'paused' | 'commanders' | 'outcome'>,
  run: MissionState & Pick<FieldRun, 'company' | 'squad' | 'members' | 'sent'>,
  profile: MissionFile,
  how: Pick<Played, 'touch' | 'pad'> & Readonly<Record<'online' | 'discord' | 'settled', boolean>>,
): Menu {
  const { online, discord, settled, touch, pad } = how;
  const over = resultOf(run);
  if (over) return over;
  switch (kind) {
    case 'welcome':
      return { kind };
    case 'foundry':
      return foundryMenu(profile, online);
    case 'account':
      return { kind, online, discord };
    case 'commission':
      return {
        kind,
        recruit: fieldIdentity(profile).name,
        name: profile.intro?.vessel || DEFAULT_VESSEL,
        livery: profile.intro?.livery ?? 0,
      };
    case 'operations': {
      const { alias, planet, intro, haul } = profile;
      const { credits = 0, alloy = 0 } = haul?.bank ?? {};
      return {
        ...{ kind, planet, name: vesselName(intro), livery: intro?.livery ?? 0, interior: intro?.interior ?? 0 },
        ...{ modules: intro?.modules ?? 0, ordnance: intro?.ordnance ?? {}, brought: intro?.brought ?? issuedPieces },
        ...{ commander: alias, online, bank: { credits, alloy }, settled, touch, pad },
      };
    }
    case 'create':
      return {
        kind,
        alias: profile.alias,
        ...(profile.intro && { vesselName: vesselName(profile.intro) }),
        look: { ...profile.look },
        options: kit.options,
      };
    case 'history':
      return {
        kind,
        alias: profile.alias,
        origin: profile.origin,
        path: profile.path,
        ...(profile.intro
          ? { vesselName: vesselName(profile.intro) }
          : { issue: [null, ...factionKeys.map((gun) => named(kit, gun))] }),
      };
    case 'defeat':
      return { kind, respawn: run.respawn };
    case 'complete':
      return {
        kind,
        vesselName: vesselName(profile.intro),
        practice: !!profile.practice,
        ...(profile.haul && !profile.practice && !profile.drill && { bank: profile.haul.bank }),
      };
  }
}
