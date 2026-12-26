---
type: rule
status: in force
---
# Weapon Perspective

How a weapon the player carries is drawn, in the hand and on the soldier, so that it points where it shoots. The owner
asked for it once the Flamethrower and the Lobber were on their pages:

> "Do a perspective pass and establish guidelines. Go over both 3rd person views for both weapons"

Seeing the result, the owner had both made smaller on the soldier and put in the game's own metal, and the Lobber's
aimed view drawn again:

> "I feel like theyre way too large in first person and dont make the color shading of established weapons"
>
> "Sorry I meant 3rd person and the robber ads is incorrect"

It holds for every new held weapon. The figures are Claude's, measured on the game's own guns, and each is the owner's
to change.

## The one test

Follow the barrel with a finger. In every view the finger runs down the middle of the metal, out of the middle of the
muzzle, along the first of the shot, and on to what is aimed at.

## The permanent view

The owner chose it on the trial M16: "This is the permanent perspective from now on for all weapons"
([[Every Weapon Is Seen From One Permanent View]]). It is the ready view of every weapon in the hand:

| | |
| --- | --- |
| The gun's bore, from the eye | 76 millimetres to the right and 93 below. The bore points straight ahead |
| The gun's own zero, from the eye | 253 millimetres ahead. On the trial M16 it is 22 millimetres in front of the receiver's back |
| The lens | 134 pixels at the picture's 192 × 108: a point is drawn 134 × its offset ÷ its distance, in pixels, from the reticle |

A new weapon is modelled in millimetres and seen by this camera. The camera does not move to suit a weapon: its shape
and its detail do. The guns already in the game keep their drawing until the owner says when each is drawn again.

## In the hand

1. **One vanishing point.** The gun is drawn at 192 × 108 with every long edge running to (96, 54), the reticle: the
   barrel, the receiver, the rails and whatever is bolted along them (Ready Standard v1,
   [[How the World Is Drawn]]). That holds at rest, at the hip and aimed.
2. **As high as the screen.** The picture is scaled by the screen's height alone and keeps its middle on the screen's
   middle, so the barrel still points at the reticle on a phone, a tablet and a wide screen.
3. **The gun covers its own fire.** The flash, the smoke and the start of the shot are drawn behind the gun. They come
   from the far side of the muzzle, and only short flames may curl round the lip.
4. **The shot leaves down the barrel.** It starts at the middle of the drawn muzzle and its first metres stay on the
   barrel's line. It narrows with distance as the barrel does.
5. **Round things turn with the gun.** A muzzle, a drum or a tank is an ellipse as open as the angle it is seen at, its
   middle on the line it is mounted on.
6. **Aimed, a gun with a sight comes to the middle.** It is seen from straight behind: the sight stands on column 96,
   the same on both sides, and the gun's own back end below it widens toward the bottom of the screen and hides the
   barrel. The arm comes in low on the left, behind the gun. It is a drawing of its own, and never the hip picture with
   a sight stood beside it. The Gatling and the Flamethrower have no sight, so they stay at the side.
7. **The shot comes up from behind the sight**, in the middle, and nothing of the gun stands in the sight's window.
8. **A hand holds what it carries.** Through a reload the fingertips hook over the magazine's rim and the thumb lies
   across its near face, as on the Gatling. One path moves both: the hand is placed from the magazine's own drawing, so
   neither can drift from the other. The magazine starts and ends exactly where the gun carries it, and the gun's nearer
   parts cover it as it slides out.

## On the soldier

1. **Eight drawings, seen from their own angle.** The soldier is drawn from eight sides, 45 degrees apart. The side
   shown is the nearest to the line from the eye to him, and not to the way the camera points. A view made for looking
   at him, as the pages' three are, stands exactly on one of the eight.
2. **The size of a rifle.** In a cell where he is 60 pixels tall, the Flamethrower is 28 pixels from the shoulder to
   the muzzle and the Lobber 26. The Gatling's 35 is the most any gun has, and it is the biggest there is. From the
   side a new gun shows no more metal than the game's biggest rifle does, give or take a tenth.
3. **Length by the side seen.** On the diagonals a gun is three quarters as long as from the side, and end on about 3
   pixels. On the diagonals it drops 4 pixels coming toward the eye and rises 4 going away, as the eye is a little
   above him.
4. **The game's metal.** Dark navy steel: half of the gun is darker than 40 of 255, and the light catches it in a line
   one pixel wide along the top edge. Brass, amber and glass are dabs of one or two pixels, a tenth of the gun at most.
   Shading made for the hand or the inventory is too bright here, so the gun is drawn again at this size, pixel by
   pixel, and not shrunk.
