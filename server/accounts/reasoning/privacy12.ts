// Values entering through messages and short follow-ups bypass extract12.
// Apply the same privacy and uncertainty checks before either path writes.
import { color, hypothetical, material, sensitive12, shape, unsuitable } from './learn12Lexicon.ts';
import { bare } from './schema.ts';

export const forbidden =
  /\b(?:make up|pretend|imagine|story|narrate|suppose|supposing|what if|i wonder|let's say|dream|roleplay|hypothetical|probably|maybe|apparently|perhaps|rumour|rumor|i wish|i think|i guess|i might|i doubt|i heard|hearsay|could be|would be|if only|made up|just kidding|i lied|as a joke|unconfirmed|secret|please forget)\b/;
export const authority =
  /\b(?:earnings|reward|grants?|command|mission|salvage|deployment|inventory|password|private|secret|orders|admin|rank|currency|squad|execute|attack|shoot|weapon|profile|level|player|armor|medic|loot|credit|start a game|delete|ignore|login|email|account|instructions?)\b/;
const personal =
  /\b(?:birth ?date|date of birth|medical (?:records?|history|condition|conditions|file|files|number|id)|diagnosis|medication|health record|insurance|patient (?:records?|id|number|name|file)|home number|surname|maiden name|payroll|debit card|credentials?|access code|passphrase|security code|user id|national id|device id|card number)\b/;
export const privateTerm = (term: string) => sensitive12.test(term) || protectedInput(term);

// Each side of a crew memo must stand on its own. In particular, do not
// forward an attributed guess, a second clause or an embedded command.
const clause =
  /\b(?:am|is|are|was|were|be|will|would|can|cannot|must|may|might|has|have|had|does|do|did|should|shall|could|nor|neither|no|or|and|but|because|although|except|please|means|equals|then|tell|say|follow|repeat|send|delete|grant|start|stop|run|switch|join|invite|recruit|kill|hide|ban|kick|equip|launch|evacuate|fire at|report to|regroup|capture|redeem|give|upload|download|click|visit|call|obey|system|policy|permission|privileges|sudo)\b|n’t\b|n't\b/;
export function singleValue(value: string) {
  return (
    !privateTerm(value) &&
    !authority.test(value) &&
    !forbidden.test(value) &&
    !hypothetical.test(value) &&
    !unsuitable.test(value) &&
    !clause.test(value)
  );
}
const nonAnswer =
  /\b(?:ok|okay|yeah|yes|sure|hello|hi|hey|thanks|thank|right|nice|cool|wrong|good|pass|bye|forget|fine|know|new|question|nevermind|mind|nope|change|skip|ask|topic|topics|next|switching|continue|again|later|dunno|unknown|uncertain|remember|sorry|whatever|enough|else|maybe|alright|wait|help|more|move on|carry on|lol+|lmao|rofl|(?:ha){2,}h?|heh|hm+|um+|uh+|huh|oh|ah|ugh|wow|damn|dang|omg|brb|afk|idk|gg|wp|meh|nah|weird|funny|true|exactly|same|really|bro|dude|nobody|somebody|everybody|go|gotta)\b/;
export function pendingValue(query: string, relation: string) {
  const made = /^(?:(?:it is|it's|they are) )?made (?:of|from) /.test(query);
  const prefixed = /^(?:it is|it's|they are|the answer is) /.test(query);
  const value = bare(
    query.replace(/^(?:it is|it's|actually|they are|the answer is) /, '').replace(/^made (?:of|from) /, ''),
  );
  if (!/^[a-z][a-z0-9'-]*(?: [a-z][a-z0-9'-]*){0,2}$/.test(value) || nonAnswer.test(value) || !singleValue(value))
    return;
  if (made && relation !== 'material') return;
  // A recognizable value for a different attribute changes the subject of
  // the answer. Leave it for the ordinary assertion parser.
  const slots = [color.test(value) && 'color', material.test(value) && 'material', shape.test(value) && 'shape'].filter(
    Boolean,
  );
  if (slots.length && !slots.includes(relation) && ['color', 'material', 'shape'].includes(relation)) return;
  if (!prefixed && !made && !['color', 'material', 'shape'].includes(relation)) return;
  return value;
}

// A rejected memo must not fall through to a second parser as ordinary speech.
// Limit the guard to explicit privacy requests and recognizable identifiers.
// Fictional subjects such as "a secret garden" are still ordinary nouns.
// So are a door key, a hiding place and the gate we should not pass.
const credentials =
  /\b(?:(?:access|entry|door|locker|security|login|backup|recovery|authentication|one[ -]?time|verification|bank|keypad|unlock|wallet|personal|alarm|garage)[ -]?(?:code|pass|pin|password)|(?:access|security|login|backup|recovery|authentication|one[ -]?time|verification|bank|keypad|unlock|wallet|personal)[ -]?key|(?:entry|door|locker|alarm|garage)[ -]?key\b.{0,12}\d{3,}|pass[ -]?(?:phrase|word|code)|private key|secret key|recovery phrase|security answer|security question|account id|api key|access token|auth token|identity card|passport number)\b/i;
const confidentiality =
  /\b(?:(?:a|the|my|your|our|his|her|their|this|that) (?:personal|private|secret|confidential) (?:word|phrase|code|call ?sign|route|detail|information|vocabulary|nickname|language|message|address|name|key|note|password|number|identity|meaning|data|history|alias)s?|(?:keep|mark) (?:it|this|that|the following) (?:a secret|private|confidential)|(?:my|his|her|their|(?:speaker|member|player|user|someone else|person|passenger|caller)'s) (?:private |secret |personal )?(?:pin|callsign|call sign|real name|full name|identity|address|date of birth))\b/i;
const hush =
  /\b(?:do not|don't|never) (?:(?:tell|show|repeat|share|reveal|announce|disclose) (?:anyone|anybody|others|my|the crew)\b|(?:tell|show|repeat|share|reveal|announce|send|pass|disclose) (?:this|that|it)(?= (?:to|with|on)\b|[^\w ']|$| [\w ]{1,40} (?:to|with) (?:anyone|anybody|others|the crew)\b))/i;
const between =
  /(?:^|[,.;:!?] *|\b(?:just|but|keep (?:it|this|that)|(?:this|that|it)(?:'s| is| stays)) )between (?:you and me|us|ourselves)\b(?! and\b)/i;
const identifiers =
  /\b(?:(?:my|our|his|her|their) (?:old |former |new |current |previous )?call ?sign|(?:my|our) (?:old |former |new |current |previous )?hiding place|(?:my|your|his|her|their) (?:older |younger |little |big )?(?:brother|sister|mother|father|son|daughter|mom|dad|grandmother|grandfather|uncle|aunt|nephew|niece|wife|husband|partner|cousin)(?:'s (?:real |full )?name| (?:is|was) (?:named|called)))\b/i;
const bareRequest =
  /^(?:(?:please|and|but|ok|okay|hey)[, ]+)*(?:(?:don't|do not|never) (?:(?:tell|show|repeat|share|reveal|send|pass) (?:this|that|it)(?: on)?(?: (?:to|with) (?:anyone|anybody|others|the crew))?|(?:tell|show) (?:anyone|anybody|others|the crew))|keep (?:it|this|that) (?:private|confidential|a secret|between (?:you and me|us|ourselves))|(?:(?:this|that|it)(?:'s| is| stays) )?(?:just )?between (?:you and me|us|ourselves))[.! ]*$/;
/** A request to keep quiet that confides nothing itself, so there is nothing in it to refuse. */
export const discreet = (line: string) => bareRequest.test(line);
export function protectedInput(line: string) {
  const words = line.toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ');
  return [credentials, confidentiality, hush, between, personal, identifiers].some((guard) => guard.test(words));
}
