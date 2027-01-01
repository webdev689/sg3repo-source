import { trialReply, trialsCue } from './commandCauseTalk.ts';
import { initiativeCue, reviewRisk } from './commandInitiative.ts';
// Select a piece of evidence, then phrase it for the question. Only a private attachment can
// ask for the source. A reference is an index into the pilot's own records, never chat text.
import { describeDrill, sameDrill, validDrill, type Drill, type Pilot, type Watch } from '../../shared/commanders.ts';
import { siteAt } from '../../shared/rooms/rally.ts';
import { PLANETS } from '../../shared/war/galaxy.ts';
import { discoveryCue, discoveryReply } from './commandDiscoveryTalk.ts';
import { readDrill } from './commandGrammar.ts';
import { anticipate, rehearse } from './commandForecast.ts';
import type { Thread } from './commandDialogue.ts';
import { belief, lessons, students, type Belief, type Forecast } from './commandLearning.ts';
import { orders } from './commandOrders.ts';
import { currentLessons } from './commandLessons.ts';
import { nameOf, population, type RecordOfService } from './commandPopulation.ts';
import type { Db } from './database.ts';
import { HOUR } from './limits.ts';

const drillQuestion =
  /\b(?:what (?:else )?(?:have you|did you|have we|did we|do you) (?:learn|practice|train|rehearse|remember about the drill)|what (?:have i|did i) (?:teach|show)|who (?:showed|taught|trained) you (?:this|that|it|to)|where (?:did you|did that) (?:learn|pick|come)|(?:what|which|know|remember|use|show|list|about|your|learned|that|our|this|the|any) (?:other |new |last |best |learned )?(?:drills?|lessons?|procedures?)\b|how do you train|what are you practicing|run me through (?:it|that)|which tactic (?:would|will) you use)/;
const recipients =
  /\b(?:who(?: else|m)? (?:did|have|do) you (?:taught|teach|show|train|pass)|who (?:else )?(?:knows|learned|uses) (?:that|the|this|our|it)|(?:have you|did you) (?:teach|taught|train|show|pass) (?:it|anyone|someone|anybody)|your (?:pupils|students))\b/;
