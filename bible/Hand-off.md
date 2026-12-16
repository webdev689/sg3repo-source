---
type: index
---
# Hand-off

Where the work stands. One screen at most. It names no open pull request, so a merge never leaves it wrong: a
session's start reads them from GitHub, and each one's detail stays in it.

## Next

- **Stargrim has turned.** It is now a competitive PvE shared experience, similar to Helldivers
  ([[Stargrim Turns Into a Competitive PvE Shared Experience, Similar to Helldivers]]), designed in the owner's
  [[Game Design]], which arrives a revision at a time and replaces the copy in `00-Game` whole, its author appendix
  of story spoilers included ([[The Game Design's Spoilers Go in the Repository]]).
- The forge goes ([[The Current Rendering Pipeline Goes Away]]): the owner makes all the sprites in ChatGPT and hands
  them over soon. The testground and testspace draw through the forge, so it leaves in the change that brings the
  first sprites in, and the site never stands empty.
- What of the build stays waits on the owner: the room, the testground's walker, blade and rifle, the testspace's ship
  and the forge ([[The Room]], [[Testground]], [[Testspace]], [[Sprite Forge]]). The core's architecture stands
  ([[Architecture]]).
- The site is live at stargrim.pages.dev and publishes on each push to main: the testspace, and the testground at
  `/testground/` ([[The Testground Goes Live Beside the Testspace]]). The figure's strips go to R2 and are fetched
  ahead of need ([[The Forge's Renders Are Published and Fetched as No Shores Does]]), but a browser reads them from R2
  only once the bucket's CORS rules allow stargrim.pages.dev, which the owner adds; until then the site reads its own
  copies, as before. A failed publish to R2 leaves the site deploying from its own copies.
- Nothing else is deployed. A deploy needs the owner's yes, the Cloudflare account's D1 database and the pages'
  origins set ([[The Server]], [[Accounts]]); the accounts need the Workers paid plan's processor time for a password's
  hashing, and before the rooms go live, a test deploy measures what one very large message costs a room
  ([[The Server]]).
- The plain text and dialogue checks come with the words editor, a pick of its own ([[The Repo Checks]]).
