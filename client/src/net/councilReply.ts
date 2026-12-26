// Public tallies and the one private choice the account service may send with them. A page can
// still read the war while one of the two services is being upgraded.
import type { Foundry } from '../../../shared/armory.ts';
import { COUNCIL_HOURS, type Council, type Proposal, type Verdict } from '../../../shared/war/council.ts';
import { hasGround } from '../../../shared/war/galaxy.ts';
import { FACTIONS, type War } from '../../../shared/war/war.ts';

export interface Ballot {
  readonly opened: number;
  readonly faction: Foundry;
  readonly region: string;
  readonly counted: boolean;
}
type Councils = NonNullable<War['councils']>;
const count = (n: number) => Number.isSafeInteger(n) && n >= 0;
const place = (region: string) => typeof region === 'string' && hasGround(region);

function slate(choices: readonly Proposal[], faction: Foundry) {
  return (
    Array.isArray(choices) &&
    choices.length <= 3 &&
    choices.every(
      (proposal: Proposal) =>
        proposal &&
        place(proposal.region) &&
        FACTIONS.includes(proposal.defender) &&
        proposal.defender !== faction &&
        ['control', 'contest', 'breach', 'foothold'].includes(proposal.aim) &&
        count(proposal.votes),
    ) &&
    new Set(choices.map((proposal: Proposal) => proposal.region)).size === choices.length
  );
}

function settled(verdict: Verdict, faction: Foundry, opened: number) {
  return (
    verdict &&
    count(verdict.opened) &&
    verdict.opened < opened &&
    (verdict.region === null || place(verdict.region)) &&
    count(verdict.total) &&
    count(verdict.votes) &&
    verdict.votes <= verdict.total &&
    ['queued', 'launched', 'lapsed', 'abstained'].includes(verdict.status) &&
    (verdict.ranked === undefined || slate(verdict.ranked, faction))
  );
}

function current(round: Council, faction: Foundry, hour: number) {
  return (
    round &&
    count(round.opened) &&
    round.opened <= hour &&
    round.ends === round.opened + COUNCIL_HOURS &&
    hour < round.ends &&
    slate(round.choices, faction) &&
    (round.previous === undefined || settled(round.previous, faction, round.opened)) &&
    (round.reserve === undefined || (round.previous && settled(round.reserve, faction, round.previous.opened)))
  );
}

export function councilReply(
  body: Readonly<Record<string, unknown>>,
  hour: number,
): Pick<War, 'councils'> & { readonly ballot?: Ballot } {
  const councils = body['councils'] as Councils | undefined;
  if (!councils || !FACTIONS.every((faction) => current(councils[faction], faction, hour))) return {};
  const ballot = body['ballot'] as Ballot | undefined;
  if (ballot && FACTIONS.includes(ballot.faction) && typeof ballot.counted === 'boolean') {
    const { opened, faction, region, counted } = ballot;
    const round = councils[faction];
    if (round.opened === opened && round.choices.some((proposal) => proposal.region === region))
      return { councils, ballot: { opened, faction, region, counted } };
  }
  return { councils };
}
