---
type: system
status: live
code:
  - crates/mission/src/conquest.rs
  - crates/mission/src/squad/aid.rs
  - client/src/mission/scene/squadHud.ts
  - client/src/page/briefingSquad.ts
  - crates/mission/src/conquest
  - crates/mission/src/conquest/army/front.rs
  - crates/mission/src/conquest/battery.rs
  - crates/mission/src/conquest/combined.rs
  - crates/mission/src/conquest/theater.rs
  - crates/mission/src/conquest/theater/orders.rs
  - client/src/platform/battle.ts
  - client/src/mission/scene/battleOrders.ts
  - client/src/mission/scene/conquestArms.ts
  - crates/mission/src/conquest/armour/pilot.rs
  - crates/mission/src/conquest/armour/column.rs
  - crates/mission/src/squad/riders.rs
  - crates/mission/src/conquest/march/tactics.rs
  - client/src/mission/operations/conquestWorks.ts
  - client/src/mission/operations/outpostArt.ts
  - crates/mission/src/vehicle/gunner.rs
  - crates/mission/src/vehicle/turret.rs
  - client/src/mission/operations/conquestPlan.ts
  - client/src/mission/operations/conquestGround.ts
  - client/src/mission/scene/conquestHud.ts
  - client/src/mission/scene/conquestWorld.ts
  - client/src/mission/scene/conquestArmour.ts
  - client/src/mission/scene/conquestGun.ts
  - client/src/mission/scene/conquestFire.ts
  - client/src/mission/scene/conquestEffects.ts
  - client/src/mission/hostiles/crossfire.ts
  - client/src/game/momentTrack.ts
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

## Shared regional conditions

On Normal and above, an active outbreak left by Defense selects Three-Way War for the next faction
battle in the region. Easy keeps the introductory five posts. The campaign remembers a newly broken
crossing for repair work on later open ground. The barricades leave a lane and use the same damage
rules as other fieldworks. See [[The War]] and [[Operations]].

## Field orders

One to four commanders fight alongside the army. The mission seed decides the order before anyone selects a landing.
Every seat, including a late arrival, sees the room's clock. Easy uses the classic objective. In offline practice,
append `&battle=total-war` or another key below to choose an order. The override never crosses a room boundary.

| Practice key | What to do |
| --- | --- |
| `classic` | Exhaust enemy reserves or hold all five flags for twenty seconds. |
| `breakthrough` | Rally at B, C and D in order, 8 seconds each. The first two sectors each restore up to five tickets. Then hold C and D from either post for 20 seconds. |
| `siege` | Hold B and D together for 10 seconds with a squad member at either. E stays open once breached. Hold D and E from E for 20 seconds. |
| `invasion` | Secure B on attack or C on defense in the first 90 seconds to save 15 tickets. Hold B, C and D from any of them for 12 seconds. Then hold C, D and E from D or E for 20 seconds. |
| `encirclement` | Hold A, B and C from C for 15 seconds. Close the far flank by holding A through D from B or D for 20 seconds. |
| `total-war` | Break the opposing army. Each side has 16 to 20 reserve sections and four extra front-line soldiers. |
| `three-way` | Survive recurring Lattice breaches. A creature in the circle arrests both armies' progress. It costs neither army a ticket when killed. |

On Normal and above, the four orders with timed objectives need one standing squad member in a marked
circle. An AI squadmate can cover that position. The rest of the army can take and defend other posts.
Losing control, an enemy in a required circle or leaving every marked position resets the current hold.
A completed step stays complete. The final order calls for an enemy counterattack using available forces.
The room supplies each seat with the required posts, rally choices, time and progress. An explicit Easy
practice override retains its introductory rules.

The ordinary reserve and sweep endings still stand. Every win opens the same extraction. Holding an objective means
the flag is fully raised with no opposing soldiers in the circle. Completing the primary records damage and repairs
even if extraction fails. Only a squad that gets out can fortify a post. See [[The War]] for what survives an
operation and which side inherits it.

