// What a mind can say of itself, and no more than it holds (`said.ts` says what each part means). Nothing of any player
// but the one they speak to is in it. To ask changes nothing: whoever keeps a mind keeps it as it was.

import { PILOT_LIMIT } from '../../../shared/commanders.ts';
import { ACTS, CUES, planetNamed } from '../../../shared/minds/cues.ts';
import { type Came, goodOf, type Link, type Mind, minds, type Scene } from '../../../shared/minds/door.ts';
import { type Nature, PLAIN } from '../../../shared/minds/natures.ts';
import { about, lying, missing, PEOPLE, whose } from '../../../shared/minds/people.ts';
import type {
  Among,
  Change,
  Choice,
  Deed,
  Expectation,
  Known,
  LifeSaid,
  Missed,
  Moment,
  Own,
  Reason,
  So,
  UnionSaid,
  WarSaid,
  Way,
} from './said.ts';

/** Where a mind's own ideas begin, and what something they only see is worth (`crates/mind`, `wits/others.rs`). */
const IDEAS = 32768;
const LITTLE = 0.25;
/** So many times as wrong as they thought they might be, squared, is what nobody saw coming: twice. */
const STUNS = 4;
/** What one night leaves of a memory, and how many it can be counted back over. */
const FADES = 0.85;
const COUNTED = 40;
/** How much anything must be worth to be worth a word, how much better one thing must look than another, and how much
 *  they must think otherwise than they did to have changed their mind. */
const LEAST = 0.1;
const LEAD = 0.03;
const TURNED = 0.15;
/** How unsure whoever was only told of something stays at the least, and how unsure is too unsure to speak of it. */
const TOLD = 0.5;
const HEARD = 0.85;
/** How far off somebody is about a front nobody can foretell. */
const WILD = 0.4;
const FEW = 3;
/** The sorts of things that may be so of a flight or a rally: what for, how hard, who came, where, and with whom. */
const SORTS = [
  [CUES.DEFENSE, CUES.HARD],
  [CUES.LEVEL, CUES.ATTACKER],
  [CUES.ATTACKER, CUES.PLANET],
  [CUES.PLANET, CUES.PEOPLED],
  [PEOPLE, IDEAS],
] as const;
/** From here on they are sure enough of somebody to know how well they read them. */
const KNOWS = 0.9;

const { WORK, PRESS, BACK, COVER, FLANK, CLOSE, GUARD, HELP, DROP, SHIELD } = ACTS;
const FIGHT = [PRESS, BACK, COVER, FLANK, CLOSE, GUARD, SHIELD];
const CHOICES = {
  fight: [WORK, ...FIGHT],
  aid: [HELP, ...FIGHT],
  load: [HELP, DROP],
  squad: [ACTS.TOGETHER, ACTS.GATHER, ACTS.CHARGE, ACTS.GIVE],
} satisfies Record<Among, readonly number[]>;
const AMONG = Object.entries(CHOICES) as [Among, readonly number[]][];
const own: readonly number[] = AMONG.flatMap(([, acts]) => acts);
/** What only others do. */
const sides = Array.from({ length: 6 }, (_side, side) => ACTS.STANDS + side);
const deeds: readonly number[] = [ACTS.COMES, ACTS.KEEPS, ACTS.PUSHES, ACTS.YIELDS, ...sides];

const NOTHING: Came = [0, 0, 0];
const clamp = (value: number) => Math.max(0, Math.min(1, value));
const most = <T>(all: readonly T[], much: (one: T) => number, many = FEW): T[] =>
  [...all].sort((a, b) => much(b) - much(a)).slice(0, many);

