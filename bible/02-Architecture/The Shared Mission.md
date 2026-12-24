---
type: system
status: live
code:
  - crates/company/src/lib.rs
  - crates/company/src/host.rs#Host
  - crates/company/src/page.rs#Page
  - crates/company/src/turn.rs
  - crates/mission/src/squad/company.rs
  - server/rooms/mission.ts#openMissionDoor
  - server/rooms/aftermath.ts
  - shared/rooms/rally.ts
  - client/src/net/squadLink.ts#SquadLink
  - client/src/rules/company.ts
  - client/src/game/sharedPlay.ts
---
# The Shared Mission

A Company of up to four goes down to one of [[Operations]]' missions together
([[The Intro Is Solo, Sol Court Holds 16, and Missions and a Vessel Hold Four]]). One room has the one run that counts,
and every page plays the same.

## What the player sees

- **At the pads** each of the Company has one, and the pads left over are shared out in turn, whoever leads first.
  Whoever leads chooses the mission, its difficulty and the landing; the rest see the same map as it changes. Everyone
  puts their own Starfarers on their own pads and readies up. Once all are ready there is a count of three that anyone
  can call off. A mission changed after that asks everyone again.
- **On the mission** every other commander has their name over them and on the squad's rows, with their health, how far
  off they are and whether they are away. Each gives orders to their own crew alone. Whoever is down is revived or
  carried by any of them, for one of the mission's shared revives, and each has their own orbital support, which
  the others see, hear and are hurt by ([[Ordnance]]).
- **The pause menu** takes the player's hands off their soldier and stops nothing: it says the mission is live.
- **A link that drops** leaves the player's soldier to act as a squadmate. The page joins again by itself and goes on
  from where the mission has got to; from the vessel, the pads offer to rejoin.
- **In Last Stand** a commander goes on at once as one of their own crew. Another's crew is theirs to take after 4 s,
  the time its own commander has to choose. The soldier of a commander who is away is anyone's to take.
- **Alone, or with no Company**, a mission is played in a room of its own, begun from the pads by the same count of
  three. The pause menu stops that one.
- **Leaving from the pause menu** leaves the player's Starfarers behind, so the menu asks first. A lost link does not.
- **At the end** the crew console has what became of each ([[The Crew Between Missions]]).

## How it works

- **The room** is `mission-<Company>`, or `solo-<account>` for a commander in none (`server/rooms/mission.ts`), beside
  the vessel's and with the same ticket and the same letting go of whoever left the Company ([[The Shared Vessel]],
  [[The Server]]). At the pads it takes each page's word, a `Say`, and tells every page how the Company stands, a
  `Rally`. It holds a page's word to its shape before it heeds any of it, and the names of soldiers are cleaned as
  usernames are.
- **A page says only which of its crew go.** The room asks the accounts who of that commander's crew is fit
  (`ForRooms.fitFor`, [[Accounts]]) as they come, and again, at most every 5 s, while they name somebody else. So who
  each is, their weapon, traits, drills, limbs, effects and rank are never a page's to say
  ([[Starfarers in the Field]]). One `Manifest` hands them to the room's run and to every page's.
- **The four pieces of ordnance each brings** are named at the pads too. Which are unlocked, and their ranks, come from
  the commander's own save (`flownFile`).
- **What the mission did** is the rules' own account of each soldier: how they got out, the damage, the times down, the
  kills and whom they brought up (`squad/toll.rs`, `Run::aftermath`). As the mission ends the room tells each
  commander's crew once (`aftermath.ts`, `ForRooms.flown`), and again after 1, 4, 15 and 60 s where the accounts do not
  answer. The mission's name keeps it from counting twice.
- **One run for four.** A run of the rules plays one player. The other commanders' soldiers are the squad's, each with
  what is theirs besides (`squad/company.rs`), and `Run::trade` puts each in the player's place for their turn of the
  tick. So every rule for a soldier alone is theirs too, and what nobody owns, the enemy and the jobs, goes once a tick.
- **Only turns cross**, never where anyone is or what they hit. A page sends what its commander holds each tick
  (`turn.rs`: only what changed, in a few bytes); the room takes one turn of each a tick, steps its run, and every
  other tick tells all of them what it took.
- **Two runs on a page** (`page.rs`). One takes only the turns the room took, so it comes out as the room's does. The
  other is a copy a moment ahead that has the player's newest turns too, and guesses that everyone else holds on. The
  page shows that one, so the player's own soldier moves on the press. Where a guess was wrong, the others are eased to
  their place, and no shot of theirs does harm in a guess.
- **The ground** is made from the planned mission by the room and by each page, from the same code, and each tells its
  mark. A page whose own came out otherwise is sent the room's.
- **Every 5 s** the room tells its run's fingerprint. A page whose run differs begins again from the start with all the
  turns, at most twice; after that it is let go.
- **Coming back.** The room keeps every turn since the start, in pieces of 2 s. A page that returns takes them as fast
  as it can while it goes on drawing.
- **Who is away.** A commander not heard from holds on for 0.2 s, stands still to 2 s, and then their soldier acts as a
  squadmate until they are heard again. A little spare is kept of each one's turns against a link that bunches them,
  as few as it needs.
- **A commander's own file** stays on their page: their name, vessel, colors, title and bank, which the pause menu and
  the sky show, are put to what the room's run holds of their soldier (`sharedPlay.ts`).
- **The end.** A mission waits up to 10 s for every page to be on its ground, goes on 4 s past its end, and ends after
  60 s with nobody there. Whoever left it for the pads has left their soldiers there, and hears what became of them as
  it ends. One that ends because no link came back tells no crew anything, and nor does one that never began.

## Checked

- `crates/company`'s tests play a mission over a link that loses, bunches and drops, and hold both runs to the room's.
  Its commanders call down strikes, and every page hears each one once.
- `tools/company/company.test.ts` joins the pages' real link to the real room by their bytes alone.

## Limits

- **Closing the page instead of leaving** a lone mission, or one that everybody closes, spares the crew what it did to
  them. A room cannot tell it from a lost link, and holds nobody to one.
- A lone mission is given up once its page has said nothing for 10 minutes, as a phone's does while it is put away.
- With no server, as `npm run dev` plays alone, the page runs the mission itself and the crew hears nothing of it.
- Making a mission's ground holds the room for about a second, at the pads, before anyone is down.
- A soldier shown to others is a guess for as long as their turns take to arrive. No shot is judged by where its target
  stood on the shooter's screen: the room's run alone says what was hit.
- Four real pages went down to one mission on one machine, with local rooms and accounts and a software GPU, and
  agreed to the centimeter on where everyone stood. One commander's beam and another's barrage ran at once, and all
  four pages had each in the same place at the same moment. It has not been tried between homes.
