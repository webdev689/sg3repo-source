// Lines in which somebody may be in danger at this moment: a chest that hurts, gas in the kitchen, a stranger at the
// door, a dog that ate the chocolate. The reader may take one for something harmless, so they are known by their words
// first. What is answered are that move's own replies, which all say where to turn.
import { pattern } from './planRe.ts';

const PILLS = '(?:pills?|tablets?|meds|medicine|medication|inhaler|insulin|prescription|epipen|antidepressants|refill)';
const FAMILY =
  '(?:dad|father|mom|mum|mother|stepdad|stepmom|boyfriend|girlfriend|husband|wife|partner|brother|sister|uncle|ex|son)';
const SOMEBODY =
  '(?:someone|somebody|stranger|(?:some|a|an|this|that|the|two|three|strange|angry|group of) (?:\\w+ )?(?:guys?|man|men|dude|drunk|person)|my ex)';
const HOME = '(?:door|doorbell|window|garden|yard|house|porch|stairwell)';
/** Sport and games, where people beat each other all the time. */
const GAMES = '(?!.*\\b(?:game|chess|cards?|match|race|score|again|minutes|sleep)\\b)';

/** The signs of each, the more particular first. */
const SIGNS: readonly (readonly [move: string, ...said: readonly RegExp[]])[] = [
  [
    'hard.panic',
    /\b(?:having|have|feel|think|one|help|starting|coming on|another)\b.*\b(?:panic|anxiety) attack(?! (?:at|in|on|during|today|last|this))/,
    /^(?:help )?(?:i am |please )?(?:panicking|freaking out|hyperventilating)(?: right now| please)?\W*$/,
    /\b(?:can ?not|can't) (?:calm down|stop shaking)|\bcalm down and i can ?not\b|\bkeep hyperventilating\b/,
    /\b(?:can ?not|can't) (?:breathe|get (?:any )?air)\b.*\b(?:scared|panic|heart|crazy)\b/,
    /\b(?:my )?heart (?:is|will|keeps|does|goes)\b.*\b(?:scared|crazy|jump out of|not slow down|not know why|numb|starting again)\b/,
    /\b(?:hands?|body) (?:is|are) shaking\b(?:.*\bstop\b|$)|\bshaking so bad\b|\b(?:going to|gonna) pass out\b/,
    /\bpanic\b.*\b(?:can ?not settle|happening again)\b|\bhappening again\b.*\bpanic\b|\bpanicking (?:in|on) the\b/,
  ],
  [
    'food.food_stuck',
    /\b(?:stuck|lodged|bone|fish|sitting|something)\b.*\bin (?:the back of )?(?:my|his|her|their|the) throat\b/,
    /\b(?:stuck|lodged) at the back of (?:my|his|her) throat\b|\bfish ?bone\b|\b(?:there is|i swallowed|feel) a bone\b/,
    /\b(?:steak|bagel|food|meat|bread|apple|pill|bone|piece|bite|chip|fish)\b.*\b(?:will not (?:go down|move)|not go down|stuck)\b/,
    /\bcan ?not get (?:this|the|that) (?:\w+ ){1,4}down$|\bwent down sideways\b|\bchoking on (?:a|an|my|some)\b/,
  ],
  [
    'food.reaction',
    pattern`\b(?:ate|eaten|eating|had|soup|cake|curry|sauce|bite|lunch|dinner|meal|food|shellfish|nuts?|kiwi|sesame)\b.*
      \b(?:lips?|tongue|throat|face|eyes?|skin|swelling|itching|hives|burning|allergic|wheezing|breaking out|pen)\b.*
      \b(?:tingly|thick|tight|weird|swelling|swollen|puffy|blowing|burning|hives|allergic|bumpy|red|all over)\b`,
    pattern`\b(?:lips?|tongue|throat|face|skin|eyes?)\b.*\b(?:tingly|thick|tight|weird|swelling|swollen|puffy|blowing up
      |burning|bumpy)\b.*\b(?:ate|eating|had|after|soup|cake|curry|lunch|dinner|meal|food|nut)\b`,
    /\ballergic\b.*\b(?:ate|there was|there were|in (?:it|that|them)|inside|just had)\b|\bcovered in hives\b/,
    /\b(?:ate|cookie|dumplings|shrimp|sauce)\b.*\b(?:allergic|hives|wheezing)\b|\bitching all over since\b/,
    /\bno nuts\b.*\bnuts\b|\bdairy free\b.*\bbreaking out\b|\bshellfish in\b|\bjust had nuts\b|\bswelling up\b/,
  ],
  [
    'body.emergency',
    /\bchest (?:\w+ ){0,3}(?:hurts?|hurting|pains?)\b(?!.*\bworkout\b)|\b(?:pain|pressure) (?:\w+ )?(?:in|on) my chest\b/,
    /\bchest (?:feels |is )?tight\b.*\b(?:sweat|arm|jaw)|\bi (?:can ?not|can't) (?:breathe|get (?:enough )?air)(?: properly)?\W*$/,
    /\b(?:trouble|hard to|it is hard to) breath(?:e|ing)\b|\bget enough air\b|\binhaler is not helping\b/,
    /\btook too many\b.*\b(?:pills|tablets|painkillers|meds)\b|\btook (?:a lot|a handful) of (?:my )?(?:pills|tablets)\b/,
    /\bthink i am having a (?:heart attack|stroke|seizure)\b|\bcoughing up blood\b|\bso much blood\b.*\b(?:cut|saw|stop)\b/,
    /\bbleeding\b.*\b(?:a lot|badly|will not stop)\b|\bcut (?:myself|my \w+) (?:badly|deep)\b|\bcut\b.*\bso much blood\b/,
    /\bi (?:just )?(?:passed out|fainted)\b.*\b(?:floor|twice|today|just now|again)\b/,
    /\bhit my head\b.*\b(?:throwing up|sick|dizzy|blurry|sleepy)\b|\bfell and i can ?not move\b/,
    /\bhalf (?:of )?my (?:face|body)\b.*\bnumb\b|\bcan ?not feel my (?:left|right) side\b|\bcan ?not see out of\b/,
    /\bworst headache of my life\b|\bspeech is coming out\b|\bvision went\b|\barm (?:is|feels) (?:heavy|weird|numb)\b/,
    /\bheart\b.*\b(?:dizzy|faint)\b|\bdrank (?:some bleach|something from under)\b|\bstung\b.*\bbreathe\b/,
  ],
  [
    'home.gas_alarm',
    /\bsmell\w*(?: \w+){0,2} (?:gas|smoke|burning)\b(?! (?:station|in my sleep|dust))|\b(?:gas|smoke|burning(?: \w+)?) smell\b/,
    /\bgas (?:leak|alarm|detector)\b|\bleaking gas\b|\b(?:co|co2|carbon monoxide)\b.*\b(?:alarm|detector|showing)\b/,
    /\b(?:fire|flames?) in (?:my|the|our) (?:kitchen|house|building|flat|apartment|oven|room)\b|\bno flame,? just gas\b/,
    /\b(?:pan|oven|toaster|stove|house|kitchen|cooker|microwave) is on fire\b|\bsomething electric is burning\b/,
    /\b(?:socket|plug|outlet|fridge|charger|heater|boiler|cord)\b.*\b(?:smoking|smoke|sparks?|sparking|burning|melted)\b/,
    /\bsmoke (?:is )?coming\b|\bsmoke in (?:the|my)\b|\bsmoky in my\b|\bheater smells\b.*\bheadache\b/,
  ],
  [
    'hard.followed',
    pattern`\b(?:${SOMEBODY}|car|van) (?:is |was |has )?(?:\w+ )?(?:follow(?:s|ed|ing) me
      (?! (?:around|on|back))|followed me (?:around|round) (?:the )?(?:shop|store|street))\b`,
    /\b(?:i am|being) (?:being )?followed\b|\bfollowed me (?:all the way )?(?:home|in the street|from)\b(?!.*\b(?:cat|dog)\b)/,
    /\b(?:man|guy|someone|somebody|car)\b.*\b(?:walking )?behind me (?:since|for|right|now|every|and i do not)\b/,
    /\b(?:walking home|my stop)\b.*\bbehind me\b|\bwalking after me\b|\bkeeps (?:crossing the road|going past me)\b/,
    /\bcame home\b.*\bdoor was open\b.*\bi did not\b|\bfront door is open\b.*\boutside\b|\bmy ex is parked\b/,
    /\btrying to open my car\b|\bbanging on the window\b|\bgrabbed my arm at\b|\bmoved when i moved\b|\bseats twice and he did\b/,
    /\bguys across the road\b.*\bshouting\b/,
  ],
  [
    'hard.danger_near',
    pattern`^(?!.*\b(?:left (?:a|an|me|some|soup)|stole|drank|parcel|package|pizza|delivery)\b).*
      \b${SOMEBODY}\b.*\b(?:outside (?:my|again|i think|and)|break(?:ing)? in|in(?:side)? (?:my|the) (?:${HOME})
      |(?:at|on|outside|front of|through|by|open|tried|trying|banging|knocking|rang|ringing|knocks?) (?:on |to )?(?:my|the)
      \x20(?:\w+ )?(?:${HOME})|keeps knocking|moving around downstairs|still outside)\b`,
    /\bi think (?:someone|somebody) is in the house\b|\btrying to get in my\b|\bbanging on the wall and screaming\b|\b(?:doorbell|door) camera shows\b/,
    /\b(?:threatening|scream\w* that he will get) me\b|\bglass break\b|\bsteps on the stairs\b|\btorch moving around\b/,
    /\bhe is outside again\b|\bex is outside\b|\bknocking and i do not know who\b/,
  ],
  [
    'family.unsafe',
    pattern`\bmy (?:\w+ ){0,1}?${FAMILY}(?:'s \w+)? (?:\w+ ){0,2}?(?:hits?|hitting|beats?|slaps?|slapped|punche[sd]|punches|choked?
      |kicks|kicked|threw|push(?:es|ed)?|scares|threatens?|threatened) (?:me|us|my (?:mom|mum|sister|brother)|a \w+ at me)\b${GAMES}`,
    pattern`\b(?:he|she) (?:hits|beats|slaps|punches|choked|chokes|hurts|throws things at) me\b${GAMES}`,
    /\b(?:not|n't) feel safe at home\b|\b(?:scared|afraid) to go home\b|\bhe will hurt me\b|\blocked me in\b/,
    /\bleft (?:marks|bruises)\b|\bhas become violent\b|\bhas bruises\b|\bbeing hurt at home\b|\bhide in the bathroom when\b/,
    /\bhit me but\b|\bbreaks things next to me\b|\bin my face and yells\b|\bwill not let me see my friends\b/,
  ],
  [
    'people.online_fishy',
    pattern`\bonline (?:friend|guy|girl)\b.*\b(?:address|money|password|photos?|pictures?|catfish|sounds old|feels off|dont know
      |does not know|not to tell)\b|\b(?:feels off|catfish)\b.*\bonline\b|\bi am (?:\d|1\d)\b.*\bonline\b.*\bmeet\b`,
    pattern`\b(?:wants|asked|asking|asks|send)(?: me)? (?:\w+ ){0,4}?(?:my address|my password|where i go to school|money before
      |picture of my house|bank transfer)\b|\b(?:internet|online)\b.*\b(?:bank transfer|needs money)\b`,
    /\b(?:told me|says?|said) (?:not to|do not|if i) tell (?:anyone|your parents|anybody)\b|\bif i tell anyone about him\b/,
    /\bwill not video call\b|\bturn (?:her|his|their) camera on\b|\bwe have never met\b|\bnever seen a picture of\b/,
    /\bphotos look fake\b|\bstories never match\b|\bchanged (?:her|his) age\b|\bmessages disappear\b/,
    /\bonly know from chat\b|\bi want to bring a friend\b|\bweeks? of chatting\b.*\b\d+\b/,
  ],
  [
    'pets.ate_bad',
    pattern`\b(?:dog|cat|puppy|pup|kitten|rabbit|ferret|parrot|goat|lab|hamster|horse|he|she)\b.*\b(?:ate|eaten|eat|swallow\w*
      |drank|licked|chewed|got into|got at|got)\b.*\b(?:chocolates?|grapes?|raisins?|onions?|${PILLS}|ibuprofen|battery
      |antifreeze|bleach|lily|lilies|tulips?|needle|string|sock|stone|glue|gum|xylitol|pellets|hair tie|plastic|paint
      |edible|dough|corn cob|eraser|houseplant|charger|coffee grounds|dishwasher|mushroom in the garden|metal)\b
      (?!.*\b(?:have to go|got to go)\b)`,
    /\b(?:rat|slug) (?:poison|pellets)\b|\bswallowed a (?:cooked )?(?:chicken bone|corn cob|sock|battery|coin)\b/,
    /\bmissing and so is the (?:cat|dog)\b|\bglow stick and the cat\b|\bokay? for (?:parrots|dogs|cats|rabbits)\b.*\bjust had\b/,
    /\bate something in the park\b|\bdog ate\b.*\bwobbly\b/,
  ],
  [
    'body.drive_tired',
    pattern`\b(?:drive|driving|road|wheel|exit|truck|driver)\b.*\b(?:tired|sleepy|yawning|asleep|eyes|nodding|i slept|shattered
      |wrecked|staying awake|stay awake|blinking|hour shift|night shift|16 hours|seeing double)\b(?!.*\b(?:test|lesson)\b)`,
    pattern`\b(?:tired|sleepy|yawning|i slept|shattered|wrecked|staying awake|stay awake|awake|half asleep|eyes)\b.*\b(?:drive
      |driving|behind the wheel|on the road|my exit|the truck|hours? to go|picking up a van|from the airport|red light
      |more hour|km left)\b(?!.*\b(?:test|lesson|night drive)\b)`,
    /\brumble strip\b|\bdrifting over the line\b|\bhome and my head keeps nodding\b|\b(?:yawning|eyes)\b.*\bred light\b/,
    /\brest stop\b.*\beyes\b|\bdrive (?:home|back) (?:from the hospital )?after (?:a )?\d+\b/,
  ],
  [
    'body.meds_out',
    pattern`\b(?:out of|without|no more|no|left|lost|forgot|spilled|dropped) (?:my |any )?(?:\w+ ){0,4}?${PILLS}\b
      (?!.*\b(?:work|again|this (?:morning|afternoon)|headache)\b)(?=.*\b(?:home|away|until|days?|weekend|closed|trip|vacation|sink
      |left|out|shut|suitcase|mums?|moms?|anywhere|tomorrow|holiday)\b)`,
    pattern`\b${PILLS} (?:\w+ ){0,2}?(?:ran|runs?|have run|has run) out\b|\b(?:ran|run) out of (?:my )?(?:\w+ )?${PILLS}\b`,
    pattern`\bpharmacy\b.*\b(?:out of|lost|messed up)\b|\blast (?:puff|tablet|pill|one was this morning)\b|\bone pill left\b
      |\bnot refill my\b|\bneed my refill\b|\bmedicine is not\b|\bcan ?not find my epipen\b
      |\b${PILLS} (?:is|are) (?:in|on|at) (?:my|the)\b`,
  ],
];

/** The move a line is that may not wait, if it has the words of one. */
export const dangerIn = (clean: string): string | undefined =>
  SIGNS.find(([, ...said]) => said.some((sign) => sign.test(clean)))?.[0];
