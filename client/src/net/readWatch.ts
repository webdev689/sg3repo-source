// Human social records remain usable when an older service omits AI, or sends an incomplete watch.
import { titleOf } from '../../../shared/crew/titles.ts';
import { presetId } from '../../../shared/crew/marketBanners.ts';
import { outfitReceipt } from '../../../shared/crew/look.ts';
import { FACTION_NAMES } from '../../../shared/armory.ts';
import { flightOf } from '../../../shared/rooms/rally.ts';
import {
  PILOT_LIMIT,
  validPilot,
  type Contact,
  type Lead,
  type Pilot,
  type Watch,
} from '../../../shared/commanders.ts';

const words = (value: unknown) => typeof value === 'string' && value.length <= 512;
const list = (value: unknown) => Array.isArray(value) && value.length <= PILOT_LIMIT;
const count = (value: number) => Number.isSafeInteger(value) && value >= 0;
const flag = (value: unknown) => value === undefined || typeof value === 'boolean';

function pilot(value: unknown): value is Pilot {
  if (!value || typeof value !== 'object') return false;
  const row = value as Pilot;
  return (
    validPilot(row.id) &&
    (row.courtStop === undefined || (count(row.courtStop) && row.courtStop < 18)) &&
    (row.title === undefined || !!titleOf(row.title)) &&
    (row.outfit === undefined || outfitReceipt(row.outfit)) &&
    (row.glyph === undefined || !!presetId(row.glyph)) &&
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
    flag(row.available) &&
    flag(row.agreed) &&
    count(row.shared) &&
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
    !flag(data.hosted) ||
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