const reports =
  /\b(?:scouting report|field report|latest intel|what (?:have you heard|do you know|have you seen|did you see) (?:about|on|at|out there|there)|how dangerous (?:is|was)|is .{1,32} (?:dangerous|safe|worth the risk)|would you go back to|what's (?:the )?(?:word|news) on)\b/;
const placeIn = (line: string) => line.match(/[a-z-]+/g)?.find((word) => PLANETS.has(word));
const fieldQuestion = (line: string) =>
  reports.test(line) &&
  (!!placeIn(line) ||
    /\b(?:report|intel|planet|front|out there|there|dangerous|safe|worth the risk|go back to)\b/.test(line));
const why =
  /\b(?:why|what makes|evidence|how do you know|what happened|seen it|how did it go|did it work|tried|tested|results?|prove|track record|how many|how sure|are you sure|trust (?:it|that|them))\b/;
const whereFrom =
  /\b(?:who|source|heard (?:it|that)|learn (?:it|that)|where .{1,16}(?:get|come|from|pick)|firsthand|yourself|secondhand)\b/;
const compare =
  /\b(?:what if|what about|instead|alternative|options?|rather|other way|how else|suppose|why not|could go wrong|risks?|downside|compare)\b/;
const next =
  /^(?:and )?(?:the next one|next|what else|another one|any others?|the other one|tell me more|go on|more|continue)(?:[.?! ]*)$/;
const earlier = /^(?:what about |and )?(?:it|that|there|how come|which one|explain|remind me|are you sure)[.?! ]*$/;
const influence =
  /\b(?:learn(?:ed)? (?:about |from )(?:me|us|our crew|my crew|flying with (?:me|us))|how (?:did|have|do) (?:i|we|our runs|my crew) (?:change|influence|affect)|what (?:changed|changes) (?:when|since|after|with) (?:you |we |me|us)|what (?:was|is) (?:it|different) like (?:working|flying|fighting) with me)\b/;
const known = (line: string) =>
  influence.test(line) || drillQuestion.test(line) || recipients.test(line) || fieldQuestion(line);
export function inquiry(line: string, previous?: Thread) {
  if (previous?.draft || previous?.topic === 'instruction') return false;
  if (/^(?:teach|learn|remember this|practice|if |when (?!would|will|can|do|did)|new drill|from now on)\b/.test(line))
    return false;
  if (trialsCue(line, previous) || initiativeCue(line, previous) || known(line) || discoveryCue(line, previous))
    return true;
  if (
    /\b(?:why (?:do|did|would|are) you (?:think|like|dislike|blame|buy|trust|upset|nervous|worried)|what about (?:your |our )?(?:last|gear|money|loot|credits|trust)|who (?:do you|is|was))\b/.test(
      line,
    )
  )
    return false;
  if (previous?.topic === 'intel' && placeIn(line)) return true;
  const prior = previous?.topic;
  return (
    !!prior &&
    ['learned', 'lesson', 'intel', 'influence'].includes(prior) &&
    (next.test(line) || earlier.test(line) || why.test(line) || whereFrom.test(line) || compare.test(line))
  );
}

// Compare the same briefing with and without THIS crew's history. Keep every public
// preference fixed. A rescue is attributed to a soldier, never to whoever was at the controls.
function experienceWith(speaker: Pilot, roster: Watch, line: string, previous?: Thread) {
  const bond = roster.contacts.find((row) => row.id === speaker.id)?.connection;
  const memory = bond?.lesson ?? bond?.episodes[0];
  if (!bond || !memory) return 'I need a shared drop to judge how we work together.';
  const usual = orders(speaker);
  const together = orders(speaker, bond);
  if (!usual || !together) return memory;
  const changes = [
    {
      amount: together.rescue - usual.rescue,
      positive: 'I’m quicker to go back for someone.',
      negative: 'I’d check the approach before going in.',
    },
    {
      amount: together.caution - usual.caution,
      positive: 'I’m more careful about our way out.',
      negative: 'I’m willing to risk a little more.',
    },
    {
      amount: together.focus - usual.focus,
      positive: 'I’m more likely to stay on the same target.',
      negative: 'I’d leave myself room to switch targets.',
    },
    {
      amount: together.resolve - usual.resolve,
      positive: 'I’m more willing to push with your crew.',
      negative: 'I’m less inclined to press on.',
    },
  ].sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount));
  const strongest = changes[0]!;
  const adjustment =
    strongest.amount === 0
      ? 'My approach stays the same.'
      : strongest.amount > 0
        ? strongest.positive
        : strongest.negative;
  if (previous?.topic === 'influence' && compare.test(line)) {
    if (usual.style !== together.style)
      return 'On my own I’d use ' + usual.style + '. With your crew I’d use ' + together.style + '. ' + adjustment;
    return 'I’d still use ' + usual.style + '. ' + adjustment;
  }
  if (previous?.topic === 'influence' && why.test(line)) {
    const motive =
      bond.promise?.state === 'agreed' && !bond.outcome
        ? 'I’m allowing for what we agreed.'
        : bond.resentment > 0
          ? 'I’m still wary after our drops.'
          : bond.trust > 50
            ? 'I’m starting to count on your crew.'
            : 'I’m still getting to know your crew.';
    return motive + ' ' + memory;
  }
  return memory + ' ' + adjustment;
}

type Source = (index: number) => string;
function fieldReport(intel: Belief, speaker: Pilot, source: Source, line: string, explain: boolean) {
  const { outlook, site, report, wins, losses, conflict } = intel;
  const world = siteAt(site).world;
  const own = wins + losses;
  const heard = report ? source(report.source) + (report.won ? ' got through.' : ' had a rough run.') : '';
  const seen = own
    ? 'On ' + world + ' we won ' + wins + ' of the last ' + own + ' I remember.'
    : 'I haven’t seen it for myself lately.';
  if (explain || whereFrom.test(line) || why.test(line)) {
    return [seen, heard, conflict ? 'The accounts don’t all agree.' : ''].filter(Boolean).join(' ');
  }
  const take =
    outlook === 'uncertain'
      ? 'I’d want a fresh report.'
      : outlook === 'dangerous'
        ? speaker.trait === 'Bold'
          ? 'Rough going. We’ll need a second route.'
          : 'I’d be careful going back in.'
        : speaker.trait === 'Careful'
          ? 'Looks promising. I’d still take cover.'
          : 'I’d go back.';
  const evidence = conflict
    ? 'I’ve got conflicting reports.'
    : own
      ? wins >= losses
        ? 'My crew got through there.'
        : 'My crew had trouble there.'
      : 'Only hearsay. ' + heard;
  return world + '? ' + evidence + ' ' + take;
}

