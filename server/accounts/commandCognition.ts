import { PILOT_LIMIT } from '../../shared/commanders.ts';
import { conditionMask, conditionValue, matchesPlan, steps, validPlan } from '../../shared/commandPlan.ts';

type Link = [number, number, number, number, number, number, number];
type Card = [number, number, number, number, number, number, number, number, number, number];
export type Cognition = [number, number[], Link[], Card[]];
export interface MindRecord {
  cognition?: Cognition;
}
type Sample = { scene: number; plan: number; score: number };
export type Trial = Sample & {
  source?: number;
  injured?: boolean;
  loss?: boolean;
  saved?: boolean;
  social?: boolean;
  practice?: boolean;
};
export type Report = Sample & { source: number };
type Options = { social?: boolean; forecast?: boolean; scarcity?: number };
type Alternative = {
  plan: number;
  expected: number;
  risk: number;
  trials: number;
  disputed: boolean;
  teacher?: number;
};
export type Forecast = {
  expected: number;
  risk: number;
  ask: boolean;
  experiment: boolean;
  reason: string;
  alternatives: Alternative[];
  plan?: number;
  trials?: number;
  disputed?: boolean;
  teacher?: number;
  probe?: number;
};

/** Bounded commander memory. The caller supplies each authorized event once.
 * Pilot identifiers are permanent roster indices. Hours are monotonic per record.
 * No raw speech, human identifiers, coordinates or answer keys enter this state.
 */
