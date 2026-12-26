// The chart inspects a proposal. Only an explicit request goes to the account, and only a new
// report can change the player's backing, mark a vote counted or change a tally.
import { available, COUNCIL_HOURS, type Proposal } from '../../../shared/war/council.ts';
import { planetOf } from '../../../shared/war/galaxy.ts';
import type { ChartState, World } from './conquestTypes.ts';
import type { Theater } from './conquestWar.ts';
import { named } from './conquestLog.ts';

export interface Candidate {
  readonly order: Proposal;
  readonly world: World;
  readonly site: number;
  readonly name: string;
  readonly id: string;
  readonly legal: boolean;
}

const slate = ({ war, pledge }: Theater) => pledge && war.councils?.[pledge];

export function target(state: ChartState, region: string) {
  const planet = planetOf(region)?.id;
  const world = state.data.worlds.find(({ id }) => id === planet);
  const site = world?.regions.findIndex(({ id }) => id === region) ?? -1;
  return world && site >= 0 ? { world, site, name: world.regions[site]!.name } : null;
}

// Re-evaluate the published slate once per report. Checking whether an attack is legal
// counts holdings across the entire galaxy and should not run every frame.
const slates = new WeakMap<
  Theater['war'],
  { data: ChartState['data']; pledge: Theater['pledge']; choices: Candidate[] }
>();
function candidates(state: ChartState, theater: Theater) {
  const { war, pledge } = theater;
  const known = slates.get(war);
  if (known && known.data === state.data && known.pledge === pledge) return known.choices;
  const choices: Candidate[] = [];
  const round = slate(theater);
  if (round && pledge)
    for (const order of round.choices) {
      const place = target(state, order.region);
      if (!place) continue;
      const id = 'dir-choice-' + round.opened + '-' + pledge + '-' + order.region;
      choices.push({ order, ...place, id, legal: available(war, pledge, order) });
    }
  slates.set(war, { data: state.data, pledge, choices });
  return choices;
}

/** The choice's identity survives new counts, never a change of faction, round or target. */
export function ballot(state: ChartState) {
  const { theater } = state;
  const round = theater && slate(theater);
  if (!theater?.pledge || !round) return null;
  const { war, pledge, council } = theater;
  const mine = war.ballot?.opened === round.opened ? war.ballot : undefined;
  const choices = candidates(state, theater);
  const total = round.choices.reduce((sum, order) => sum + order.votes, 0);
  const invalid =
    mine &&
    !mine.counted &&
    mine.faction === pledge &&
    !choices.some(({ legal, order }) => legal && order.region === mine.region);
  const preview = choices.find(({ id }) => id === state.proposal);
  const expired = theater.hour >= round.ends || theater.hour < round.opened;
  const blocked = expired
    ? 'Council closed'
    : !council
      ? 'Sign in to back a proposal'
      : council.busy
        ? 'Sending your choice...'
        : mine?.counted
          ? 'Account vote counted'
          : !choices.length
            ? 'No proposals'
            : !preview
              ? 'Choose a proposal'
              : !preview.legal
                ? 'Target unavailable'
                : mine?.faction === pledge && mine.region === preview.order.region
                  ? 'Backed / Awaiting victory'
                  : '';
  const action = !blocked && preview ? 'dir-back-' + preview.id : '';
  return { round, mine, choices, total, preview, expired, blocked, action, pledge, invalid };
}

export function inspectProposal(state: ChartState) {
  const vote = ballot(state);
  if (!vote) return;
  const { choices, mine, pledge } = vote;
  const prior = mine?.faction === pledge && choices.find(({ order }) => order.region === mine.region);
  const first = prior || choices.find(({ legal }) => legal) || choices[0];
  if (first) state.proposal = first.id;
}

export function chooseProposal(state: ChartState, id: string) {
  const vote = ballot(state);
  if (!vote || !id) return;
  if (vote.choices.some((choice) => id === choice.id)) state.proposal = id;
  else if (vote.preview && id === vote.action)
    state.theater?.council?.back(vote.round.opened, vote.preview.order.region);
}

/** The controller's D-pad sends the same arrow and page keys. Its pointer confirms on the button. */
export function councilKey(state: ChartState, key: string) {
  const vote = ballot(state);
  if (!vote) return;
  if (key === 'Enter') return chooseProposal(state, vote.action);
  const step = { ArrowDown: 1, ArrowRight: 1, PageDown: 1, ArrowUp: -1, ArrowLeft: -1, PageUp: -1 }[key];
  if (!step || !vote.choices.length) return;
  const index = vote.preview ? vote.choices.indexOf(vote.preview) : step > 0 ? -1 : 0;
  state.proposal = vote.choices.at((index + step) % vote.choices.length)!.id;
}

/** Only an order actually on the map gets a shortcut. Recheck on release as well as when drawing. */
export function launched(theater: Theater | null | undefined, reserve = false): string | null {
  const order = theater && slate(theater)?.[reserve ? 'reserve' : 'previous'];
  if (!theater || order?.status !== 'launched' || !order.region) return null;
  const front = theater.war.fronts.find((fight) => fight.region === order.region);
  return front &&
    front.attacker === theater.pledge &&
    front.opened >= order.opened + COUNCIL_HOURS &&
    front.ends !== null &&
    theater.hour < front.ends
    ? order.region
    : null;
}

/** Once when the round opens, then when the account hears its pending choice was counted. */
export function councilNews(state: ChartState, before: Theater | null | undefined): string[] {
  const { theater } = state;
  const round = theater && slate(theater);
  if (!theater?.council || !round || theater.hour >= round.ends) return [];
  const news = [launched(theater), launched(theater, true)]
    .filter((region): region is string => !!region && region !== launched(before) && region !== launched(before, true))
    .map((region) => 'War Council offensive at ' + named(state, region) + '. View the front at the council.');
  const mine = theater.war.ballot,
    prior = before?.war.ballot;
  if (mine?.opened === round.opened) {
    if (mine.counted && prior && !prior.counted && prior.opened === mine.opened)
      news.push('War Council counted your vote for ' + named(state, mine.region) + '.');
    return news;
  }
  if (news.length) return news;
  if (before?.council && before.pledge === theater.pledge && slate(before)?.opened === round.opened) return [];
  return candidates(state, theater).some(({ legal }) => legal)
    ? ['War Council open. Back an offensive on the Galaxy Map.']
    : [];
}
