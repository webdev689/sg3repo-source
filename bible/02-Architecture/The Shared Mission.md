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
- **Alone and signed in**, a mission is a room's as well, for a Company of one, so that what comes of it can count for
  [[The War]]. Signed out, a mission is the page's own and counts for nothing.
- **A pause stops a mission nobody else is on**, and so does hiding the page. It goes on where it was: once the pause
  ends, once a lost link is back, or once the page is shown again, for 10 minutes after the room last heard of it.

## How it works

- **The room** is `mission-<Company>` (`server/rooms/mission.ts`), beside the vessel's and with the same ticket and
  the same letting go of whoever left the Company ([[The Shared Vessel]], [[The Server]]). At the pads it takes each
  page's word, a `Say`, and tells every page how the Company stands, a `Rally`. It holds a page's word to its shape
  before it heeds any of it, and the names of soldiers are cleaned as usernames are.
- **Each soldier's own file** goes with them: their faction, body, traits, drills, limbs, effects and rank, and the
  perks of their weapon ([[Starfarers in the Field]]). The room refuses one nobody could have, such as more drills than
  their rank has room for, and hands the rest to its run and to every page in one `Manifest`.
- **The four pieces of ordnance each brings**, and their ranks, are told at the pads too. The room makes each
  commander's file from what it was told and nothing else (`flownFile`), so it is always one the rules take.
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
  60 s with nobody there. The room keeps no file: nothing done on one is saved
  ([[Operations' Names and Mission Types]]). What it did for the war is sent to the accounts, tried for a minute while
  they cannot be reached, and every page is told how far its front moved or that it did not count.
- **One that waits** has no ticks. The page says `holds` as it pauses or is hidden, and the room lets a hidden one go
  after 30 s as it does any other. With nobody there the room's host keeps one timer (`WAITS_MS`), which is what keeps
  a room of Cloudflare's in memory. Somebody else at the pads meanwhile waits 60 s for it at most.
- **What a mission is for** is the room's to say (`shared/war/cause.ts`). It asks the accounts for the war, refuses a
  landing where there is no front or a squad with a commander who has no side there, and puts the front, the sides and
  what the commanders' planets send into the mission's start.

## Checked

- `crates/company`'s tests play a mission over a link that loses, bunches and drops, and hold both runs to the room's.
  Its commanders call down strikes, and every page hears each one once.
- `tools/company/company.test.ts` joins the pages' real link to the real room by their bytes alone.

## Limits

- **A crew is on its page's word.** The room holds a soldier's file to what is possible, and does not compare it with
  the crew the accounts keep: a changed page could claim a better gun or drill than its commander owns, or a higher
  rank of ordnance than they bought. That must be compared before a mission pays anything
  ([[Missions Pay as Helldivers 2's Do]]).
- A room of Cloudflare's that starts over, as when the game is deployed, loses the mission it has.
- Making a mission's ground holds the room for about a second, at the pads, before anyone is down.
- A soldier shown to others is a guess for as long as their turns take to arrive. No shot is judged by where its target
  stood on the shooter's screen: the room's run alone says what was hit.
- Four real pages went down to one mission on one machine, with local rooms and accounts and a software GPU, and
  agreed to the centimeter on where everyone stood. One commander's beam and another's barrage ran at once, and all
  four pages had each in the same place at the same moment. It has not been tried between homes.
