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
  - server/rooms/missionPay.ts
  - server/rooms/missionOrders.ts
  - server/rooms/missionSeats.ts
  - shared/rooms/rally.ts
  - client/src/net/squadLink.ts#SquadLink
  - client/src/game/companyCall.ts#CompanyNews
  - client/src/rules/company.ts
  - client/src/game/sharedPlay.ts
---
# The Shared Mission

A Company of up to four goes down to one of [[Operations]]' missions together
([[The Intro Is Solo, Sol Court Holds 16, and Missions and a Vessel Hold Four]]). One room has the one run that counts,
and every page plays the same. A player in no Company has a room of their own for it.

## What the player sees

- **Wherever they are**, aboard or in Sol Court, a card at the top of the screen tells the rest of a Company which
  mission whoever leads has chosen or locked in, that those at the pads are about to go, or that they went
  ([[The Whole Company Is Told of a Mission and Marks Where to Land]]). Over a menu it is a line of words, and the card
  waits for the menu to close. The pads stay closed to all of them until it is locked in, and their plate then names the
  site. On a front between two factions, one of another faction than the squad's is told who can fight there instead.
- **At the galaxy console** whoever leads chooses the mission, its difficulty and the landing, and locks them in
  ([[A Mission Is Planned at the Galaxy Console, and the Pads Open Once It Is Locked In]]).
  The rest can open the same map there as it changes, and each can mark on it where they would land. Whoever leads takes
  a mark by pressing it, on the map or in the list beside it. Each of the Company has a pad, and the pads left over are
  shared out in turn, whoever leads first. Everyone puts their own Starfarers on their own pads; one who never opens the
  console takes their crew's own squad.
- **At the pads** each is ready with a press. Once all there are ready, they wait up to 30 s for whoever is elsewhere,
  and then there is a count of three that anyone can call off. A mission changed after that closes the pads and asks
  everyone again.
- **On the mission** other commanders, AI ones too, wear the Sol Court nameplate with their callsign and level, and a
  player's equipped, earned title. The room sends the badge by seat, with a player's public username.
  An AI commander sends one of their own starfarers, as a player does (`Soldier.relief` in `rally.ts`, from the
  accounts alone). Their callsign and level stand on the plate, the squad row, the pad and the radio; the starfarer
  speaks, is hurt and comes home under their own name. One assigned to one player's squad has no seat, so both come
  with the soldier.
  Social colours the name and level square green while that username belongs to your Company, never by callsign. The
  badge follows control in Last Stand, and goes back to the AI commander who takes a borrowed seat back. A player's own
  recruits keep the plain callsign. The squad rows show names, health, distance and who is away, with a rank mark by
  every commander and a plain bar by a recruit. Each gives orders to their own crew alone. A visiting commander's
  soldier works, searches and calls the way out by themselves, in a commander's place for that part of the tick
  (`as_visitor` in `squad/company/turns.rs`), even on a spare pad with no seat of its own
  ([[AI Commanders Play for Real Whenever a Player Is With Them]]).
  The HUD reads the visiting roster and shows their distance. Whoever is down is revived
  or carried by any of them, for one of the mission's shared revives, and each has their own orbital support, which
  the others see, hear and are hurt by ([[Ordnance]]).
- **The pause menu** takes the player's hands off their soldier and stops nothing: it says the mission is live. One who
  is on it alone stops it, as the room takes no tick without them. Leaving from it asks first (`menuConfirm.ts`), with
  what the player gives up and what becomes of their Starfarers.
- **A link that drops** leaves the player's soldier to act as a squadmate. The page joins again by itself and goes on
  from where the mission has got to. What it passes on the way opens no desk, and a search still open then opens its
  pack about 2 s later (`cargoView.ts`). From the vessel, the pads offer to rejoin for as long as the mission goes on,
  also to one who left it by the menu. A page loaded anew, and one whose player left before the room could hear of it,
  asks that player's own room once, from the deck: a mission still there is told of in a line, and the pads lead to it
  (`expedition.ts`).
