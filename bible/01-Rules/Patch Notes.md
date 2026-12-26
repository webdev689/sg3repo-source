---
type: rule
status: in force
---
# Patch Notes

What players read about an update: a pull request's "Patch notes" section, which [[The Launcher]] shows among its
update notes and the Discord bot posts ([[The Discord Bot]]), and any other post about an update. They are written in
ASD-STE100 Simplified Technical English (STE), the controlled English written for readers whose first language is
another. [[Plain Text]] holds for every line as well.

1. **Words.** STE's approved words in their approved meanings. The game's own names (an item, a skill, a place, a
   control) are names: written as the game shows them, a name mid-sentence keeps its capital, or it is marked
   **bold**. One thing has one name.
2. **Verbs.** The simple present, the simple past and the future, in the active voice. A past participle only as an
   adjective. No -ing verb form outside a name. No helping verb that makes a complex verb ("has been", "have fixed").
3. **Sentences.** One topic. 25 words at most. An instruction is 20 words at most, in the imperative, its condition
   first. An article or "this" before a noun where it fits. No noun cluster past three words.
4. **Items.** Each list item is a paragraph: one topic, six sentences at most. The launcher and Discord show 12 items
   of 300 characters at most, so an update with more puts what goes together in one item, the most noticed first.
5. **Punctuation.** No semicolons. No contractions.

STE counts a hyphenated word, a number with its unit, and a name in bold, code or quotes as one word each.

## Why

The owner set it for No Shores, as DFO Online had it, and brought it over
([[No Shores' Laws on Text Come Over to Stargrim]]). Claude writes each update's notes by it
([[Claude Fills In the Update Notes From the Patch Notes, as No Shores Writes Them]]).

## How it is checked

The patch-notes check reads each pull request's notes, and its title where the notes give none
([[The Patch Notes' Check Reads a Pull Request's Title Where Its Notes Give None]], [[Running the Checks]]). Review
holds the rest: the words, the topics, the articles and the voice.