All seven orders have a second line. Each section of four marches at two decisions per second and has half
weight per soldier at a post. It trades fire with the nearest opposing section or soldier in clear sight
within 52 m, so neither can hold a post against the other for good ([[Conquest's Front Stays Steady]]). Losses
cost tickets. The army commits individuals inside 92 m of a player while there is room for them. Up to four
more soldiers per side can arrive this way, eight in Total War. A shot through a clear sight line brings the
soldier it hits into the full simulation immediately, even if the nearest section is already full, and so does
a commander's blast. An army's own shells and strikes remove the individuals they catch. A transferred soldier
leaves his position in the formation exactly once.

Sections narrow their formation at a tight turn and spread out after the last blocked step. A parked vehicle
can cover a waypoint. The detour checks the room to pass between the hull and the surrounding walls on each
leg, including the way back to the road. Sections of one army at a post close up, whether they arrive or leave,
so that both get through its entrance.

## Field support

Your first four hardpoints keep their original order. Each commander receives four additional calls for
this deployment. Press Q to open Orbitals, or hold Q in Hold mode. Hold a number to aim and release it to throw.
Use 1–4 for personal calls and 5–8 for field support. On controller hold D-pad up and a face button, adding
RB for field support. On touch open Orbitals and hold the payload. Release it to throw.

| Order | Vehicle | Equipment | Air | Orbital |
| --- | --- | --- | --- | --- |
| Classic | Panther | Lobber | Strafing Run | Railcannon |
| Breakthrough | Panther | Flamethrower | Strafing Run | Walking Barrage |
| Siege | Meerkat cannon | Lobber | Artillery | Barrage |
| Invasion | Meerkat autocannon | Gatling | Strafing Run | Beam |
| Encirclement | Supply Panther | Pack | Strafing Run | Railcannon |
| Total War | Mastiff | Lobber | Strafing Run | Walking Barrage |
| Three-way | Meerkat launcher | Flamethrower | Artillery | Beam |

The column substitutes for any duplicate, including a call on a personal hardpoint. If a commander brings the
Boost pack, the column lends a different piece in place of the Ordnance Pack. All eight draw on
the same hand, flight and cooldown rules. Both passes of the Fletcher share its airframe and rearm.
A loan ends at extraction and grants no permanent unlock.

## The changing front

Landing brings in both garrisons by transmat. Engagement begins on contact at a held flag or after 23 seconds.
Escalation starts at 72 percent reserves, at 112 seconds or when the final counterattack begins.
Desperation begins at 34 percent or seven minutes and slows replacement waves.
Collapse begins at 12 percent, six seconds into a sweep, or on victory. A successful convoy can buy
time but never turns the clock back. The briefing names the order. The wrist shows current priorities. Extraction
replaces those tasks as soon as the field is won. Until the transmitter call, the wrist shows how the squad won
and the battle duration. A fleet relay order takes priority.

Five sites draw distinct functions from eight possibilities. Control requires a fully raised, working post.
Damage suspends its benefit. Fortifications slow capture until the site is damaged.

| Site | What its holder gains |
| --- | --- |
| Airfield | Gunship support on reported contacts. |
| Battery | Earlier air support and access to barrage calls. |
| Motor pool | A forward vehicle route with faster replacement. |
| Headquarters | Faster radio calls, reinforcement and orders to relieve threatened positions. |
| Medical | A shorter wait for replacements. |
| Orbital uplink | Faster rail and salvo rearming. |
| Supply depot | Faster infantry relief and convoy support. |
| Shield | Enemy observers cannot confirm a mark within 36 m. |

Crimson presses the centre and accelerates salvo fire. Jovian commits to the two wings. Saturnian reinforces
threatened positions. Dorset seeks guns, motor pools and relays and turns air support around faster. These preferences
add to the existing section orders, sight checks and fire limits. An injured soldier may withdraw with a nearby
escort. Both remain exposed and either can interrupt the rescue.

## Calls on the net

Only one incident owns the radio at a time. A pressured garrison can call Broken Arrow for a relief drop. An
isolated patrol can trigger Encirclement, with a hostile drop on its flank. An Armored Breakthrough directs an
enemy push. Last Convoy calls for an emergency supply run when the allied reserve is low. Losing enemy headquarters
can trigger Command Collapse, which disrupts hostile fire support and replacement waves.

Blackout cuts post power and unconfirmed observer calls for eighteen seconds. Shots in flight still land.
Fleetfall marks a post for ten seconds before impact. Clear a 30 m radius. It hits both armies, digs the field
and disables the post until engineers restore it. A breach can bring Skitterlings, Husks and, from Hard up,
ranged Flickers. Both armies can fight the Lattice, and shells, strikes and moving hulls hurt it. An army's Panther or
Meerkat pays for what it runs down as a called one does, and takes claws and beams on its hull with a commander aboard
([[Called Vehicles]]). A creature inside a flag circle interrupts timed holds.
Clear the circle to restart the clock.

## How a battle goes

1. **The landing.** The squad comes down by a post its side holds, chosen on the mission's map. An attacker starts
   with one post of five, a defender with two.
2. **The posts.** Whoever has more soldiers in a post's circle brings its flag down, then raises their own. One of the
   squad counts for two, and more soldiers are quicker. A post just taken sends every commander on their feet supplies.
3. **The numbers.** Each side has only so many reinforcements. A soldier lost takes one, a Panther five, a Mastiff eight
   and a Meerkat twelve. Each post the other army holds in excess costs 0.06 tickets per second.
4. **The end of it.** A side with none left breaks. Every post held for 20 seconds wins at once.
5. **The way out.** The enemy pulls out, and the transmitter is called and defended against a rearguard. Work done with
   nobody out counts for half in the war.

It pays as every mission does, Credits for the work and what the squad picks up on the field ([[The Economy]]).

| | Easy | Normal | Hard | Brutal | Grim |
| --- | --- | --- | --- | --- | --- |
| Allied tickets | 130 | 232 | 241 | 248 | 260 |
| Hostile tickets | 110 | 276 | 322 | 388 | 422 |
| Allied front line | 14 | 16 | 22 | 28 | 34 |
| Hostile front line | 16 | 20 | 28 | 34 | 40 |
| Reserve soldiers per army | 12 | 20 | 28 | 36 | 44 |
| Total War allied tickets | 260 | 356 | 359 | 360 | 366 |
| Total War hostile tickets | 240 | 400 | 440 | 500 | 528 |
| Total War reserve soldiers per army | 64 | 68 | 72 | 76 | 80 |
| Who aim at the squad together | 2 | 3 | 3 | 4 | 4 |
| The rearguard | 8 | 12 | 16 | 20 | 24 |
| Revives the squad shares | 5 | 4 | 4 | 3 | 3 |

The faction controlling the planet has 20 more tickets. Total War adds four soldiers to each front line
and uses its own ticket and reserve rows. These are opening allocations. A blocked landing can delay a
squad. Vehicle crews, commanders and creatures are counted separately.

## The soldiers

- **Both armies are the enemy's own soldiers** ([[The Enemies]]) with orders to march: the same three types and six
  ranks, in their faction's uniform, voice and rifle.
- **Weapons and fire discipline.** Each foundry fields automatic and burst carbines, heavy and suppressing
  guns, precision rifles and repeaters. Their armory frames determine magazine, range, cadence, reload
  and report. Troops check for friendly soldiers crossing the shot. A section can cover a reload, work
  around a flank or hold fire through smoke. The simultaneous aim limits above still apply.
- **Sections of four** each go for the post most worth it: what it is worth, how far it is, who is there already and
  who is on the way. One of the squad's side leans toward the post the squad is at. Fresh soldiers come down at the
  nearest safe post their side holds. When none is clear they arrive in smaller groups from farther out.
- On Hard the vanguard can start short of the middle flag and one section can take a flank. On Brutal
  and Grim both wings can advance at once. The wings start on opposing approaches to open ground.
  A blocked approach sends its section back to a post.
- **They run abreast**: each keeps to a line of its own, up to 3 m to either side of the way, and closes in only where
  there is no room.
- After a wave arrives from a held post, the next can follow 6.5 s later on Hard or above, 4.5 s if less than
  half the field force remains. A relief section may deploy farther forward when its side has at least two
  soldiers within 40 m of the goal. The approach needs a safe held post behind it. The army still pays for losses.
- **They fight each other by chance, and the squad by aim.** What an enemy fires at the squad has the whole warning
  every shot has. What the two armies fire at each other is drawn the same and hits by range, cover and movement.
- **They fight from craters.** In a fight each looks at the two nearest that are deep enough, up to 15 m off, as well as
  at the walls round them, and shoots over the near edge ([[Buildings and Ground Break, but Never Wholly]]).
- **Army medics** seek fallen players when nobody of the squad is on them, or on the way from within 30 m. One who
  has begun goes on, whoever of the squad comes near. A commander keeps that help during a reconnect.
  The nearest available soldier by foot is harder to hit en route. A late medic drops in beside the casualty, or
  right by them on a crate, on a roof or under a bridge. Where he can come by stairs he has 20 s longer.
  The squad's fire passes allies by, and a chevron stands over each.
- **One shared pool.** A medic or a squadmate spends one charge on a successful revive. Even a lone commander
  has the army's help in Conquest. The briefing and field display show the pool, including any extra Spore charge.
  A solo commander has no squad menu.
- **AI casualties.** Give direct aid or order a standing squadmate to Revive. Army medics leave AI casualties
  to the squad so an unattended casualty cannot automatically spend a player's last charge. At zero charges
  that command reads Carry. The squad still follows its evacuation drill.

[[Faction Doctrines]] explains when one section can join a column, take the wing, relieve a post or
scout a sighting. Every commander sees the same allied assignment.

## Between the posts

The map can have five crossings. One spans the neutral ground, two turn the flanks and two cut the lines
from either garrison. Each needs clear footing, a walk back to the landing and at least 55 m to the nearest
post. The armies share the baked paths. They find their own cover and can approach from any direction.

A section still has a post to reach after a sweep. At least half of the active sections stay available for
the flags. A patrol rotates through an empty crossing after seven seconds. Recent eyewitness reports within
65 m and over 22 m from every flag can keep it engaged for 22 seconds or draw a second section.
A threatened last spawn, a lost foothold, a lone survivor or extraction can cut the order short.
No crossing earns tickets, captures ground or lets a soldier spawn on it.

A section with a fighter in a contested ring finishes the capture even if replacements pull its centre
away. Patrols do not count as relief already on its way. On leaving a crossing, a section has 15 to
48 seconds to reach its next post before taking another detour. A quiet detour may add at most 120 m.
An army without a majority can coordinate a pair of sections. This begins at 55 seconds for allies
and on Easy. Enemy pairs can move at 26 seconds on Normal and 20 seconds above it. A threatened
objective or final garrison can call them in earlier. Losing the last post leaves them free to try
to break a sweep. With a covering rifle in position the sections alternate three-second advances.
Close contact, a medic assignment, reloading and incoming fire can interrupt them.

The enemy's base interval between successful waves on Normal is 7.5 seconds, or 5.5 below half
front-line strength. Without a safe foothold the base interval is 10.5 seconds, or 9 on Hard and
above. The existing supply, post and phase modifiers still apply. A forward drop on Normal requires
two enemy soldiers within 40 m of the objective, a secure post at least 145 m away and a safe approach
56–80 m from the fight. On Hard and above, two soldiers pinned on a distant approach can also
bring relief in behind them from 55 seconds.
Reinforcements check the actual landing positions against both armies and incoming fire.
A failed search leaves the soldiers in reserve.

The wrist shows a wing for a flanking section, a bar for a screen and two gold wings for a section supporting
a contact. Zoom in for the task and headcount. Lines indicate intent. A nearby contact can appear below the
score when no capture, incoming fire or landing has priority. Enemy orders and sighting coordinates stay off
the wrist. A vehicle crew can divert to give the section fire support and choose its own stand-off position.

## How a section fights

A section can split around a defended post. Soldiers trade the last position they saw within 28 m, then check
their own sight lines before they shoot. The firing pair forgets the report after 2.5 s on Normal.
Army orders use sightings up to four seconds old.
Lights take point and the flanks. Heavies and Scouts cover the advance, then move up. A lone survivor presses
the flag. A partner covers a reload or takes over when the covering gun is pinned. A flanker closes in
once the angle is open. Heavy near misses and rounds from the walker can drive soldiers into cover.
Medics keep their rescue assignments. Each weighs corners, craters, spacing and the range their
weapon needs. They break aim to escape a marked blast or move out of a vehicle's path. The last post and the motor
pool attract relief. On harder levels the opposing sections look around and change orders sooner. Their rifles
keep the same warnings and limits on simultaneous attacks.

## Fire support

Both armies have observers. Scouts can see the farthest. A group of two or more is worth an Artillery Strike.
A soldier who is taking a defended post can also draw one, except from the enemy on Easy or Normal. A Heavy has
priority to mark a vehicle for the Railcannon. Each member of a target cluster must be visible to count.
The observer keeps the mark in sight through a 0.68 s confirmation and checks friendly clearance again on release.
A rail request also has to confirm the same hull. A casualty, suppression or a medic assignment can interrupt the call.

The mark stays on the ground after confirmation. Move out of the ring before the Artillery Strike hits at 3.4 s.
A driver has 2.64 s to move clear of the Railcannon. Neither call follows its target. The squad hears the strike,
sees its side and reads the time left near the mark. Only enemy calls harm the squad. A hull takes the hit for
whoever is inside. The blast can damage buildings and leave a crater. An observer spends the army's own support,
and no commander earns personal kills from it.

On Hard and above an observer can order one three-shell barrage on a cluster, favouring a defended flag.
The first round aims for the mark at 9.84 s. Two more fall within 9 m of it at one-second intervals.
The observer keeps the entire 21 m footprint clear of friendly troops at confirmation. Roofs can intercept the
shells. The warning follows the next impact and gives priority to the first one in range of this player.
The warning tests the whole rotated vehicle and the height of the impact above or below it. A boosted
Mastiff can clear a blast. Friendly calls have teal ground markings and no red ring. An enemy's shells and slugs come
down from the other side of the sky, as high as the squad's vessel, and the walls on that side stop them. They are
heard from the mark. When four or more circles overlap in the display, incoming fire that threatens the player gets a
slot first.
Each confirmed impact remains visible in the mission state until the order expires.

| Seconds between calls | Easy | Normal | Hard | Brutal | Grim |
| --- | --- | --- | --- | --- | --- |
| Allied radio | 42 | 42 | 17 | 13 | 11 |
| Enemy radio | 64 | 48 | 17 | 13 | 10 |
| Artillery rearm | 75 | 75 | 34 | 34 | 34 |
| Railcannon rearm | 105 | 105 | 40 | 40 | 40 |
| Battery rearm | — | — | 46 | 46 | 46 |

Both the radio and the weapon must be ready. The commander's own charges and timers are separate.

## Reading a firefight

The room records the origin, end, time and contact of a fresh rifle shot. This lets a player see fire from
outside the view. A passing round can whistle at the closest point and a surface hit can throw sparks.
The client follows the live shell clocks, hull motion and turret reports for smoke, flying debris, track dust
and gun flashes. Reduced motion keeps the outlines and removes the moving debris and bright pulses.

## The vehicles

- **Opening escort.** On new battle plans each army can send a Panther from a secure post during the first
  18 seconds. The allies first try at 3 seconds and the enemy at 5. Older orders require Hard or above.
- **The column.** Each army has room for two Panthers and two Mastiffs. A working motor pool or Total War
  opens a third Panther slot. Drops count against capacity while still in the air. From 25 seconds the allies
  can send a second Panther and from 46 seconds a second Mastiff. The enemy follows three seconds later.
  Each side has two extra dispatches of each frame, or three in Total War, separate from the pool and supply
  runs. Damage and blocked landing sites can keep the column below its limit.
- **The motor pool** normally counts down 12 seconds to its first Panther, then 75 seconds between calls.
  On new plans the countdown runs at 1.4 times that rate while the pool works. Damage or a blackout
  pauses it. A full column resets the replacement timer. Older orders allow only one Panther at a time.
- **The Mastiff** can reinforce a held approach from 18 seconds for allies and 21 seconds for opponents.
  Below Hard, older orders also require losses. Its pilot can sidestep, sprint and boost, line up a burst,
  then pause to cool. The army and player share the same 240-round belt, heat, bracing, impact and damage rules.
  Use Space to boost, C to brace and Shift to sprint. The pilot cannot leave in the air.
  It lands at the garrison nearest the front by a way its hull fits, and at one that has only just taken its flag
  if no other has room.
- **The Meerkat** can enter at half strength or 72% on Brutal and Grim. On Hard and above the reserve
  also becomes available at 45 seconds for allies and 49 seconds for opponents.
- On Easy the enemy has neither a Mastiff nor a Meerkat.
- **Landing sites** use surveyed clear ground. Where there is no through road, the crew looks around the post.
  Reserves favour short approaches with little change in elevation. They can move to a different held
  post if the home apron is blocked or the approach is much worse. The pool remains local. A contested
  post cannot dispatch. The landing check tests a corridor 10 m beyond the nose with the same terrain
  samples the driver uses, including room for the tracks and the effect of recent craters.
  On Hard and up, a ridge along an approach of at least 165 m can reopen a nearer landing zone.
  Of ten grade checks, two must be too steep for the Meerkat, three for the Mastiff or six for the
  Panther. Only an army down to one secure post can redirect its opening Panther this way.
  Two allied soldiers must be nearby, at least one ahead of it. These pads must be at least
  65 m from every post and clear of enemy infantry for 60 m.
  A blocked drop waits for a safe site. The crew checks again for vehicles, incoming fire and the squad
  at touchdown. Once on the ground all three vehicles can leave the road.
- **The crew** picks a post to attack or relieve, follows the road there that its hull fits, not the soldiers', and
  checks the next stretch for hull clearance ([[Adaptive Navigation]]).
  The driver can reverse out of a jam. After 11 s of trying to advance within the same 10 m, the crew sets that
  approach aside for up to 65 s and looks for another post. It remembers the obstruction even if the
  new order leads back to the same bottleneck. If every approach failed, it retries the least costly one.
  Crews approaching the same flag spread to clear flanks. Gunners prioritise loaded transports, avoid
  duplicating infantry targets and break off if cover or smoke cuts their sight. A Panther warns before
  a burst. The Meerkat cannon locks its aim before firing and opens its breech to load. A hit during that
  interval bypasses the armour.
- **Out of ammo**, a crew brakes, gets out after 1.5 s to fight on foot, and the vehicle blows up at 5 s. It costs the
  army what one shot down does ([[A Vehicle Out of Ammo Is Left by Its Crew and Destroyed]]). A crew's rounds are the
  vehicle's own, so a commander who takes its gun has what is left. A Panther Supply carries crates
  instead of rounds. When it runs out the driver can still transport troops. See [[Vehicles]] for
  both armies' equipment and burst limits.
- **Hold Use** to take the wheel and gun together. Steer independently of the sight. Hold the exit control to
  brake. The vehicle must slow below 3 m/s and have a clear place to stand. A wreck throws the occupant clear,
  hurt but alive. A commander can still call personal vehicles with their own seats and supplies.
- **Take your squad.** A field Panther without cargo has two rear seats for following squadmates.
  Stop to let them board. The prompt shows how many seats remain. When you dismount they look for clear
  exits and the driver waits four seconds for you to get back in. The AI then resumes driving. Changing
  hands preserves ammunition, heat, damage and position.
- **Capture an abandoned Panther.** A hit that takes an AI-driven Panther below 22% hull can
  force its crew out if it still has ammunition and carries no passengers or cargo. Clear enemy soldiers
  within 12 m and hold Use when offered Capture. An abandoned vehicle self-destructs after 28 seconds.
  Seizing one costs its former army five reinforcements once. The new crew inherits the damaged vehicle.

| Action | Keyboard and mouse | Controller | Touch |
| --- | --- | --- | --- |
| Board | Hold E | Hold A | Hold Use |
| Drive and steer | W S and A D | Left stick | Left thumb |
| Aim and fire | Mouse and left click | Right stick and RT | Drag and Fire |
| Brake | Space | A | Brake |
| Slide | Shift | X | Slide |
| Leave | Hold E | Hold Y | Hold Out |

## Field engineering and combined arms

These orders run on the new battle plans. Older saved deployments keep their original rules.

- **Escort the Panther.** A carrier can take a reinforcement section from a secure post. The riders count
  against the army's limit while aboard. Contact, hull damage or arrival brings them out. A supply Panther
  needs 2.5 uninterrupted seconds stopped near a secure destination. A successful run returns up to five
  reinforcements and resupplies nearby allied players. Hit an enemy convoy or contest its flag to stall it.
- **Cover the engineer.** Either army can put a rifleman to work nearby. Suppression or a rescue call
  interrupts him, and a job he cannot reach in 13 seconds waits while he tries another. He can restore a damaged
  post, clear a blocked crossing, weld a stationary field vehicle
  or strip a wreck for up to two reinforcements. Welding preserves the magazine. Wrecks stay destroyed.
- **Mind the firing lane.** Barricades stop low shots and wear under fire. Flank the ends or fire from
  above. Wreck smoke hides targets from riflemen, squadmates and crew sights but rounds can still travel
  through it. Foot soldiers, squadmates and drivers look for a detour until the crossing reopens.
- **Break the warning.** Suppress an anti-tank gunner or a deployed machine gun before it fires.
  A Meerkat can fire over a ridge at a fresh radio contact. Move off the marked spot. Holding a working
  airfield allows a strafing run along a fixed 30 m line. Step sideways beyond its 4 m margin or protect
  a Panther or infantry gunner long enough for anti-air fire to bring the aircraft down.

## The ground

`planConquest(region, seed, level, sides)` finds five places of a region's own to fight over, 95 m apart or more, in a
line from one side's end to the other's, with ground nobody holds in the middle.
An army needs a way at least 10 m broad to each of them, not a footpath it would go up in file. The plan looks over up
to seven parts of the region for five such posts. Where no part gives a fight, as on some days at a place that has only
one, it goes over them again with new draws, so a contested front can be fought every day.
The outposts use the two Foundries' paint and insignia.
A bunker has a firing slit, a vehicle bay has two open ends and a field office is shut, one solid block. Offices, relays
and freight divide the approaches. The seed and free ground determine which structures fit. Cover, clearance,
navigation, shadows and stages of demolition use the same pieces. When a flag changes hands the equipment keeps its
builder's colours.

## On screen

- **The bar at the top** has both sides' numbers and the five posts by letter, shaped and coloured by whose each is.
  The posts are pinned in the view and on the compass, and the ring at the feet shows how the fight for one goes.
- **The codex** marks every post, nearby soldiers, vehicles and active army fire missions.
  A dashed line shows where an allied crew intends to go. The bar under a post marks the motor pool.
- **Sides are never told by colour alone**: the squad's posts and the enemy's have marks of different shapes too.

## Limits

- The test pilot in `conquest/tests/stand_in.rs` can play mirrored fights with up to three AI squadmates. It skips
  vehicles and support calls. Measure full battles again after a change to the forces, cover or steering.
- Tested offline only: no one has said how the vehicles, the observers or Grim's odds are in a person's hands, with a
  Company, or on a real pad or phone.
- At Vitria's Pale Shards, Eidolon's Faint Echo and Chime's Facet Ridge an outpost's mast or roof comes up to 0.4 m
  through a ruin's thin upper floor. It blocks nobody.
- The posts change with the day, and a post can have only a narrow way to it. Over eight days it was so in 44 of 1312
  fights: on each at Moth's Last Echo and Tern's Foxtail, on six at Eidolon's Choir Loft and Moth's Dish Array, on three
  at Ember's Old Ladle, Parch's Well Seven and Rusk's Battery Hill, and on one or two at six others.
- Squadmates do not shoot at vehicles, the crews of the armies' vehicles do not aim at the Lattice, and the map cannot
  be opened from a gun.
- A field Panther was not tried with its commander losing the connection, with squadmates aboard as it is destroyed, or
  with two commanders who reach for it together.
- In 24 battles between armies alone, on Hard with no commander taking part, a post changed hands three to six times
  before the end, and the allied army won two. With commanders the numbers are not known.
- Army crews deploy the cannon Meerkat. Commanders can bring their own vehicle variants through [[Ordnance]].