export function createMind() {
  const between = (n: number, low: number, high: number) => Number.isInteger(n) && n >= low && n <= high;
  const pilot = (id: number | undefined): id is number => typeof id === 'number' && between(id, 0, PILOT_LIMIT - 1);
  const validTime = (hour: number) => between(hour, 0, 99999999);
  // A negative half rounds to -0, which JSON would normalize only on cold workers.
  const number = (n: number, low = 0) => Math.round(Math.min(100, Math.max(low, n))) + 0;
  const names = [
    'confidence',
    'frustration',
    'attachment',
    'fear',
    'guilt',
    'pride',
    'resentment',
    'gratitude',
    'curiosity',
  ];
  const bases = Array.from({ length: PILOT_LIMIT }, (_unused, id) => [
    42 + ((id * 13) % 19),
    0,
    8,
    5 + ((id * 7) % 22),
    0,
    7,
    0,
    0,
    35 + ((id * 17) % 31),
  ]);
  const days = [14, 2, 30, 4, 14, 7, 10, 14, 7];

  // [latest hour, feelings, four relationships, five evidence cards]
  // Link = [id, hour, trust, reliability, affinity, rivalry, visits].
  // Card = [scene, rule, own hour, mean, count, harm, source, score, report hour, state].
  // State 0 pending, 1 disputed, 2 confirmed, 3 corrected. Reports never count as trials.
  function valid(id: number, book: Cognition | undefined): book is Cognition {
    if (!Array.isArray(book) || book.length !== 4 || !validTime(book[0])) return false;
    const [stamp, mood, links, cards] = book;
    if (
      !Array.isArray(mood) ||
      mood.length !== 9 ||
      !Array.isArray(links) ||
      links.length > 4 ||
      !Array.isArray(cards) ||
      cards.length > 5
    )
      return false;
    for (const level of mood) if (!between(level, 0, 100)) return false;
    for (let i = 0; i < links.length; i++) {
      const link = links[i];
      if (!Array.isArray(link) || link.length !== 7 || !pilot(link[0]) || link[0] === id || !between(link[1], 0, stamp))
        return false;
      for (let j = 2; j < 7; j++) if (!between(link[j]!, 0, 100)) return false;
      for (let j = 0; j < i; j++) if (links[j]![0] === link[0]) return false;
    }
    for (let i = 0; i < cards.length; i++) {
      const card = cards[i];
      if (
        !Array.isArray(card) ||
        card.length !== 10 ||
        !matchesPlan(card[1], card[0]) ||
        !between(card[2], 0, stamp) ||
        !between(card[3], -100, 100) ||
        !between(card[4], 0, 8) ||
        !between(card[5], 0, 100) ||
        !between(card[6], -1, PILOT_LIMIT - 1) ||
        card[6] === id ||
        (!card[4] && ((card[2] && stamp - card[2] <= 504) || card[3] || card[5] || card[6] < 0 || card[9] >= 2)) ||
        (card[6] < 0 && (card[7] || card[8] || card[9])) ||
        !between(card[7], -100, 100) ||
        !between(card[8], 0, stamp) ||
        !between(card[9], 0, 3)
      )
        return false;
      for (let j = 0; j < i; j++) if (cards[j]![0] === card[0] && cards[j]![1] === card[1]) return false;
    }
    return true;
  }

  function memory(id: number, row: MindRecord, hour: number, write: boolean): Cognition | undefined {
    if (!pilot(id) || !validTime(hour) || !row || typeof row !== 'object') return;
    let book = row.cognition;
    if (!valid(id, book)) book = [hour, bases[id]!.slice(), [], []];
    if (book[0] > hour) return;
    const prior = book[0];
    const elapsed = hour - prior;
    if (elapsed) {
      const mood = book[1].map((level, index) => {
        const base = bases[id]![index]!;
        const delta = level - base;
        // Use a stable boundary for small changes to avoid rounding away gradual recovery.
        const whole = Math.floor(hour / 24) - Math.floor(prior / 24);
        const reduced = number(base + delta * 2 ** (-elapsed / (24 * days[index]!)));
        return reduced === level && whole > 0 && delta ? level - Math.sign(delta) : reduced;
      });
      book = [
        hour,
        mood,
        book[2].filter((link) => hour - link[1] <= 24 * 90),
        book[3].filter((card) => (card[4] && hour - card[2] <= 504) || (card[6] >= 0 && hour - card[8] <= 72)),
      ];
    }
    if (write) row.cognition = book;
    return book;
  }

  function adjust(mood: number[], changes: number[]) {
    for (let i = 0; i < mood.length; i++) mood[i] = number(mood[i]! + changes[i]!);
  }

  function tie(book: Cognition, who: number) {
    const list = book[2];
    let link = list.find((item) => item[0] === who);
    if (!link) {
      if (list.length === 4) {
        const value = (item: Link) => item[1] + 5 * item[4] + 4 * item[5] + 3 * Math.abs(item[3] - 50);
        list.splice(list.indexOf(list.reduce((a, b) => (value(a) < value(b) ? a : b))), 1);
      }
      link = [who, book[0], 50, 50, 35, 0, 0];
      list.push(link);
    }
    link[1] = book[0];
    return link;
  }

  function cardFor(book: Cognition, scene: number, plan: number, report: boolean) {
    const cards = book[3],
      hour = book[0];
    let card = cards.find((item) => item[0] === scene && item[1] === plan);
    if (!card) {
      if (cards.length === 5) {
        // Reports may compete for one slot, but cannot replace the last four direct records.
        const keep = (item: Card) => Math.max(item[2], item[8]) + 12 * item[4] + (item[9] === 1 ? 12 : 0);
        const choices = report && cards.some((x) => !x[4]) ? cards.filter((x) => !x[4]) : cards;
        const weakest = choices.reduce((a, b) => (keep(a) < keep(b) ? a : b));
        cards.splice(cards.indexOf(weakest), 1);
      }
      card = [scene, plan, 0, 0, 0, 0, -1, 0, 0, 0];
      cards.push(card);
    }
    if (card[4] && hour - card[2] > 504) card[3] = card[4] = card[5] = 0;
    if (card[6] >= 0 && hour - card[8] > 72) {
      card[6] = -1;
      card[7] = card[8] = card[9] = 0;
    }
    return card;
  }

  function input(event: Sample | undefined): event is Sample {
    return (
      !!event && matchesPlan(event.plan, event.scene) && Number.isFinite(event.score) && Math.abs(event.score) <= 100
    );
  }

  /** Attach a field result. source is the AI wingmate present on that flight.
   * @param {object} trial scene, plan, score and optional injured, loss, saved, source, social and practice.
   * Practice teaches and can prove a wingmate's tip, but moves no feeling: it mostly succeeds, so it cheered everyone.
   */
  function cognitionTrial(id: number, row: MindRecord, hour: number, trial: Trial) {
    if (!input(trial)) return false;
    const book = memory(id, row, hour, true);
    if (!book) return false;
    const card = cardFor(book, trial.scene, trial.plan, false);
    const score = number(trial.score, -100),
      social = trial.social !== false;
    const fail = score <= 0,
      injury = !!trial.injured,
      loss = !!trial.loss,
      rescue = !!trial.saved;
    const verify = card[6] >= 0 && card[9] <= 1;
    const wrong = verify && Math.abs(card[7] - score) > 55;
    if (verify) {
      if (social) {
        const link = tie(book, card[6]);
        link[2] = number(link[2] + (wrong ? -8 : 4));
        link[3] = number(link[3] + (wrong ? -17 : 10));
        link[4] = number(link[4] + (wrong ? -6 : 4));
        link[5] = number(link[5] + (wrong ? 13 : -9));
      }
      card[9] = wrong ? 3 : 2;
    }
    const surprise = card[4] > 0 && Math.abs(card[3] - score) > 65;
    const old = surprise ? 1 : Math.min(3, card[4]);
    card[2] = hour;
    card[3] = number((old * card[3] + score) / (old + 1), -100);
    card[4] = Math.min(8, card[4] + 1);
    card[5] = number((old * card[5] + (loss || injury ? 100 : 0)) / (old + 1));
    if (social) {
      if (pilot(trial.source) && trial.source !== id) {
        const link = tie(book, trial.source);
        link[2] = number(link[2] + (rescue ? 11 : loss ? -3 : fail ? 0 : 3));
        link[4] = number(link[4] + (rescue ? 14 : loss ? -2 : 3));
        link[5] = number(link[5] + (rescue ? -16 : loss ? 5 : fail ? 1 : -4));
        link[6] = number(link[6] + 1);
      }
      if (!trial.practice)
        adjust(book[1], [
          fail ? -9 : 5,
          fail ? 12 : -9,
          rescue ? 13 : loss ? -4 : 1,
          loss ? 24 : injury ? 15 : -6,
          loss ? 22 : rescue ? -12 : -2,
          fail ? -6 : 6,
          wrong ? 12 : rescue ? -11 : -2,
          rescue ? 18 : -1,
          surprise || wrong ? 19 : fail ? 6 : -4,
        ]);
    }
    return true;
  }

  /** Accept an attributed, bounded account of a witnessed attempt. */
  function cognitionReport(id: number, row: MindRecord, hour: number, report: Report | undefined, social = true) {
    if (!input(report) || !pilot(report.source) || report.source === id) return false;
    const book = memory(id, row, hour, true);
    if (!book) return false;
    const card = cardFor(book, report.scene, report.plan, true);
    if (card[6] === report.source && card[8] === hour) return false;
    const doubt = !!(
      (card[4] && Math.abs(card[3] - report.score) > 55) ||
      (card[6] >= 0 && Math.abs(card[7] - report.score) > 55)
    );
    card[6] = report.source;
    card[7] = number(report.score, -100);
    card[8] = hour;
    card[9] = doubt ? 1 : 0;
    if (social) {
      tie(book, report.source);
      if (doubt) adjust(book[1], [0, 2, 0, 0, 0, 0, 0, 0, 9]);
    }
    return true;
  }

  function unpack(card: Card, hour: number) {
    const direct = card[4] && hour - card[2] <= 504;
    const known = card[6] >= 0 && hour - card[8] <= 72;
    return {
      scene: card[0],
      plan: card[1],
      trials: direct ? card[4] : 0,
      score: direct ? card[3] : 0,
      harm: direct ? card[5] : 0,
      ...(direct && { at: card[2] }),
      ...(known && {
        source: card[6],
        opinion: card[7],
        heard: card[8],
        verified: card[9] >= 2,
        corrected: card[9] === 3,
      }),
      disputed: known && card[9] === 1,
    };
  }

  /** A read-only projection. It can be inspected without advancing the watch. */
  function cognitionView(id: number, row: MindRecord, hour: number) {
    const book: Cognition = memory(id, row, hour, false) || [0, bases[pilot(id) ? id : 0]!, [], []];
    const feelings: Record<string, number> = {};
    names.forEach((key, index) => {
      feelings[key] = book[1][index]!;
    });
    const links = book[2].map(([peer, stamp, trust, reliability, affinity, rivalry, visits]) => ({
      id: peer,
      at: stamp,
      trust,
      reliability,
      affinity,
      rivalry,
      visits,
      bond:
        rivalry >= 40
          ? 'rival'
          : reliability >= 75 && trust >= 58
            ? 'mentor'
            : affinity >= 65 && trust >= 60
              ? 'friend'
              : visits >= 3
                ? 'regular'
                : 'contact',
    }));
    const beliefs = book[3].map((card) => unpack(card, hour));
    const need = (item: ReturnType<typeof unpack>) =>
      item.disputed
        ? 4
        : item.corrected
          ? 3
          : item.trials && item.score <= 0
            ? 2
            : item.source !== undefined && !item.trials
              ? 1
              : 0;
    const target = beliefs
      .filter(need)
      .sort((a, b) => need(b) - need(a) || Math.max(b.at || 0, b.heard || 0) - Math.max(a.at || 0, a.heard || 0))[0];
    const reasons = ['', 'untested report', 'poor result', 'correction', 'disagreement'] as const;
    const gap = target && { scene: target.scene, plan: target.plan, reason: reasons[need(target)] };
    return { feelings, links, beliefs, gap };
  }

  // Two short branches per candidate. The second tests a delayed ally and extra pressure.
  // Model coefficients are priors, not calibrated mission survival probabilities.
  function project(scene: number, plan: number, scarcity: number, delay: number) {
    let distance = (scene & 2 ? 13 : 3) + delay * 3;
    let pressure = (scene & 16 ? 0.55 : 0.08) + (scene & 1 ? 0.35 : 0) + delay * 0.17;
    let exposure = 0,
      spend = 0,
      threat = scene & 16 ? 1 : 0;
    const start = distance;
    const phases = steps(plan);
    for (let tick = 0; tick < 3; tick++) {
      const move = phases[tick ? 1 : 0];
      const advance = [0, 0, 0, 6, 0, 4][move]!;
      distance = Math.max(1, distance - advance + (move === 4 ? 2 : 0));
      const cost = [0, 2, 4, 0, 1, 1][move]!;
      spend += cost;
      const fire = cost * (1 - scarcity / 135);
      pressure = Math.max(0, pressure - 0.09 * fire);
      exposure += pressure * [0, 0.72, 0.95, 1.18, 0.75, 1.26][move]!;
      threat = Math.max(0, threat - fire * 0.11);
      pressure *= move === 4 ? 0.68 : 1.04;
    }
    const risk = number(20 * exposure + (scene & 32 ? 18 : 0) + Math.max(0, distance - 8) * 2);
    const benefit =
      (start - distance) * (scene & 14 ? 2 : 0.5) + ((scene & 16 ? 1 : 0) - threat) * 19 - (spend * scarcity) / 45;
    return { risk, benefit };
  }

  /**
   * Rank only plans supplied by the host and matching the observed scene.
   * C uses social=false and forecast=false, D uses social=true and forecast=false,
   * E uses both. Scarcity is 0..100. Scores are signed. Risk is a comparative index.
   * A proposed probe is a separate low-risk test, never a recorded field success.
   */
  function forecast(
    id: number,
    row: MindRecord,
    hour: number,
    scene: number,
    plans: number[],
    options: Options = {},
  ): Forecast {
    const book = memory(id, row, hour, false);
    const skip: Forecast = {
      expected: 0,
      risk: 0,
      ask: false,
      experiment: false,
      alternatives: [],
      reason: 'no eligible maneuver',
    };
    if (!book || !Array.isArray(plans)) return skip;
    const social = options.social !== false,
      predict = options.forecast !== false;
    const scarcity = Number.isFinite(options.scarcity) ? number(options.scarcity!) : 0;
    const mood = social ? book[1] : bases[id]!,
      alternatives: Alternative[] = [];
    for (const plan of plans.slice(0, 25)) {
      if (!matchesPlan(plan, scene) || alternatives.some((item) => item.plan === plan)) continue;
      const card = book[3].find((item) => item[0] === scene && item[1] === plan);
      const fact: ReturnType<typeof unpack> = card
        ? unpack(card, hour)
        : { scene, plan, score: 0, trials: 0, harm: 0, disputed: false };
      const teacher = fact.source;
      const link = teacher !== undefined && book[2].find((item) => item[0] === teacher);
      const credibility = link && social ? (0.48 * link[2] + 0.42 * link[3] + 0.1 * link[4] - link[5] * 0.4) / 50 : 1;
      const weight =
        teacher === undefined || fact.verified
          ? 0
          : Math.max(0, credibility) * (social && fact.disputed ? 0.25 : 1) * (1 - (hour - fact.heard!) / 80);
      const personal = Math.min(4, fact.trials);
      const learned = (fact.score * personal + (fact.opinion || 0) * weight) / (0.9 + personal + weight);
      let risk = fact.harm,
        model = 0;
      if (predict) {
        const first = project(scene, plan, scarcity, 0),
          delayed = project(scene, plan, scarcity, 1);
        risk = (first.risk + delayed.risk + personal * fact.harm) / (2 + personal);
        model = (first.benefit + delayed.benefit) / (2 + personal) - risk * 0.18;
      }
      const protection = social ? Math.max(0, (mood[3]! + mood[4]! + mood[2]! * 0.35 - mood[0]! * 0.25) / 330) : 0;
      const expected = number(learned + model - protection * risk, -100);
      alternatives.push({
        plan,
        expected,
        risk: number(risk),
        trials: fact.trials,
        disputed: !!fact.disputed,
        ...(weight > 0 && teacher !== undefined && { teacher }),
      });
    }
    if (!alternatives.length) return skip;
    alternatives.sort((a, b) => b.expected - a.expected || a.risk - b.risk);
    const best = alternatives[0]!;
    const conflict = alternatives.find((option) => option.disputed);
    const ask = !!conflict || best.expected < 0 || best.trials === 0 || best.risk >= 55;
    const probe =
      predict &&
      ask &&
      alternatives.find(
        (option) =>
          (option.disputed || option.trials < 2) &&
          option.risk < 50 + mood[0]! / 8 &&
          option.expected >= best.expected - 12 - mood[8]! / 5 - mood[1]! / 12,
      );
    const reason = conflict
      ? 'disagreement'
      : best.risk >= 55
        ? 'danger'
        : best.trials
          ? 'direct evidence'
          : best.teacher !== undefined
            ? 'peer report'
            : predict
              ? 'projection'
              : 'no evidence';
    return { ...best, ask, reason, experiment: !!probe, ...(probe && { probe: probe.plan }), alternatives };
  }

  /** Trial sharing is reciprocal. Neither pilot rebroadcasts a third party's claim. */
  function cognitionExchange(first: number, a: MindRecord, second: number, b: MindRecord, hour: number) {
    if (first === second || a === b || !pilot(first) || !pilot(second)) return 0;
    const left = memory(first, a, hour, false),
      right = memory(second, b, hour, false);
    if (!left || !right) return 0;
    function offer(book: Cognition, recipient: Cognition, source: number) {
      // A previous statement cannot become fresh evidence by meeting the same pilot again.
      const evidence = book[3].filter(
        (card) =>
          card[4] &&
          hour - card[2] <= 72 &&
          !recipient[3].some(
            (seen) => seen[0] === card[0] && seen[1] === card[1] && seen[6] === source && seen[8] >= card[2],
          ),
      );
      const priority = (card: Card) => card[2] + Math.abs(card[3]) / 10;
      evidence.sort((a, b) => priority(b) - priority(a));
      const best = evidence[0];
      return best && { source, scene: best[0], plan: best[1], score: best[3] };
    }
    const fromA = offer(left, right, first),
      fromB = offer(right, left, second);
    return Number(cognitionReport(second, b, hour, fromA)) + Number(cognitionReport(first, a, hour, fromB));
  }

  /** Rank competing maneuvers before the room freezes the first three distinct conditions.
   * Keep notebook priority across unrelated situations. A broad rule cannot displace an
   * earlier specific one. No report adds a maneuver that the notebook marked ineligible.
   */
  function cognitionOrders(id: number, row: MindRecord, hour: number, plans: number[]) {
    if (!Array.isArray(plans) || !pilot(id) || !validTime(hour)) return [];
    const informed =
      valid(id, row.cognition) &&
      row.cognition[0] <= hour &&
      row.cognition[3].some((card) => (card[4] && hour - card[2] <= 504) || (card[6] >= 0 && hour - card[8] <= 72));
    const result: number[] = [];
    for (const plan of plans) {
      if (!validPlan(plan) || result.includes(plan)) continue;
      const scene = conditionValue(plan);
      const mask = conditionMask(plan);
      if (informed) {
        const incoming = forecast(id, row, hour, scene, [plan]);
        if ((incoming.trials ?? 0) >= 2 && incoming.expected < -32) continue;
      }
      const prior = result.findIndex(
        (old) => (conditionMask(old) & mask) === conditionMask(old) && matchesPlan(old, scene),
      );
      if (prior >= 0) {
        const old = result[prior]!;
        if (informed && conditionMask(old) === mask && forecast(id, row, hour, scene, [old, plan]).plan === plan)
          result[prior] = plan;
      } else if (result.length < 3) result.push(plan);
    }
    return result;
  }

  /** One event per settled watch flight. Never changes the drill record, pay or kills. */
  function cognitionDuty(
    id: number,
    row: MindRecord,
    hour: number,
    squad: number[],
    won: boolean,
    result: { injury: boolean; dead: boolean },
  ) {
    if (
      !Array.isArray(squad) ||
      !squad.includes(id) ||
      squad.length > 4 ||
      new Set(squad).size !== squad.length ||
      !squad.every(pilot)
    )
      return;
    const book = memory(id, row, hour, true);
    if (!book) return;
    for (const peer of squad) {
      if (peer === id) continue;
      const link = tie(book, peer);
      link[2] = number(link[2] + (won ? 2 : 0));
      link[4] = number(link[4] + (won ? 3 : 1));
      link[5] = number(link[5] + (won ? -3 : 0));
      link[6] = number(link[6] + 1);
    }
    adjust(book[1], [
      won ? 4 : -7,
      won ? -6 : 11,
      squad.length > 1 ? 2 : 0,
      result.dead ? 25 : result.injury ? 15 : -3,
      result.dead ? 24 : won ? -3 : 0,
      won ? 5 : -2,
      0,
      0,
      won ? -1 : 5,
    ]);
  }
  return {
    cognitionTrial,
    cognitionReport,
    forecast,
    cognitionView,
    cognitionExchange,
    cognitionOrders,
    cognitionDuty,
  };
}
export const mind8 = createMind();