/** Everything one open mind has to say, beside what everybody is born with. `you` is the player's number. */
function speaker(mind: Mind, born: Mind, nature: Nature, you: number | null, people: boolean) {
  const weigh = (came: Came) => came.reduce((sum, one, kind) => sum + one * nature.needs[kind]!, 0);
  const named = (person: number) => person === you || (people && person < PILOT_LIMIT);
  const timesOf = (act: number) => Math.max(0, mind.times(act) - born.times(act));
  /** Who is in something, and whether they may be. */
  const crowd = (cues: readonly number[]) => cues.map(whose).filter((who) => who !== null);
  const strangers = (cues: readonly number[]) => crowd(cues).filter((who) => !named(who));
  const ofYou = ({ cues }: Pick<Scene, 'cues'>) => you !== null && crowd(cues).includes(you);

  const key = (act: number, cues: readonly number[]) => act + ':' + [...cues].sort((a, b) => a - b).join();
  const worths = new Map([mind, born].map((one) => [one, new Map<string, number>()]));
  function worthOf(one: Mind, act: number, cues: readonly number[]): number {
    const [name, known] = [key(act, cues), worths.get(one)!];
    const worth = known.get(name) ?? weigh(one.expect(act, cues).came);
    known.set(name, worth);
    return worth;
  }

  const setting = (cues: readonly number[]): So => {
    const name = (person: number) => (person === you ? 'you' : 'p' + person);
    const there = new Set(crowd(cues));
    return {
      cues: cues.filter((cue) => whose(cue) === null),
      you: you !== null && there.has(you),
      cites: [...there].filter((person) => person !== you).map(name),
      lying: [...there].filter((person) => cues.includes(lying(person))).map(name),
    };
  };
  // A moment the player was in stays theirs where another player was in it too: that one goes out of it. Of every other
  // moment, and of all the mind expects, whoever may not be named takes everything about them with them.
  const scenes = mind
    .scenes()
    .filter((scene) => !people || !strangers(scene.cues).length || ofYou(scene))
    .map((scene) => ({
      ...scene,
      // What they think of it now goes by everybody who was in it, and so says something of them.
      now: people && strangers(scene.cues).length ? undefined : weigh(mind.expect(scene.act, scene.cues).came),
      cues: scene.cues.filter((cue) => !strangers([cue]).length),
    }));
  const held = [...mind.links().map(({ cue }) => cue), ...mind.ideas().flatMap(({ pair }) => pair)];
  /** What they expect of the kind of something they know best: of each sort of thing that is so, the one they have met
   *  most. What is always so has only its share in that, and alone would make little of everything. */
  function usually(act: number): Expectation | undefined {
    const met = mind.links().filter((link) => link.act === act);
    const best = SORTS.flatMap(([from, past]) =>
      most(
        met.filter(({ cue }) => cue >= from && cue < past),
        ({ doubt }) => -doubt,
        1,
      ),
    );
    if (!timesOf(act) || !met.length) return undefined;
    const cues = best.map(({ cue }) => cue);
    const { came, usual } = mind.expect(act, cues);
    const worth = weigh(came);
    return {
      ...{ act, ...setting(cues.filter((cue) => !strangers([cue]).length)), came, worth },
      beside: worth - worthOf(mind, act, []),
      unlike: worth - worthOf(born, act, cues),
      sure: clamp(1 - Math.max(...[...best, met[0]!].map(({ doubt }) => doubt)) / nature.open),
      ...{ off: Math.sqrt(usual), times: timesOf(act) },
    };
  }
  const unions: readonly number[] = people ? [] : [ACTS.FLY, ACTS.RALLY, ACTS.AIDS];
  const usual = new Map(unions.map((act) => [act, usually(act)]));
  for (const person of new Set(strangers(held))) mind.forget(person);

  const links = mind.links();
  const ideas = mind.ideas();
  const bornIdeas = born.ideas();
  /** What a cue stands for: itself, or the two things an idea is made of. Nothing for what is always so. */
  const parts = (cue: number, all = ideas): number[] =>
    cue >= IDEAS ? [...new Set(all[cue - IDEAS]!.pair.flatMap((half) => parts(half, all)))] : cue ? [cue] : [];
  const linked = new Map(links.map((link) => [link.act + ':' + link.cue, link]));
  const linkOf = (act: number, cue: number) => linked.get(act + ':' + cue);
  const lived = ({ doubt }: Link) => doubt < TOLD * nature.open;
  /** As sure as of whatever part of it they are least sure of. */
  function sureOf(act: number, cues: readonly number[]): number {
    const both = ideas.flatMap((one, index) => {
      const idea = IDEAS + index;
      return one.act === act && linkOf(act, idea) && parts(idea).every((part) => cues.includes(part)) ? [idea] : [];
    });
    const doubts = [0, ...cues, ...both].map((cue) => linkOf(act, cue)?.doubt ?? nature.open);
    return clamp(1 - Math.max(...doubts) / nature.open);
  }
  function expects(act: number, cues: readonly number[]): Expectation {
    const { came, usual } = mind.expect(act, cues);
    const worth = weigh(came);
    return {
      ...{ act, ...setting(cues), came, worth },
      beside: worth - worthOf(mind, act, []),
      unlike: worth - worthOf(born, act, cues),
      sure: sureOf(act, cues),
      off: Math.sqrt(usual),
      times: timesOf(act),
    };
  }

  /** What each of some acts is worth where something is so, the best first. */
  const ranked = (one: Mind, may: readonly number[], cues: readonly number[]) =>
    may.map((act) => [act, worthOf(one, act, cues)] as const).sort((a, b) => b[1] - a[1]);
  /** What speaks for what they did in a moment, and what they would rather have done. */
  function again(act: number, cues: readonly number[]): Pick<Moment, 'rather' | 'why'> {
    const may = AMONG.find(([, acts]) => acts.includes(act))?.[1];
    if (!may) return {};
    const rows = ranked(mind, may, cues).filter(([other]) => linkOf(other, 0));
    const other = rows.find(([other]) => other !== act);
    const own = rows.find(([other]) => other === act);
    const better = own && other && other[1] - own[1] >= LEAD;
    const why = mind.why(act, other?.[0], cues).filter(([, says]) => Math.abs(says) >= LEAD);
    return {
      ...(better && { rather: other[0] }),
      why: why.slice(0, FEW).map(([cue, says]) => ({ ...setting(parts(cue)), says, sure: sureOf(act, parts(cue)) })),
    };
  }
  const momentOf = ({ when, act, cues, came, turn, mark }: Scene): Moment => ({
    ...{ when, act, ...setting(cues), came, turn, mark },
    ...again(act, cues),
  });
  /** What speaks for one thing they do, and what against it, beside the rest of what they know to do there. */
  function wayOf(act: number): Way {
    const [among, may] = AMONG.find(([, acts]) => acts.includes(act))!;
    const rest = may.filter((other) => other !== act && linkOf(other, 0));
    const mean = (all: readonly number[]) => all.reduce((sum, one) => sum + one, 0) / all.length;
    const reasons = links.flatMap((link): Reason[] => {
      if (link.act !== act || !link.cue || !lived(link) || !rest.length) return [];
      const cues = parts(link.cue);
      const says = weigh(link.came) - mean(rest.map((other) => weigh(linkOf(other, link.cue)?.came ?? NOTHING)));
      const over = worthOf(mind, act, cues) - mean(rest.map((other) => worthOf(mind, other, cues)));
      // What speaks for it and still does not make it good is no reason to do it.
      if (Math.min(says * Math.sign(over), Math.abs(over)) < LEAD) return [];
      return [{ ...setting(cues), says, sure: sureOf(act, cues) }];
    });
    const weight = ({ says, sure }: Reason) => Math.abs(says) * sure;
    const [moment] = strongest(worthy.filter((scene) => scene.act === act));
    return {
      ...{ act, among, times: timesOf(act) },
      when: most(
        reasons.filter(({ says }) => says > 0),
        weight,
      ),
      not: most(
        reasons.filter(({ says }) => says < 0),
        weight,
      ),
      ...(moment && { moment }),
    };
  }
  const worthy = scenes.filter(({ turn }) => Math.abs(turn) >= LEAST);
  /** The moments remembered most, one of each kind. */
  const strongest = (all: readonly Scene[]) => {
    const kinds = new Map([...all].sort((a, b) => a.mark - b.mark).map((one) => [key(one.act, one.cues), one]));
    return most([...kinds.values()], ({ mark }) => mark).map(momentOf);
  };

  const beforeOf = ({ came, turn }: Scene) => weigh(came) - turn;
  /** Whether a moment went against what they had guessed, and not only beyond what they knew. To guess that something
   *  comes to nothing is a guess as well: whoever knows nothing is hardly surprised, as they know that too. */
  function against(scene: Scene): boolean {
    const { came, turn, mark, nights, cues } = scene;
    if (nights > COUNTED) return false;
    const size = (mark / FADES ** nights / turn) ** 2;
    const off = came.reduce((sum, one) => sum + one * one, 0);
    const blank = off / (nature.open * (cues.length + 1) + 0.1);
    return size >= STUNS && (Math.abs(beforeOf(scene)) >= TURNED || size > 2 * blank);
  }
  function changes(all: readonly (Scene & { readonly now: number | undefined })[]): Change[] {
    const turned = all.flatMap((scene) => {
      const { turn, now } = scene;
      const before = beforeOf(scene);
      if (now === undefined || !against(scene)) return [];
      const much = (now - before) * Math.sign(turn);
      if (much < TURNED) return [];
      return [{ scene, much, before, now }];
    });
    // Of several moments that changed one thing, the one that changed it last.
    const last = new Map(
      turned
        .sort((a, b) => a.scene.when - b.scene.when)
        .map((one) => [key(one.scene.act, one.scene.cues), one] as const),
    );
    return most([...last.values()], ({ much }) => much)
      .sort((a, b) => b.scene.when - a.scene.when)
      .map(({ scene, before, now }) => ({ ...momentOf(scene), before, now }));
  }

  /** The most of what they expect, one for each thing that is so: the act it does most to. Something they were told of
   *  counts as far as they are sure of it. */
  function foremost(much: (came: Came) => number, good: (worth: number) => boolean): Expectation[] {
    const all = links
      .filter((link) => !deeds.includes(link.act) && link.doubt < HEARD * nature.open && much(link.came) >= LEAST)
      .map(({ act, cue, came }) => ({ act, cues: parts(cue), size: much(came) }))
      .filter(({ act, cues }) => much(mind.expect(act, cues).came) >= LEAST && good(worthOf(mind, act, cues)));
    const weight = ({ act, cues, size }: (typeof all)[number]) => size * sureOf(act, cues);
    const kinds = new Map(
      most(all, weight, all.length)
        .reverse()
        .map((one) => [key(0, one.cues), one]),
    );
    return most([...kinds.values()], weight).map(({ act, cues }) => expects(act, cues));
  }

  /** What they would do, wherever one thing that is so makes the difference. */
  function picks(): Choice[] {
    const all = AMONG.flatMap(([among, may]) => {
      // With somebody on the ground or over their shoulders it is about them.
      const turns = among === 'aid' ? [HELP] : among === 'load' ? [DROP] : may;
      const turned = links.filter((link) => turns.includes(link.act) && lived(link));
      const places = new Map(turned.map(({ cue }) => [key(0, parts(cue)), cue]));
      return [...places.values()].flatMap((cue): Choice[] => {
        const here = parts(cue);
        const rows = ranked(mind, may, here);
        const [[act, worth], second] = [rows[0]!, rows[1]!];
        const over = rows.slice(1).find(([other]) => linkOf(other, 0))?.[0];
        const own = linkOf(act, cue);
        const says = weigh(own?.came ?? NOTHING) - weigh((over && linkOf(over, cue)?.came) || NOTHING);
        const lead = worth - second[1];
        if (!own || !lived(own) || lead < LEAD || says < LEAD) return [];
        const [first, next] = ranked(born, may, here);
        return [
          {
            ...{ among, act, ...setting(here), lead, says, sure: sureOf(act, here), times: timesOf(act) },
            ...(over && { over }),
            ...(first![1] - next![1] >= LEAD && { others: first![0] }),
          },
        ];
      });
    });
    return most(all, ({ lead, sure }) => lead * sure, all.length);
  }

  function trick(): Expectation | undefined {
    const known = new Set(bornIdeas.map(({ act }, index) => key(act, parts(IDEAS + index, bornIdeas))));
    const good = links.filter(
      (link) =>
        link.cue >= IDEAS &&
        own.includes(link.act) &&
        lived(link) &&
        weigh(link.came) >= LEAST &&
        !known.has(key(link.act, parts(link.cue))),
    );
    return most(good, ({ came }) => weigh(came), 1)
      .map(({ act, cue }) => expects(act, parts(cue)))
      .find(({ worth }) => worth > 0);
  }

  function known(person: number): Known {
    const cue = about(person);
    const theirs = scenes.filter(({ cues }) => crowd(cues).includes(person));
    const all = deeds.flatMap((act): Deed[] => {
      const link = linkOf(act, cue);
      if (!link) return [];
      const event = act === ACTS.COMES || act === ACTS.KEEPS;
      const chance = (cues: readonly number[]) => clamp(mind.expect(act, cues).came[1] / (event ? 1 : LITTLE));
      const sure = sureOf(act, [cue]);
      const mine = [cue, CUES.MINE];
      const seen = theirs.filter((scene) => scene.act === act && scene.cues.includes(cue)).length;
      return [
        {
          ...{
            act,
            chance: chance([cue]),
            beside: chance([cue]) - chance([]),
            sure,
            times: timesOf(act),
            least: Math.max(1, seen),
          },
          ...(event && sure >= KNOWS && { off: Math.sqrt(link.usual) }),
          ...(act === ACTS.COMES &&
            linkOf(act, CUES.MINE) && { mine: { chance: chance(mine), sure: sureOf(act, mine) } }),
        },
      ];
    });
    // Of the sides of a place, the one they look for them on, if there is one.
    const side = most(
      all.filter(({ act, chance }) => sides.includes(act) && chance >= 0.5),
      ({ chance }) => chance,
      1,
    );
    const together = links
      .filter((link) => [cue, lying(person)].includes(link.cue) && !deeds.includes(link.act))
      .map((link) => expects(link.act, [link.cue]))
      .filter(({ beside }) => Math.abs(beside) >= LEAST / 2);
    const memorable = theirs.filter((scene) => worthy.includes(scene));
    const latest = Math.max(...memorable.map(({ when }) => when));
    return {
      deeds: [...all.filter(({ act }) => !sides.includes(act)), ...side],
      together: most(together, ({ beside, sure }) => Math.abs(beside) * sure, 2 * FEW),
      moments: strongest(memorable),
      last: most(memorable, ({ mark }) => mark, memorable.length)
        .filter(({ when }) => when === latest)
        .map(momentOf),
      changed: changes(theirs),
    };
  }

  /** Whom they still look for, by the good they go on expecting of them. */
  function missed(): Missed[] {
    const gone = new Map<number, Link[]>();
    for (const link of links) {
      const person = whose(link.cue);
      if (person !== null && link.cue === missing(person)) gone.set(person, [...(gone.get(person) ?? []), link]);
    }
    const good = ({ came }: Link) => goodOf(came);
    const all = [...gone].map(([person, theirs]) => {
      const first = most(theirs, good, 1)[0]!;
      return {
        who: 'p' + person,
        much: theirs.reduce((sum, link) => sum + good(link), 0),
        act: first.act,
        sure: sureOf(first.act, [first.cue]),
      };
    });
    return most(
      all.filter(({ much }) => much >= LEAST),
      ({ much }) => much,
    );
  }

  const others = worthy.filter((scene) => !ofYou(scene));
  return {
    own: (): Own => {
      const best = trick();
      return {
        mood: mind.mood,
        fears: foremost(
          ([harm]) => -harm * nature.needs[0],
          (worth) => worth < -LEAD,
        ),
        likes: foremost(weigh, (worth) => worth > LEAD),
        moments: strongest(others),
        changed: changes(others),
        ways: [...new Set(own)].filter(timesOf).map(wayOf),
        picks: picks(),
        ...(best && { trick: best }),
      };
    },
    known,
    knows: () => new Set(links.flatMap(({ cue }) => (cue === about(whose(cue) ?? -1) ? [whose(cue)!] : []))),
    missed,
    usual: (act: number) => usual.get(act),
    strange: () => strongest(worthy.filter((scene) => scene.act === ACTS.TIDE && against(scene))),
    unsure: () =>
      most(
        links.filter((link) => link.act === ACTS.TIDE && planetNamed(link.cue) && Math.sqrt(link.usual) >= WILD),
        ({ usual }) => usual,
      ).map(({ act, cue, usual }) => ({
        ...expects(act, [cue]),
        off: Math.sqrt(usual),
        planet: planetNamed(cue)!,
      })),
  };
}