function origin(plan: Forecast, source: Source) {
  if (plan.source === undefined) return 'A commander showed me in private. I keep names off the radio.';
  const direct = source(plan.source);
  const root = source(plan.origin);
  if (plan.depth > 1 && root !== direct) return direct + ' showed me. The drill came through ' + root + ' first.';
  return direct + ' passed it on to me.';
}
function record(plan: Forecast, source: Source) {
  const { wins, losses, practices, practiceWins, report } = plan;
  const seen = wins + losses;
  const field = seen
    ? 'We won ' + wins + ' of ' + seen + ' recent drops where we used it.'
    : 'I have no recent field results for it.';
  const practice = practices ? 'Our crew won ' + practiceWins + ' of ' + practices + ' rehearsals.' : '';
  const reportLine = report
    ? source(report.source) +
      (report.won ? ' had a good run' : ' had a setback') +
      (report.simulated ? ' in practice.' : ' in the field.')
    : '';
  return [field, practice, reportLine].filter(Boolean).join(' ');
}
// An alternative changes just the hypothetical scene. It never writes a field result,
// overwrites a confirmed procedure or makes a later 'yes' into a standing order.
function comparison(plan: Forecast, speaker: Pilot, line: string, record: RecordOfService, hour: number) {
  const proposed = readDrill(line, plan.drill);
  const selected = proposed.draft;
  const specific =
    proposed.heard &&
    !proposed.gap &&
    validDrill(selected) &&
    selected.when === plan.drill.when &&
    !sameDrill(selected, plan.drill);
  const pressure = /\b(?:under fire|pinned|taking fire|suppressed)\b/.test(line);
  const clear = /\b(?:safe|clear|quiet|no enemies|no fire)\b/.test(line);
  const scene = anticipate(record, hour);
  const option = specific ? selected : plan.alternative;
  const rate = (rule: Drill) => {
    const view = rehearse(rule, scene);
    return pressure ? view.pinned : clear ? view.clear : view.utility;
  };
  const margin = rate(option) - rate(plan.drill);
  if (specific || pressure || clear) {
    const heading = pressure ? 'Under fire' : clear ? 'With a clear path' : 'On paper';
    const choice =
      Math.abs(margin) <= 1 ? 'it looks close.' : margin > 0 ? 'I’d try the change.' : 'I’d stick with the original.';
    if (option.act === 'rescue' && plan.drill.act === 'rescue' && option.by !== plan.drill.by) {
      const point =
        option.by === 'medic'
          ? 'The medic can take it if they’re close. I wouldn’t leave someone waiting across the field.'
          : option.by === 'nearest'
            ? 'The nearest soldier can get there quickly, even if the medic’s further back.'
            : 'Any free hand could go. We’d lose a few seconds picking someone.';
      return point + ' ' + heading + ', ' + choice;
    }
    if (!specific && plan.drill.act === 'rescue' && (pressure || clear)) {
      if (clear) return 'With a clear path, the rescuer goes straight in. The rest watch the approach.';
      if (plan.drill.then === 'cover')
        return 'Under fire, we suppress first. Then one goes in. Waiting too long could cost us the rescue.';
      if (plan.drill.then === 'regroup')
        return 'Under fire, we close ranks before we move. We lose a little time getting together.';
      return 'Under fire, we still go straight in. The danger is losing the rescuer too.';
    }
    const idea = option.act === 'rescue' ? 'send one in and keep the rest covering' : describeDrill(option);
    const reason =
      option.act === 'rescue' && plan.drill.act === 'rescue'
        ? option.by !== plan.drill.by
          ? 'The distance to the casualty matters.'
          : 'I’m weighing exposure against the delay.'
        : {
            hold: 'Holding buys cover but costs us time.',
            regroup: 'Getting together takes time but keeps us in reach.',
            flank: 'The angle helps. The gap between us worries me.',
            push: 'We’d move faster in the open.',
            cover: 'A little fire buys time for the others.',
            rescue: 'Someone has to reach them in time.',
          }[option.act];
    return 'We could ' + idea + '. ' + reason + ' ' + heading + ', ' + choice;
  }
  const trade = {
    rescue:
      plan.drill.then === 'cover'
        ? 'Covering first costs us time, but protects the rescuer.'
        : 'The closer we get, the less time they spend waiting.',
    cover: 'We buy them time, but we might be empty when they move.',
    flank: 'A second angle helps until someone needs me back with the group.',
    push: 'We can make up time. We could also get cut off.',
    hold: 'If we wait too long we could miss our way out.',
    regroup: 'We lose ground bringing the crew together.',
  }[plan.drill.act];
  const call = !plan.active
    ? 'I’d hold off on our drill.'
    : plan.alternativeScore > plan.score
      ? 'I’d lean toward the other move.'
      : speaker.trait === 'Quiet'
        ? 'I’d keep our plan.'
        : 'I’d try our drill first.';
  const other = describeDrill(plan.alternative);
  return trade + ' Or we could try this. ' + other[0]!.toUpperCase() + other.slice(1) + '. ' + call;
}
function explain(plan: Forecast, source: Source) {
  if (!plan.active || plan.reason === 'doubt') return 'I’m holding off. ' + record(plan, source);
  if (plan.reason === 'setback') return 'It hasn’t gone smoothly. ' + record(plan, source);
  if (plan.reason === 'evidence' || plan.practices || plan.wins || plan.losses) return record(plan, source);
  if (plan.report) return record(plan, source);
  const experience = 'I still need to see how it holds up.';
  return origin(plan, source) + ' ' + experience;
}

