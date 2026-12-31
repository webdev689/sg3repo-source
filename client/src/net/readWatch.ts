// Human social records remain usable when an older service omits AI, or sends an incomplete watch.
import { FACTION_NAMES } from '../../../shared/armory.ts';
import type { Contact, Pilot, Watch } from '../../../shared/commanders.ts';

const words = (value: unknown) => typeof value === 'string' && value.length <= 512;
const list = (value: unknown) => Array.isArray(value) && value.length <= 500;
const count = (value: number) => Number.isSafeInteger(value) && value >= 0;
function pilot(value: unknown): value is Pilot {
  if (!value || typeof value !== 'object') return false;
  const row = value as Pilot;
  return (
    words(row.id) &&
    /^p\d{1,3}$/.test(row.id) &&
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
    count(row.shared) &&
    words(row.memory) &&
    words(row.line)
  );
}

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
  const ids = new Set(data.contacts.map((row) => row.id));
  if (ids.size !== data.contacts.length) return;
  for (const rows of [data.court, data.orbit, data.party]) {
    if (!list(rows)) return;
    const seen = new Set<string>();
    for (const row of rows) {
      if (!pilot(row) || !ids.has(row.id) || seen.has(row.id)) return;
      seen.add(row.id);
    }
  }
  return data;
}
