---
type: index
---
# Hand-off

Where the work stands. One screen at most. It names no open pull request, so a merge never leaves it wrong: a
session's start reads them from GitHub, and each one's detail stays in it.

## Next

- **The workflow from now on**: the owner builds in ChatGPT and sends its pull requests over, and Claude integrates
  each ([[ChatGPT Builds, and Claude Integrates Its Pull Requests]], [[Integrating a ChatGPT Pull Request]]).
- **Stargrim has turned.** It is now a competitive PvE shared experience, similar to Helldivers
  ([[Stargrim Turns Into a Competitive PvE Shared Experience, Similar to Helldivers]]), designed in the owner's
  [[Game Design]], which arrives a revision at a time and replaces the copy in `00-Game` whole, its author appendix
  of story spoilers included ([[The Game Design's Spoilers Go in the Repository]]).
- **The codebase is cleaned for the turn** ([[Space Combat Goes, and the Codebase Is Cleaned Up for the Turn]]): the
  forge, the testground, the testspace, flight and the dress passed on are gone. What stands is the core
  ([[Architecture]]): the game page, walking the player's body seen from above as a marker ([[GPU Drawing]]), the
  room stepping every player's walker and combat ([[The Room]], [[The Walker]], [[Combat]]), the rooms online and the
  accounts ([[The Server]], [[Accounts]]).
- **Every screen, from the start**: the game and its UI are built for every screen size and for mobile as each part
  comes ([[Every Screen Size and Mobile From the Start]]). How touch plays and how much each screen shows wait on the
  owner ([[How the Probe Is Moved]], [[How Much of the World a Screen Shows]]).
- **ChatGPT's first handoff is coming in** ([[Checking the Stargrim Builds]]): 25 packages, verified, staged and
  played outside git, about 1.3 GiB of art, film and sound, one pull request a stage, in the handoff's order. (1) is
  in: the art is served from Stargrim's own R2 bucket, filled by the deploy ([[The Art]]), and the opening film and
  its title play before the game ([[The Opening]]). Next, (2) The Hollow Orbit, the opening mission, with the Bulwark's
  brood kept apart, signing up through the accounts, and the HUD and the pause menu, which show its health, enemies
  and weapons; then (3) the art master's crew and weapons, the civilians, motion, wounds, Gatling and Lattice, then
  the Panther and its driving; and (4) the vessel, the Keel Yard, Raum, Conquest and the planets. The audio stays as
  it came until the owner picks takes. Each is drawn anew with WebGPU and its rules move into Rust, decided by the room
  ([[Architecture]]); how it looks, sounds and plays comes out the same as ChatGPT built it, checked side by side
  against its build ([[ChatGPT Builds, and Claude Integrates Its Pull Requests]]). The page's marker, the walker and
  the placeholder controls give way to them. The proposals the builds mark for review wait on the owner
  ([[The Stargrim Builds' Proposals]]).
- **The game is live** ([[Everything Merges and Deploys]]): each push to main deploys the accounts, the rooms, the art
  and the page at stargrim.pages.dev, which plays online in them ([[Deploying]]). The accounts on the Workers Free plan
  serve guests, but a password's hashing needs the paid plan's processor time ([[Accounts]]), and what one very large
  message costs a room is not yet measured live ([[The Server]]).
- The plain text and dialogue checks come with the words editor, a pick of its own ([[The Repo Checks]]).
