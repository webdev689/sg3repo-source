// Whether a line is about a plan at all. "You do the dishes and i dry" gives two people a job as well, so where nothing
// is agreed yet a line has to speak of the game, or have the whole shape of a plan, before it starts one.
import type { Reply } from './planAsk.ts';
import type { Change, Plan, Planned } from './planState.ts';
import { viewOf } from './planViews.ts';
import { actOf, bare, MINE, PLAYER, type Sentence } from './planWords.ts';
import type { HeardTurn, Kind, Moment } from './types.ts';
import { pattern } from './planRe.ts';

const KINDS = new Set<Kind>(['gear', 'vehicle', 'enemy', 'mission']);
const GAME = pattern`\b(?:gates?|core|breaker|nests?|relay|ring|transmitter|transmat|missions?|operations?
  |defense|conquest
    |expeditions?|extract(?:ion)?|convoys?|recorder|wrecks?|bunker|turrets?|panther|meerkat|ammo|kits?|mags?
    |grenades?|frags?|charges|scout|medic|gunner|engineer|soldiers?|squad|brutal|grim|loot|crates?|flank|snipe
    |cover (?:me|you)|aggro|stealth|crowds?|adds|survivors?|revives?|ordnance|supply drop|airstrike|strafing
    |the drain|tunnel|corridor|ridge|barrels|harness|hatch|armory|trucks?|machine|power cell|vip|escort|signal
    |(?:the|ice) (?:mine|house|cellar)|hunt|blood trail|waves?|lattice|front door|back door|point)\b`;

/** A planet is the game's where they speak of going there, and history or news where they do not. */
const SOON = /\b(?:first|then|next|later|tonight|tomorrow|let us|we (?:go|hit|take|do|fly|start))\b/;

/** Whether a line names a thing of the game. */
export const ofTheGame = ({ heard }: Pick<HeardTurn, 'heard'>): boolean =>
  GAME.test(heard.clean) ||
  heard.entities.some(({ kind }) => KINDS.has(kind) || (kind === 'planet' && SOON.test(heard.clean)));

/** Something is agreed, or asked and not settled. */
export const isUnderway = (plan: Plan): boolean =>
  Boolean(plan.choice || plan.open || plan.pick || plan.share || plan.when) ||
  plan.order.length + plan.steps.length + plan.ifs.length + plan.rules.length + Object.keys(plan.jobs).length > 0;

const PAST = pattern`\b(?:was|were|did|used|went|had|(?<!we |i |have )got|took|made|(?<!we )said|told|left (?:me
  |us)(?! (?:right
    |left|on the (?:left|right)))|lost|died|won|beat|fell|woke|walked|finally|yesterday|last (?:night|week|time
    |year)|ago|always|every(?:one|body)?|since|have been|has been|never)\b`;
const BOTH_OF_US = /\b(?:we|us|let us|you and (?:me|i)|me and you|can you|make it|see you|meet)\b/;
const IN_LINE = /\b(?:first|last|front|back|behind|then|leads?|point|middle|next|starts?)\b/;
/** Where somebody stands beside the others, which only a plan gives. */
const PLACED = pattern`\b(?:in the middle|(?:at|to) the back|up front|in front|behind (?:me|you)|next to (?:me
  |you)|on the (?:left
    |right))\b`;
const SIGNAL = /\b(?:until|before|when|unless) (?:i|you|we) (?:say|call|shout|give)\b/;

/** What makes a job of what they do themselves: "I drive like my dad" is none. */
const TOGETHER = pattern`\b(?:we|us|let|you|together|tonight)\b|^(?:and |then |ok |so )*i (?:will|take|bring|go
    |drive|shoot|hold|cover
    |carry|lead|guard|watch|do|have|want|am (?:going|taking|bringing|driving|leading|on))\b`;
/** "You hold the door": said to somebody who is there to do it. */
const TOLD = pattern`^(?:ok |so |and )?you (?!have|had|know|are|were|need|look|said)\w+ (?:the|that|this|my|him
  |her) |^(?:you|me
    |i) (?:go )?(?:in )?first$|^you go (?:in )?(?:first|last)\b|\bcan you (?:keep|hold|cover|watch|guard|take
    |bring) `;
/** Whether what a line did to an empty plan is the start of one. */
export function isPlan(plan: Plan, changes: readonly Change[], sentences: readonly Sentence[], game: boolean): boolean {
  const text = sentences.map((one) => one.text).join(' . ');
  const past = sentences.every((one) => PAST.test(one.text));
  if (plan.choice || plan.open || (plan.share && /\b(?:split|share|divide)\b/.test(text))) return true;
  const both = Boolean(plan.jobs[MINE]?.length && plan.jobs[PLAYER]?.length) && !/\bevery(?:one|body)\b/.test(text);
  const two = /\bi (?:\w+ )+.*\byou \w+|\byou \w+ .*\bi \w+/.test(text);
  const told = text.split(' ').length < 12 && TOLD.test(text);
  const placed = PLACED.test(text) && /\b(?:you|her|him|i want|put)\b/.test(text);
  return changes.some((one) => {
    switch (one) {
      case 'jobs':
        return (
          !past &&
          ((both && /\bboth\b|\bi\b/.test(text) && /\bboth\b|\byou\b/.test(text)) ||
            placed ||
            told ||
            (game && (Boolean(plan.jobs[MINE]?.length) || TOGETHER.test(text))) ||
            (two && changes.includes('order')))
        );
      case 'order':
        return IN_LINE.test(text) && !past && (placed || told || game || plan.order.length > 2);
      case 'steps':
        return (
          !past &&
          !/^(?:he|she|it|they|the \w+ says)\b/.test(text) &&
          (BOTH_OF_US.test(text) ||
            (plan.steps.length > 1 && (game || (/\b(?:then|first|last)\b/.test(text) && text.split(' ').length < 9))))
        );
      case 'share':
        return plan.share?.total !== undefined && !past;
      case 'rule':
        return game || SIGNAL.test(text);
      case 'if':
        // "Shout when you reload" is asked of the commander, whatever comes after it.
        return (
          Boolean(sentences.some(({ text: own }) => actOf(bare(own).split(' ')[0]!))) ||
          (!past && (game || BOTH_OF_US.test(text)))
        );
      case 'when':
        return (
          !past &&
          (BOTH_OF_US.test(text) || sentences.some(({ marked, text: own }) => marked && own.split(' ').length < 9))
        );
      case 'pick':
        return !past && BOTH_OF_US.test(text);
      // These change a plan that is there already, and begin none.
      case 'away':
      case 'keep':
      case 'leave':
      case 'now':
      case 'scrap':
      case 'swap':
        return false;
    }
  });
}

