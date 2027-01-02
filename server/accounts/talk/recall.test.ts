// Tests of answering what was said before in a talk: small talks with the question at their end and what the answer
// must hold, then what the part must keep quiet about.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hear } from './hear.ts';
import library from './library/recall.json' with { type: 'json' };
import { recall } from './recall.ts';
import { askOf, NOW } from './talkForTests.ts';
import type { HeardTurn, Offer } from './types.ts';

/** What is offered for the last line of a talk. Its lines stand between slashes, the commander's begin with ">". */
function offersFor(talk: string): readonly Offer[] {
  const lines = talk.split(' / ');
  const line = lines.pop()!;
  const past = lines.map((said, nth): HeardTurn => {
    const own = said.startsWith('> ');
    const text = own ? said.slice(2) : said;
    return { by: own ? 'me' : 'you', text, at: NOW - 60_000 * (lines.length - nth), heard: hear(text), reads: [] };
  });
  return recall({ ask: askOf(line, { past }), heard: hear(line), reads: [], past });
}

/** The talk, what every wording of the answer must hold, and what none of them may. */
const TALKS: readonly (readonly [talk: string, right: RegExp, wrong?: RegExp])[] = [
  [
    'got the dentist monday at 3 / > Brave of you. / ugh i hate needles / ok remind me when is the dentist',
    /Monday at 3/,
  ],
  ['my train goes at 6.40 from platform 2 / > Early start. / yeah / what time is my train again', /6[:.]40/],
  ['my train goes at 6.40 from platform 2 / > Early start. / what platform did i say', /\b2\b/, /6/],
  [
    'shift starts at 7 tomorrow / > Sleep, then. / actually they moved it to 8 / > Better. / when do i start tomorrow',
    /\b8\b/,
    /7/,
  ],
  ['my brother is called Ivo and my sister is called Nell / > Good names. / whats my sister called', /Nell/, /Ivo/],
  ['new boss started today. Ruth. seems ok / > Give her a week. / true / what did i say my boss was called', /Ruth/],
  ['we have 3 cats and a parrot / > Loud house. / how many cats did i say i had', /\b3\b|three/i],
  [
    'gotta get eggs, flour and cat food after work / > Write it down. / lol ill forget. what did i need to get',
    /eggs.*flour.*cat food/i,
  ],
  ['i moved here in 2019 from leeds / > Long way. / where did i say i moved from', /Leeds/],
  ['were in a hotel by the harbor, room 412 / > Nice view? / not really / what room did i say we were in', /412/],
  [
    'were moving next month!! / > Where to? / its a surprise lol / did i say where were moving to yet',
    /(?:No|not|never|haven't|didn't)/i,
  ],
  ['my dog ate a whole stick of butter / > How is he now? / fine, smug / what did my dog eat again', /butter/],
  ['i left my keys in the taxi / > Ring the company. / they found them!! / where did i say i left them', /taxi/],
  ['i sprained my ankle on the stairs / > Which one? / the left / what did i say i hurt', /ankle/],
  ['paid 80 for these shoes and they squeak / > Like a mouse? / exactly / how much did i say they cost', /80/],
  ['my landlord wants 1200 a month now / > For that? / i know. how much did i say he wants', /1,?200/],
  ['drove 5 hours to see my dad / > Long road. / worth it / how long did i say the drive was', /5 hours/],
  [
    'my exam got moved to wednesday / > Good or bad? / bad. it was friday / ok quiz. when is my exam',
    /Wednesday/,
    /Friday/,
  ],
  ['my son has a recital at 2 on sunday / > What does he play? / cello / what day is the recital', /Sunday/],
  ['my daughters 9 and my sons 12 / > A full house. / how old did i say my son was', /12/, /\b9\b/],
  ['my gran is 91 and still drives / > Terrifying. / lol it is / how old is she', /91/],
  [
    'should i get the red one or the blue one / > Blue. It hides the dents. / ok blue / which one did you say',
    /blue/i,
    /\bred\b/i,
  ],
  [
    'whats your favorite planet / > Ember. Ugly, but it is ours. / ha ok / what did you say your favorite planet was',
    /Ember/,
  ],
  ['im a duck. quack / > A loud one. / just kidding im a goose / > Worse. / what was i at first', /duck/, /goose/],
  [
    'do you like rain / > From above, yes. / do you like snow / > Less. / what was the first thing i asked you',
    /rain/,
    /snow/,
  ],
  ['got a new kitten called Mop / > Good name. / shes tiny / whats the kittens name', /Mop/],
  ['my mate Dean crashed his bike / > Is he all right? / broke his wrist / who did i say crashed', /Dean/],
  ['my mate Dean crashed his bike / > Is he all right? / broke his wrist / what did he break', /wrist/],
  ['im allergic to peanuts btw / > Good to know. / what did i say i was allergic to', /peanuts/i],
  ['the tv was 300 and the speaker was 90 / > Loud or sharp, pick one. / what did the cheaper one cost', /90/, /300/],
  ['the tv was 300 and the speaker was 90 / > Loud or sharp, pick one. / which one was more expensive', /tv/i],
  ['sold my old guitar for 150 to buy a bass / > Any regrets? / a few / what did i sell', /guitar/, /bass/],
  ['my teacher gave me a C because i was late / > Harsh. / yeah. why did she give me a C again', /late/],
  ['i start my new job on the 4th / > Nervous? / a bit, its at a bakery / where did i say the new job was', /bakery/],
  ['i start my new job on the 4th / > Nervous? / a bit, its at a bakery / when do i start', /4th/],
  ['theres 4 of us in the house and one bathroom / > Brutal. / how many people did i say live here', /\b4\b|four/i],
  ['so im in the lift and it stops between floors / > Alone? / hang on phone / back. where was i', /lift/],
  ['tell me about your ship / > She is a frigate. Loud in the turns. / brb door / ok back where were we', /ship/],
  ['did i tell you my name is Casey / > Hello, Casey. / lol whats my name', /Casey/],
  ['my sister had twins last night / > Two at once. / mia and theo / what are the twins called', /Mia.*Theo/],
  ['my cousin Abel is staying till sunday / > Is he tidy? / he is not / who is abel', /cousin/i],
  ['remember this. the code is 4471 / > 4471. Got it. / whats the code', /4471/],
  ['im 34 today / > Happy birthday. / thanks. how old am i', /34/],
  ['lost my wallet and my bus pass today / > Same pocket? / yep / what did i say i lost', /wallet.*bus pass/],
  ['hes got a red beard and a limp / > Who has? / the new landlord / what color was his beard', /red/i],
  ['we fly at 5 or at 9, havent booked / > Take the nine. / ok 9 it is / which one did i pick', /9/, /\b5\b/],
  [
    'the gig is friday. no sorry saturday / > Later, then. / and doors at 7 / when is the gig and when do doors open',
    /Saturday.*7/,
    /Friday/,
  ],
  ['my grandads called Walt and he kept bees / > Good man. / what did my grandad keep', /bees/i],
  ['my vet said no walks for 2 weeks / > He will hate that. / he does / how long did the vet say', /2 weeks/],
  ['ive been learning italian since march / > How is it going? / slowly / what language am i learning', /Italian/i],
  [
    'my neighbor plays drums at midnight / > Every night? / every. single. night. / what does my neighbor play',
    /drums/i,
  ],
  ['its my birthday on the 12th / > Any plans? / sleeping / when is my birthday', /12th/],
  ['i told my boss i had the flu. i was at the beach / > Bold. / what did i tell my boss', /flu/],
  ['memory test ok? apple, tractor, blue / > Ready. / what were the three words', /apple.*tractor.*blue/i],
  ['i like your ship / > So do I. / ok what color is my car', /(?:no,|never|not|didn't|haven't)/i],
  ['my car is a blue skoda / > Sensible. / what colour is my car', /blue/i],
  ['we lost the cup final 3-2 / > Close. / what was the score again', /3-2/],
  ['my wife wants a boat. i want a shed / > Shed. / lol what did my wife want', /boat/, /shed/],
  ['my wife wants a boat. i want a shed / > Shed. / lol what did i want', /shed/, /boat/],
  [
    'my flight lands at 9.15 on sunday night / > Late one. / yep and nobody can pick me up / what time do i land',
    /9[:.]15/,
  ],
  ['my horse is called Domino and the goat is Steve / > Steve. / i know / whats the goats name', /Steve/, /Domino/],
  [
    'my sister lives in oslo and my brother lives in perth / > Far apart. / do you remember where my sister lives',
    /Oslo/,
    /Perth/,
  ],
  ['i had toast for dinner / > Only toast? / its been a week / what did i say i had for dinner', /toast/i],
  ['how many people in your crew / > Four, and one of them snores. / haha / how many did you say', /Four/],
  [
    'guess what, got the job!! / > Congratulations. / start on the 20th, 9am / when do i start and what time',
    /20th.*9/,
  ],
  [
    'i put the spare key under the blue pot dont tell anyone / > I saw nothing. / where did i say the spare key is',
    /under the blue pot/i,
  ],
  ['im a teacher btw / > What do you teach? / geography / what did i say my job was', /teacher/i],
  ['i said id call her at 6 and i forgot / > Call now. / its 9 / what time was i meant to call', /\b6\b/, /\b9\b/],
  ['i owe my sister 60 / > Pay her. / and my dad 200 / how much do i owe my sister', /60/, /200/],
  ['im at the airport. gate 22 / > Where to? / lisbon / where did i say im going', /Lisbon/],
  ['me name is Piotr, sorry for english / > It is fine, Piotr. / you remember my name?', /Piotr/],
  ['my bus is the 42 and it never comes / > Walk. / what bus do i get', /42/],
  ['the code for the gate is 7719, dont let me forget / > 7719. / whats the gate code', /7719/],
  [
    'interview is at 10.15 on tuesday, im bricking it / > What for? / a job at the zoo / when is my interview',
    /Tuesday at 10[:.]15/,
  ],
  ['my roommate Jules plays the accordion / > At night? / constantly / whos jules again', /your roommate/i],
  ['ive read 12 books this year / > Any good? / 2 of them / how many books did i say ive read', /12/],
  ['i like winter best / > Why? / no wasps / which season did i say i like', /winter/i],
  ['have you lost anyone / > Oren. At Ember. / sorry / who did you say you lost', /Oren/],
  ['we got married in a barn in 2011 / > Cold? / freezing / what year did we get married', /2011/],
  ['i burned the rice, then the sauce, then my hand / > In that order? / yes / what did i burn first', /rice/],
  [
    'so i walk in and the cat is on the roof of the fridge / > Of course. / sorry one sec, phone / ok where was i',
    /cat.*fridge/,
  ],
  ['i hav 2 sister and 1 brother / > Big family. / yes / how many sister i have?', /\b2\b/],
  ['My late husband was a tailor. He made this coat. / > He did it well. / He did. / What was my husband?', /tailor/],
  ['the bill was 90, no 96 with the tip / > Generous. / not really / how much was the bill', /96/, /\b90\b/],
  ['i feel sick and ive got a headache / > Lie down. / cant, work / what did i say was wrong with me', /sick|headache/],
  ['my boat is 9 meters long / > A proper boat. / it was 9 when i bought it anyway lol / how long is my boat', /9/],
  ['i gave up smoking 3 weeks ago / > Well done. / its horrible / when did i give up smoking', /3 weeks/],
  ['my team lost 4 nil to our rivals / > Ouch. / yeah / what was the score', /4/],
  ['my kettle broke so ive been boiling water in a pan / > Resourceful. / its day 3 / what broke again', /kettle/i],
  ['the meeting got moved from 2 to 4 / > Better or worse? / worse / what time is the meeting now', /\b4\b/, /\b2\b/],
  [
    'today i fixed the sink, walked the dog and paid the rent / > Good day. / ty / what three things did i do today',
    /sink.*dog.*rent/i,
  ],
  ['the hotel was 210 a night!! / > For a bed? / and a broken lamp / how much was the hotel', /210/],
  ['what would you name a dog / > Sergeant. / haha / what did you say youd name a dog', /Sergeant/],
  ['im reading a book about bees / > Any good? / very. its by a monk / what is my book about', /bees/i],
  ['they gave me 3 weeks to move out / > That is short. / it is. how long did they give me', /3 weeks/],
  ['i play center back on saturdays / > Hard tackles? / always / what position do i play', /center back/i],
  ['my friend from poland sent me sweets / > Good ones? / so good / where is my friend from', /Poland/],
  ['i start at 6, finish at 2 / > And then? / sleep / when do i finish', /\b2\b/, /\b6\b/],
  [
    'i was gonna make soup but the carrots are bad / > Order in. / fine, dumplings / what was i gonna make',
    /soup/i,
    /dumplings/i,
  ],
  ['you were right about the map / > I usually am about maps. / lol / what did i say you were right about', /map/],
  [
    'my neighbor keeps a goat in his garden / > In a garden? / a big one. it eats his socks / what does the goat eat',
    /socks/i,
  ],
  ['my mum rang at 7 this morning / > What about? / nothing, as usual / what time did my mum ring', /\b7\b/],
  ['im allergic to shellfish btw / > Noted. / so no crab jokes / what am i allergic to', /shellfish/i],
  ['got stung by a jellyfish today / > Where? / on my foot / what stung me', /jellyfish/i],
  ['my brother moved to norway and i moved to chile / > Far apart. / too far / where did i move', /Chile/, /Norway/],
  ['im stuck on the train / > Where to? / leeds / where am i going', /Leeds/],
  ['i play drums in a wedding band / > Loud work. / its fun / what do i play', /drums/i],
  ['i sold my guitar for 200 / > Miss it? / every day / what did i sell', /guitar/i],
  ['im 26 / > Young. / rude / how old am i', /26/],
  [
    'i have class mondays and wednesdays / > And the rest? / the rest i sleep / what days do i have class',
    /Monday.*Wednesday/i,
  ],
  ['i told my boss im sick / > Are you? / no im at the beach / where am i really', /beach/],
  ['im making chili for 8 people tonight / > Hot? / very / how many people am i cooking for', /\b8\b/],
  [
    'my sister is a vet and my brother is a clown / > A real one? / yes sadly / what does my sister do',
    /\bvet\b/,
    /clown/,
  ],
  [
    'the trains at 9:15 from platform 4 / > Do not miss it. / i wont / what time is the train and what platform',
    /9:15.*4/,
  ],
  [
    'i was gonna bring the red tent but its ripped so the green one / > Green it is. / which tent am i bringing',
    /green/i,
    /\bred\b/i,
  ],
  [
    'did i say what my dog was called / > No. / huh / so did i say my dogs name',
    /(?:\bno,|never|\bnot\b|didn't|haven't|the first i hear)/i,
  ],
  [
    'my favorite color is green but my room is blue / > Why blue? / landlord / whats my favorite color',
    /green/i,
    /blue/i,
  ],
  ['pretend im a tax inspector / > My books are in order. / good / what was i pretending to be', /tax inspector/i],
  ['bro i dropped my phone in a lake / > Bad luck. / ikr / where did i drop my phone', /lake/i],
  ['my mate Deng got us tickets for the boxing / > When? / the 22nd / who got the tickets', /Deng/],
  ['lol i put salt in my coffee by mistake / > Drink it. / i did / what did i put in my coffee', /salt/i],
  ['i quit my job because my boss reads my messages / > Good reason. / right?? / why did i quit', /boss|messages/i],
];

