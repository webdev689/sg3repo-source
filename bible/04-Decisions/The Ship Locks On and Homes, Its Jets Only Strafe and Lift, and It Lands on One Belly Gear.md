---
type: decision
date: 2026-12-14
status: replaced
---
# The Ship Locks On and Homes, Its Jets Only Strafe and Lift, and It Lands on One Belly Gear

Replaced by [[Space Combat Goes, and the Codebase Is Cleaned Up for the Turn]].

After flying the testspace once it was live:

> "Notes:
>
> 1. The movement thrusters (not the boosters) should only fire when moving side to side, or up and down
> 2. When aiming you ship upwards, the texture switches
> 3. Theres a weird jitter when boosting that makes the ship fuzzy
> 4. Theres a lot of flickering in animations when moving around
> 5. The missiles dont fire properly, they should fire straight from the ship to their locked target.
> 6. Blasters and photon dont seem to damage much? Also implement a proper lock on function when aiming on an enemy
> for a bit. Blaster shots should hone in on their target
> 7. Make movement more responsive, less latency
> 8. Focus on one single ship pattern for now, and hone in the colors (simple names)
> 9. Redesign the landing gear. It should be integrated into the ship. Not on the outside. One large landing gear that
> comes from the middle of the bottom
>
> Take your time, be detailed, and come back when this is 100%
> Take your time, be as detailed as possible"

## What it settles

- The ship's movement jets fire only while it moves side to side or up and down; the main engines are as they were.
- Aiming the ship upward does not switch its look.
- Boosting does not jitter or blur the ship, and moving around does not make its animations flicker.
- Aiming at an enemy for a while locks onto it.
- Missiles fly straight from the ship to their locked target.
- Blaster shots home in on their target.
- The blasters and the phaser do more damage.
- Movement is more responsive, with less latency.
- For now the ship has one pattern, and its colours are honed and go by simple names. This narrows, for now, the
  patterns [[Starships Are Forged Like the Figure and Flown Freely, Arcade Style, Seen From Behind]] let be changed.
- The landing gear is one large gear integrated into the ship, coming down from the middle of its belly; since
  changed by [[The Ship Lands on Three Smaller Gears, and Its Boost Is Faster With Camera Effects]].

Links: [[Flight]], [[Testspace]], [[Ship Forge]],
[[Starships Are Forged Like the Figure and Flown Freely, Arcade Style, Seen From Behind]]

## Claude's calls

Each is the owner's to change.

| Call | Where |
|---|---|
| The retro fires no jets either: no jet shows unless the ship strafes or lifts, and the two jets that only the retro fired are gone from the model | [[Flight]], [[Ship Forge]] |
| A drone within 6° of the nose and 400 m, held there for three quarters of a second, is locked; the lock holds while the drone is up, within 400 m and within 30° of the nose, and passes to another drone held for the same time | [[Flight]] |
| A missile launched with a lock leaves aimed at the drone and flies at it however it moves; without a lock it flies straight ahead | [[Flight]] |
| A bolt fired with a lock leaves aimed at the drone and turns after it, up to 3 radians a second; without a lock both guns' bolts meet 200 m ahead, where the aiming ring is drawn | [[Flight]], [[Testspace]] |
| A bolt does 2.5 damage and the phaser 10 a second, so four bolts or a second of the beam take a drone down | [[Flight]] |
| The turns reach the stick's rate in about a twentieth of a second, the engines and the jets push harder, and the flight assist damps drift twice as fast | [[Flight]] |
| The camera follows the ship's turns twice as fast, lagging 8° at the fastest pitch, and trails only the ship's moves across the view, never along its nose, so a boost holds the ship still | [[Testspace]] |
| The ship is drawn where it is between the rules' ticks, and so are its shots | [[Testspace]] |
| The ship is drawn with its nose up or down in steps of 5°, and keeps the picture it shows until another is nearer by more than 1.5° | [[Ship Forge]], [[Testspace]] |
| The plumes, the phaser's lens and a missile's flare flicker twelve times a second | [[Testspace]] |
| The paint keeps its four channels, primary, secondary, trim and engine, each painted one of twelve colours: White, Cream, Grey, Black, Red, Orange, Gold, Green, Blue, Cyan, Tan and Brown | [[Testspace]] |
| The gear is a bay in the belly under two doors that swing down and out, then a leg that telescopes 2.5 m down onto a broad foot; stowed, all of it sits inside the hull; since changed by [[The Ship Lands on Three Smaller Gears, and Its Boost Is Faster With Camera Effects]] | [[Ship Forge]] |
| The readout closes a bracket on the drone being locked, marks the lock, and shows a damaged drone's strength | [[Testspace]] |
