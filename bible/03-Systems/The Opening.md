---
type: system
status: live
code:
  - client/src/page/opening.ts
  - client/src/page/opening.test.ts
  - client/src/page/openingPlay.test.ts
  - client/src/page/openingFilm.ts
  - client/src/page/openingClock.ts
  - client/src/page/openingLook.ts
  - client/src/page/openingPicture.ts
  - client/src/page/main.ts
  - client/src/page/besideFilm.ts
  - client/src/page/sound.ts
---
# The Opening

The Flight from Sol plays on the page before the game ([[Checking the Stargrim Builds]]). The pixel edition keeps
the opening kit's clock and the 384 × 216 grid. Mars breaks apart around the forming black hole, then plasma streams
from the Sun into the disk. Begin starts The Fifth Light, Take 2, under the Vestige mark. The title's start opens
the choice of commander ([[The Commander Slots]]).

## How it works

- **ChatGPT's player, step for step.** `opening.ts` keeps the v8 kit's player (`src/player.html`) one step for one: its
  markup and style (`openingLook.ts`), Begin, Skip (Esc), pause with frame review (P, the arrows, Shift for a second),
  sound (M) and full screen (F), and Enter, Space, a click or a tap on the title to start. A controller's A or Start
  is Enter, and Begin too, and its B is Skip. Only the standalone copy's Replay and Return to title are left out: the
  game always takes the title's start.
- **One clock** (`openingClock.ts`). The film plays once; past 91.2 seconds only its last 14.4 repeat under the title,
  while the score repeats its own bars from 91.2 to 168 seconds, never the title's strike again; the two meet again
  every 230.4 seconds. The clock is the audio's, counted in samples, and the page's own while no score plays. The
  score's loop end is blended into its
  lead-in, as Vorbis may end it a little apart.
- **Two decoders** (`openingFilm.ts`). A second video readies the film's next pass out of sight, so the one in view
  never seeks as it wraps.
- **Drawn with WebGPU** (`openingPicture.ts`): each frame is copied whole into a 384 × 216 texture and drawn, its
  pixels even, on a canvas of the screen's own pixels that covers the screen, cut by at most 7.5% of its height at the
  top and the bottom or 5% of its width at each side, so its captions stay whole. A 32 × 18 copy of each frame
  (`#glow`), stretched smooth and dimmed, fills what it leaves, in place of bars ([[The Mission Fills Every Screen]]).
  Its device is the opening's alone, given back when it ends.
- **From the art** ([[The Art]]): the film (VP9 WebM), the score (Ogg Vorbis) and the player's two fonts, Barlow
  Condensed and DM Mono, with their licences. The film streams by ranges.
- **It always plays** ([[The Opening Film Always Plays]]). Begin starts the film from its first frame,
  where a machine asks for reduced motion too; Skip goes to the title.
- **Nothing but the film holds the film up.** The score downloads as the page opens, ahead of the game's own sounds,
  and the film as Begin shows. A film ready to play waits a second and a half for its score, then starts, and the
  score joins it in its place; with no score, or a sound device that never answers, it plays silent. What the game
  boots with comes only while the film can spare the link (`besideFilm.ts`, [[The Game Thread]]). A film whose
  download drops is asked for once more. One the browser refuses because the player is looking at another tab waits
  for them to come back.
- **Hidden, then shown.** A hidden page pauses the film and the score, and shown again resumes both at the clock's
  place. Audio that does not answer as the player comes back is waited for a second and a half too: the film plays on
  silent, and the score joins it once the audio does. A sound device lost while the page stays in view stops neither
  the film nor its clock, which is then the page's own.
- **As loud as the game's music.** The score plays at 0.38 of its file, at the player's saved volume and music
  level, so its title loop is as loud as the game's title theme where the two meet
  ([[Every Sound Is Levelled by One Rule and Held Under One Ceiling, as No Shores']]).
- **Into the game.** The title hands its unlocked audio context to the game as the picture and score fade. The
  crossing's first sounds start downloading as the page opens, so its flyby is not dropped for arriving late. The film
  releases its voice, gain and graphics device before the crossing. The ship can sound without a second tap. Sound
  turned off in the opening is off in the game too, by the game's own mute, until U or Settings turns it on; like U's
  outside the pause menu, it is saved only once another setting changes. With `?opening=off`, after an opening failure,
  or on the way back from a sign-in with Discord ([[Accounts]]), the game opens its own context on the player's first
  gesture.

## Limits

- A browser that cannot play the film starts the game without the opening, where the kit's player would stop on a
  notice; so does a film with no first frame after a minute.
- On a slow connection the score joins late: about 10 seconds into the film at 10 Mbit/s, measured offline.
- The kit plays in browsers with VP9 and Ogg Vorbis, such as Firefox and Chrome. Safari on a phone is not yet checked.
- **An open fault**: the owner saw the film not play on the live site. No session has seen that there, nor watched the
  film on a real graphics card, and the cause is not known. The game starts without a film whose frames cannot be drawn,
  tested offline; that is one possible cause, not proven to be the owner's.
