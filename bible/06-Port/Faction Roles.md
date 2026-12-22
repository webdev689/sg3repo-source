---
type: pick
status: ported
area: architecture
from:
  - server/accounts/linked.ts
  - server/bot/modules/game.ts
  - server/bot/modules/gameHouses.ts
  - server/bot/law/gameShape.ts
commit: 2340a9c554595db03ebe50bafe4c38b51cdfcaba
---
# Faction Roles

No Shores' house roles: the bot keeps each linked member's role in step with the game
([[Discord Signs Players In, and Factions Are Roles There]]). How it works here: [[The Discord Bot]].

## What comes over

- The accounts' second binding, for the bot alone, and the two things it may ask.
- The role given on joining, and the sweep every ten minutes, 50 changes at a time, which takes nothing away while the
  accounts do not answer.
- `/link`, and the member's commander and faction as words a message may use.

## What is better

- **The factions are one list** the game and the bot both read (`shared/armory.ts`).
- **The layout makes the four roles** and turns the module on, so there is no role to make or pick by hand.
- **A role deleted or out of the bot's reach** is passed over for that sweep, not tried again for each member.

## What stays behind

- The developers' roles and the game's news in Discord, which read tables Stargrim does not have.
