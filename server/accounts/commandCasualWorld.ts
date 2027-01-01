// A small world model for conversation. Each entry gives a kind, an affordance, a
// complication, and an image. They describe a class of things, never a whole prompt.
// Unknown words remain usable as topics but never acquire made-up definitions.
import { roll, seedOf } from './commandTemper.ts';

const classes = [
  [
    'drink',
    /\b(coffees?|teas?|lemonade|soda|juice|milk|cocoa|espresso|water|smoothies?|latte|cold brew|cider)\b/,
    'pour a cup',
    'washing up',
    'two mugs and one good seat',
    'a warm cup',
  ],
  [
    'food',
    /\b(cheese|bread|fries|toasts?|nuts|salad|butter|salt|crackers?|chips|bacon|chicken|eggs?|sandwich(?:es)?|hot ?dogs?|pizzas?|hamburgers?|burgers?|steaks?|tacos?|candy|chocolate|ice cream|pie|cake|soup|burritos?|sushi|pasta|noodles?|cookies?|potatoes|ramen|fruit|pickles?|tomatoes|pancakes?|snacks?|popcorn|apples?|bananas?|food|dinner|breakfast|lunch|cheeseburgers?)\b/,
    'split it with the crew',
    'who gets the last bite',
    'an empty plate and a full table',
    'something to eat',
  ],
  [
    'animal',
    /\b(dogs?|cats?|ducks?|chickens?|birds?|bees?|jellyfish|seals?|koalas?|moths?|fox(?:es)?|flamingos?|bats?|elephants?|beetles?|lemurs?|alpacas?|giraffes?|pandas?|fishes?|fish|whales?|worms?|snakes?|raccoons?|sharks?|wolves|wolf|crabs?|frogs?|mice|mouse|dragons?|owls?|ants?|penguins?|octop(?:us|i|uses)|rabbits?|bunn(?:y|ies)|dolphins?|bears?|camels?|otters?|aliens?|horses?|horsies|cows?|crows?|pigs?|pupp(?:y|ies)|kittens?|lizards?|pets?|squirrels?|goose|geese|insects?|spiders?|pigeons?|monkeys?|dinosaurs?|slugs?|snails?|animals?|turtles?|ferrets?)\b/,
    'leave the door open',
    'finding enough food',
    'a trail of crumbs ending at my door',
    'a lost dog',
  ],
  [
    'weather',
    /\b(thunder(?:storms?)?|rain(?:ing|y|s)?|snow(?:ing|y)?|clouds?|weather|storms?|sunshine|sunny|winds?|fog|mist|lightning|breeze|hurricanes?|hail|tornado(?:es)?|rainbows?)\b/,
    'watch from the doorway',
    'getting back dry',
    'drops racing down the glass',
    'a storm',
  ],
  [
    'space',
    /\b(planets?|moons?|stars?|orb(it|ital)|space|black holes?|sun|mars|earth|raum|sky|gravity|galax(?:y|ies)|universes?|cosmos|asteroids?|comets?|nebulae?|infinity|starlight|worlds?|sunsets?|sunrise|darkness)\b/,
    'go out for a better look',
    'finding the way home',
    'a speck of light off the bow',
    'a distant moon',
  ],
  [
    'outdoors',
    /\b(hills?|woods?|beach(?:es)?|gardens?|oceans?|lakes?|sand|rivers?|forests?|seas?|waves?|flowers?|trees?|plants?|leaves|mountains?|cliffs?|grass|stones?|rocks?|dirt|deserts?|nature|trails?|islands?|fields?|waterfalls?|hiking|camping|gardening|kayaking|skiing|fishing|climbing|swimming|biking)\b/,
    'walk until it gets dark',
    'getting the mud off',
    'one boot print and no way back',
    'the open sea',
  ],
  [
    'sound',
    /\b(sound|silence|music|singing|voices?|noise|echo(?:es)?|tunes?|guitars?|songs?|radio|bells?|rhythms?|bands?|piano|beats?|whistl(?:e|ing)|drums?|bass|rock and roll|jazz|rap|metal)\b/,
    'turn off the engines and listen',
    'getting it out of my head',
    'a second voice in the quiet',
    'an old tune',
  ],
  [
    'mind',
    /\b(minds?|ideas?|dreams?|nightmares?|hope|souls?|thoughts?|fears?|beliefs?|wisdom|imagination|anger|secrets?|truth|lies|luck|love|hate|happiness|death|life|hunger|memories|memory|meaning|reality|faith|consciousness|fate|destiny|free will|ghosts?|spirits?|regrets?|feelings?|sleep|purpose|trust|pain|friendship|forgiveness|peace)\b/,
    'sit with it a while',
    'knowing when to let go',
    'a face I almost recognize',
    'a half-remembered dream',
  ],
  [
    'time',
    /\b(time|years?|tomorrow|yesterday|minutes?|hours?|clocks?|centur(?:y|ies)|seconds?|days?|mornings?|nights?|midnight|future|past|present|forever|history|eternity)\b/,
    'wait for the right moment',
    'knowing when to stop',
    'a clock without hands',
    'a borrowed hour',
  ],
  [
    'art',
    /\b(stories|story|books?|poems?|art|shows?|paintings?|colors?|films?|movies?|scenes?|jokes?|dreaming|pictures?|drawings?|writing|photos?|names?|games?|poetry|comic[s]?|cartoons?|fiction)\b/,
    'make up my own ending',
    'knowing when it’s done',
    'a blank page beside a window',
    'an unfinished story',
  ],
  [
    'people',
    /\b(famil(?:y|ies)|people|humans?|men|women|person|kids?|children|child|father|mother|bab(?:y|ies)|sisters?|brothers?|parents?|dad|mom|pals?|friends?|crews?|cousins?|uncles?|aunts?|neighbors?|partners?|wife|husband|girlfriend|boyfriend|grandma|grandpa|companions?|roommate[s]?)\b/,
    'save a seat for everyone',
    'getting everybody to agree',
    'an extra chair at the table',
    'an old friend',
  ],
  [
    'device',
    /\b(robots?|machines?|toasters?|vessels?|ships?|trains?|trucks?|cars?|buses|engines?|tools?|computers?|phones?|wheels?|motors?|clones?|lasers?|drones?|satellites?|rockets?|batteries|battery|lights?|mirrors?|refrigerators?|fridges?|doors?|windows?|cameras?|keys?|elevators?|buttons?|weapons?)\b/,
    'take a look inside',
    'putting the pieces back',
    'three spare screws and a blinking light',
    'a broken compass',
  ],
  [
    'place',
    /\b(home|work|jobs?|school|shops?|cities|city|towns?|offices?|tables?|bunk[s]?|rooms?|houses?|building[s]?|streets?|ships?|castles?|schools?|parks?|beds?|bedsides?|neighborhoods?|farms?|stores?|places?|restaurants?|boats?|bars?)\b/,
    'walk around a bit',
    'getting there before dark',
    'a light left on in the window',
    'a quiet street',
  ],
  [
    'color',
    /\b(?:blues?|red|green|black|white|purple|orange|yellow|gold|amber|silver|gray|grey|pink|violet|lavender|magenta|turquoise|indigo|lilac|crimson|maroon)\b/,
    'paint the whole hull',
    'getting the shade right',
    'the last bit of light before nightfall',
    'a can of paint',
  ],
  [
    'thing',
    /$^/,
    'find out what happens next',
    'explaining it afterward',
    'a question nobody wanted to answer',
    'a missing key',
  ],
] as const;

