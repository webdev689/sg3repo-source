// Every move there is and the replies to it, by name: one line here for each domain's file in `library/`.
import after from './library/after.json' with { type: 'json' };
import body from './library/body.json' with { type: 'json' };
import bye from './library/bye.json' with { type: 'json' };
import deeds from './library/deeds.json' with { type: 'json' };
import facts from './library/facts.json' with { type: 'json' };
import family from './library/family.json' with { type: 'json' };
import fight from './library/fight.json' with { type: 'json' };
import food from './library/food.json' with { type: 'json' };
import gear from './library/gear.json' with { type: 'json' };
import hard from './library/hard.json' with { type: 'json' };
import hello from './library/hello.json' with { type: 'json' };
import hobby from './library/hobby.json' with { type: 'json' };
import home from './library/home.json' with { type: 'json' };
import job from './library/job.json' with { type: 'json' };
import joy from './library/joy.json' with { type: 'json' };
import life from './library/life.json' with { type: 'json' };
import people from './library/people.json' with { type: 'json' };
import pets from './library/pets.json' with { type: 'json' };
import plan from './library/plan.json' with { type: 'json' };
import play from './library/play.json' with { type: 'json' };
import quiz from './library/quiz.json' with { type: 'json' };
import react from './library/react.json' with { type: 'json' };
import real from './library/real.json' with { type: 'json' };
import recall from './library/recall.json' with { type: 'json' };
import self from './library/self.json' with { type: 'json' };
import short from './library/short.json' with { type: 'json' };
import start from './library/start.json' with { type: 'json' };
import states from './library/states.json' with { type: 'json' };
import tales from './library/tales.json' with { type: 'json' };
import things from './library/things.json' with { type: 'json' };
import war from './library/war.json' with { type: 'json' };
import work from './library/work.json' with { type: 'json' };
import type { Move } from './types.ts';

export type Moves = ReadonlyMap<string, Move>;

const domains = [
  after,
  body,
  bye,
  deeds,
  facts,
  family,
  fight,
  food,
  gear,
  hard,
  hello,
  hobby,
  home,
  job,
  joy,
  life,
  people,
  pets,
  plan,
  play,
  quiz,
  react,
  real,
  recall,
  self,
  short,
  start,
  states,
  tales,
  things,
  war,
  work,
];

export const MOVES = new Map(domains.flatMap((domain) => Object.entries(domain))) as unknown as Moves;
