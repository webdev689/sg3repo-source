---
type: system
status: live
code:
  - client/src/net/missionLink.ts#openMissionLink
  - client/src/rules/mission.ts#loadMission
  - client/src/game/fixedStep.ts#FixedStep
  - client/src/net/linkMeasure.ts#LinkMeasure
  - client/src/net/pace.ts#Pace
---
# Prediction

The player's own run moves the moment they press, though the room ([[The Room]]) is the only authority: the page
plays its own run of the mission with the same rules the room does, and never waits for it. [[The Connection]] says
how the game reaches the room.

## How it works

- **Ticks.** The game plays the rules' ticks, 60 a second, whatever the frame rate (`game/fixedStep.ts`): a frame plays
  the whole ticks its time adds up to and carries the rest to the next. A long frame (a stall, a tab come back) plays
  0.14 seconds of its time, at most nine ticks with the share carried, and lets the rest go (`game/game.ts`). A frame
  that is still behind a shared mission after a tick lets its other ticks go too ([[The Shared Mission]]). A paused or
  fallen run plays its ticks too, which the rules stand it still in, so the room hears from a player waiting on a menu
  and never lets them go as away.
- **Keeping to the room's clock** (`net/pace.ts`). Inputs that wait in the room lengthen the time from each sent to
  the answer that shows it taken. When even the quickest of a second's answers comes later than the quickest since
  the join by more than half the room's slack, the page plays one tick fewer, so a page whose clock runs fast never
  has inputs let go ([[The Room]]).
- **Each tick** the page steps its run with the player's input, then hands the link (`net/missionLink.ts`) that input
  and the run's fingerprint. The link numbers it from 1 for each join and sends it once: a room's channel, a WebSocket
  or a thread's port, loses nothing and keeps the order.
- **The room's word.** The room steps its own run with the same inputs and answers with its fingerprint; nothing is
  corrected. Where the two came out otherwise, the room closes the player as disagreed and the page joins again at
  once, making its run anew from the file the room loads and the seed it draws (`onStart`). Only the room's run saves.
  A run that had left the title for the campaign goes on through the crossing to its file; one at practice, whose file
  is never kept, stays at the title.
- **The link's measure** (`net/linkMeasure.ts`). With `?perf`, the readout shows the lag, from an input sent to the
  first answer that stepped it, smoothed as TCP smooths its round trip, with how far it strays.

## Limits

- The page predicts only its own run; nothing others do touches it. A mission a Company shares is predicted another way
  ([[The Shared Mission]]).
- A network whose answers come more than half the slack slower than at the join, for good, holds the page back a tick
  a second, a sixtieth of its speed, until it joins again.