export function domain(topic: string) {
  const [kind, , use, cost, image, standIn] = classes.find((row) => row[1].test(topic)) ?? classes.at(-1)!;
  return { kind, use, cost, image, standIn };
}
export const upper = (text: string) => text[0]!.toUpperCase() + text.slice(1);
export const plural = (text: string) =>
  /\b(people|mice|children|wolves|geese|men|women)$/.test(text) ||
  (/s$/.test(text) && !/(us|ss|is|news|series|physics|mars|cosmos|glass|space|ness|always)$/.test(text));
export const article = (text: string) => (/^[aeiou]/.test(text) ? 'an ' : 'a ');
export function thing(topic: string) {
  const kind = domain(topic).kind;
  if (
    /^(the|a|an|some|my|your|our|this|that|these|those|no|all|every|two|three|four|\d+)\b/.test(topic) ||
    plural(topic)
  )
    return topic;
  if (kind === 'color' && !topic.includes(' ')) return topic;
  if (/^(raum|mars|earth)$/.test(topic)) return upper(topic);
  if (/^(sky|moon|sun|ocean|sea|past|future|universe|world|cosmos|dark|earth|earth's moon)$/.test(topic))
    return 'the ' + topic;
  if (
    /^(home|work|school|bed|sand|grass|nature|dirt|art|writing|poetry|starlight|space|gravity|sunlight|sunshine|family|time|midnight|tomorrow|yesterday|rain|snow|ice|fog|mist|weather|thunder|lightning|wind)$/.test(
      topic,
    )
  )
    return topic;
  if (
    /^(mind|drink|food|sound|thing)$/.test(kind) &&
    !/\b(burger|hot dog|shadow|echo|map|clock|cup of tea|sandwich|apple|banana|cookie|taco|joke|idea|thought|dream|secret|song|guitar|soul|ghost|name|chair|table|hat|house|ball|cup|mug|shoe|rock|box|pencil|spoon|sock)$/.test(
      topic,
    )
  )
    return topic;
  return article(topic) + topic;
}

export function salt(text: string) {
  let hash = 19;
  for (const letter of text) hash = Math.imul(hash, 31) + letter.charCodeAt(0);
  return roll(hash);
}
export function cast(id: number, turn: number) {
  const seed = seedOf(id);
  const pick = (key: string, ...options: string[]) => options[roll(seed + salt(key) + turn * 397) % options.length]!;
  const steady = (key: string, ...options: string[]) => options[roll(seed + salt(key)) % options.length]!;
  const role = steady('part', 'repair', 'brave', 'curious', 'people', 'quiet', 'dry');
  const appetite = (topic: string) => roll(seed ^ salt(topic.replace(/^(?:the|an?) /, '').replace(/s$/, '')));
  return { pick, steady, role, appetite };
}
export type Voice = ReturnType<typeof cast>;

// The camera, actor and obstacle are chosen separately. A second turn advances
// the same events from the same seed. Nothing here becomes a memory of a real drop.
export function scene(voice: Voice, topic: string, part: number) {
  const { steady } = voice;
  const place = steady(
    'place' + topic,
    'an empty station',
    'the last train home',
    'a supply ship',
    'a closed market',
    'a moon with no name',
    'a flooded archive',
    'a forgotten landing pad',
  );
  const actor = steady(
    'actor' + topic,
    'a cook',
    'a pilot',
    'a kid with a map',
    'a tired courier',
    'a watchmaker',
    'a stranger in a raincoat',
    'a mechanic',
    'a man with six watches',
  );
  const image = domain(topic).image;
  const object = thing(topic);
  const future = steady('ending' + topic, 'tomorrow', 'a year from now', 'next Tuesday', 'three winters from now');
  const event = steady('twist' + topic, 'a receipt', 'a postcard', 'a warning', 'a ticket', 'an invitation');
  const pronoun = 'The ' + actor.replace(/^a (?:tired )?/, '').split(' ')[0]!;
  const ending = steady(
    'beat' + topic,
    'The handwriting was mine.',
    'Somebody had already signed my name.',
    'It had been folded into a tiny boat.',
    'It was addressed to me.',
  );
  switch (part) {
    case 0:
      return (
        'Picture ' +
        place +
        '. ' +
        upper(actor) +
        ' walks in looking for ' +
        object +
        '. They’re carrying ' +
        event +
        ' dated ' +
        future +
        '.'
      );
    case 1:
      return (
        pronoun +
        ' turns it over. There’s a drawing of ' +
        image +
        ' and a note. “When you find ' +
        object +
        ', follow the lights.”'
      );
    case 2:
      return 'Every light goes out except one. Right under the door. ' + pronoun + ' reads the note again. ' + ending;
    default:
      return 'That’s where I’d end it. Unless you want to open the door?';
  }
}