/** Questions that somebody asks about a plan and about a hundred other things. */
const LOOSE = pattern`^plan\.(?:where|what_if|first|bring|ready|good_idea|who_does|who|job|recap|tonight
  |start_with|worth|but
    |mind|check)$`;
/** A choice put to somebody, and no question of which is bigger. */
const DECISION = pattern`\b(?:(?:do|should|shall|are|can|would) (?:we|i|you)|would you rather|you want|i must
  |which first|what first
    |your call)\b`;
const US_TWO = pattern`\b(?:should|do we|will|want|gonna|going to|who \w+s)\b.*\b(?:me or you|you or me|you or i)\b
    |\bor should i\b|^(?:me or you|you or me)\b`;
const LEVELS_OR_BED = /\b(?:easy|normal|hard|brutal|grim|one more|another (?:one|run|round)|bed|call it)\b/;

/** How many turns back a plan may lie and still be what the talk is on. */
const LATELY = 10;
/** Whether the two are on a plan of the game at all. "I told him no" gives two people a part as well, and is none. */
const spokenOf = (moment: Moment): boolean =>
  ofTheGame(moment) ||
  (moment.sense?.about['plan'] ?? 0) > 0.3 ||
  moment.past.slice(-LATELY).some(({ by, mark, heard }) =>
    // To have picked one of two things they named makes no plan of it.
    by === 'me' ? mark?.move.startsWith('plan.') && mark.move !== 'plan.choose' : by === 'you' && ofTheGame({ heard }),
  );

/** A part for each of the two, or three in a row, is a plan whatever it is about. */
const isWhole = ({ jobs, order }: Plan) => Boolean(jobs[MINE]?.length && jobs[PLAYER]?.length) || order.length > 2;
/**
 * A choice put to somebody out of nowhere is worth an answer, and "were you lying or did you fall for it" is none.
 */
const opens = ({ heard }: Moment) =>
  / or (?:were|was|are|is|did|do|does) /.test(heard.clean)
    ? 0.15
    : heard.entities.filter(({ named }) => named).length > 1
      ? 0.5
      : DECISION.test(heard.clean)
        ? 0.4
        : 0.15;

/** How surely an answer is wanted here. */
export function weigh({ move, sure }: Reply, settles: boolean, planned: Planned, moment: Moment): number {
  const { before, plan } = planned;
  const [read] = moment.reads;
  if (read?.move.startsWith('plan.') && read.sure > 0.5) return sure;
  const other = read?.sure ?? 0;
  if (
    move === 'plan.recap' &&
    !isUnderway(before) &&
    !/\b(?:plan|recap|order|back|who|what)\b/.test(moment.heard.clean)
  )
    return 0.15;
  if (move === 'plan.job' && /\bwhere (?:was|were) (?:i|we)\b/.test(moment.heard.clean)) return 0.15;
  if (!spokenOf(moment) && !isWhole(plan)) return Math.min(sure, move === 'plan.choose' ? opens(moment) : 0.15);
  if (isUnderway(before)) return settles && other > 0.9 && move !== 'plan.roles' ? Math.min(sure, 0.6) : sure;
  if (other > 0.6) return Math.min(sure, move === 'plan.choose' ? 0.7 : 0.5);
  const { clean, entities } = moment.heard;
  const game = ofTheGame(moment) || moment.past.slice(-4).some((turn) => turn.by === 'you' && ofTheGame(turn));
  if (settles) {
    const both = plan.jobs[MINE]?.length && plan.jobs[PLAYER]?.length;
    return game || both ? sure : Math.min(sure, 0.65);
  }
  if (move === 'plan.choose' && plan.choice) {
    const known =
      entities.filter(({ named }) => named).length > 1 || viewOf(plan.choice.options, plan.choice.asked, moment).known;
    return known && DECISION.test(clean) && (game || LEVELS_OR_BED.test(clean))
      ? sure
      : known || game
        ? Math.min(sure, 0.6)
        : DECISION.test(clean)
          ? 0.4
          : 0.15;
  }
  if (
    !LOOSE.test(move) ||
    (move === 'plan.who_does' &&
      US_TWO.test(clean) &&
      !/\b(?:was|were) it\b|\bin charge\b|\b(?:longer|higher|better|been)\b/.test(clean))
  )
    return sure;
  const short = bare(clean).split(' ').length < 8;
  return Math.min(sure, game || (short && move === 'plan.tonight') ? 0.6 : 0.4);
}
