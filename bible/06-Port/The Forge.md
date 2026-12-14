---
type: pick
status: ported
area: art
from:
  - tools/forge/tools/sprite-forge/rig.py
  - tools/forge/tools/sprite-forge/poses.py
  - tools/forge/tools/sprite-forge/agility.py
  - tools/forge/tools/sprite-forge/blows.py
  - tools/forge/tools/sprite-forge/onthemove.py
  - tools/forge/tools/sprite-forge/attacks.py
  - tools/forge/tools/sprite-forge/onehand.py
  - tools/forge/tools/sprite-forge/gunplay.py
  - tools/forge/tools/sprite-forge/chainbell3p.py
  - tools/forge/tools/sprite-forge/gear.py
  - tools/forge/tools/sprite-forge/sheaths.py
  - tools/forge/tools/sprite-forge/anatomy.py
  - tools/forge/tools/sprite-forge/body.py
  - tools/forge/tools/sprite-forge/shape.py
  - tools/forge/tools/sprite-forge/shapes.py
  - tools/forge/tools/sprite-forge/model.py
  - tools/forge/tools/sprite-forge/hair.py
  - tools/forge/tools/sprite-forge/materials.py
  - tools/forge/tools/sprite-forge/stage.py
  - tools/forge/tools/sprite-forge/layers.py
  - tools/forge/tools/sprite-forge/rendercache.py
  - tools/forge/tools/sprite-forge/forge.py
  - tools/forge/tools/sprite-forge/weaponart.py
  - tools/forge/tools/sprite-forge/specs/moves.json
  - tools/forge/tools/sprite-forge/specs/view-adjustments.json
  - tools/forge/tools/sprite-forge/specs/mannequin-male.json
  - tools/forge/tools/sprite-forge/specs/mannequin-female.json
  - client/src/forge/
  - client/src/player/composer.ts
  - client/src/player/cards.ts
commit: 22d1dc55bfac06a3a84378ba83d5f8e4fb7b4dcd
---
# The Forge

No Shores' sprite forge: Blender builds a body, what it wears and holds, and its moves, renders each as strips of
pictures from five sides with the light baked in, and the page stacks the strips into a figure
([[The Testground Brings the Forge Over for One Human in Outfits, in Grim Sci-Fi]]).
How the forge works now: [[Sprite Forge]], run as [[Rendering the Forge]] says. The page's half, which stacks
the strips into a figure, comes over with the testground's page.

## What comes over

- The mannequin, its skeleton, its moves and the stage that lights and renders it; of its man and woman, the man's
  figure, made unisex ([[One Unisex Body Takes the Place of the Man and the Woman]]).
- The strips and the way the page stacks them into a figure, snapped to the palette.
- The weapons' pictures for the inventory slots, each weapon drawn large, as the owner decided
  ([[Weapons Are Baked for Inventory Slots, and the Interface Comes Over With Augment Slots]]).

## What stays behind

- Felid and anole, the children, horses and riding, and every piece of gear: helms, cuirasses, gauntlets and the rest.
- Everything that matches Daggerfall: its palette, its records and the tools that fit poses and colours to them.
- Climbing, hanging and shimmying.
- The pictures of armour, clothes and every other item.
