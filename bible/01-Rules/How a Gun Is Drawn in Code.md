---
type: rule
status: in force
code:
  - tools/guns
---
# How a Gun Is Drawn in Code

A gun drawn in code has the detail of the Flamethrower and the Lobber, and is made in the same steps as they were. This
holds for every gun drawn in code, in the hand, aimed and in the inventory. The four foundries' twenty guns are all
drawn so ([[The Coded Guns Are the Game's Guns]]), and so are the three ordnance weapons
([[The Gatling, the Flamethrower and the Lobber Are Drawn in Code]]). Where the gun points is in [[Weapon Perspective]].

## The guidelines

1. **One renderer for every gun.** The model is turned into pixels at 192 × 108 by the Lobber's own renderer. It gives
   the hard-edged plates, the lit edge one pixel wide and the deep shadow that make guns look like one set. In the
   hand, black is for the outline, and a shadow inside it keeps the metal's colour
   ([[A Coded Gun's Shadows Are Softer, and Its Laser Is Small and Points Ahead]]). A plate is one flat tone, and the
   arm is in hard tones too ([[Every Coded Gun's Reload Is Worked by the Hand, in Flat Hard Tones]]).
2. **Real parts, not marks on a surface.** A pin, a plate, a slot or a rib is modelled, so the light catches it.
3. **Few and bold.** A part smaller than a pixel is made larger or left out. Four big ribs read as ribs; a dozen small
   ones turn to speckle.
4. **One accent colour for each maker.** The ordnance weapons have brass and amber. Dorset's guns have violet and no
   gold, in the colours [[How Dorset's Guns Are Shaded]] gives. Crimson's have a lit red on dark grey. The accent is a
   trim, and the gun is its metal. Two makers' guns of one kind never look alike, in shape as in sight
   ([[Crimson's Guns Are Slim With an Open Sight, and Marshal Is a Revolver]]).
5. **One showpiece on each gun.** The Flamethrower has its dial and the Lobber its drum. The owner chooses it.
6. **The aimed view is the gun's own model, seen square on by an eye close behind the sight**
   ([[The Aimed Views Are the Gun Itself, Seen Close and Clean]]). The light comes from its shape, in 8 whole tones, and
   only the glass and what is lit on it are placed by the pixel. It is cut as hard as the ready view: flats and not
   fades, black between parts, a lit lip under every cut ([[The Aimed View Is Cut as Hard as the Ready View]]). Edges
   and faces are clean, with no grit on them. An edge that runs along the gun points to the crosshair. No hand shows,
   but for a handgun's two. Long-gun irons stay thin and open. Handguns have no physical posts. Each stock
   handgun projects its own mark only in ADS, clear of the slide. A fitted optic replaces that mark.
7. **The ready view is the reload's own gun** ([[The Ready View Is the Reload's Own Gun]]): the same model, in the same
   light, as large as it is there. It stands upright with its barrel at the crosshair, and its stock shows. Nothing is
   painted over it, and its ironsights least of all.
8. **The inventory picture is the gun's own model, square from the right,** with the parts it has on, each as big as it
   is on the gun ([[Crimson's Guns Are Slim With an Open Sight, and Marshal Is a Revolver]]). One light falls on them
   all: a worn top edge, a flat face in two or three tones, a dark foot. No speckle and no fades. The small picture, 64
   by 28, is taken from the model at that size, and is never the large one shrunk. Each part has a picture of its own
   too.
9. **A gun is slim in the hand.** The ready view looks almost straight down it, where width is most of what is seen. The
   M16 is the measure.

## A gun that takes parts

1. **A part is a solid on the gun's own axes, seen by the one permanent camera** ([[Weapon Perspective]]). Its
   perspective is then right before anyone looks at it. A part is never drawn by itself and laid on the picture.
2. **The first choice in each slot is the plain gun.** Adding a part to a slot never changes the plain gun by a pixel.
3. **Any part goes with any other.** Each is a layer with its own depth, and the nearer pixel shows.
4. **The same camera sees each joint of a hand.** Held further from the eye it is drawn smaller,
   and so is each finger by its own distance. The owner: "If the hand is farther away, it should shrink
   perspectively", then "fingers dont adjust with distance".
   A hand on a part that stands further out, as the long grip does, is first set to the finger width of the owner's hold
   on the handguard, so that its fingers read: "the fingers are tiny with the grip attached".
5. **A hand that slides a little moves a little.** No finger or thumb jumps from one place to another.
6. **An aimed gun kicks as one piece,** its sight with it. The owner: "ironsights dont move with the gun in ads when
   shooting".
7. **The attachment rail has an unbroken rib down each side.** They are the gun's longest lines to the crosshair.
8. **Each sight has its own aimed view.** What hangs under or beside the gun does not show in it, but a carry handle
   does: it hangs out to the right of the iron sight, clear of the post
   ([[Every Coded Gun's Inventory Picture Is Made From One Set of Shapes]]). Nothing of the gun shows in a red dot's
   glass.
9. **A glass sight is drawn from close behind it.** The owner: "with ADS with sights it should be a closer POV"
   ([[A Gun's Barrel Is a Slot, and Its Glass Sights Come Closer to the Eye]]). Each was then moved a third further
   off ([[Red Dots Are Smaller, and Glass Sights Stand Further Off]]): of the screen's 192 pixels, the red dot's frame
   takes about 40 and the optic's tube 57, and the dot is 2 by 2.
10. **A part on the muzzle is longer than life.** The ready view looks almost straight down the barrel, where a pixel
    covers centimetres of length. Each barrel has an outline of its own, and says where its shot leaves.
11. **A colour changes the hue and nothing else.** The steps of light and dark, the dark line round each part and
    the maker's trim stay. A design is laid on the gun's surface, so it lies in the same perspective, and one that
    moves does so there. The finish also covers the scope housing, mount and shroud. The lens, its reflections,
    luminous inserts and aiming mark retain their own colours through every pose
    ([[A Scope's Frame Takes the Gun's Color]]).
12. **A part at the gun's side lies flush along the edge it is clamped to.** Its long lines then run beside the gun's
    own to the crosshair. Hung far out it stands askew, though its perspective is right; raised, it floats. The owner,
    of a laser set too high: "Its not attached correctly on the left side. Sits too high". The laser is the measure: it
    is short, and lies between the handguard's left shoulder and the rail, in a collar whose arm hooks on the rail. Its
    back is closed, so that it is seen to point ahead
    ([[A Coded Gun's Shadows Are Softer, and Its Laser Is Small and Points Ahead]]).
13. **A laser's beam is short.** "Have it follow the weapon perspective with a short layer effect that tapers off". It
    leaves the lens on the gun's own lines, narrows and fades, and is gone before it is three quarters of the way to the
    crosshair. It goes wherever the gun goes, and takes no colour from the room's light.

## The kit

What guns share is made once ([[One Kit Makes Every Gun Drawn in Code]]). A new gun is one folder: its model, and one
file that says how it is held, where the eye stands behind its sight, where the parts stand on it and how far it
reaches. Detail placed by hand is added to that, and is the only thing that takes long.

From the kit it gets the permanent camera, the light, every sight, barrel, grip and magazine with their aimed views, the
hands, the reload, the colours and designs, an inventory picture and the play area. A plain gun of slabs, the test gun,
is made of nothing but its folder, and proves it. The kit and its guns are in `tools/guns/`, whose `README.md` says how
to build, look at, check and add one.

- **A part is made once, for every gun.** A gun only says where it stands. A gun that loads another way than the rifle
  has its own magazines, holds on them, and stands and steps in the reload, as Barrage does
  ([[Barrage Is Drawn in Code, and Fed From a Magazine Under Its Middle]],
  [[Barrage's Reload Follows the Owner's Clip]]).
- **No gun has a camera, a light or a check of its own.**
- **The model is checked for perspective before it is drawn.** A face that runs along the gun must run along the bore,
  within 0.8 of a degree. One that nearly does, but not quite, is named and the gun is not made. A real taper is steeper
  than ten degrees, or is named in the gun's file.

## How it moves

1. **A reload turns the model in front of the camera** and draws it again for each picture, in the same light.
   Running and a long gun's kick shift the whole picture. A handgun fires from ready with its Armory R5 sprite
   motion. Its twelve exposures move the same drawing of the gun, fittings and both hands together. Marshal keeps
   its reduced kick. Aimed fire keeps the sight and receiver on the same turn.
2. **The left hand goes from the owner's own hold to the magazine and back.** While it has the magazine, the two move as
   one. The right hand stays on the grip, its thumb over it and its fingers round the front, and is seen when the gun
   tilts. A magazine in the hand has the design of its inventory picture, from its top down
   ([[A Hand Really Holds the Grip, the Light Is Clamped On, and a Magazine Shows Its Design]]).
3. **What is seen falls on what is heard:** the magazine comes free and goes home, and the bolt is slapped, jerked
   or hauled back, on the game's own sounds. The sniper has no slap
   ([[Longwatch Is Drawn in Code, and Aims Through a Black Cross]]).
4. **The gun answers the hand.** It is jerked, eased and met in a few stands, each held for some pictures, and it never
   floats still ([[Every Coded Gun's Reload Is Worked by the Hand, in Flat Hard Tones]]).
5. **Every picture runs off the screen's edge.** Neither the gun nor the arm is ever seen cut off. The arm is whole,
   with its elbow and upper arm, keeps its length, and always goes on off the bottom. What lies open between it and
   the gun stays open, and is never painted in ([[The Whole Arm Is Drawn, and Always Runs Off the Bottom]]).
6. **The sights go up and come down at once,** with no picture between and no easing of the zoom.

## How it fires

What a shot leaves is drawn a picture at a time, from how long ago each shot was, and never from a sheet
([[A Coded Gun's Fire Is Drawn With It]]).

1. **Fire, sparks, smoke and brass stand in the gun's own space** and are seen by its camera. Fire leaves the way the
   barrel's holes point, and a case shrinks and turns as it flies.
2. **It is one picture, laid behind the gun,** which covers its own fire ([[Weapon Perspective]]).
3. **A shot is small and soon over.** The owner, of a bigger one: "I feel like the firing effect is too much". A flare
   close about the muzzle, gone in two pictures, with two or three sparks. No tongue is much longer than the front sight
   is tall. Its colours are flat steps from white to dark red, with no fade and no outline.
4. **Smoke is a wisp lit from the upper left,** gone in under half a second and never piling up in a burst. A spent
   case is small and quick, and leaves nothing behind it.
5. **Nothing of a shot lies on the crosshair.** Aimed through glass, the fire comes up from under the glass's lower
   edge, and no tongue runs up the reticle. Brass shows past the sight, never through its glass.
6. **A new gun gives two things:** where its port is, and how far each barrel reaches.

## The light on it

1. **The muzzle's fire lights what faces it,** warm and strongest at the front of the gun, and fades as the flash does.
   It is a touch of warmth and never turns the hand orange. A silenced gun has none.
2. **The room's lamps light it from above,** and the room's colour lies over it lightly. The dark lines stay dark, and
   Dorset's steel still reads as Dorset's.

## The steps

The owner sees each step before the next. One command builds the gun and runs every check before each showing.

1. Photographs of the real thing, or concept art, of the sides the views show.
2. The shape and the grip, in the hand.
3. The detail, judged beside the Lobber and the Flamethrower at the same size.
4. The aimed view and the inventory picture.
5. The animations, which the kit gives. What the owner wants different for the one gun is changed.

## Why

The first rifle drawn in code had the right shape and looked flat. A third of it was large plain patches, where the
Flamethrower has a seventh. The same rifle through the Lobber's renderer, with its parts modelled, came level with the
Lobber.

## How it is checked

By eye, beside the Lobber and the Flamethrower at one scale: the owner's eye decides. These figures only find what to
look at. They are Claude's, each the owner's to change, and are measured without the hand.

| What is measured, in the hand | Flamethrower | Lobber | A gun to look at again |
| --- | --- | --- | --- |
| Separate shapes in 100 pixels | 47 | 35 | Under 35 |
| Share of the gun in plain patches over 40 pixels | 14% | 23% | Over 23% |

Perspective is checked on the model, as the kit does. The approved pictures of a gun are kept, and any that changes by a
pixel without being asked for is named. Every inventory picture a gun can have, large and small, is looked at too: none
may run into its frame, come apart, sit off the bore or go outside Dorset's share of violet.

The kit, all twenty guns of the four foundries and the three ordnance weapons are in `tools/guns/`, where ChatGPT
improves them ([[ChatGPT Improves the Guns Drawn in Code, From the Repository]]). The figures above were taken on the
first Flamethrower and Lobber, before they were drawn with the kit
([[The Gatling, the Flamethrower and the Lobber Are Drawn in Code]]).

Links: [[Every Weapon Is Seen From One Permanent View]], [[The Aimed Views Are the Gun Itself, Seen Close and Clean]],
[[Guns Drawn in Code Follow the Locked Guidelines]], [[A Gun Takes Its Parts in Slots]],
[[How Dorset's Guns Are Shaded]], [[Weapon Perspective]], [[A Coded Gun's Fire Is Drawn With It]],
[[One Kit Makes Every Gun Drawn in Code]], [[Barrage Is Drawn in Code, and Fed From a Magazine Under Its Middle]],
[[Every Coded Gun's Inventory Picture Is Made From One Set of Shapes]],
[[The Whole Arm Is Drawn, and Always Runs Off the Bottom]], [[Barrage's Reload Follows the Owner's Clip]],
[[Longwatch Is Drawn in Code, and Aims Through a Black Cross]],
[[Crimson's Guns Are Slim With an Open Sight, and Marshal Is a Revolver]],
[[ChatGPT Improves the Guns Drawn in Code, From the Repository]], [[How the World Is Drawn]]