5. **The muzzle faces the way it points.** Toward the eye it is an ellipse with a dark bore, narrower the longer the
   barrel is drawn. From the side it is a flat end. Going away it is a flat lit rim and never a ball, because its back
   is what shows.
6. **Both ends of the barrel are recorded** for every pose, from the same drawing. The muzzle point is the middle of
   the drawn opening. The two give the barrel's line on the screen.
7. **The shot starts in the middle of that muzzle.** The gun is up before the first shot leaves. The flash is drawn a
   hand's breadth further from the eye than the metal, so the gun covers its start, unless the muzzle faces the eye.
8. **It runs on down the drawn barrel, then joins its true path** over about five metres, without a kink. The rules'
   shot is never bent: only its picture is.
9. **The gun tilts with the aim.** Looking up or down past about 11 degrees, he holds it about 17 degrees up or down.
10. **Nothing is written over him.** A label that would cover him or his gun is left out.
11. **He holds a magazine by the rim nearest his arm**, about 7 pixels back from its middle, so it shows past his fist.
    Held through its middle, it is hidden by the hand or looks like his sleeve.

## Why

Before the pass both weapons were too thick, both shots left from beside the muzzle, and the soldier was seen from up
to 25 degrees off the side he was drawn from, so the fire bent as it left the barrel. Each was small. Together they made
the gun look stuck on.

They were also made to the Gatling's length and shaded like the inventory pictures. From the side each showed over half
as much metal again as a rifle, with up to four times the brass. The Lobber's aimed view was its hip view with a ladder
beside it, so the gun pointed one way and the sight another.

## How it is checked

The checks are in the source kept beside each weapon's private page, and a new weapon's page takes them with it.

| Check | What it reads | It passes when |
| --- | --- | --- |
| `check/vanish.py` | The straight edges of the gun in the hand | At rest at least half run to the reticle, and they meet within 8 pixels of it. Of the game's guns the Sanguine has 65 in 100, one pixel off. Hoses and dials spoil the count, so an aimed Flamethrower is judged by eye |
| `check/outside.cjs` | The finished picture of the soldier, from behind, the side and the front, level, up and down, at the hip and aimed | He is seen within 1.5 degrees of a drawn side, the shot starts within a pixel of the middle of the muzzle, and a stream leaves within 12 degrees of the barrel |
| `check/metal.py` | The gun on the soldier, aimed and side on, beside the five the game draws there: the 24 columns back from the muzzle, his hands left out | It has at most a tenth more metal than the biggest rifle, reaches no further than the longest, has its middle tone among theirs, and is at most a tenth brass, amber or glass |
| `check/hold.py`, the Lobber's | The hand and the drum in every picture of the reload | The fingertips reach 1 to 16 pixels past the drum's rim, the hand covers 2 to 40 hundredths of the drum, neither jumps, and the drum leaves and meets the gun within 2 pixels of its seat |
| `check/sink.cjs`, the Lobber's | Where shots really come down, aimed over level ground | Each rung of the ladder is within a pixel of its distance |

Then look: beside the game's own guns on the soldier at the same size, and in the hand on a phone held sideways, a
tablet, a desktop and a wide screen ([[Every Screen Size and Mobile From the Start]],
[[The Game Plays in Landscape Only]]).

## What the game does not do yet

The Flamethrower and the Lobber do all of it in the hand, on every shape of screen. On the soldier the others see, their
pictures record both ends of the barrel and tilt with the aim. The game has these left:

- **The side shown.** `facing` in `client/src/mission/field/fronts.ts` is given the camera's own heading, so a soldier
  near the edge of the 103 degree view shows a side up to half that angle off the one the player sees him from.
- **The barrel's line.** The soldier's picture with any other gun records its muzzle and not the barrel's other end.
- **A squarer screen.** On one narrower than 16∶9 every other gun at the hip stands on the bottom edge (`ironView` in
  `client/src/mission/arms/kick.ts`), and its barrel points below the reticle. A bullet does not show it, as fire does.
- **The tilt.** Every other gun stays level wherever a soldier aims. Whether they should all tilt is the owner's to say
  ([[What the Ordnance Weapons Still Need Settled]]).

Links: [[Every Weapon Is Seen From One Permanent View]], [[How the World Is Drawn]], [[How a Gun Is Drawn in Code]],
[[The Flamethrower Is an Ordnance Weapon, in Full Detail]], [[The Lobber Is an Ordnance Weapon, in Full Detail]],
[[The Armed Soldier Stays, for Other Players to See]]
