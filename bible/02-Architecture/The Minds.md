---
type: system
status: live
code:
  - crates/mind
  - crates/mind-wasm
  - crates/mission/src/squad/wits.rs
  - crates/mission/src/squad/wits
  - shared/minds
  - server/accounts/minds
  - server/accounts/migrations/0034_command_minds.sql
  - server/rooms/missionMinds.ts
---
# The Minds

Every AI commander, every Union and the war itself has a mind of its own, and all of them live by one law: **guess what
comes next, be surprised, and change**. Nobody wrote down whom a commander trusts, what they fear or whom they miss.
It comes of what happened to them ([[One Mind at Every Scale, Out of One Law]]).

## The law

A mind is told what is so now (its **cues**) and what may be done (the **acts**). For each act it guesses three things:
the harm, the gain, and how its own people fare. Then something happens, and how far the guess was off is its surprise.

- **Every cue has its own record.** Each pair of an act and a cue (a link) holds what it promises, how unsure the mind
  is of it, and how far off it usually is. What was least sure takes most of the blame.
- **A shock opens what was certain.** Somebody who never let it down shakes it when they do: after forty good deeds one
  failure takes most of the trust, and about ten good deeds bring most of it back.
- **Two things together** that mean something only as a pair become an idea of the mind's own.
- **It remembers what surprised it**, at most 24 moments, and goes over them again at night. What it has gone over
  becomes belief, and old certainty goes soft.
- **It is small and it is bounded**: 512 links, 24 ideas, 24 moments. What says least makes room. It is arithmetic on
  numbers, not a language model, and it writes no code and no text.

| What a player sees | What it is |
|---|---|
| Fear | harm it sees coming |
| Trust | somebody it can foretell |
| Betrayal | being far off about somebody it was sure of |
| Curiosity | liking an act more while it is unsure what comes of it |
| Loss | still expecting somebody who is gone: they look after the place where a dead friend stood |
| Habit | staying at what it is doing |

A **nature** says how much each of the three matters to somebody, and how open, curious and steady they are. It comes
from the commander's trait and temperament and never changes, so two who live through the same make something else of
it.

## The same mind at every scale

| Whose | Cues | Acts |
|---|---|---|
| A commander in a fight | their wounds and ammo, the enemy and how near, who stands by them and who is missing | go on, press, fall back, take cover, flank, close up, stand, help, shield |
| The squad as one | the same for all of them together | go on, gather, charge, give ground |
| A commander about others | who it is, and what is going on | they come to help, they push, they give ground, where they stand |
| A commander's career | the kind of mission, how hard, where, against whom, with whom | fly, keep a promise |
| A Union | the front, the enemy, the planet, the other Union | rally, fly together |
| The war | the planet, who attacks, how far it has gone | how a front moves |
| The Lattice | the region it may strike | strike there; built and switched off ([[#What is switched off]]) |

A squad settles what it is about by what its members guess between them, the surer one counting for more. Nobody is
bound by it: it only makes what suits it look a little better to each.

## A life

1. **Born.** A commander's mind starts from the instinct (`crates/mind/src/instinct.txt`): what practice missions taught
   ([[Schooling the Minds]]). An apprentice also gets their mentor's lessons, never the mentor's memories.
2. **Sent down.** For a mission the accounts send the mind with the squad. People are only seats there: no account and
   no name goes with it. The page and the room step it with the rules, to the bit ([[The Rules Agree to the Bit]]).
3. **Lived.** They choose, see what comes of it, and learn on the spot. Orders, first aid and a player's marks come
   before anything a mind would like.
4. **Home.** The room sends the changed mind back once, and the accounts put everybody's own number in place of the
   seats.
5. **Told.** They tell the one peer they think most of what they have found, and their Union's own mind, which tells
   them its own way. Hearing counts less than living it.
6. **Night.** They go over what surprised them.

The accounts' hourly turn alone writes minds (`server/accounts/minds/turn.ts`), in one batch under one guard. A
commander who is on a mission is left alone until they are back. A turn wakes 300 commanders at most, so after hours in
which nobody turned it the next few turns make up for them, whoever is furthest behind first.

## What a mind can say

`server/accounts/minds/speaks.ts` opens a mind and gives back what it can truly say, as numbers and codes: why they did
something and what they would rather have done, what they fear, what they expect of you, whom they miss, what they are
good at, what changed. [[How AI Commanders Talk]] puts it into words.

## Privacy

- What a mind knows of a player is only how they fought beside it. It stays in the accounts, except on a mission: the
  room and the page of everybody on it then hold what the commanders there expect of each of them, by seat and with no
  name, and nothing of any other player. No screen shows it ([[What the Minds Still Need Settled]]).
- A mind knows a player by a number drawn from their account, never by their name.
- It is gone within hours of the account being deleted, after "forget everything about me" said to that commander, or
  after 180 days without a mission together. From a commander who is on a mission just then it is gone once they are
  back.
- The mind that came home from a mission stands in one report, and is taken out of it once the turn has read it.

## What is switched off

`shared/minds/live.ts` holds what would change the game for everybody, built and tested and not a part of it until the
owner says so ([[What the Minds Still Need Settled]]):

- **`lattice`**: the Lattice comes sooner for the regions where it has found that it does well.
- **`ageing`**: founders retire, and whoever leaves brings up an heir.

## Limits

- Only a commander who goes down with a player fights with their mind. A mission with no player on it stays a calculated
  result ([[AI Commanders Play for Real Whenever a Player Is With Them]]), from which they learn as from any other.
- A mission that starts between the turn's reading and its writing can lose that turn's lessons for whoever is on it.
- A mind written by newer rules than a room has is left at home, and its soldier fights without one.

Links: [[Friends and Companies]], [[The Rules]], [[The Room]], [[Accounts]], [[Schooling the Minds]],
[[How AI Commanders Talk]]
