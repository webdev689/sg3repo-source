// The local portable save stays in the commander's original Studio slot. Check
// every relationship the desk uses before allowing a write, including loans.
import { nameOfMark } from './weaponNames.ts';
import { readMods } from './weaponKit.ts';
import { migrateCargo, saveGrids, storageOf } from './storage.ts';
import { commandRecord } from './commandRecord.ts';
import { paced } from './crewPace.ts';
import { masteryLevels } from './mastery.ts';
import { validTrade, validFactions } from './marketLimits.ts';
import { presetId } from './marketBanners.ts';
import { factions } from './portrait.ts';
import { canonicalOutfit, outfitReceipt } from './look.ts';
import { callKey } from './recruitIdentity.ts';
import { isDrone, isSupplyTier, utilityOf } from './supplies.ts';
import { economy, portableFrame, storePurchases, type Roster } from './recruitRoster.ts';
import {
  crewKeys,
  starfarerApplicant,
  crewLabel as label,
  crewRow as row,
  ownsCrew,
  starfarerRecord,
  isBrought,
} from './starfarer.ts';

export interface RecruitStore {
  getItem(name: string): string | null;
  setItem(name: string, value: string): void;
}
const corrupt = 'Crew save unreadable. Restore the original crew file.';
export const stale = 'The recruit list changed. Review the current list.';
const limit = 16 * 1024 * 1024;
const invalidCount = (value: unknown, max = Number.MAX_SAFE_INTEGER) =>
  typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0 || value > max;
const serialLimit = Number.MAX_SAFE_INTEGER - 10;

function check(value: unknown): asserts value {
  if (!value) throw Error(corrupt);
}

function validPerson(person: unknown, crew: Roster, waiting: boolean) {
  check(row(person) && person.owner === crew.commander && person.faction === crew.faction);
  check(
    label(person.id) &&
      typeof person.serial === 'number' &&
      !invalidCount(person.serial, crew.serial) &&
      person.serial > 0 &&
      person.id.endsWith('-' + person.serial.toString(36)),
  );
  check(person.meleeTier === undefined && person.melee === undefined && person.meleePlus === undefined);
  check(
    person.arrivalFrame === undefined ||
      (waiting &&
        typeof person.arrivalFrame === 'number' &&
        !invalidCount(person.arrivalFrame, 8) &&
        person.arrivalFrame % 2 === 0),
  );
  check(person.signingMark === undefined || (waiting && !!nameOfMark(person.signingMark)));
  check(person.brought === undefined || isBrought(person.brought));
  check(
    person.secondary === undefined ||
      (person.status === 'active' && person.handling === 'H7' && !!person.weapon && label(person.secondary)),
  );
  check(label(person.name) && label(person.call) && label(person.job) && label(person.quote));
  check(
    typeof person.weapon === 'string' &&
      Array.isArray(person.record) &&
      person.record.every((line: unknown) => typeof line === 'string'),
  );
  check(
    !invalidCount(person.recoveryUntil) &&
      !invalidCount(person.price) &&
      Array.isArray(person.drills) &&
      Array.isArray(person.effects),
  );
  if (waiting) {
    check(
      starfarerApplicant(person, crew.commander) && person.price === economy.hire && !person.weapon && !person.loan,
    );
    check(
      person.missions === 0 &&
        person.kills === 0 &&
        person.rescues === 0 &&
        person.points === 0 &&
        person.recoveryUntil === 0,
    );
    check(typeof person.utility === 'string' && typeof person.throwable === 'string' && person.pack === '');
    check(Array.isArray(person.bionics) && !person.bionics.length && !person.effects.length && !person.drills.length);
  } else if (person.status === 'dead' || person.status === 'retired') {
    check(!person.weapon && !invalidCount(person.seed, 0xffffffff));
  } else {
    const record = starfarerRecord(person, crew.commander);
    check(record);
    const kind = utilityOf(record);
    if (isDrone(kind)) check(!record.loan && isSupplyTier(crew.market?.[kind]));
    check(person.status === 'loan' ? person.loan === true : !person.loan);
  }
}

