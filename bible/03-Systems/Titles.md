---
type: system
status: live
code:
  - shared/crew/titles.ts
  - shared/crew/titleTasks.ts
  - shared/crew/missionDeeds.ts#deedsAt
  - server/rooms/missionPay.ts
  - server/accounts/commandSpoils.ts#simulateFlight
  - server/accounts/commandHonours.ts#earn
  - server/accounts/earnings.ts#titlesOf
  - client/src/game/crewDesk.ts
  - client/src/page/titleBand.ts
  - client/src/page/titlesCard.ts
  - client/src/page/titlesLook.ts
  - client/src/page/sealShield.ts
  - client/src/page/sealArt.ts
---
# Titles

A title is a seal of tasks. All of them done, it is the commander's for good, and they wear one at a time over their
callsign ([[Titles Are Earned by Tasks, Not by Level]]). Ported from No Shores ([[Titles and Their Seals]]).

## How it works

- **The table** (`titles.ts`) is the whole tuning: each title's number, name and colors, and its tasks with their
  words and targets. A task counts one kind of moment: a mission won, a special job done, an enemy killed, a squadmate
  rescued or a last stand. It may ask for a kind of mission, a difficulty or a job, and may count each different region
  once. A title's number and a task's `id` never change, as saves and records keep them.
- **The room says what was done** (`deedsAt`). As a mission ends it adds to each commander's pay what they and their own
  Starfarers did there, from the rules' final state. A win and a special job are the whole squad's. Kills, rescues and
  last stands are the commander's own soldiers'. A marked creature counts whether a recorder or the day's own orders
  named it, and a settlement counts as the war secures it, though nobody got out.
- **Independent commanders** use the same `deedsAt` and `countDeeds` on every paid mission. For a flight with
  no player, the watch models the squad's final state from its orders, battle and extraction. Each vessel records
  its own tasks. A drill, a second copy of a payment or a pilot's choice of goal cannot grant any credit.
- **The accounts count it once** (`earnings.ts`), in the row that keeps the mission's pay and in the same write, so a
  retry adds nothing ([[The Economy]]). Two missions flown at once by one commander count as one. A count is kept past
  its target, so a target raised later takes nothing back.
- **The titles that levels gave stay.** A record from before the tasks takes those the commander's level had reached,
  as the first mission is counted for it (`recordAt`).
- **Which titles are theirs** goes out with the commander's file and with every answer about their crew. The room that
  loads a file shows only those in Sol Court ([[The Shared City]]), and the pause menu lets only those be worn. A file
  never decides it: the accounts write that part over as they hand one out (`paidUp`).
- **The player is told** of each task done and title earned as their record is next read (`CrewDesk`). What was done
  before the session says nothing.

## What the player sees

- **Titles**, beside View ID on the pause menu's Commander tab, opens the card. It says how many of the six are theirs.
  The Title slot of the Commander ID opens the same card.
- **The seals** are down its side, each a pixel art shield with an emblem of its own: gold on the title's cloth once
  earned, gunmetal before. Its bar has a piece for each task, as full as the task is. The page beside them has the
  picked title's seal and band, its tasks, and Equip or Unequip. A glint crosses the seal of an earned one.
- **The first time an earned title's page is opened**, gold runs down over the gunmetal its seal was.
- **New** is a gold mark on the button and the seal, from when a title is earned until its page is opened. The browser
  keeps which were opened, for each slot's commander.
- **Alone**, the card shows the tasks and says that they count on missions flown online.
- **What the accounts say while a card is open** is drawn as it closes.

The emblems: a compass star over a hill road (Pathfinder), a relay mast on the air (Signal Keeper), a walker on the
dunes before a low sun (Dust Walker), a star over two bars of rank with a stud for each of the five posts (Iron
Commodore), two going out through a lit door, one holding the other up (Last One Out), and the ringed world under a
crown (Warden of Raum).

## Limits

- Missions flown before the tasks count toward none.
- The seals have no art file. Their pixels are rows of letters in `sealArt.ts`, changed there, and their cloth and light
  are the title's own colors.
- Different regions open as the war moves. By its clock alone, 15 with an Operation took about 10 days and 25 about
  three weeks, however much is flown. What players win may change that.
- Accounts put back to a release from before the tasks lose the tasks of each commander they then pay.
- Another machine marks nothing as new the first time it shows a commander.
- Tested offline: the counting against a local database, and the card in headless Chromium at the sizes of a phone, a
  tablet and a desktop. Not yet tried live, with a screen reader, a real pad or on a real phone. How long a title takes
  is an estimate.
