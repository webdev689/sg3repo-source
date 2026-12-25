---
type: system
status: live
code:
  - crates/mission/src/conquest.rs
  - crates/mission/src/conquest
  - crates/mission/src/vehicle/gunner.rs
  - crates/mission/src/vehicle/turret.rs
  - client/src/mission/operations/conquestPlan.ts
  - client/src/mission/operations/conquestGround.ts
  - client/src/mission/scene/conquestHud.ts
  - client/src/mission/scene/conquestWorld.ts
  - client/src/mission/scene/conquestArmour.ts
  - client/src/mission/scene/conquestGun.ts
  - client/src/platform/postMark.ts
  - tools/stargrim/derive_soldier.py
---
# Conquest

A battle for five command posts between two factions' armies, with a squad in the middle of it: the mission of every
front between factions ([[The War]], [[The War Has a Few Live Fronts, and Is Strictly PvE]]). Every soldier on the
field but the squad's own is the game's.

## See it

`npm run dev`, then the game's address with `?operation=conquest&at=calyx/battle-reef&level=2`, as [[Operations]] has
it for the other missions.

## How a battle goes

1. **The landing.** The squad comes down by a post its side holds, chosen on the briefing's map. An attacker starts
   with one post of five, a defender with two.
2. **The posts.** Whoever has more soldiers in a post's circle brings its flag down, then raises their own. One of the
   squad counts for two, and more soldiers are quicker. A post just taken sends every commander on their feet supplies.
3. **The numbers.** Each side has only so many reinforcements. A soldier lost takes one, a Panther five and a Meerkat
   twelve, and holding fewer posts than the other side drains them by the second.
4. **The end of it.** A side with none left breaks. Every post held for 20 seconds wins at once.
5. **The way out.** The enemy pulls out, and the transmitter is called and defended against a rearguard. Work done with
   nobody out counts for half in the war.

It pays as every mission does, Credits for the work and what the squad picks up on the field ([[The Economy]]).

| | Easy | Normal | Hard | Brutal | Grim |
| --- | --- | --- | --- | --- | --- |
| The squad's side's reinforcements | 110 | 110 | 105 | 98 | 96 |
| The enemy's | 90 | 130 | 150 | 182 | 186 |
| Of them on the field at once | 12 | 14 | 17 | 20 | 22 |
| Who aim at the squad together | 2 | 3 | 3 | 4 | 4 |
| The rearguard | 8 | 12 | 16 | 20 | 24 |
| Revives the squad shares | 5 | 4 | 4 | 3 | 3 |

The side whose faction controls the planet has 20 more.

## The soldiers

- **Both armies are the enemy's own soldiers** ([[The Enemies]]) with orders to march: the same three types and six
  ranks, in their faction's uniform, voice and rifle.
- **Sections of four** each go for the post most worth it: what it is worth, how far it is, who is there already and
  who is on the way. One of the squad's side leans toward the post the squad is at. Fresh soldiers come down at the
  nearest post their side holds with no enemy about.
- **They fight each other by chance, and the squad by aim.** What an enemy fires at the squad has the whole warning
  every shot has. What the two armies fire at each other is drawn the same and hits by range, cover and movement.
- **They fight from craters.** In a fight each looks at the two nearest that are deep enough, up to 15 m off, as well as
  at the walls round them, and shoots over the near edge ([[Buildings and Ground Break, but Never Wholly]]).
- **An allied soldier brings back one of the squad** who is down with nobody else to see to them, for one of the shared
  revives: the nearest by foot, harder to hit on his way. One who cannot get there in time is brought down beside them,
  so nobody is ever left lying. The squad's fire passes allies by, and a chevron stands over each.

## The vehicles

- **One lane** runs past the posts, wide enough for a Meerkat, and every vehicle keeps to it. Ground with no room for
  one has no vehicles.
- **The motor pool** is the post nearest its middle. Whoever holds it is sent a Panther, and another 75 seconds after
  that one is lost. An army that has lost half its numbers is sent one Meerkat. The enemy has none on Easy.
- **Left alone** a vehicle drives and shoots for its side. A Panther warns before a burst, and a Meerkat holds its gun
  still before it fires, then has its breech open, when its armour lets everything in.
- **E takes the gun**: W and S drive it along the lane, the mouse aims, and the hull takes what the player would: all of
  a shell or a turret's round, and a quarter of a rifle's. One that is destroyed throws whoever is in it out, hurt and
  never dead.

## The ground

`planConquest(region, seed, level, sides)` finds five places of a region's own to fight over, 95 m apart or more, in a
line from one side's end to the other's, with ground nobody holds in the middle. It puts barricades round each and on
the ways between, lays the lane and sets the way out off by itself. Every region of the map that has ground makes one.

## On screen

- **The bar at the top** has both sides' numbers and the five posts by letter, shaped and coloured by whose each is.
  The posts are pinned in the view and on the compass, and the ring at the feet shows how the fight for one goes.
- **The codex** marks every post, both armies near the squad, the lane and the vehicles, and any find close by.
- **Sides are never told by colour alone**: the squad's posts and the enemy's have marks of different shapes too.

## Limits

- The balance is Claude's, from battles played by a stand-in (`conquest/tests/stand_in.rs`), never by hand. Below is
  the share a player of fair aim won, of 24 or 32 played each way. One takes 4 to 10 minutes. With nobody playing, the
  army alone wins on Easy, one in three on Normal and never past it.

| | Easy | Normal | Hard | Brutal | Grim |
| --- | --- | --- | --- | --- | --- |
| Attacking, a squad of four | All | 88% | 91% | 75% | 54% |
| Defending, a squad of four | All | 97% | 94% | 58% | 42% |
| Attacking, alone | All | 88% | 81% | 58% | 29% |
| Defending, alone | All | 94% | 81% | 75% | 33% |

- Squadmates do not shoot at vehicles, and the map cannot be opened from a gun.
- The Autocannon and Launcher types of the Meerkat are not in it
  ([[The Meerkat Comes in Three Types, One for Each Gun]]).
