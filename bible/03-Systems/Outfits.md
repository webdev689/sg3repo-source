---
type: system
status: live
code:
  - tools/forge/patrol.py
  - tools/forge/patrolsuit.py
  - tools/forge/patrolgear.py
  - tools/forge/patrolhelmet.py
  - tools/forge/patrolfp.py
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
two worn layers of the [[Sprite Forge]]: the outfit itself, drawn over the bare body in every move, for the man and
the woman, and its head gear, drawn apart so the page can take it off. Its first-person half is a worn layer of the
same name: the outfit's sleeve, glove and plates on the bare arms, in every first-person move.

## The USC patrol attire

The standard USC (United Sol Colonies) patrol attire, `outfit_usc_patrol`, and its helmet, `helmet_usc_patrol`:

- **The under-suit**: charcoal, ribbed every 5 cm, from under the jaw to the wrists and over the feet, a shell of the
  body's own skin 3 mm out, so it bends as the skin does.
- **The plates**, off-white: a chest plate with a ridge down the sternum, a dark badge plate on the left breast and an
  amber status light on the right, two lames over the belly, a back plate, a padded collar ring, shoulder caps, plates
  down the outside of the upper arms, bracers on the forearms open on their inner side, thigh plates, padded knees
  under an off-white cap, and shin plates. Each is fitted to the body's own outline where it sits and bent as the
  skin under it bends.
- **The belt**: olive webbing with a buckle and three pouches; on the left hip a clamp the folded blade's hilt hangs
  in, rigid on the pelvis: its jaw's middle at (0.189, -0.059, 0.050) m from the pelvis joint on the man and
  (0.197, -0.069, 0.050) on the woman, its foot turned 16 degrees out from the hip and 10 back, as the hilt hangs.
- **The gloves and boots**: dark gloves over each hand, open and closed, with an off-white knuckle plate; heavy dark
  boots with off-white toe caps on thick soles and a strap at the ankle.
- **The helmet**: an off-white shell with a crest from brow to nape, padded sides with a cup over each ear, a smoked
  visor with one thin cyan line across it, a guard over the mouth and jaw with a dark breathing grille, and a short
  antenna on the left. It is rigid on the head.
- **First person**: the plain charcoal sleeve with two ribs by the elbow, the dark glove, the off-white bracer with
  its band by the wrist, and the knuckle plate with a pad behind it.

Each material names a palette ramp and the step a face turned to the eye sits on (`patrol.py`):

| Material | Ramp, step | What |
|---|---|---|
| `usc_plate`, `usc_seam` | ceramic 12, 8 | The plates and a plate's recessed line |
| `usc_suit`, `usc_pad` | slate 6, 7 | The under-suit and the padding |
| `usc_glove`, `usc_boot` | slate 5, 4 | The gloves and the boots |
| `usc_sole`, `usc_grille` | void 3 | The soles and the grille |
| `usc_web` | olive 6 | The belt and its pouches |
| `usc_metal`, `usc_badge` | gunmetal 8, 4 | The fittings and the badge |
| `usc_lamp` | hazard 12 | The status light, lit by its own light |
| `usc_visor`, `usc_glint` | indigo 4, photon 12 | The visor and its line |

Wear is in each material's pattern: seams darker where pieces meet, a few scuffs a step down on the plates, the
leather and the fittings, and the under-suit's ribs.

## Hiding

A worn layer names the body's parts it hides (`hides` in the forge's index): the attire every part but the head, its
gloves and boots included; the helmet the head. Wherever a layer is worn, the page leaves out the skin of the parts it
hides before it weighs the layers, so skin never shows through the attire, however the body bends, and only the
attire's own texels show there. The forge's stack on the page leaves out the parts a card names as hidden (its
`hides`, which `hiddenParts` gives for the layers the card stacks).

## The helmet

The helmet is on at first and is turned on and off with H or the panel. With it on, the page leaves out the hair and
the brows and the helmet hides the head's skin; with it off, the bare head shows, its hair and brows over it, and the
under-suit meets the jaw.

## Limits

- The attire's plates bend with the skin under them, so in the deepest bends (a crouch, a roll) a plate stretches as
  that skin does.
- Where the bare body reaches a texel past the attire's edge (the crotch in the deepest lunges), hiding leaves that
  texel empty, a nick of a pixel or two.
- The testground's card does not name the hidden parts yet (`client/src/testground/figureCard.ts`): until it does,
  the page draws the skin under the attire where the forge's depths put it nearer.