- **In Last Stand** a commander goes on at once as one of their own crew. Another's crew is theirs to take after 4 s,
  the time its own commander has to choose. The soldier of a commander who is away is anyone's to take.
- **At the end** the card says what the mission paid ([[The Economy]]). The way back to the vessel is held under its
  scan until that is in the player's file, 6 s at most. One who leaves a Company still down there is not held.
  If the scan ends before payment, the page keeps the flight's receipt ID, assigned by the room at launch.
  It checks that ID against the signed-in commander's earnings through a read-only request to `/v1/crew`.
  After confirmation it refreshes the crew and campaign once the player is back on deck with no unanswered acts.
  A changed account, slot or commander cancels the refresh. Only the accounts credit the mission.
- **In no Company**, a player readies up and goes down the same way, and reads nothing of a Company. With no account the
  mission is the page's own, as [[Operations]] has it, and pays nothing.

## How it works

- **The room** is `mission-<Company>` (`server/rooms/mission.ts`), beside the vessel's and with the same ticket and
  the same letting go of whoever left the Company ([[The Shared Vessel]], [[The Server]]), or `solo-<account>` for a
  player in none, which waits ten minutes for one who looks away. At the pads it takes each
  page's word, a `Say`, and tells every page how the Company stands, a `Rally`. It holds a page's word to its shape
  before it heeds any of it, and the names of soldiers are cleaned as usernames are.
- **Joined from everywhere.** In a Company each page joins the room from the vessel's deck and the city too, saying only
  where its commander is and, of whoever leads, the mission locked in (`SquadLink.watches`). A page at the console says
  what it plans as it changes (`SquadLink.musters`). Only those at the pads are asked to be ready and go
  down. What was locked in is forgotten by the page as the squad goes down or another commander is chosen, and by the
  room as the mission ends, so the next is always chosen anew.
- **Nobody is on their page's word.** A page names who stands on its pads and nothing else. The room has each
  commander's file and crew from the accounts as they join (`ForRooms.crew`), and takes from them each soldier's
  faction, body, traits, drills, limbs, effects and rank, their weapon and its perks ([[Starfarers in the Field]]), and
  the four pieces of ordnance they bring with their ranks (`flownFile`). Whoever is hurt or has no weapon stays aboard.
  It hands them to its run and to every page in one `Manifest`.
- **One run for four.** A run of the rules plays one player. The other commanders' soldiers are the squad's, each with
  what is theirs besides (`squad/company.rs`), and `Run::trade` puts each in the player's place for their turn of the
  tick. So every rule for a soldier alone is theirs too, and what nobody owns, the enemy and the jobs, goes once a tick.
- **Only turns cross**, never where anyone is or what they hit. A page sends what its commander holds each tick
  (`turn.rs`: only what changed, in a few bytes); the room takes one turn of each a tick, steps its run, and every
  other tick tells all of them what it took.
- **Two runs on a page** (`page.rs`). One takes only the turns the room took, so it comes out as the room's does. The
  other is a copy a moment ahead that has the player's newest turns too, and guesses that everyone else holds on. The
  page shows that one, so the player's own soldier moves on the press. Where a guess was wrong, everyone is eased to
  their place, but the player's own look stays where their hand has it, and no shot of the others does harm in a guess.
- **The ground** is made from the planned mission by the room and by each page, from the same code, and each tells its
  mark. A page whose own came out otherwise is sent the room's.
- **Every 5 s** the room tells its run's fingerprint. A page whose run differs begins again from the start with all the
  turns, at most twice; after that it is let go.
- **Coming back.** The room keeps every turn since the start, in pieces of 2 s. A page that returns takes up to 4 s of
  the mission in one tick, and plays only that tick in a frame until it has caught up, so it goes on drawing
  (`Page::behind`, `game/fixedStep.ts`). Of what it missed it is told the last half second, that the mission began,
  and how it ended. A seat is its commander's alone: a player who joins as another of their
  commanders has left the mission.
