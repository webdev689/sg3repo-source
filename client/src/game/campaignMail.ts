// The same report feeds Sol Court and the vessel. No chart assets or open map are needed.
import { siteAt } from '../../../shared/rooms/rally.ts';
import { available } from '../../../shared/war/council.ts';
import type { Letter, MailSaid } from '../platform/mail.ts';
import type { WarLink } from '../net/warLink.ts';
import type { MissionFile } from '../rules/mission.ts';
import { launched } from './conquestBallot.ts';
import { frontTitle, newsWords } from './frontWords.ts';
import { theaterOf, type Theater } from './conquestWar.ts';

function location(id: string) {
  const { site, world } = siteAt(id);
  return site ? site + ' on ' + world : world;
}

function dispatch(hour: number, key: string, subject: string, body: string, sender = 'Galactic Command'): Letter {
  return { id: 'war/' + hour + '/' + key, kind: 'conquest', at: hour * 3600000, sender, subject, body };
}

const report = {
  took: 'Control changed',
  saved: 'Region secured',
  held: 'Defense held',
  arrived: 'Axis arrival',
  repelled: 'Axis driven off',
};

/** Backfill the recent log on first contact. An event's own hour and keys outlast reconnection,
 * account switches and sorting. The time shown is the campaign hour, never the time a menu opened. */
export function campaignMail(theater: Theater): Letter[] {
  const { war, hour, pledge, council } = theater;
  if (hour < war.hour || hour >= war.hour + 2) return [];
  const letters: Letter[] = [];
  for (const news of war.news) {
    const { at: stamp, what, place, by: winner, from } = news;
    if (stamp > hour || hour - stamp >= 24) continue;
    const where = location(place);
    letters.push(
      dispatch(stamp, [what, place, winner, from].join('/'), report[what] + '  ·  ' + where, newsWords(news, where)),
    );
  }
  // Mail records the opening of a front, not an assertion that a late reader can still deploy.
  for (const front of war.fronts) {
    const { region, opened, ends, attacker, defender } = front;
    if (opened > hour || (ends !== null && hour >= ends)) continue;
    if (attacker !== null && attacker !== 'Lattice' && attacker !== pledge && defender !== pledge) continue;
    const where = location(region);
    const axis = !!war.axis && region.startsWith(war.axis.planet + '/') && opened < war.axis.until;
    letters.push(
      dispatch(
        opened,
        'front/' + region,
        'New front  ·  ' + where,
        where + '. ' + frontTitle(front, axis) + '. Check the galaxy map for current orders.',
      ),
    );
  }
  const round = pledge && war.councils?.[pledge];
  if (!pledge || !council || !round || hour < round.opened || hour >= round.ends) return letters;
  const { opened } = round;
  const sender = pledge + ' War Council';
  for (const area of [launched(theater), launched(theater, true)]) {
    const front = war.fronts.find(({ region }) => region === area);
    if (area && front)
      letters.push(
        dispatch(
          front.opened,
          'attack/' + pledge + '/' + area,
          'Council operation',
          'War Council attack at ' + location(area) + '. View the front at the council.',
          sender,
        ),
      );
  }
  const mine = war.ballot;
  if (mine?.opened === opened) {
    if (mine.counted && mine.faction === pledge)
      letters.push(
        dispatch(
          opened,
          'counted/' + pledge + '/' + mine.region,
          'Vote counted',
          'War Council counted your vote for ' + location(mine.region) + '.',
          sender,
        ),
      );
  } else if (round.choices.some((order) => available(war, pledge, order))) {
    letters.push(
      dispatch(
        opened,
        'council/' + pledge,
        'New ballot',
        'War Council open. Vote for the next attack on the galaxy map.',
        sender,
      ),
    );
  }
  return letters;
}

type Pilot = Pick<MissionFile, 'alias' | 'pledge' | 'intro' | 'practice' | 'drill'>;

/** Rebuild once per accepted WarLink snapshot, even when the commander spends the entire visit in Court. */
export function campaignPost(link: WarLink | null, post: (mail: MailSaid) => void) {
  let previous: Theater | null = null;
  let previousSlot = -1,
    name = '',
    seed: number | undefined;
  return (slot: number, profile: Pilot | undefined, votes: boolean) => {
    if (!link || !profile?.alias || profile.practice || profile.drill) return;
    const { alias, pledge, intro } = profile;
    const war = link.war;
    if (
      !war ||
      (war === previous?.war &&
        previous.pledge === pledge &&
        !!previous.council === votes &&
        previousSlot === slot &&
        name === alias &&
        seed === intro?.seed)
    )
      return;
    const theater = theaterOf(link, pledge, votes);
    if (!theater) return;
    [previous, previousSlot, name, seed] = [theater, slot, alias, intro?.seed];
    const letters = campaignMail(theater);
    if (letters.length) post({ kind: 'mail', slot, alias, letters });
  };
}
