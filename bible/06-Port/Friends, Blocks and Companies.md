---
type: pick
status: ported
area: architecture
from:
  - server/accounts/friends.ts
  - server/accounts/companies.ts
  - server/accounts/social.ts
  - client/src/game/rosterTab.ts
commit: 2340a9c554595db03ebe50bafe4c38b51cdfcaba
---
# Friends, Blocks and Companies

How No Shores' players find each other and go together, for friends to meet in one city
([[The Intro Is Solo, Sol Court Holds 16, and Missions and a Vessel Hold Four]]). How it works here:
[[Friends and Companies]].

## What comes over

- Friends asked by username, one row a pair, so an ask that crosses another accepts it.
- Blocks, which the one blocked is never told of.
- A Company of up to four with a leader: invites that stand ten minutes, the lead handed on, and a member away ten
  minutes let go.
- Going to a friend where they are.

## What is better

- **The menu asks for all of it in one read**, every half minute and after each ask, where No Shores read each list
  apart.
- **Friends land together without choosing to**: the accounts know who is in which copy of the city, and name the copy
  in the ticket. No Shores' page tried each copy for its friend.
- **The Social tab was here already**, drawn by ChatGPT, and keeps its design: the actions it had now do what they say.

## What stays behind

- Who may see where a player is, as a setting: every friend and Company member may. Stargrim has no need of it for
  boarding, as only a Company boards its leader's vessel ([[Only a Company Boards Its Leader's Vessel]]).
- Guilds, chat, mutes, reports and the finder that fills a Company with strangers, which are picks of their own.