- **Who is away.** A commander not heard from holds on for 0.2 s, stands still to 2 s, and then their soldier acts as a
  squadmate until they are heard again. A little spare is kept of each one's turns against a link that bunches them,
  as few as it needs.
- **A commander's own file** stays on their page: their name, vessel, colors, title and bank, which the pause menu and
  the sky show, are put to what the room's run holds of their soldier (`sharedPlay.ts`).
- **The end.** A mission waits up to 10 s for every page to be on its ground, goes on 4 s past its end, and ends after
  60 s with nobody there, or half a second after the last of them chose to leave. With nobody joined to the room it
  stands still, for 5 minutes ([[Leaving a Fight Has a Price, and a Lost Mission Waits]]). The room then tells the
  accounts what each commander is paid and what became of everyone (`payOf`, `ForRooms.pay`), again and again for two
  minutes if they do not answer, and tells each page once that is kept.
- **What it did for the war.** One whose work was done is also counted for its front, once (`ForRooms.count`), tried for
  up to six more times with the same evidence and mission ID. The waits total one minute. Each attempt has a
  five-second deadline. Every page is told how far the front moved, or that it did not count.
- **Returning to a seat.** Match the account, save slot, callsign and introduction seed from launch before
  restoring control or showing payment. Old saves with no seed cannot distinguish a replacement with the same
  callsign. A Company leaving the pads must complete a fresh countdown. At departure the room checks both the
  current roster and the front, with one retry if a request fails.
- **What a mission is for** is the room's to say (`shared/war/cause.ts`). It asks the accounts for the war, refuses a
  landing where there is no front or a squad with a commander who has no side there, and puts the front, the sides and
  what the commanders' planets send into the mission's start.
- **The next one.** The room reads each crew from the accounts again after a mission, and nobody goes on another before
  that, so whoever was lost or hurt stays behind. A failed crew read gets one more attempt after one second.
  Payment and crew calls each have a five-second deadline. No room knows of a mission in another: two pages that
  play as one
  commander in two rooms can fly both, and are paid as for one ([[The Economy]]).
- **Whoever leaves the Company meanwhile**, or whose Company ends, stays on the mission to its end. One who also loses
  the room cannot come back to it.

## Checked

- `crates/company`'s tests play a mission over a link that loses, bunches and drops, and hold both runs to the room's.
  Its commanders call down strikes, and every page hears each one once.
- `tools/company/company.test.ts` joins the pages' real link to the real room by their bytes alone, and
  `comingBack.test.ts` beside it brings back pages that were away or came out otherwise.

## Limits

- Making a mission's ground holds the room for about two seconds, at the pads, before anyone is down. The same mission
  again takes a few hundredths of one, since the land and the mission last made are kept (`missionAt.ts`).
- A soldier shown to others is a guess for as long as their turns take to arrive. No shot is judged by where its target
  stood on the shooter's screen: the room's run alone says what was hit.
- Four real pages went down to one mission on one machine, with local rooms and accounts and a software GPU, and
  agreed to the centimeter on where everyone stood. One commander's beam and another's barrage ran at once, and all
  four pages had each in the same place at the same moment. It has not been tried between homes.

### Visiting commanders

[[Friends and Companies]] supplies an optional five-value set of tactical preferences alongside a visiting
soldier's role. The room validates each value and discards other fields before freezing the manifest.
On autonomous turns, preferences affect formation, objective reach, targets within the same urgency class
and which nearby free hand volunteers. Navigation, shot clearance, marks, immediate danger, carries,
extraction and human orders keep their original constraints. Preferences enter the simulation fingerprint.
An ordinary recruit has no such instructions. Taking a seat never changes human controls or combat stats.
