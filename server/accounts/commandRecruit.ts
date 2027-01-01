// A private recommendation lasts only while the same pilot is speaking in the
// same attachment. No name or invitation ID is accepted from the client.
import type { Pilot, Watch } from '../../shared/commanders.ts';
import { cooperation, type Thread } from './commandDialogue.ts';
import { references } from './commandReferences.ts';
import { affinity } from './commandOrders.ts';
import { roster as crewList, volunteer } from './commandRoster.ts';
import { population } from './commandPopulation.ts';
import { willingness, respectSilence } from './commandTrust.ts';
import { desk } from './commandWatch.ts';
import type { Db } from './database.ts';

export async function recruit(
  database: Db,
  own: string,
  now: number,
  speaker: Pilot,
  roster: Watch,
  prompt: string,
  prior?: Thread,
) {
  const ask = cooperation(prompt, speaker);
  const pending = prior?.topic === 'recruit' && prior.invite;
  if (!ask || ((ask.kind === 'confirm' || ask.kind === 'decline') && !pending)) return;
  const reply = (text: string, invite?: string, join?: string) => ({
    text,
    thread: { topic: 'recruit', depth: 1, ...(invite && { invite }) },
    join,
  });
  if (ask.kind === 'alone' || ask.kind === 'decline') return reply('I’ll leave the roster alone.');
  if (ask.kind === 'roster') {
    const crew = (roster.deployed ?? roster.party).filter(
      (person) =>
        !roster.contacts.some((contact) => contact.id === person.id && (contact.muted || contact.bond === 'blocked')),
    );
    const list = reply('You and ' + crew.map((person) => person.name + ' (' + person.role + ')').join(', ') + '.');
    return { ...list, thread: { ...list.thread, roster: crew.map((person) => person.id) } };
  }
  if (roster.deployed || !roster.leader) return reply('We can sort out the roster back at the pads.');
  if (roster.party.length >= 3) return reply('All four pads are taken. You can change the roster in Social.');
  const view = await desk(database, own, now);
  const records = await population(database, now);
  const people = crewList(records, now, view.busy);
  respectSilence(people, view.ties.values());
  const ready = people.filter((person) => {
    const tie = view.ties.get(person.id);
    if (
      !volunteer(person) ||
      person.id === speaker.id ||
      view.busy.has(person.id) ||
      view.excluded.has(person.id) ||
      tie?.muted ||
      (tie?.cooldown ?? 0) > now ||
      willingness(tie?.feeling) < -14
    )
      return false;
    if (ask.kind === 'confirm') return person.id === pending;
    if (ask.kind === 'role') return person.role === ask.role;
    if (ask.kind === 'peer') return person.name === ask.name;
    return true;
  });
  const wanted = speaker.mind?.field?.style === 'Guard' ? 'Medic' : speaker.role === 'Scout' ? 'Gunner' : 'Scout';
  const reports = references(people, view.ties, now);
  const score = (person: Pilot) => {
    const tie = view.ties.get(person.id);
    return (
      affinity(person, roster.party) +
      (reports.get(person.id) ?? 0) +
      willingness(tie?.feeling) +
      (person.pledge === (view.here.pledge ?? speaker.pledge) ? 24 : 0) +
      (person.role === wanted ? 8 : 0) +
      (tie?.bond === 'friend' ? 14 : 0) +
      (roster.party.some((other) => other.role === person.role) ? 0 : 14)
    );
  };
  const pick = ready.reduce<Pilot | undefined>(
    (best, person) => (!best || score(person) > score(best) ? person : best),
    undefined,
  );
  if (!pick) return reply('I can’t reach them right now.');
  if (ask.kind === 'confirm') return reply('I’ll send for ' + pick.name + '. Check the pads.', undefined, pick.id);
  const circle = speaker.mind?.campaign;
  const why =
    speaker.mind?.rival === pick.name
      ? 'We’ve had our differences.'
      : speaker.mind?.friend === pick.name
        ? 'We fly well together.'
        : circle?.mentor === pick.name
          ? 'I trained under them.'
          : circle?.protege === pick.name
            ? 'I’ve been teaching them.'
            : circle?.neighbors?.includes(pick.name)
              ? 'We’ve flown together.'
              : pick.role === 'Medic' && speaker.mind?.field?.style === 'Guard'
                ? 'I want someone ready if we go down.'
                : roster.party.some((other) => other.role === pick.role)
                  ? 'They’re free.'
                  : 'That fills a gap in our crew.';
  return reply(pick.name + ' (' + pick.role + '). ' + why + ' Send the invite?', pick.id);
}
