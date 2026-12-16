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
- **The codebase is cleaned for the turn** ([[Space Combat Goes, and the Codebase Is Cleaned Up for the Turn]]): the
  forge, the testground, the testspace, flight and the dress passed on are gone. What stands is the core
  ([[Architecture]]): the game page, walking the player's body seen from above as a marker ([[GPU Drawing]]), the
  room stepping every player's walker and combat ([[The Room]], [[The Walker]], [[Combat]]), the rooms online and the
  accounts ([[The Server]], [[Accounts]]).
- **The sprites come next**: the owner makes them in ChatGPT and hands them over
  ([[The Current Rendering Pipeline Goes Away]]). Where they are kept waits on the owner
  ([[Where the Sprites Are Kept]]). The rules' frame counts are placeholders until the sprites' frames set them.
- The site at stargrim.pages.dev still serves its last deploy, the testspace and the testground, and nothing
  publishes to it; the forge's renders still sit in R2. Taking either down is the owner's to say.
- Nothing else is deployed. A deploy needs the owner's yes, the Cloudflare account's D1 database and the pages'
  origins set ([[The Server]], [[Accounts]]); the accounts need the Workers paid plan's processor time for a password's
  hashing, and before the rooms go live, a test deploy measures what one very large message costs a room
  ([[The Server]]).
- The plain text and dialogue checks come with the words editor, a pick of its own ([[The Repo Checks]]).
