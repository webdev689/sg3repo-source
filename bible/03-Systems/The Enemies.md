---
type: system
status: live
code:
  - crates/mission/src/assault.rs
  - crates/mission/src/assault/library.rs
  - crates/mission/src/assault/trials.rs
  - client/src/mission/scene/assaultFx.ts
  - client/src/mission/hostiles/assaultPose.ts
  - client/src/game/attackTrack.ts
  - client/src/page/attackSound.ts
  - shared/attackNames.ts
  - crates/mission/src/rank.rs
  - crates/mission/src/loot/roll.rs
  - crates/mission/src/faction.rs
  - crates/mission/src/faction/swing.rs
  - crates/mission/src/faction/deployment.rs
  - crates/mission/src/casualty/falls.rs
  - crates/mission/src/foes/bite.rs
  - crates/mission/src/foes/bulwark.rs
  - crates/mission/src/foes/climb.rs
  - crates/mission/src/foes/throng.rs
  - crates/mission/tests/ranks.rs
  - crates/mission/tests/climb.rs
  - client/src/mission/hostiles/soldierIssue.ts
  - client/src/mission/hostiles/soldierLooks.ts
  - client/src/mission/hostiles/spans.ts
  - client/src/mission/hostiles/cels.ts
  - client/src/mission/hostiles/aftermathLook.ts
  - client/src/mission/scene/ribbon.ts
  - client/src/mission/scene/plates.ts
  - tools/stargrim/derive_soldier.py
  - tools/stargrim/derive_aftermath.py
  - tools/stargrim/soldier_kit.py
  - tools/stargrim/span_pack.py
  - tools/stargrim/soldier_blade.cjs.in
  - tools/stargrim/soldier-looks.tsv
  - crates/mission/src/casualty.rs
  - client/src/mission/hostiles/soldier.ts
  - client/src/mission/hostiles/aftermath.ts
  - client/src/mission/hostiles/lying.test.ts
  - tools/stargrim/dorset-impact.tsv
---
# The Enemies

