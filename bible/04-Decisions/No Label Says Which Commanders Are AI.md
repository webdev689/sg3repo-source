---
type: decision
date: 2027-01-01
status: in force
---
# No Label Says Which Commanders Are AI

> "Also remove the visible AI details from player facing, like the lists"

The owner later specified one visual distinction for the commanders run by the game's own rules.

> "The only thing I want is to give them a small detailed ai glyph that sits in the top right of their name"

## What it settles

- One small glyph at the upper right of the callsign identifies a Watch commander. Keep the name itself intact.
  The page and the field use the same artwork in `platform/pilotGlyph.ts`. Keep human names and ordinary crew clear.
- Use the public pilot identity or the Union register's explicit flag. Callsign matches, equipped banners and
  temporarily automated player seats cannot establish identity.
- Contact cards show public service details. Omit radio transcripts, suggested chat prompts, scripted conversation
  shortcuts, and private details such as mood, tactics and trust. Keep the global radio, mute and block controls.
- A commander whom a player asks in chat whether they are a bot still says they are an AI.

## Claude's calls

| Call | Why |
| --- | --- |
| What moves a commander stays in the accounts, and no page is sent it | A page that holds it can be read. Social's answer is also a quarter of its size. |
| A mute or block holds an AI commander by their id, and a player by their name | A player can have the same callsign, and muting one must not mute the other. |
| The list of players is headed Commanders | It is what the owner saw in the picture they chose from. |
| What they say in chat about their own trust or goals stays | It is an answer to a player's question, never shown unasked. |
| The accounts' names, notes and code still say AI | Only what a player reads was asked about. |

Links: [[Friends and Companies]], [[AI Commanders Look Like Themselves, and Plan for Their Own Party]]
