---
type: decision
date: 2026-12-22
status: in force
---
# The Utility Slot Uses a Medpatch

> "New PR introduces new utilities, which should give use to the slot"

## What it settles

The field HUD's utility slot does something: **F**, **D-pad left** or a tap on the slot raises a Medpatch, and the
room heals the soldier with it ([[Utilities and Throwables Have Three Grades]]).

## Claude's calls

| Call | Why |
| --- | --- |
| The slot works in the field, in the intro as on a deployment; never in practice or the drill, or outside a mission | It is where the HUD shows the slot and its count. |
| The room picks the patch: the smallest grade carried that fills the missing HP, else the largest one carried | One key, chosen in a smart way, as the melee key is ([[One Key for Every Melee Attack]]); a small wound keeps the better patches. |
| The patch rises on its enter clip (0.54 s), then plays its use clip and heals half a second into it (`USE_TICKS`); then the gun returns | ChatGPT's carry film and its heal timing, as made. |
| A patch in hand holds both hands: no shot, strike, reload, switch or interaction. A throw, the melee key, drawing or sheathing the blade, a climb, a pause or death puts it away unspent | The film shows the patch and not the gun; the rules' own check (`utility_ready`) says when a use may go on. |
| It rises over a drawn Honorblade too, and the blade comes back up after it; only a strike, a draw or a sheathe under way is finished first | The owner's report on 24 December: "you cant heal with the melee out". |
| A reload in hand is finished first: the key does nothing until then | Both hold both hands; the patch used to heal while the reload went on. |
| At full health on a deployment, the key still opens the utility's inspection | Nothing to heal, and ChatGPT's inspection stays reachable from the slot. |
| A recruit can equip a Medpatch, Repair Tool, Ammo Box, Med Drone or Support Drone | One slot per soldier. The intro retains its own issue. |

## Field devices

Choose the utility for each soldier in the crew loadout or Storage. Every faction envoy sells permanent crew
unlocks. Each sortie issues the best grade owned to each soldier equipped with it. The Common Ammo Box is
standard issue. A recruit can arrive with an empty slot. The Utility key (F by default), D-pad left and a tap
on the slot use the same room command.

| Utility | Common | Uncommon | Rare |
| --- | --- | --- | --- |
| Ammo Box | 1 box | 2 boxes | 3 boxes |
| Med Drone | 50 HP | 100 HP | 150 HP |
| Support Drone | 30 rounds | 60 rounds | 90 rounds |

- The Ammo Box fills carried personal firearms, including the stowed weapon. The room checks at both ends of
  the carry film. If already full or interrupted before use, the soldier keeps the box. Vehicles and ordnance
  use their own supplies ([[Only the Ordnance Pack Refills Ordnance Weapons]]).
- A drone launches once per sortie. It follows at its owner's right shoulder
  ([[A Drone Flies at the Right Shoulder, in Plain View]]) for up to 45 seconds, then burns out harmlessly.
  Emptying the reserve or losing the soldier also ends the flight. The slot shows seconds and reserve.
  Boarding a vehicle suspends healing and shooting while the clock keeps running. The flight stays with its
  soldier during a disconnect or a Last Stand change of control.
- The Med Drone sends up to 3 HP every quarter second. The link spends only the health it restores.
  A full soldier can launch it in advance. It can heal a bionic soldier and cannot revive anyone.
- The Support Drone fires at most four times a second. It looks for the closest exposed hostile within
  22 metres, avoids sleeping targets and waits for a clear line past friendly bodies and cover. Its rounds
  come from the drone. A missed opportunity spends nothing.

See [[The Armory and the Honorblade]], [[Utilities and Throwables Have Three Grades]] and
[[The Repair Tool Is a Utility a Starfarer Equips]].
