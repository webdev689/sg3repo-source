// Human social records remain usable when an older service omits AI, or sends an incomplete watch.
import { FACTION_NAMES } from '../../../shared/armory.ts';
import { flightOf } from '../../../shared/rooms/rally.ts';
import {
  challenges,
  conditions,
  POPULATION,
  validPilot,
  validTactics,
  type PilotMind,
  type Contact,
  type Lead,
  type Pilot,
  type Watch,
} from '../../../shared/commanders.ts';

const words = (value: unknown) => typeof value === 'string' && value.length <= 512;
const list = (value: unknown) => Array.isArray(value) && value.length <= POPULATION;
const count = (value: number) => Number.isSafeInteger(value) && value >= 0;
const rating = (value: number) => count(value) && value <= 100;
const reference = (value: unknown) => value === undefined || value === 'wary' || value === 'endorsed';
const optional = (value: unknown) => value === undefined || words(value);

const captions = (value: unknown, limit: number) =>
  value === undefined || (Array.isArray(value) && value.length <= limit && value.every(words));

function service(mind: PilotMind) {
  const { field, campaign } = mind;
  return (
    (field === undefined ||
      (validTactics(field) &&
        words(field.reason) &&
        optional(field.veteran) &&
        optional(field.landmark) &&
        captions(field.history, 4))) &&
    (campaign === undefined ||
      (!!campaign &&
        typeof campaign === 'object' &&
        !Array.isArray(campaign) &&
        [
          campaign.circle,
          campaign.mentor,
          campaign.protege,
          campaign.standing,
          campaign.economy,
          campaign.strategy,
          campaign.rationale,
        ].every(optional) &&
        (campaign.leadership === undefined || rating(campaign.leadership)) &&
        captions(campaign.history, 6) &&
        captions(campaign.neighbors, 3)))
  );
}

function personality(mind: Pilot['mind']) {
  return (
    mind === undefined ||
    (!!mind &&
      service(mind) &&
      words(mind.mood) &&
      words(mind.goal) &&
      [mind.nerve, mind.warmth, mind.loyalty, mind.reputation].every(rating) &&
      [mind.friend, mind.rival, mind.memory, mind.rumor].every(optional))
  );
}

function history(bond: Contact['connection']) {
  if (bond === undefined) return true;
  if (
    !bond ||
    !reference(bond.reference) ||
    ![bond.trust, bond.respect, bond.resentment].every(rating) ||
    !Array.isArray(bond.episodes) ||
    bond.episodes.length > 8 ||
    !bond.episodes.every(words) ||
    ![bond.lesson, bond.soldier, bond.lastSoldier, bond.missionSite].every(optional) ||
    (bond.lastMission !== undefined && !count(bond.lastMission)) ||
    !optional(bond.latest) ||
    !optional(bond.outcome)
  )
    return false;
  const plan = bond.promise;
  return plan === undefined
    ? bond.outcome === undefined
    : !!plan &&
        plan.state === 'agreed' &&
        (plan.difficulty === '' || challenges.includes(plan.difficulty)) &&
        conditions.includes(plan.condition);
}

function pilot(value: unknown): value is Pilot {
  if (!value || typeof value !== 'object') return false;
  const row = value as Pilot;
  return (
    validPilot(row.id) &&
    personality(row.mind) &&
    words(row.name) &&
    !!row.name &&
    Object.hasOwn(FACTION_NAMES, row.pledge) &&
    ['Medic', 'Scout', 'Gunner', 'Engineer'].includes(row.role) &&
    ['Careful', 'Bold', 'Loyal', 'Restless', 'Quiet'].includes(row.trait) &&
    typeof row.online === 'boolean' &&
    Number.isSafeInteger(row.seed) &&
    [row.level, row.sorties, row.wins, row.modules, row.kit].every(count) &&
    [row.vessel, row.union, row.task, row.planet, row.wing, row.listing].every(words)
  );
}

function contact(value: unknown): value is Contact {
  if (!pilot(value)) return false;
  const row = value as Contact;
  return (
    ['none', 'request', 'friend', 'blocked'].includes(row.bond) &&
    [row.assigned, row.invited, row.muted, row.auxiliary].every((flag) => typeof flag === 'boolean') &&
    (row.available === undefined || typeof row.available === 'boolean') &&
    reference(row.reference) &&
    count(row.shared) &&
    (row.approach === undefined || validTactics(row.approach)) &&
    history(row.connection) &&
    words(row.memory) &&
    words(row.line)
  );
}

const leads = (lead: Lead | undefined, party: readonly Pilot[]) =>
  lead === undefined ||
  (!!flightOf(lead) && party.some(({ id }) => id === lead.by) && count(lead.made) && typeof lead.ready === 'boolean');

export function readWatch(value: unknown): Watch | undefined {
  if (!value || typeof value !== 'object') return;
  const data = value as Watch;
  if (
    !count(data.now) ||
    (data.hosted !== undefined && typeof data.hosted !== 'boolean') ||
    ![data.planet, data.union, data.note].every(words) ||
    ![data.fill, data.invites, data.leader, data.radio].every((flag) => typeof flag === 'boolean') ||
    !list(data.contacts) ||
    !data.contacts.every(contact)
  )
    return;
  const ids = new Map(data.contacts.map((row) => [row.id, row]));
  if (ids.size !== data.contacts.length) return;
  const groups = [data.court, data.orbit, data.party];
  if (data.deployed !== undefined) groups.push(data.deployed);
  for (const rows of groups) {
    if (!list(rows)) return;
    const seen = new Set<string>();
    for (const row of rows) {
      if (!pilot(row) || seen.has(row.id)) return;
      const card = ids.get(row.id);
      if (!card || card.name !== row.name || card.seed !== row.seed || card.pledge !== row.pledge) return;
      seen.add(row.id);
    }
  }
  if (!leads(data.lead, data.party) || data.party.length > 3 || (data.deployed?.length ?? 0) > 3) return;
  return data;
}
