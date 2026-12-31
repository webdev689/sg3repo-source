---
type: rule
status: in force
---
# Dialogue

What a character says, aloud or on screen. [[Plain Text]] holds for every line; dialogue holds to more, because a
player hears it while they play.

1. **One breath a line.** A line holds at most 14 words. A bark, shouted over the noise, holds at most 5. Three of the
   chase's keep their 6 ([[Four Chase Lines Stay in the Owner's Words]]).
2. **Short turns.** A speaker says at most two lines before someone else speaks or the player acts.
3. **Short scenes.** A scene holds at most 8 lines. What it cannot say in 8 is shown.
4. **No em dashes.** No em dash, en dash or double hyphen, and no ellipsis: a pause is a full stop. One line keeps its
   three dots ([[One of Venn's Lines Keeps Its Three Dots]]), and seven keep their two
   ([[The Owner's Intro Lines Stay as Typed]], [[Four Chase Lines Stay in the Owner's Words]]).
5. **Said as people say it.** No line explains the game's systems (no "XP", no "quest", no key names; a prompt names
   the key, a person never does), no stock phrase a player has heard in a hundred games, no line that only restates
   what the picture shows.
6. **Always heard.** Every line has a speaker with a voice: a line on screen is a line heard, and a voice is only ever
   heard with its words.
7. **Nothing the owner has not set.** No line names a place, a people or a past the owner has not named. A mystery
   stays one.
8. **Never as if AI wrote it.** No quip in every line and no tidy list of three: a line reads as its speaker would say
   it.

**Replies.** A reply the player picks in a talk is the player's choice, not a line: it is never voiced, and rule 6
asks no voice for it; it keeps to rules 1 and 4. Picking one is the player acting, so each answer is a scene of its
own under rules 2 and 3.

## Why

The owner set it for No Shores and brought it over ([[No Shores' Laws on Text Come Over to Stargrim]]).

## How it is checked

`tools/words/textLaws.test.ts` ([[Running the Checks]]) refuses a line or a bark that is too long, a dash and an
ellipsis, in the files it lists as spoken. Review holds the rest at each pull request: the turns, the scene's length
and how it sounds. The envoys' and vendors' lines are held in `client/src/game/courtResidents.test.ts`, with every day's
stock filled in.
