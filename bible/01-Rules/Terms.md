---
type: rule
status: in force
---
# Terms

One word per thing the player meets, everywhere it shows ([[Plain Text]], rule 1). A term comes from the owner: a
decision, or the owner's own edit to the game's words. A new row is the owner's to add.

| Thing | Say | Never say | From |
|---|---|---|---|
| Getting up onto a ledge or a rail | Climb | mantle, mantling | [[Every Line in the Game Keeps the Laws on Text]] |
| The grenade a Starfarer throws | Frag grenade, or frag | fragmentation | [[Every Line in the Game Keeps the Laws on Text]] |
| The grenades that burn and that pull in | Inferno, Vortex | incendiary, implosion | [[Inferno and Vortex Are Bought or Found, and Recruits Roll Their Kit]] |
| The up to four who deploy together | Squad | fireteam | [[Every Line in the Game Keeps the Laws on Text]] |
| Muting a member on Discord for a while | Timeout | time-out | [[Every Line in the Game Keeps the Laws on Text]] |
| The device on the wrist, with the map, the tasks and the orbitals | Codex | wrist map, wrist console | [[The Wrist Map Is Called the Codex]] |
| A round place in space with regions to fight over | Planet | worlds, world index | [[The Galaxy's Text Says What Is There, With One Name for Each Thing]] |
| One of the parts of a planet that a faction can hold | Region | | [[The Galaxy's Text Says What Is There, With One Name for Each Thing]] |
| The map on the bridge that shows the war | Galaxy map | galaxy table | [[The Galaxy's Text Says What Is There, With One Name for Each Thing]] |
| Where a mission's transmat takes the squad home, and going there | Extraction, extract | | [[The Galaxy's Text Says What Is There, With One Name for Each Thing]] |
| The three missions | Operation, Defense, Conquest | walled place | [[The Galaxy's Text Says What Is There, With One Name for Each Thing]] |
| What a side in Conquest sends in for its fallen | Reinforcements | | [[The Galaxy's Text Says What Is There, With One Name for Each Thing]] |
| American spelling | Color, gray, armor, center, harbor, meter, canceled | colour, colours, grey, armour, centre, harbour, metre, metres, cancelled | [[Every Line in the Game Keeps the Laws on Text]] |

## Why

The owner set it for No Shores and brought it over ([[No Shores' Laws on Text Come Over to Stargrim]]).

## How it is checked

`tools/words/textLaws.test.ts` ([[Running the Checks]]) refuses each "Never say" in every line a player reads.