function validateMarket(crew: Roster, guns: ReadonlyMap<string, Roster['guns'][number]>) {
  const market = crew.market;
  if (market === undefined) return;
  check(row(market) && market.version === 1);
  check(!invalidCount(market.patches) && !invalidCount(market.lastPurchase, 8640000000000000 - 1));
  check(market.frags === undefined || !invalidCount(market.frags));
  check(market.pouch === undefined || market.pouch === true);
  check(market.sling === undefined || market.sling === true);
  check(market.case === undefined || market.case === true);
  check(validTrade(market.trade, market.lastPurchase));
  check(validFactions(market.factions));
  check(market.patch === undefined || market.patch === 1 || market.patch === 2);
  check(market.ammoCrate === undefined || market.ammoCrate === 1 || market.ammoCrate === 2);
  check(
    [market.inferno, market.vortex, market.medDrone, market.supportDrone].every(
      (tier) => tier === undefined || isSupplyTier(tier),
    ),
  );
  const { glyphs, outfits, weapons } = market;
  check(Array.isArray(glyphs) && glyphs.every((id) => presetId(id) > 0) && new Set(glyphs).size === glyphs.length);
  check(Array.isArray(outfits) && outfits.every(outfitReceipt) && new Set(outfits).size === outfits.length);
  // Keep legacy Envoy receipts usable on both read paths, without mutating a caller's borrowed market.
  if (outfits.includes(3)) crew.market = { ...market, outfits: [...new Set(outfits.map(canonicalOutfit))] };
  check(Array.isArray(weapons) && weapons.length <= factions.length * 10);
  const seen = new Set<string>();
  for (const item of weapons) {
    check(row(item) && factions.includes(item.foundry) && !invalidCount(item.variant, 9));
    // Legacy crews could buy frame 1 across foundries. Honor those records independently of current stock.
    check(item.foundry === crew.faction || item.variant === 1);
    const key = item.foundry + '/' + item.variant;
    check(!seen.has(key));
    seen.add(key);
    // A handgun bought before the armory took them has no gun until the crew is next written (`storePurchases`).
    const owed = item.variant > 7 && item.gun === undefined;
    if (portableFrame(crew, item.foundry, item.variant) && !owed) {
      const copy = item.gun ? guns.get(item.gun) : undefined;
      check(copy && !copy.loan && !copy.loanTo && copy.f === item.foundry && copy.type === item.variant);
    } else check(item.gun === undefined);
  }
}

