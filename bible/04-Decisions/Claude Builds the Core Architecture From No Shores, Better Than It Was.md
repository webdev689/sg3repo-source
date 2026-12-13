---
type: decision
date: 2026-12-13
status: in force
---
# Claude Builds the Core Architecture From No Shores, Better Than It Was

Shown No Shores' core in five parts, each a port of its own:

1. The game thread: the game runs in its own background thread, so the page itself only handles keys, mouse, sound
   and saving.
2. GPU drawing: WebGPU only; the GPU does the heavy drawing work, not the processor.
3. The server: the server is the only authority. Players join rooms, and both sides read their messages from one
   shared definition, so they can't drift apart. A client on the wrong version gets reloaded.
4. Prediction: the same game rules run in the browser, so moves feel instant, and the server corrects them.
5. Accounts: sign-in.

The owner answered:

> "I need to go to bed.
>
> 1. I want you to do all of this. Take your time, be as detailed as possible, and make this even better than what we
> are porting.
> 2. When finished do a deep comprehensive audit
> 3. When finished with that do a 2nd deep comprehensive audit
>
> This is your baby. Nail the foundational archetecture, be as detailed as possible and come back when this is
> finished in full."

## What it settles

- All five parts of No Shores' core come over, as they were shown: the game thread, GPU drawing (WebGPU only), the
  server, prediction and accounts.
- Each is built better than No Shores has it, not copied.
- The work is checked by two deep audits, one after the other, before it goes to the owner.
- The engineering calls within the five parts are Claude's. The game's design stays the owner's.

Links: [[Architecture]], [[Porting from No Shores]], [[Stargrim Is a Shared Space Action RPG, Built Architecture First]]
