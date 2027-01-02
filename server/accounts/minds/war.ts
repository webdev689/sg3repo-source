// The galaxy's mind and the Lattice's. The galaxy guesses each hour how every front will move, and what it never saw
// coming is what people talk about. It changes nothing in the war. The Lattice learns where its attacks do well, and
// comes there the likelier, only where `LIVE` lets it.

import { objectives } from '../../../shared/crew/commandPayment.ts';
import { ACTS, attackerCue, CUES, planetCue } from '../../../shared/minds/cues.ts';
import type { Came, Mind } from '../../../shared/minds/door.ts';
import { LIVE } from '../../../shared/minds/live.ts';
import { PLAIN } from '../../../shared/minds/natures.ts';
import { kindsOf } from '../../../shared/war/cause.ts';
import { GROUND } from '../../../shared/war/territory.ts';
import type { Front, News, War } from '../../../shared/war/war.ts';
import { cuesOf, liveOn, sleep } from './lives.ts';
import { type Kept, MINE, type Row } from './store.ts';
import type { Stood, Turn } from './turn.ts';

/** What is so of a front for whoever may go there: where it is, what for, and who came for it. */
export const frontCues = (war: War, front: Front): number[] =>
  cuesOf({ region: front.region, order: objectives[kindsOf(front)[0]], foe: attackerCue(war, front.region) });

/** Hours before its end from which a front is about to be decided. */
const SOON = 6;
/** What is so of a front while it lasts: where it is, who came for it, how far it has gone and whether it ends soon. */
const tideCues = (region: string, { foe, bar, ends }: Pick<Stood, 'foe' | 'bar' | 'ends'>, hour: number) => [
  planetCue(region),
  foe,
  CUES.GONE_SO_FAR + Math.min(3, Math.floor(bar * 4)),
  ...(ends !== null && ends - hour <= SOON ? [CUES.ENDS] : []),
];

/** An hour moves a front so little that nothing about it would ever surprise anybody: a twentieth of the way is all
 *  the way here. */
const MAGNIFIED = 20;

/** How far a front went since the last turn, back or forward, and whether players fought there, as far as anybody can
 *  tell: one that is over says nothing of it. */
function moved({ last, hour }: Turn, war: War, region: string, then: Stood): { came: Came; who: number[] } {
  const front = war.fronts.find((one) => one.region === region && one.opened === then.opened);
  // Of a front that is over, only the news says how it ended. One that everybody gave up on is no news.
  const ending = war.news.findLast(({ at, place }) => at >= last && place === region);
  const bar = front ? front.bar : Number(ending?.what === 'took');
  const forward = Math.max(-1, Math.min(1, ((bar - then.bar) / (hour - last)) * MAGNIFIED));
  const pushed = Object.values(front?.pushed ?? {}).reduce((sum, one) => sum + one, 0);
  return {
    came: [Math.max(0, -forward), Math.max(0, forward), 0],
    who: front ? [pushed > then.pushed || front.steady !== then.steady ? CUES.PEOPLED : CUES.EMPTY] : [],
  };
}

/** The galaxy lives the hour: every front that stood at the last turn has moved since, or is over. */
export function galaxyLives(turn: Turn, text: string): string {
  const { door, war, before, hour, last } = turn;
  return liveOn(door, 'war', text, (mind) => {
    sleep(mind, last, hour);
    if (!war) return;
    for (const [region, then] of Object.entries(before.fronts ?? {})) {
      const { came, who } = moved(turn, war, region, then);
      mind.learn(hour, ACTS.TIDE, came, [...tideCues(region, then, last), ...who]);
    }
  });
}

/** What came of an attack of the Lattice, or nothing where the news is of something else. */
const strikeOf = ({ what, by, from }: News): Came | undefined => {
  if (what === 'took' && by === 'Lattice') return [0, 1, 0];
  return what === 'saved' || (what === 'held' && from === 'Lattice') ? [1, 0, 0] : undefined;
};

/** How much likelier the Lattice comes for a region, from half to twice, by how much better or worse it expects to do
 *  there than anywhere. Of a place it knows nothing of it says nothing. */
function favoursOf(mind: Mind): Record<string, number> {
  const expects = (...cues: number[]) =>
    mind
      .expect(ACTS.STRIKES, [CUES.ATTACKER, ...cues])
      .came.reduce((sum, one, kind) => sum + one * PLAIN.needs[kind]!, 0);
  const usual = expects();
  const planets = new Map(
    [...new Set(GROUND.map(planetCue))].map((cue) => {
      const better = Math.max(-1, Math.min(1, expects(cue) - usual));
      return [cue, Math.round(1000 * 2 ** better) / 1000];
    }),
  );
  return Object.fromEntries(
    GROUND.flatMap((region) => {
      const weight = planets.get(planetCue(region))!;
      return weight === 1 ? [] : [[region, weight]];
    }),
  );
}

/** The Lattice learns what came of its attacks, and where it would go next goes into the war's own row. Nothing is
 *  read and nothing kept where it is not to learn. */
export async function latticeLives(
  { database, door, war, before, hour, last, rows }: Turn,
  stamp: string,
): Promise<Kept> {
  if (!LIVE.lattice || !war) return { rows: [], writes: [] };
  const row = rows.has('lattice')
    ? await database.prepare("SELECT who,hour,through,note,body FROM command_minds WHERE who='lattice'").first<Row>()
    : null;
  let favours = {};
  const body = liveOn(door, 'lattice', row?.body, (mind) => {
    sleep(mind, row?.hour ?? hour, hour);
    // A mission that settles a front within an hour is news of the hour already begun, which the next turn hears.
    for (const news of war.news.filter(({ at }) => at >= last && at < hour).reverse()) {
      const came = strikeOf(news);
      // Of a front that the hour itself had settled, the last turn saw only that it was over.
      const foe = before.ended?.[news.place] ?? before.fronts?.[news.place]?.foe ?? CUES.ATTACKER;
      if (came) mind.learn(news.at, ACTS.STRIKES, came, [planetCue(news.place), foe]);
    }
    favours = favoursOf(mind);
  });
  const told = JSON.stringify(favours);
  return {
    rows: [{ who: 'lattice', hour, through: 0, note: '{}', body }],
    // Whoever is changing the war right now has read it without this, and has to read it again.
    writes:
      told === JSON.stringify(war.favours ?? {})
        ? []
        : [
            database
              .prepare(
                `UPDATE war SET version=version+1,body=json_set(body,'$.favours',json(?2)) WHERE id=1 AND ${MINE}`,
              )
              .bind(stamp, told),
          ],
  };
}