function validate(crew: Roster, commander: string) {
  check(ownsCrew(crew, commander) && commandRecord(crew, commander));
  check(
    !invalidCount(crew.seed, 0xffffffff) &&
      !invalidCount(crew.serial, serialLimit) &&
      !invalidCount(crew.offers, 3) &&
      !invalidCount(crew.replacements),
  );
  check(
    [crew.banked, crew.given, crew.shards, crew.found, crew.repaid].every(
      (count) => count === undefined || !invalidCount(count),
    ),
  );
  check(crew.settledFlight === undefined || label(crew.settledFlight));
  check(crew.gunSerial === undefined || !invalidCount(crew.gunSerial, serialLimit));
  check(crew.recruitDay === undefined || !invalidCount(crew.recruitDay, 100000000));
  if (crew.recruitRefreshDay !== undefined)
    check(crew.faction && crew.recruitDay !== undefined && !invalidCount(crew.recruitRefreshDay, crew.recruitDay));
  check(
    row(crew.mastery) &&
      Object.values(crew.mastery).every((value) => !invalidCount(value)) &&
      (crew.mastered === undefined ||
        (row(crew.mastered) &&
          Object.values(crew.mastered).every((level) => !invalidCount(level, masteryLevels.length)))) &&
      Array.isArray(crew.guns) &&
      Array.isArray(crew.candidates) &&
      Array.isArray(crew.squad),
  );
  check(crew.candidates.length <= 6);
  check(crew.faction ? crew.candidates.length : !(crew.candidates.length || crew.soldiers.length || crew.guns.length));
  for (const person of crew.candidates) validPerson(person, crew, true);
  for (const person of crew.soldiers) validPerson(person, crew, false);
  const people = [...crew.soldiers, ...crew.candidates];
  check(new Set(people.map((person) => person.id)).size === people.length);
  check(new Set(people.map((person) => callKey(person.call))).size === people.length);
  check(crew.pinned === '' || crew.candidates.some((person) => person.id === crew.pinned));
  const active = crew.soldiers.filter((person) => person.status === 'active' || person.status === 'loan');
  check(active.filter((person) => person.status === 'loan').length <= 1);
  check(crew.squad.length <= 4 && new Set(crew.squad).size === crew.squad.length);
  check(crew.squad.every((id) => active.some((person) => person.id === id)));
  const guns = new Map<string, Roster['guns'][number]>();
  for (const gun of crew.guns) {
    check(row(gun) && label(gun.id) && /^g[a-z0-9]+$/.test(gun.id) && !guns.has(gun.id));
    check(
      gun.f === crew.faction &&
        gun.owner === crew.commander &&
        !invalidCount(gun.type, 9) &&
        typeof gun.standard === 'boolean' &&
        typeof gun.lost === 'boolean' &&
        Array.isArray(gun.history) &&
        gun.history.every((line: unknown) => typeof line === 'string'),
    );
    check(gun.nameMark === undefined || nameOfMark(gun.nameMark));
    check(gun.loan === undefined || typeof gun.loan === 'boolean');
    if (gun.issuedTo !== undefined)
      check(gun.standard && !gun.loan && crew.soldiers.some((person) => person.id === gun.issuedTo && !person.loan));
    if (gun.loan || gun.loanTo !== undefined)
      check(gun.loan && crew.soldiers.some((person) => person.id === gun.loanTo && person.loan === true));
    check(gun.purchased === undefined || gun.purchased === true);
    check(readMods(gun));
    guns.set(gun.id, gun);
  }
  validateMarket(crew, guns);
  const assigned = new Set<string>();
  for (const member of active) {
    for (const serial of [member.weapon, member.secondary]) {
      if (!serial) continue;
      const gun = guns.get(serial);
      check(gun && !gun.lost && !assigned.has(gun.id));
      check(member.status === 'loan' ? gun.loanTo === member.id : !gun.loan);
      assigned.add(gun.id);
    }
  }
  return storageOf(crew);
}

/** That no name in it is one every object has already, and every number is one JSON can write again. Walking what was
 *  parsed costs a quarter of a reviver, which JSON.parse would call for each value. */
function checkPlain(value: unknown): void {
  if (typeof value === 'number') check(Number.isFinite(value));
  else if (Array.isArray(value)) value.forEach(checkPlain);
  else if (row(value))
    for (const name of Object.keys(value)) {
      check(name !== 'prototype' && !Object.hasOwn(Object.prototype, name));
      checkPlain(value[name]);
    }
}

// Leave imports, medical records and older extensions intact. Reject invalid
// input before JSON serialization could silently replace a nonfinite number.
function decode(raw: string, commander: string | null): { crew: Roster; aged: boolean } {
  try {
    check(raw.length <= limit && new TextEncoder().encode(raw).length <= limit);
    const crew = JSON.parse(raw) as Roster;
    checkPlain(crew);
    // What the debrief fills in, for a crew file from before it.
    crew.memorial ??= [];
    for (const person of crew.soldiers) {
      person.memories ??= [];
      person.injuries ??= {};
      // A hire by the version before these fields left them on the soldier.
      delete person.arrivalFrame;
      delete person.signingMark;
    }
    const pacedCrew = paced(crew);
    const aged = migrateCargo(crew) || pacedCrew;
    const market = crew.market;
    validate(crew, commander ?? crew.commander);
    // An imported crew can arrive without its counter or with gaps in its serials.
    // Recover it before a loss or dismantling can remove the last trace of a gun.
    for (const gun of crew.guns) {
      const serial = Number.parseInt(gun.id.slice(1), 36);
      if (serial > (crew.gunSerial ?? 0) && serial <= serialLimit && gun.id === 'g' + serial.toString(36))
        crew.gunSerial = serial;
    }
    return { crew, aged: aged || market !== crew.market };
  } catch {
    throw Error(corrupt);
  }
}