// Ask for a particular known tactic without assuming that a different trigger was meant.
function focus(line: string): Drill['when'] | undefined {
  if (/\b(?:casualty|down|rescue|revive|wounded)\b/.test(line)) return 'down';
  if (/\b(?:pinned|fire|pressure)\b/.test(line)) return 'pinned';
  if (/\b(?:separation|separated|split up|scattered)\b/.test(line)) return 'separated';
  if (/\b(?:extract|extraction|evac|evacuation)\b/.test(line)) return 'extract';
  return;
}

export async function inquire(
  database: Db,
  now: number,
  speaker: Pilot,
  roster: Watch,
  prompt: string,
  previous?: Thread,
) {
  const line = prompt.toLowerCase().replaceAll('’', "'").trim();
  if (!inquiry(line, previous)) return;
  const cue = discoveryCue(line, previous);
  if (
    !trialsCue(line, previous) &&
    !cue &&
    (influence.test(line) || (previous?.topic === 'influence' && !known(line)))
  ) {
    return {
      text: experienceWith(speaker, roster, line, previous),
      thread: { topic: 'influence', depth: Math.min(99, 1 + (previous?.depth ?? 0)) } satisfies Thread,
    };
  }
  const index = Number(speaker.id.slice(1));
  const hour = Math.floor(now / HOUR);
  const fleet = await currentLessons(database, await population(database, now), [speaker.id], now);
  const self = fleet[index]!;
  if (trialsCue(line, previous)) return trialReply(index, self, hour, line, previous);
  const source: Source = (i) =>
    roster.contacts.some((peer) => peer.id === 'p' + i && (peer.muted || peer.bond === 'blocked'))
      ? 'Another pilot'
      : nameOf(i);
  if (initiativeCue(line, previous))
    return reviewRisk(index, self, hour, line, previous, (peer) => {
      const who = source(peer);
      return who === 'Another pilot' ? undefined : who;
    });
  if (cue) return discoveryReply(cue, line, speaker, roster, index, self, hour, source, previous);
  const say = (text: string, topic: string, episode = 0, question = '') => ({
    text,
    thread: { topic, episode, question, depth: Math.min(99, 1 + (previous?.depth ?? 0)) } satisfies Thread,
  });
  if (fieldQuestion(line) || (previous?.topic === 'intel' && !drillQuestion.test(line) && !recipients.test(line))) {
    const place = placeIn(line);
    const follow =
      !place && previous?.topic === 'intel' && (!fieldQuestion(line) || /\b(?:it|there|that front)\b/.test(line));
    if (
      !place &&
      /\b(?:is .+ (?:safe|dangerous|worth the risk)|how dangerous (?:is|was))\b/.test(line) &&
      !/\b(?:it|there|that front)\b/.test(line)
    )
      return say('Which planet? I can only speak for the fronts I know.', 'intel');
    const site = place ?? (follow ? previous?.question : undefined);
    if (!site && /\b(?:about|on|at|to) [a-z]+[?.! ]*$/.test(line))
      return say('Which planet? I can only speak for the fronts I know.', 'intel');
    const report = belief(self, hour, site);
    if (!report) return say('I don’t have a recent report on that front.', 'intel', 0, site);
    return say(fieldReport(report, speaker, source, line, follow), 'intel', 0, report.site);
  }
  const book = lessons(index, self, hour);
  const active = book[0];
  if (!active && self.research && /^what (?:have you learned|did you learn)[?.! ]*$/.test(line))
    return discoveryReply('start', line, speaker, roster, index, self, hour, source, previous);
  if (!active) return say('No drills yet. Tell me when to act and what to do.', 'lesson');
  const condition = focus(line);
  const learn = previous?.learn;
  const asked = compare.test(line) && learn?.act === 'rescue' && condition === 'pinned' ? 'down' : condition;
  const watching = previous?.topic === 'lesson' || previous?.topic === 'learned';
  const slot = asked
    ? book.findIndex((plan) => plan.drill.when === asked)
    : next.test(line)
      ? (previous?.episode ?? 0) + 1
      : learn && !drillQuestion.test(line)
        ? book.findIndex(({ drill }) => sameDrill(drill, learn))
        : known(line)
          ? 0
          : watching
            ? (previous?.episode ?? 0)
            : 0;
  const item = book[slot];
  if (!item)
    return say(asked ? 'I haven’t learned a drill for that situation.' : 'That’s all I’ve got for now.', 'lesson');
  const tell = (text: string) => ({
    text,
    thread: {
      topic: 'lesson',
      depth: Math.min(99, (previous?.depth ?? 0) + 1),
      episode: slot,
      learn: item.drill,
    } satisfies Thread,
  });
  if (recipients.test(line)) {
    const pupil = students(index, self, hour).find(({ drill }) => sameDrill(drill, item.drill));
    if (!pupil) return tell('I haven’t passed that one on yet.');
    const listener = source(pupil.student);
    return tell(
      listener === 'Another pilot'
        ? 'I’ve passed it on. I’ll keep their name off the radio.'
        : 'I showed ' + listener + '. You’ll have to ask them how it went.',
    );
  }
  if (whereFrom.test(line) && !why.test(line) && !compare.test(line)) return tell(origin(item, source));
  if (compare.test(line)) return tell(comparison(item, speaker, line, self, hour));
  if (why.test(line) || earlier.test(line)) return tell(explain(item, source));
  const rule = item.drill;
  const actor = { medic: 'The medic', nearest: 'The nearest soldier', any: 'One of us' }[rule.by];
  const first = {
    cover: ' We suppress first if we’re pinned.',
    regroup: ' If we’re pinned, we regroup first.',
    none: ' Even under fire, we go straight in.',
  }[rule.then];
  const phrase =
    rule.act === 'rescue'
      ? actor + ' goes for the casualty. The others cover.' + first
      : 'We ' + describeDrill(rule) + '.';
  const note = !item.active
    ? 'I’ve put that one aside for now.'
    : slot
      ? 'That one’s in reserve.'
      : 'That’s my first choice.';
  return tell(phrase + ' ' + note);
}
