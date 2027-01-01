// One-way extraction. This layer can describe a player's fictional world. It
// cannot call the order system, spend currency or send a message to anyone.
import type { Claim } from './memory12.ts';
import { cleanLine } from '../../../shared/chat.ts';
import { refusalForLine, foldedLine } from '../chatWords.ts';
import { asLine } from '../commandConceptGrammar.ts';
import { color, hypothetical, lemma12, material, noun12, sensitive12 } from './learn12Lexicon.ts';
import {
  roles,
  reference,
  bare12,
  canonical,
  type Frame,
  resolve,
  add,
  pair,
  transport,
  purpose,
  role,
  describe,
} from './learn12Phrases.ts';

const uncertain =
  /^(?:imagine|let's say|lets say|if|what if|pretend|guess|i wonder|suppose|assuming|say|let us say|tell me|give me|ask|remind me|remember how|any idea|can|have|has|could|is|are|am|will|would|how|who|what|when|where|which|why|do|does|did|should|wouldn't|let me ask|please|was|were|might|explain|think|guess|describe|show|maybe|look up|now tell me|by the way what)\b/;
const revision =
  /\b(?:actually|correction|corrected|my mistake|on second thought|i was wrong|mixed up|scratch that|cancel that|instead|turns out|new rule|update|changed|switched|replaced|no longer|from now on|now|starting today|these days|as of|moved|rather than)\b/;
