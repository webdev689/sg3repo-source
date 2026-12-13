---
type: procedure
---
# Porting from No Shores

Stargrim takes from No Shores only what the owner picks
([[Stargrim Is Built in Its Own Repository From Picks of No Shores]]), and each pick comes over smaller and better
organised than it was.

1. **The owner approves the pick.** Its Pick note, made from the Pick template and kept in `06-Port`, says `approved`.
2. **The Pick note records the No Shores paths and the commit read.** That record lives here, never in the code.
3. **Read No Shores' version as the specification**: what it does, its data and tuning, the cases its tests check.
4. **Bring over only what the pick needs.** No dead code, and nothing No Shores alone uses. No Shores' names
   for its places and people stay behind.
5. **Carry its tests over** as Stargrim's own, for the behaviour that comes.
6. **Write its note** (`02-Architecture`, `03-Systems`, or `05-Procedures` for a tool) and mark the Pick note
   `ported`, in the same pull request.
