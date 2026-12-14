---
type: system
status: live
code:
  - tools/forge/patrol.py
  - tools/forge/meridian.py
  - tools/forge/paint.py
  - tools/forge/suitmodel.py
  - tools/forge/modelcut.py
  - tools/forge/patrolsuit.py
  - tools/forge/patrolgear.py
  - tools/forge/patrolfp.py
  - tools/forge/suitfp.py
  - tools/forge/outfitkit.py
  - tools/forge/layers.py
  - tools/forge/fplayers.py
  - tools/forge/mannequin.py
  - tools/forge/test_outfit.py
  - client/src/forge/figure.ts
  - client/src/forge/looks.ts
  - client/src/forge/stack.ts
  - client/src/forge/stackShader.ts
  - client/src/forge/cardDraw.ts
---
# Outfits

A figure wears an outfit, not pieces of gear, and the outfit shows on the hands in first person; head gear can be
turned on and off ([[The Testground Brings the Forge Over for One Human in Outfits, in Grim Sci-Fi]]). An outfit is
two worn layers of the [[Sprite Forge]]: the outfit itself, drawn over the bare body in every move, and its helmet,
drawn apart so the page can take it off. Its first-person half is a worn layer of the same name: the outfit's sleeve,
glove and plates on the bare arms, in every first-person move. There are two outfits, the watch suit and the
Meridian set ([[The Suits Come Painted, the Watch Suit's Leg Armour White, and the Meridian Set Joins It]]).

## The owner's suits

Each suit is the owner's model, made and painted with ChatGPT
([[Models Come From ChatGPT, and Claude Refines Them for the Forge]]): one glb, each piece a mesh on one rig, all
painted on one texture, which the repository does not hold. `modelcut.py`, run under Blender's Python on the owner's
glb, cuts it into the forge's pieces, kept as text, two files for each piece the suit's module lists in
`tools/forge/models/<suit>/`: `<piece>.points.json`, the rig's bones, the points in tenths of a millimetre welded
where they meet, each point's paint and its weights on four bones (none for a helmet), and `<piece>.faces.json`, its
triangles and each one's paint class ([[Rendering the Forge]] says how to cut a suit again). These are a suit's
sizes, for the sprites; a model seen nearer names its own (`CUT`: the rifle's, [[Forge Weapons and Sights]]):

- A face whose paint changes across a fifth of it to a clearly different colour (further than 15 apart in L\*a\*b\*,
  lightness counted at half) is cut in four, its neighbours in two or three so no edge is left half cut, until each
  piece is under 1.6 cm, a sprite pixel; so a stripe painted across a wide face keeps faces of its own.
- Each face takes the paint class nearest its colour, read at its corners a little in toward its middle, its
  lightness counted at half so a fold's shade stays its cloth's; a face unlike all its neighbours takes theirs; and a
  mark too small (under 3 cm²) or too thin (under 4.5 mm) to show whole at the sprites' size takes what it lies in.
- Each point keeps its paint, the texture's colour round it. The forge renders each face in its point's paint and
  lays it back on its class's ramp by the light it shows (`paint.py`), so the paint's wear and marks show as steps.

`suitmodel.py` lays the pieces on the figure: the model's arms turned down onto the rig's rest by its own bones, each
point's distance off the skin cut to 60 % of itself and never nearer than 7 mm, so the under-suit stays under it, and
each piece bent as the skin under it bends; the helmet hangs rigid on the head. Under each suit is the under-suit,
the body's own skin 3 mm out from under the jaw to the wrists and over the feet (`patrolsuit.py`); over the hands the
forge's own gloves, open and closed, with cuffs and a knuckle plate, and on the left hip the clamp the folded blade's
hilt hangs in, rigid on the pelvis, its foot turned 16 degrees out from the hip and 10 back as the hilt hangs, its
plate on the belt's face (`patrolgear.py`). These are made in each suit's own looks; the model's own gloves are not
worn.

## The watch suit

The USC (United Sol Colonies) patrol's watch suit, `outfit_usc_patrol`, and its open-faced helmet,
`helmet_usc_patrol`, which shows the face and hides nothing: a navy suit under a pressure layer, a carapace with a
light chest plate crossed by an orange stripe, a gorget, a front carrier with pouches and a teal screen, white
pauldrons, bracers, a belt with pouches, rigs on the thighs, white knee caps and white shin plates with
navy marks and a navy rib down each, their orange kept, and heavy boots. Its belt's face is 34 mm off the skin under
the clamp. In first person: the suit's own left sleeve and bracers, the dark glove and the knuckle plate with a pad
behind it.

| Class | Paint | Ramp | Finish | What |
|---|---|---|---|---|
| white | `#abaea5` | ceramic | satin | The plates, the knee caps, the shin plates' fronts |
| grey | `#7b7d79` | ceramic | satin | The helmet's shell and the fittings |
| navy | `#28323a` | slate | cloth | The cloth |
| black | `#15191d` | slate | leather | The gorget and the boots' leather |
| webbing | `#464f51` | gunmetal | cloth | The carrier's and the thighs' webbing |
| pouch | `#363632` | ceramic | cloth | The pouches and the belt |
| orange | `#9c5d2d` | rust | satin | The orange marks |
| screen | `#60ccc0` | photon | satin | The screens' light |

The parts made here wear looks of their own (`patrol.py`), their wear in each look's pattern: crevices darker, the
plates' edges rounded and chipped, cloth worn in patches, scuffs on the hard finishes, the under-suit ribbed every
5 cm.

| Look | Ramp, step | What |
|---|---|---|
| `usc_plate` | ceramic 12 | The knuckle plate |
| `usc_suit`, `usc_pad` | slate 6, 7 | The under-suit and the padding behind the knuckle plate |
| `usc_glove` | slate 5 | The gloves |
| `usc_metal` | gunmetal 8 | The clamp |

## The Meridian set

`outfit_meridian` and its helmet `helmet_meridian`, closed over the face, so worn it hides the head: fitted black
trousers under a red tunic crossed by darker red straps, its tails hanging front and back to the knee, a layered white
cuirass, a neck ring, a red and steel girdle, sleeves under mantles over the shoulders, white vambraces, knee guards,
white greaves with steel blades down them, and boots, steel trim throughout; the helmet white with a red stripe from
brow to nape and a teal visor. The under-suit is black under it, the gloves its darkest leather with a steel knuckle
plate, and the clamp sits on the girdle, its face 33 mm off the skin. In first person: the set's own left sleeve and
vambrace, its darkest leather glove and the steel knuckle plate.

Its armour is white, its cloth red and its trim steel ([[The Meridian's Armour Is White and Its Cloth Red]]): the
plates are graded on the watch suit's white and the gilt on steel, each at the lightness it was painted, and the cream
of the tunic and its tails is a class of its own, `cloth`, whose paint is taken to red before it is graded (paint.py
`DYED`, `SPLIT`).

| Class | Paint | Ramp | Finish | What |
|---|---|---|---|---|
| white | `#cec5b0` | ceramic | satin | The plates |
| cream | `#ac9b82` | ceramic | cloth | The plates' cream, and on the tunic and its tails the cloth |
| cloth | `#ac9b82` dyed `#a6272f` | ember | cloth | The tunic and its tails |
| red | `#60242a` | ember | cloth | The red cloth and its trim |
| maroon | `#3f211f` | umber | leather | The girdle, the boots and the neck ring's leather |
| plum | `#25181c` | umber | leather | The darkest leather and the gaps between plates |
| gold | `#937248` | gunmetal | metal | The trim, painted gilt, drawn steel |
| black | `#121519` | slate | cloth | The under-layer and the trousers |
| teal | `#275d66` | photon | satin | The visor |

## Hiding

A worn layer names the body's parts it hides (`hides` in the forge's index): each outfit every part but the head, its
gloves and boots included; the watch suit's open helmet nothing, the Meridian's closed helmet the head. Wherever a
layer is worn, the page leaves out the skin of the parts it hides before it weighs the layers, so skin never shows
through the outfit, however the body bends, and only the outfit's own texels show there. The forge's stack on the
page leaves out the parts a card names as hidden (its `hides`, which `hiddenParts` gives for the layers the card
stacks).

## The helmet

The helmet is on at first and is turned on and off with H or the panel; the helmet worn is the chosen outfit's own,
and with no outfit there is none. With it on, the page leaves out the hair and the brows; with it off, the bare head
shows, its hair and brows over it, and the under-suit meets the jaw.

## Limits

- A suit's pieces bend with the skin under them, so in the deepest bends (a crouch, a roll) a plate stretches as that
  skin does.
- Where the bare body reaches a texel past the outfit's edge (the crotch in the deepest lunges), hiding leaves that
  texel empty, a nick of a pixel or two.
- Paint finer than a sprite pixel is lost: a thin line painted on a plate shows as dots along it, as the gaps between
  the Meridian's cuirass plates do.
- The testground's card does not name the hidden parts yet (`client/src/testground/figureCard.ts`): until it does,
  the page draws the skin under the outfit where the forge's depths put it nearer.
