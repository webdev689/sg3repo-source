---
type: procedure
---
# Porting from No Shores

A system No Shores already has comes over whole and better, without asking the owner; only Stargrim's own game design
goes to the owner ([[What No Shores Already Has Comes Over Whole, Without Asking]]). Each comes over smaller and better
organised than it was.

1. **A Pick note for each system**, made from the Pick template and kept in `06-Port`, says `approved`. Game design
   the owner has not settled goes to the owner first.
2. **The Pick note records the No Shores paths and the commit read.** That record lives here, never in the code.
3. **Read No Shores' version as the specification**: what it does, its data and tuning, the cases its tests check.
4. **Bring the whole system over**: nothing it needs is left behind. No dead code, and nothing No Shores alone uses.
   No Shores' names for its places and people stay behind.
5. **Carry its tests over** as Stargrim's own, for the behaviour that comes.
6. **Write its note** (`02-Architecture`, `03-Systems`, or `05-Procedures` for a tool) and mark the Pick note
   `ported`, in the same pull request.
