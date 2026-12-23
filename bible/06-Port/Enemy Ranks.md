---
type: pick
status: ported
area: rules
from:
  - bible/05-Decisions/Enemies Come in Five Ranks, After Destiny.md
  - bible/02-Systems/Enemies.md
  - client/src/combat/foeBars.ts
  - crates/foes/src/shoot.rs
commit: 2340a9c554595db03ebe50bafe4c38b51cdfcaba
---
# Enemy Ranks

No Shores' six ranks, Lesser to Boss: how much health an enemy has, how hard it hits and the colour of its bar
([[Enemies Come in Ranks, and Soldiers in Three Types]]). How they work here: [[The Enemies]].

## What comes over

- The six ranks in their order, and each one's health and might as shares of the others'.
- The bar's colours: orange for a Major, yellow for an Elite, with one chevron, and a Miniboss, with two.
- A Miniboss that quickens at 35% of its health, and a Lesser that leaves nothing.

## What is better

- **Measured from the Minor**, who is each enemy as it already stood here, so the ranks are one short table.
- **Every ranged attack warns**, at every rank.

## What stays behind

- Grace, parrying, blocking, dodging and reaction times, which no enemy here has.
- The bars and names over Lessers and Minors, which a horde has no room for.