Who the player fights: each enemy's type, its rank, its warnings and how it dies
([[Enemies Come in Ranks, and Soldiers in Three Types]]). Where each fights: [[The Hollow Orbit's Parts]].

## How it works

### Ranks

A rank scales a type from its Minor (`rank.rs`). The types come only in the ranks listed below.

| Rank | Health | Might | Health bar |
|---|---|---|---|
| Lesser | ×1/2 | ×5/6 | none |
| Minor | ×1 | ×1 | none |
| Major | ×5/3 | ×10/9 | orange |
| Elite | ×11/3 | ×23/18 | yellow, one chevron |
| Miniboss | ×20/3 | ×25/18 | yellow, two chevrons |
| Boss | its own | ×1 | the vault's meter |

A bar shows over an enemy within 6° of the sight, or hit in the last 6 seconds, up to 60 m and never through a wall.
A Lesser drops nothing. A Major, Elite or Miniboss drops twice the credits. No enemy drops Alloy
([[Alloy Is Found Only on Missions, by Hand]]).

In the intro, a kill that would drop nothing leaves an ammo case 8 times in 100, so about one Light soldier in 22 and
one Heavy in 57 does ([[Enemies in the Intro Rarely Drop Ammo]]). The kills that once left Alloy never do. Walking over
it adds a quarter of the primary's full reserve; with a full reserve it stays where it lies.

On a mission, 4 kills in 100 leave ammo and one leaves Credits, whoever the enemy is, and none leaves anything else
([[Enemies on a Mission Rarely Drop Credits and Ammo, and Nothing Else]]). The chances are `ammo_drops` in `tables.rs`
and `MISSION_CREDITS` in `loot/roll.rs`.

### Soldiers

| Type | Ranks | Weapon | Warning | Minor's health | Fights at |
|---|---|---|---|---|---|
| Light | Lesser, Minor | Sentry carbine, 3 rounds of 4 | 0.68 s | 3 | 12, 16 or 22 m |
| Heavy | Minor, Major | Bulwark heavy carbine, 9 rounds of 3, slower on his feet | 0.95 s | 5 | 12 m |
| Scout | Minor, Major | Longwatch rifle, one round of 18 | 1.4 s, locked for the last 0.45 | 3 | 31 m |

- **The warning** is a line from the barrel to where the rounds will go, with a glint that swells to the shot. Light and
  Heavy fix the line as it appears. The Scout's is dashed while it follows the player, then solid once locked.
- **The Honorblade** comes out when the player is within 3.4 m. He raises it for 0.85 s, then cuts the half circle he
  faces out to 2.3 m, for 14. A step back or a jump clears it. A hit knocks a Lesser's or Minor's blow aside,
  and a shotgun's stagger any rank's: the next swing gives its whole warning again.
- **He climbs** cover in his way, and with the blade out he climbs after whoever stands over him
  ([[Every Enemy Climbs as the Player Does]]).
- **At once**, two rifles aim, three once 30 soldiers stand, with one Scout and two blades beside them. On the story
  difficulty it is one gun and one blade.
- **Looks.** Six in each faction's armour, a helmet, skin and hair each: three Light, two Heavy, one Scout
  (`soldier-looks.tsv`). The run's seed and the soldier's number choose one, and he keeps it as he falls.
- **Factions.** Each soldier carries his faction, and wears its armour and carries its guns: the owner's packs hold all
  four, and each has its own bake. They stand, fire, fall and swing to one clock, so the rules are the same for all.

### Deaths

- The wound offers the falls that suit it. The least recently seen of them plays, in its least recently seen version
  (`falls.rs`), so no two gunned down in a row fall the same way.
- Twelve of the sixteen falls come in three versions, drawn by the Deaths kit from its own seeds, and each version may
  be turned left for right. The four slow ones come in one.
- The page loads Dorset's own falls first and the looks and versions behind them. Until those arrive, a soldier falls in
  the plain look.
- **Dorset casualties** start with the mission's impact location and damage. The Sentry rig hands off to one of
  sixteen Deaths v2 motions in eight directions at 20 Hz. A second hit during a long reaction uses the moving joints
  from `tools/stargrim/dorset-impact.tsv`. It can end the reaction once, while the Sentry follows its original throw.
  The mission owns settled drips. The renderer handles wounds and wet boot prints.
- **A soldier's picture** lies over his blood and over the highest ground it covers, a crater's rim or the transmat's
  pad, while his shadow and the blood follow the ground itself (`footed`, `rising` and `groundAt` in
  `scene/level.ts`). The part of a fallen soldier's picture below its ground line is folded out over the ground
  (`billboard` in `render/geometry.ts`), so his blood, rifle and limbs lie flat from any distance. The dead Lattice
  lie the same way.
- **A fall's sound** is the owner's pick, played from the body
  ([[The Enemies, the Guns, the Kit and the Recorders Play the Owner's Second Picks]]).
- **With Blood effects off** the same looks and versions fall whole: the kit's own bloodless drawing of each fall
  plays instead, a file fetched only then, and a finishing shot takes no limb
  ([[With Blood Effects Off, Soldiers Fall Whole]]).

### The Lattice

| Type | Ranks | Minor's health | Attack |
|---|---|---|---|
| Skitterling | Lesser, Minor | 2 | bites |
| Husk | Lesser, Minor, Major | 5 | strikes |
| Flicker | Minor, Major, Miniboss | 7.2 | a beam, its line solid for the last 17 ticks |
| Shrike | Lesser, Minor | 2.8, 3.4 or 4.4, by its kind | one shot from the air |
| Bulwark | Boss | its organs' own | [[The Hollow Orbit's Parts]] |

- Three bite or strike a soldier at once, two in the story and on a mission.
- **Skitterlings and Husks climb** what the player climbs, and anything the player stands on
  ([[Every Enemy Climbs as the Player Does]], [[Adaptive Navigation]]).
- **On a mission they are a horde** ([[Missions Are a Horde, Met as Helldivers 2 Meets Its Enemies]]). They run in from
  afar, spread to close from every side, look round whatever stands between, and hit at six tenths of their strength
  (`foes/throng.rs`). One Flicker fires at a soldier at a time, its special attacks among them.
- **On a mission in open country** they hold camps, walk in patrols and can call for more ([[Operations]]). A nest there
  is a foe that never moves: it stops bodies, takes rounds, frags and strikes, and hatches more while its camp hunts.
- **A Bulwark on a mission** guards an extra nest, on Hard or above ([[Operations]]). It notices a soldier or a crewed
  vehicle in sight within 36 m, locks the opening's attacks from within 24 m, and goes back to its nest.
- Hits inside one charge stun a Flicker: 3 for a Minor, 5 for a Major, 12 for a Miniboss.
- **Shrikes fly** (`shrike.rs`). The Needle, the Fan and the Thorn differ in health, height, pace and shot. In open
  country one can take a Skitterling's place in a band: never on Easy, up to two at once on Normal and five on Grim.
  One more waits at the wreck's torn roof ([[First Contact]]). A Shrike aims for about a second and holds its line for
  the last third of it, so a step aside or cover makes the shot miss. A hit while it aims stops the shot. The shot also
  hits a vehicle. The dead one falls to the deck or the ground under it.
- The Miniboss Flicker stands a quarter taller. Under 35% of its health it aims in three quarters of the time and shifts
  more often.

### Attack choices

The intro, Expeditions, Conquest, Sorties and Hold use the same enemy decisions. The mission supplies its ranks,
difficulty and roster. A quiet stage, a sealed encounter, an occupied climber or a present attack keeps its turn.
The room commits to a target, a warning time and a path. It checks cover again on each strike. A Scout can lead
a moving target, but a change of direction after the warning can still make the shot miss.

- A Skitterling can bite, jump, rake a lane, latch on or drop from a vent. A Husk can swipe, flurry, slam,
  grab, charge or make a final rush. Injured limbs limit its choices. A Flicker keeps its beam and adds a sweep,
  pulses, ground eruptions, a close discharge and a shot after moving to the side.
- The Bulwark can throw a soldier, stomp or cast debris. The Ravager can turn through a second rush, rebound
  off a wall or leap. The Amalgamation can seize a soldier, detonate intact remains and corrupt the ground.
  The Tyrant can order a rush, call a barrage or guard its group. Nests can lash out, hatch early or rupture.
- A Light can throw a grenade, advance, flank or roll. A Heavy can suppress, brace, bash or breach cover.
  A Scout can relocate, mark, predict a shot or place a trap. The issued rifle determines which of the four
  Foundry attacks is available.

A nest hatches early only for a camp that is after somebody. A blow that pushes a soldier moves them in their own
steps over a quarter of a second, so a wall still stops them and the eye does not jolt; a jump ends the push.

Jump breaks a hold even with no stamina. Damage to the attacker can also break it. The victim has time to move
before another grip can land. The room sends the attack clock, the victim slot, the path and each resolved beat.
The client samples the existing art and rigs on that clock and places the warning, impact and sound in the world.
The native claws keep their original contact timing. The ordinary rifle, beam and anti-vehicle attacks remain in use.

## Limits

- The new attack balance still needs a live squad and a phone performance check. So do the Shrikes.

- No enemy comes as an Elite.
- A shot's warning is seen and not heard, but for the sounds each gun already made.
- Measured offline with 110 soldiers up: the rules take 0.15 ms a tick and the state is 88 KB.
- Unpacked, Dorset's soldiers and their falls take about 97 MB of the page's memory, and another faction's 49 to 56.
  Dorset's are always kept, as they stand in for an army still loading. A [[Conquest]] loads the two armies that fight
  in it as it is planned, and each landing lets go of any other (`armies.ts`). So one under way takes 206 MB at most,
  and while one is planned all four armies can be held, about 255 MB, until the squad lands. No phone has been tried
  with either.
- Measured offline with a scripted shooter who strafes in the open and never takes cover, 24 fights each on the normal
  difficulty: a poor shot lives through the relays' guard in 20 and an average or good one in all, and at least 23
  live through the Siege. With the 68 soldiers of before, all did.
- No one has said yet how these are in play: enemies who climb, whose way up was seen only in still frames
  ([[Adaptive Navigation]] says where they get to), so how much harder they make a hold is not known; the ranks of
  soldiers and Lattice, their aim lines, blades and looks, and soldiers who fall with Blood effects off, all drawn by
  the game's own code in a browser; and riflemen who hold their distance
  ([[Riflemen Hold Their Distance Instead of Overwhelming the Player]]).
- The scripted pilot wins the relays' horde. How hard it is for a person, and how it runs on a phone or a real graphics
  card, is not known.
- What a kill leaves on a mission is tested offline only, and so is the intro's ammo case, whose picture was drawn
  outside the game ([[Enemies in the Intro Rarely Drop Ammo]]).