const lead =
  /^(?:(?:now|well|hey|okay|ok|also|actually|correction|update|to be clear|more precisely|that was wrong|i was mistaken|i was wrong|i meant|i mean|wait|no|sorry|turns out|it turns out|as of today|as of this morning|as of yesterday|starting today|starting now|from now on|these days|new subject|new topic|anyway|here's a fact|in fact|fun fact|remember that|did you know that|did you know|ordinarily|usually|generally|nope|nah|not quite|but|and|then|in my story|in our world|in this world|in this story|for the record|around here|new rule|one correction|i forgot to mention|i should mention|for example|as i said|by the way|i told you|just so you know|fyi|learn this|remember this|instead)[ ,:-]+)+/;
const adverbs =
  /\b(?:now|also|actually|really|usually|generally|often|only|always|mainly|typically|normally|currently|ordinarily|still|just|finally|recently|sometimes|routinely|even)\s+/g;
const terminal =
  /[, ]+(?:now|instead|too|as well|anymore|these days|from now on|in fact|today|yesterday|last week|last night|this morning|by the way|again|for short|at present)$/;
const copula = /^(.+?) (?:is|are|was|were|becomes?|became|looks? like|seems? to be|turns?|turned) (.+)$/;
const direct =
  /^(.+?) (invent(?:ed|s)?|creat(?:e|ed|es)|design(?:ed|s)?|devis(?:e|ed|es)|discover(?:ed|s)?|buil(?:d|t|ds)|made|makes?|sell|sold|sells|own(?:ed|s)?|operate[sd]?|ran|runs?|managed?|manages|tend(?:ed|s)?|lead|leads|led|writ(?:es?|ten)|wrote|host(?:ed|s)?|came up with|look(?:s|ed)? after|is in charge of) (.+)$/;
const generic =
  /^(.+?) (eats?|ate|feeds? on|hunts?|likes?|prefers?|scares?|frightens?|attracts?|draws?|collects?|hides?|steals?|stole|chases?|wears?|plays?|flees?|leaks?|tracks?|guards?|protects?|powers?|heals?|fixes?|repairs?|produces?|grows?|keeps?|sends?|picks?|visits?|loves?|enjoys?|dislikes?|hates?|drinks?|drank|holds?|uses?|generates?|opens?|cools?|warms?|heats?|rests?|sleeps?|slept|stays?|pollinates?|destroys?|drains?|lights?|finds?|consumes?|floats?|absorbs?|spins?|lifts?|cuts?|turns? into|takes?|goes?|happens?|costs?|weighs?|tastes?|smells?|sounds?|serves?|waits?|needs?|requires?|depends? on|belongs? to|belongs?|lives? in|resides? in|flies?|flew|swims?|flies? to|walks?|walked|flows?|freezes?|glows?|rings?|bears?|gives?|sings?|reflects?|works? in|moves?|happens?) (.+)$/;

const alias = /^(.+?) (?:is|was|are|were) (?:also )?(?:called|named|known as|nicknamed|nicknamed as) (.+)$/;
const conjunction =
  / (?:and|but) (?=(?:also |it |he |she |they |we |now |can |has |have |is |are |was |were |[a-z]+(?:s|ed) (?:the |an? |at |from |to |in |with )|[a-z0-9-]+ (?:has |is |tends |runs |was |can |are |needs |eats |takes |sells |lives |and |does |likes |owns |loves |uses |keeps |operates |hates |made |makes |carries |prefers |weighs |costs |[a-z]+ed )))/;
const verbal =
  /^(?:can|has|is|are|was|were|have|uses?|needs?|requires?|works?|moves?|costs?|weighs?|runs?|flies|eats?|leaves?|takes?|drinks?|buys?|sells?|likes?|sleeps?|lives?|hides?|collects?|sails?|travels?|arrives?|departs?|carries|holds?|turns?|goes?|looks?|wants?|changes?) /;
const plainVerb = /^((?:(?:a|an|the|our) )?[^ ]+) ([a-z]{3,}(?:s|ed)) (.+)$/;

const never =
  /\b(?:does not|do not|did not|never|cannot|can not|no longer|is not|are not|was not|were not|without|not)\b/;

function act(frame: Frame, line: string) {
  const assertion =
    alias.exec(line) ??
    /^(?:we|i|people|they) (?:call|named?|named|nicknamed) (it|them|this|that|(?:the |an? |our |my )?[a-z0-9-]+) (.+)$/.exec(
      line,
    );
  if (assertion) {
    pair(frame, assertion[1]!, assertion[2]!);
    return;
  }
  const hear = /^(?:let's|let us) (?:call|name) (it|them|him|her|that|this) (.+)$/.exec(line);
  if (hear) {
    pair(frame, hear[1]!, hear[2]!);
    return;
  }
  const named = /^(?:i am|i'm|we are|we're) giving (.+?) a name$/.exec(line);
  if (named) {
    const value = resolve(frame, named[1]!);
    if (value) frame.focus = value;
    return;
  }
  const labeled = /^(?:the )?name (?:of|for) (.+?) is (.+)$/.exec(line);
  if (labeled) {
    pair(frame, labeled[1]!, labeled[2]!);
    return;
  }
  const before = frame.claims.length;
  const existence = /^there (?:is|are|was|were) (.+?) (?:in|at|on|under|behind|inside|beside) (.+)$/.exec(line);
  if (existence) {
    add(frame, resolve(frame, existence[1]!), 'location', bare12(existence[2]!));
    return;
  }
  const tagged = /^(?:our|the) ((?:(?:first|second|third|new|other) )[a-z -]+?) is the ([a-z0-9-]+)$/.exec(line);
  if (tagged) {
    pair(frame, tagged[1]!, tagged[2]!);
    return;
  }
  const paint =
    /^(.+?) (?:paints?|painted|paint) (?:its |their |the |our )?(.+?) (?:a different colou?r|in different colou?rs|different colou?rs)$/.exec(
      line,
    );
  if (paint) {
    frame.focus = resolve(frame, paint[2]!);
    return;
  }
  const colored = /^(.+?) (?:paints?|painted|paint) (?:its |their |the |our )?(.+?) ([a-z-]+)$/.exec(line);
  if (colored && color.test(colored[3]!)) {
    add(frame, resolve(frame, colored[2]!), 'color', colored[3]!);
    return;
  }
  const resource = /^(?:the )?(.+?) (?:chosen|selected|used) (?:for|in) (.+?) (?:is|was) (.+)$/.exec(line);
  if (resource) {
    add(
      frame,
      resolve(frame, resource[2]!),
      material.test(resource[1]!) ? 'material' : resource[1]!,
      noun12(resource[3]!),
    );
    return;
  }
  const data =
    /^(?:at|in|around) (.+?)(?:, | (?=(?:guests?|visitors?|everyone|players?|the|an?|you|we|they) ))(.+)$/.exec(line);
  const where = data ? resolve(frame, data[1]!) : '';
  const local = data ? data[2]! : line;
  const mark =
    /^(?:guests?|visitors?|players?|people|we|they|you) (.+?) (?:to (?:ask|call|pay) for|to (?:order|request|get|signal)|for) (.+)$/.exec(
      local,
    ) ??
    /^(.+?) (?:means?|signals?|stands? for|indicates?|represents?|signifies?|is a signal for|is short for|asks? for|requests?|denotes?) (.+)$/.exec(
      local,
    );
  if (mark) {
    add(frame, resolve(frame, mark[1]!), where ? 'means at ' + where : 'means', noun12(mark[2]!));
    return;
  }
  const score =
    /^(.+?) (?:scores?|earns?|gets?|counts? as|is worth|gives?) (?:you |us |a player )?(.+?)(?: points?)?$/.exec(local);
  if (score && (/\bpoints?$/.test(local) || /\bscores?\b/.test(local))) {
    const event = score[1]!.replace(/ in [a-z0-9 -]+$/, '');
    add(frame, resolve(frame, event), 'score', score[2]! + (/\bpoints?$/.test(local) ? ' points' : ''));
    return;
  }
  const placed =
    /^(?:(?:i|we|they|people) )?(put|keep|store|stored|moved|move|left|placed|carried|took|hid|hide|stash|stashed|brought|put away|dropped|found|transported) (.+?)(?: from .+?)? (?:to|in|under|behind|on|near|inside|at|into|beside|beneath|within) (.+?)(?: to (?:keep|make|avoid|stop|prevent|help|let) .+)?$/.exec(
      local,
    );
  if (placed && /^(?:i|we|they|people) /.test(local)) {
    const object = resolve(frame, placed[2]!);
    const destination = bare12(placed[3]!);
    if (object && destination) add(frame, object, 'location', destination, true);
    return;
  }
  const use = /^(?:i|we|they|people|you) (?:use|used|need|chose|choose) (.+?) (?:to|for) (.+)$/.exec(local);
  if (use) {
    purpose(frame, resolve(frame, use[1]!), use[2]!);
    return;
  }
  const recipe =
    /^(?:we|they|i|people) (?:make|prepare|cook|build|craft|create|bake|brew) (.+?) (?:with|using|from|out of) (.+)$/.exec(
      local,
    );
  if (recipe) {
    const dish = resolve(frame, recipe[1]!);
    const parts = recipe[2]!.split(/ and (?:season|spice|flavo[u]?r) (?:it )?with /);
    for (const item of parts[0]!.split(/ and /)) add(frame, dish, 'ingredient', noun12(item));
    if (parts[1]) add(frame, dish, 'spice', noun12(parts[1]));
    return;
  }
  const scoped = /^(?:they|guests|people|we|staff) ([a-z]+) (.+?) with (.+)$/.exec(local);
  if (scoped && where) {
    add(frame, where, lemma12(scoped[1]!) + ' with', noun12(scoped[3]!));
    return;
  }
  if (role(frame, local)) return;
  const state = copula.exec(local);
  if (state && !/ (?:is in charge of|is called|is named) /.test(local)) {
    const item = resolve(frame, state[1]!);
    if (item) describe(frame, item, state[2]!);
    return;
  }
  const rule =
    /^(.+?) (?:causes?|triggers?|leads? to|results? in|brings? about|produces?|makes? (?:it|them)|sparks?|blocks?|prevents?|stops?) (.+)$/.exec(
      local,
    );
  if (rule && !/\bcan\b/.test(rule[1]!)) {
    add(
      frame,
      resolve(frame, rule[1]!),
      /\b(?:prevents?|stops?|blocks?)\b/.test(local) ? 'prevent' : 'cause',
      noun12(rule[2]!),
    );
    return;
  }
  const route =
    /^(.+?) ((?:sail|depart|leave|travel|fly|go|come|run|start|launch|arrive|return|set off|set sail)(?:s|d|ed)? .+)$/.exec(
      local,
    );
  if (route && !/\bcan\b/.test(route[1]!) && transport(frame, resolve(frame, route[1]!), route[2]!)) return;
  const roleVerb = direct.exec(local);
  if (roleVerb && !/\bcan\b/.test(roleVerb[1]!)) {
    const word = roleVerb[2]!;
    const slot =
      word === 'came up with'
        ? 'inventor'
        : word === 'is in charge of' || word.includes('after')
          ? 'operator'
          : roles.get(lemma12(word));
    if (slot) {
      const actor = reference.test(roleVerb[1]!) ? resolve(frame, roleVerb[1]!) : bare12(roleVerb[1]!);
      add(frame, resolve(frame, roleVerb[3]!), slot, actor);
      return;
    }
  }
  const carry =
    /^(.+?) (?:carries|carry|carried|hauls?|ships?|transports?|delivers?|ferries) (.+?)(?: (?:from|to|across|between|through|over) .+)?$/.exec(
      local,
    );
  if (carry && !/\b(?:that|which|who|where|can|helps?|lets?)\b/.test(carry[1]!)) {
    add(frame, resolve(frame, carry[1]!), 'cargo', noun12(carry[2]!));
    return;
  }
  const modal =
    /^(.+?) (?:can|helps? (?:people|you|us|me)(?: to)?|lets? (?:people|you|us|me)|enables? (?:people|you|us|me) to) (.+)$/.exec(
      local,
    );
  if (modal && !/\b(?:that|which|who|where|is|are)\b/.test(modal[1]!)) {
    const item = resolve(frame, modal[1]!);
    for (const verb of modal[2]!.split(/ (?:and|but) /).slice(0, 3)) purpose(frame, item, verb);
    return;
  }
  const owns =
    /^(.+?) (?:has|have|had|has got|have got|contains?|features?|possess(?:es)?|includes?|comes? with|holds?) (.+)$/.exec(
      local,
    );
  if (owns && !/\b(?:that|which|who|where|is|are)\b/.test(owns[1]!)) {
    const item = resolve(frame, owns[1]!);
    for (const object of owns[2]!.split(/ and /).slice(0, 3)) add(frame, item, 'has', noun12(object));
    return;
  }
  const relation = generic.exec(local) ?? plainVerb.exec(local);
  if (!relation) return;
  const item = resolve(frame, relation[1]!);
  if (!item || (reference.test(relation[1]!) && /^they$/.test(relation[1]!) && !frame.claims.length)) return;
  const event = relation[2]!;
  const verb =
    event === 'feeds on'
      ? 'eat'
      : event === 'depends on'
        ? 'need'
        : event === 'belongs to'
          ? 'owner'
          : event === 'lives in'
            ? 'location'
            : event === 'goes'
              ? 'go'
              : lemma12(event);
  const slots = new Map(
    Object.entries({
      cost: 'price',
      weigh: 'weight',
      require: 'need',
      take: 'duration',
      reside: 'location',
      belong: 'owner',
      chase: 'chase',
      consume: 'eat',
    }),
  );
  const attr = slots.get(verb) ?? verb;
  const object = relation[3]!;
  const target = /^(?:owner|location)$/.test(attr)
    ? bare12(object)
    : reference.test(object)
      ? resolve(frame, object)
      : /^(?:price|weight|duration)$/.test(attr)
        ? object
        : noun12(object);
  if (attr === 'duration' && !/\b(?:seconds?|minutes?|hours?|days?|weeks?|months?|years?)\b/.test(object)) return;
  if (
    !frame.known.includes(item) &&
    plainVerb.test(local) &&
    !generic.test(local) &&
    !/(?:the |a |an |our )/.test(object)
  )
    return;
  if (frame.claims.length === before) add(frame, item, attr, target);
}

function process(frame: Frame, raw: string) {
  if (
    !raw ||
    uncertain.test(raw) ||
    hypothetical.test(raw) ||
    /\b(?:used to|as though|in (?:a|my|the) dream|could have been|either|or|pretend|as if)\b/.test(raw)
  )
    return;
  const corrected = revision.test(raw) || /^(?:no|nope|nah),/.test(raw);
  if (/^no /.test(raw) || /\b(?:will not|must not|not only|nothing but|not sure)\b/.test(raw)) return;
  const text = canonical(
    raw
      .replace(lead, '')
      .replace(terminal, '')
      .replace(/\b(?:aren't|weren't)\b/g, 'are not')
      .replace(/\bwasn't\b/g, 'was not')
      .replace(/\bdidn't\b/g, 'did not')
      .replace(/\bwon't\b/g, 'will not'),
  );
  if (corrected) frame.correction = true;
  if (
    !text ||
    uncertain.test(text) ||
    (/^(?:i|we|they) (?:think|know|feel|thought|heard|guess|want|wish|believe|plan|like|liked|love|enjoy|miss|prefer|are|were|can|have|had|am|was|will|remember|remembered|wonder|hope)\b/.test(
      text,
    ) &&
      !/giving .+ a name$/.test(text))
  )
    return;
  if (
    /\b(?:is|was|are|were|can) [^,]{1,80},? (?:not|rather than|instead of) /.test(text) &&
    !/\b(?:is|was|are|were|can) not /.test(text)
  ) {
    frame.correction = true;
    const parts = text.split(/,? (?:not|rather than|instead of) /);
    if (parts.length !== 2) return;
    act(frame, parts[0]!);
    return;
  }
  const causal = /^(.+?) (?:because|since|due to|on account of) (.+)$/.exec(text);
  if (causal) {
    const outcome = causal[1]!.replace(/^(?:we|they|i) /, '');
    const cause = causal[2]!.replace(/^(?:we|they|i) /, '');
    add(frame, outcome, 'reason', cause);
    return;
  }
  const conditional = /^(.+?) (?:when|whenever|once) (.+)$/.exec(text);
  if (conditional && !/\b(?:that|which|who|where)\b/.test(conditional[1]!)) {
    const main = conditional[1]!,
      why = conditional[2]!.replace(/^(?:it|they|he|she) (?:(?:gets?|becomes?|is|are|turns?|hears?|sees?) )?/, '');
    const temperatures = copula.exec(main);
    if (temperatures && color.test(temperatures[2]!)) {
      const subject = resolve(frame, temperatures[1]!);
      const options = why.split(/ and ([a-z-]+) when /);
      if (options[0]) add(frame, subject, 'color when ' + options[0], temperatures[2]!);
      if (options[1] && options[2]) add(frame, subject, 'color when ' + options[2], options[1]);
      return;
    }
    const event = generic.exec(main);
    if (event) {
      const item = resolve(frame, event[1]!);
      add(frame, item, lemma12(event[2]!) + ' when ' + why, noun12(event[3]!));
      add(frame, item, 'condition', why);
    }
    return;
  }
  if (text.includes(',') && !/^(?:in|at|around) .+?, /.test(text)) return;
  const parts = text.split(conjunction);
  if (parts.length > 4) return;
  let previous = '';
  for (let index = 0; index < parts.length; index++) {
    const part = parts[index]!;
    let value = canonical(part.replace(adverbs, ''));
    if (uncertain.test(value) && !(index && verbal.test(value))) continue;
    const negative = never.test(value);
    frame.negative = negative;
    if (negative) {
      value = value.replace(/\b(?:does not|do not|did not|never|no longer|not) /, '');
      if (never.test(value)) continue;
    }
    if (index && verbal.test(value) && previous) value = previous + ' ' + value;
    const count = frame.claims.length;
    act(frame, value);
    if (frame.claims.length > count) previous = frame.focus;
  }
}

export function extract12(line: string, focus: string, known: string[]): Claim[] {
  if (typeof line !== 'string' || line.length > 240 || !cleanLine(line)) return [];
  const raw = line
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[“”"]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (
    sensitive12.test(raw) ||
    refusalForLine(foldedLine(line)) ||
    /^(?:imagine|pretend|suppose|what if|let's say|if |say |tell me a story|please |assuming|make up |write |in a hypothetical|consider|dream|play along|make believe|picture this)/.test(
      raw,
    )
  )
    return [];
  const frame: Frame = { focus, known: known.slice(0, 160), claims: [], correction: false, negative: false };
  const chunks = raw.split(/(?<=[.!?]) +|; */);
  if (chunks.length > 6) return [];
  for (const chunk of chunks) {
    if (chunk.includes('?')) continue;
    const text = asLine(chunk);
    if (!text || /[^a-z0-9 ,:'-]/.test(text)) continue;
    frame.negative = false;
    if (/^(?:new (?:subject|topic)|switching topics|different topic)$/.test(text)) {
      frame.focus = '';
      continue;
    }
    if (/^ours /.test(text) && chunks.length < 2) continue;
    process(frame, text);
  }
  return frame.claims;
}