/** Read-only account response, already addressed to a slot. Use the same validation and legacy pacing as the desks. */
export function reportedRoster(raw: string): Roster | null {
  try {
    return decode(raw, null).crew;
  } catch {
    return null;
  }
}

export function savedMarket(crew: unknown, commander: string) {
  if (!ownsCrew(crew, commander) || crew.market === undefined) return;
  try {
    // Reading owned glyphs must not rewrite the caller's original crew.
    const original = crew as unknown as Roster;
    const saved = { ...original };
    if (original.goods) saved.goods = original.goods.map((entry) => ({ ...entry }));
    migrateCargo(saved);
    validate(saved, commander);
    return saved.market;
  } catch {
    return;
  }
}

/** Repeat transfers would in time make the file larger than the accounts keep (`server/accounts/crews.ts`). Long before
 *  that, preserve every distinct assignment, newest first, and all other history verbatim. */
function encoded(crew: Roster) {
  const raw = JSON.stringify(crew);
  if (raw.length <= 192 * 1024) return raw;
  for (const gun of crew.guns)
    gun.history = gun.history.filter(
      (entry, index, all) => !entry.startsWith('Assigned to ') || all.indexOf(entry) === index,
    );
  return JSON.stringify(crew);
}

export function recruitFile(open: () => RecruitStore, commander: string) {
  const { primary: key, legacy: old } = crewKeys(commander);
  let store: RecruitStore;
  try {
    store = open();
  } catch {
    throw Error('Crew storage unavailable.');
  }
  function read() {
    try {
      const saved = store.getItem(key);
      if (saved !== null) return saved;
      if (store.getItem(key + '.backup') !== null) throw Error(corrupt);
      return store.getItem(old);
    } catch (error) {
      if (error instanceof Error && error.message === corrupt) throw error;
      throw Error('Crew storage unavailable.');
    }
  }
  const before = read();
  return {
    /** The crew, and whether it was read from before and is yet to be written as it is counted now. */
    ...(before === null ? { crew: null, aged: false } : decode(before, commander)),
    write(crew: Roster) {
      storePurchases(crew);
      migrateCargo(crew);
      const grids = validate(crew, commander);
      // A fallen Starfarer or a loan returned to its faction leaves belongings in the hold.
      // Commit those spaces once, so another purchase cannot shift them on the next read.
      const orphan = (where: string) => !Object.hasOwn(grids, where);
      if (
        crew.goods?.some(({ where }) => where !== undefined && orphan(where)) ||
        crew.guns.some(({ stowed }) => stowed && orphan(stowed.where))
      )
        saveGrids(crew, grids);
      const raw = encoded(crew);
      if (new TextEncoder().encode(raw).length > limit - 128) throw Error('Crew file too large.');
      if (read() !== before) throw Error(stale);
      try {
        store.setItem(key, raw);
      } catch {
        throw Error('Could not save the crew: check this browser’s storage.');
      }
      if (read() !== raw) throw Error('Could not verify the crew save: check the crew list.');
      // The portable desk mirrors the last committed state. If the backup
      // cannot fit, the primary still contains the completed transaction.
      try {
        store.setItem(key + '.backup', raw);
      } catch {
        /* Optional mirror. */
      }
    },
  };
}
