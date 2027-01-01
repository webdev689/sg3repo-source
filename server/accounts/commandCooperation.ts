// This parser can propose a seat. Only the room owner, in a private crew channel, can accept
// an offer for a specific available pilot. An unknown name is never a request for a substitute.
import type { Pilot } from '../../shared/commanders.ts';
import { pilotNames } from './commandPopulation.ts';

export type Cooperation =
  | { kind: 'roster' }
  | { kind: 'alone' }
  | { kind: 'role'; role: Pilot['role'] }
  | { kind: 'peer'; name: string }
  | { kind: 'suggest' }
  | { kind: 'confirm' }
  | { kind: 'decline' };

const roles: Pilot['role'][] = ['Medic', 'Scout', 'Gunner', 'Engineer'];
const roster =
  /^(?:who(?:'s|s| is) (?:coming|in|aboard|joining|on deck|on the team|on board|in the squad|in our wing|with us)|who (?:do we have|are we taking)|show (?:me )?(?:the |our )?roster|is it just us)[.!? ]*$/;
export const asksRoster = (line: string) => roster.test(line);
const alone =
  /^(?:just (?:us|the two of us)|keep it (?:to )?us|no more invites|don'?t (?:invite|bring|ask) anyone(?: else)?|no one else|nobody else)[.! ]*$/;
const suggest =
  /^(?:who (?:else )?(?:would you|should we|could we|can we|can you) (?:invite|call|ask|bring|take|recommend|suggest)|who else is free|any (?:suggestions|recommendations) for (?:our|the) (?:team|squad|crew)|can you find (?:us )?(?:someone|another hand))[.!? ]*$/;
const request =
  /^(?:(?:can|could|would|will) (?:you|we) |please |let's )?(?:bring|invite|call|ask|find|recruit|get)(?: us)? (?:an? |the )?([a-z0-9_]+(?: [a-z0-9_]+)?)(?: to join| along| aboard|[, ]+please)?[.!? ]*$/;
const reject =
  /^(?:no|nope|no thanks|not now|skip it|leave it|pass|cancel|never ?mind|don't|don’t|don't invite them|not this time)[.! ]*$/;
const confirm =
  /^(?:(?:yes|yeah|yep|sure|ok|okay)[, ]+)?(?:yes|yeah|yep|sure|ok|okay|confirm|go ahead|send the invite|invite (?:them|him|her)|bring them|ask them|do it)(?:[, ]+please)?[.! ]*$/;

export function knownPeers(speaker: Pilot) {
  const mind = speaker.mind;
  const social = mind?.campaign;
  return [
    mind?.friend,
    mind?.rival,
    social?.mentor,
    social?.protege,
    social?.circle,
    ...(social?.neighbors ?? []),
  ].filter((name): name is string => !!name && name !== speaker.name);
}

function candidate(line: string) {
  return request.exec(line)?.[1]?.replace(/ (?:along|aboard|please)$/, '');
}

export function asksForCrew(line: string) {
  if (asksRoster(line) || alone.test(line) || suggest.test(line)) return true;
  const target = candidate(line);
  return (
    !!target &&
    (pilotNames.has(target) ||
      /^(medic|engineer|scout|gunner|your (mentor|protege|friend|rival)|someone|anyone|someone else|another hand|wingmate|friend)$/.test(
        target,
      ))
  );
}

export function cooperation(words: string, speaker: Pilot): Cooperation | undefined {
  const line = words.toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim();
  if (asksRoster(line)) return { kind: 'roster' };
  if (alone.test(line)) return { kind: 'alone' };
  if (suggest.test(line)) return { kind: 'suggest' };
  if (reject.test(line)) return { kind: 'decline' };
  if (confirm.test(line)) return { kind: 'confirm' };
  const target = candidate(line);
  if (!target) return;
  if (/^(?:someone|another hand|a friend|friend|someone else|anyone|one more|wingmate)$/.test(target))
    return { kind: 'suggest' };
  const role = roles.find((option) => option.toLowerCase() === target);
  if (role) return { kind: 'role', role };
  const mind = speaker.mind;
  const ties = new Map([
    ['your mentor', mind?.campaign?.mentor],
    ['your protege', mind?.campaign?.protege],
    ['your friend', mind?.friend],
    ['your rival', mind?.rival],
  ]);
  const name = ties.get(target) ?? knownPeers(speaker).find((peer) => peer.toLowerCase() === target);
  if (name && name !== speaker.name) return { kind: 'peer', name };
  return undefined;
}

export function openCrew(request: Cooperation | undefined) {
  switch (request?.kind) {
    case 'role':
      return (
        'Looking for ' +
        (request.role === 'Engineer' ? 'an ' : 'a ') +
        request.role.toLowerCase() +
        '? Check Social for crew.'
      );
    case 'suggest':
      return 'Ask on your private Company channel if you want another hand.';
    case 'roster':
      return 'Check Social for the crew list.';
    case 'alone':
      return 'Understood. Check Social if you want to change your crew.';
    case 'peer':
      return 'Ask on your private Company channel about another pilot.';
    case 'confirm':
    case 'decline':
    case undefined:
      return undefined;
  }
}