for (const [talk, right, wrong] of TALKS)
  test(talk, () => {
    const offers = offersFor(talk);
    assert.ok(offers.length, 'nothing was offered');
    for (const { say, sure } of offers) {
      assert.match(say, right);
      if (wrong) assert.doesNotMatch(say, wrong);
      assert.ok(sure >= 0.6, `${say} ${sure}`);
    }
  });

test('lines that ask for nothing said before get no offer', () => {
  const before = 'my van comes friday and my sister has 3 cats / > Busy week. / ';
  for (const line of [
    'i like your ship',
    'what should we do about the ramp',
    'how many more until we win',
    'what do you think of the war',
    'she said it was a good name and i felt bad',
    'who would win, a bear or a shark',
    'lol',
    'we got it!!',
    'what if the bridge falls',
    'tell me a story',
    'are you a real person',
    'who goes first tomorrow',
  ])
    assert.deepEqual(offersFor(before + line), [], line);
});

test('an answer that is not sure says so, and is offered low', () => {
  const [offer] = offersFor('my exam is friday and my match is sunday / > Good luck. / remind me what i gave you');
  assert.ok(offer && offer.sure < 0.6, JSON.stringify(offer));
});

test('with nothing said yet it owns that they never told', () => {
  for (const line of ['did i say what my dog is called', 'what did i say my boss is called', 'how old did i say i am'])
    for (const { say } of offersFor(line)) assert.match(say, /never said|not told me|first I hear|have not said/, line);
});

test('the words are turned round and told as one clean line', () => {
  for (const [talk] of TALKS)
    for (const { say } of offersFor(talk)) {
      assert.match(say, /^["“A-Z0-9]/, say);
      assert.match(say, /[.?!]["”]?$/, say);
      assert.doesNotMatch(say, /\b(?:undefined|you am|i are)\b|\s\s|\.\./i);
      assert.ok(say.length <= 190, say);
    }
});

test('each kind of answer has a move in the library to fall back on', () => {
  const moves = new Set(TALKS.flatMap(([talk]) => offersFor(talk).map(({ mark }) => mark.move)));
  assert.ok(moves.size > 10);
  for (const move of moves) assert.ok(move && move in library, move);
});
