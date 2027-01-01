// The hourly roster belongs to the campaign. Pilot projections also use the UTC
// minute for breaks. Never cache a viewer's mutes, assignments or Court walk.
import type { Pilot, Watch } from '../../shared/commanders.ts';
import { pilot, type RecordOfService } from './commandPopulation.ts';
import { posted } from './commandVisits.ts';
import { MINUTE } from './limits.ts';

const projections = new WeakMap<RecordOfService[], { minute: number; people: Pilot[] }>();

// An occupied pad can say "Standing by" on the deck. The same label on an
// unassigned vessel is a pilot who is taking time off between patrols.
export function takingCalls(person: Pilot, attached = false) {
  return (
    person.online &&
    !['Taking a break', 'On attachment', 'Attached to another crew', 'Retired', 'Off duty'].includes(person.task) &&
    (attached || person.task !== 'Standing by')
  );
}

export const volunteer = (person: Pilot) => takingCalls(person) && person.task !== 'On station';

export function roster(records: RecordOfService[], now: number, occupied: ReadonlyMap<string, unknown>) {
  const minute = Math.floor(now / MINUTE);
  let snapshot = projections.get(records);
  if (snapshot?.minute !== minute || snapshot.people.length !== records.length) {
    snapshot = { minute, people: records.map((record, index) => pilot(index, record, now)) };
    projections.set(records, snapshot);
  }
  return snapshot.people.map((original, index) => {
    // respectSilence rewrites this viewer's mind. A separate projection keeps
    // the original available for a different account on this same Worker.
    const person = { ...original };
    if (person.task === 'On attachment' && !occupied.has(person.id)) {
      person.online = false;
      person.task = 'Off duty';
    }
    if (!takingCalls(person)) person.listing = '';
    return posted(person, records[index]!);
  });
}

/** The watch as a page may have it: who they are and what they do. What moves them stays with the accounts. */
export function forPage(view: Watch): Watch {
  const plain = <Person extends Pilot>({ mind: _mind, ...person }: Person) => person;
  return {
    ...view,
    court: view.court.map(plain),
    orbit: view.orbit.map(plain),
    party: view.party.map(plain),
    ...(view.deployed && { deployed: view.deployed.map(plain) }),
    contacts: view.contacts.map(({ connection, reference: _reference, ...row }) => ({
      ...plain(row),
      // shortcut: a page opened before this field went drops every contact without it. Drop it once none is left open.
      memory: '',
      ...(connection?.promise && { agreed: true }),
    })),
  };
}
