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
| The slot carries the Medpatch, and the Repair Tool while it is in the hand or a hull beside the player needs it ([[The Repair Tool Is Taken Out by Its Own Key]]). The Ammo Crate's rules are in, but nothing in the campaign stocks a crate yet | A crate's stock is the room's still to come. |

Related: [[The Armory and the Honorblade]]