/** Opens a mind and lets it speak, or nothing where there are no minds or nobody can read this one. */
function say<T>(
  text: string,
  nature: Nature,
  { you = null, people = false }: { readonly you?: number | null; readonly people?: boolean },
  use: (voice: ReturnType<typeof speaker>) => T,
): T | undefined {
  const door = minds();
  // What they say changes nothing: the text this leaves is nobody's.
  return door?.open(
    text,
    nature,
    (mind) => door.open('born', nature, (born) => use(speaker(mind, born, nature, you, people)))!.said,
  )?.said;
}

/** What an AI commander can say of themselves. `you` is the number of the player they speak to (`playerNumber`), and
 *  null wherever anybody else may hear it or the two have never flown together. */
export const lifeOf = (text: string, nature: Nature, you: number | null): LifeSaid | undefined =>
  say(text, nature, { you, people: true }, (voice) => {
    const yours = you === null ? undefined : voice.known(you);
    const comrades = [...voice.knows()].filter((person) => person !== you);
    return {
      ...voice.own(),
      ...(yours && [yours.deeds, yours.together, yours.moments].some((all) => all.length) && { you: yours }),
      comrades: comrades.map((person) => ({ who: 'p' + person, ...voice.known(person) })),
      missed: voice.missed(),
    };
  });

/** What a Union can say of itself. It names nobody. */
export const unionLife = (text: string, nature = PLAIN): UnionSaid | undefined =>
  say(text, nature, {}, (voice) => {
    const [flights, rallies, allies] = [ACTS.FLY, ACTS.RALLY, ACTS.AIDS].map(voice.usual);
    return { ...voice.own(), ...(flights && { flights }), ...(rallies && { rallies }), ...(allies && { allies }) };
  });

/** What the galaxy's mind has to tell of the war. It names nobody. */
export const warLife = (text: string, nature = PLAIN): WarSaid | undefined =>
  say(text, nature, {}, (voice) => ({ strange: voice.strange(), unsure: voice.unsure() }));
