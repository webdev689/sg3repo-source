---
type: rule
status: in force
---
# How Dorset's Guns Are Shaded

A Dorset gun drawn in code is blue steel with violet trim, and has no gold on it. This holds in the hand, aimed and in
the inventory. Dorset's guns that came as finished art keep their own colours. How any gun gets its detail is in
[[How a Gun Is Drawn in Code]].

## The colours

Eight steps to a material, dark to light. Every pixel of the gun is one of these.

| Material | Its eight steps |
| --- | --- |
| Steel: barrel, sights, pins, knobs | `05060b` `0e131d` `1a2231` `2a3546` `435064` `68768a` `a0a9b4` `e0e4ec` |
| Plate: receiver, rails, carry handle | `06080e` `111827` `1d283b` `2c3a51` `43546d` `677a91` `9fabb7` `e2e7ef` |
| Polymer: stock, grip, magazine, covers | `050609` `0c0f16` `151a23` `212935` `333d4b` `4e5a69` `7c8893` `bfc4c4` |
| Violet: the trim | `1e1a31` `281f40` `342c52` `493b65` `675284` `8f76ab` `b39bc9` `e6dbf0` |

The violets are the ones on the Sentry, the Longwatch and the Breacher. The front sight's bead is white. The inventory
picture may mix a step from the two beside it.

## The shading

1. **No gold, brass or bronze,** the cartridges in the magazine's window included. The brightest steps are cool.
2. **The light comes from the upper left.** A part has a dark line round it, one bright edge a pixel wide on its lit
   side, then flat bands that darken away from the light.
3. **Violet is a trim:** 3 to 5 parts in 100 of the gun.
4. **A long edge steps evenly.** In the aimed view the gun's sides fall one pixel across for each one down, both alike.
5. **The aimed view is the gun alone.** No hand or arm shows. The sight has no row of notches under it, and no knob,
   stud or button stands out from its sides.
6. **Under the sight is one solid deck,** as on the Breacher and the Longwatch. It is stepped straight across, and each
   step is a lit lip, a face and a black cut. Its left end is lit and its right end is dark.

## Where the violet goes

| View | Its places |
| --- | --- |
| In the hand | The ring in front of the receiver, and an inlay under the rear sight |
| Aimed | The same inlay, and a plate in the deck's last step |
| Inventory | The ring, the bolt, a plate in the stock's cheek, the cartridges and the magazine's foot |

## How it is checked

By eye, beside the Sentry and the Breacher at one scale. Then count: no pixel is gold, and the violet is 3 to 5 parts in
100, measured without the hand.

Links: [[Dorset's Guns in Code Are Blue Steel and Violet]], [[How a Gun Is Drawn in Code]], [[Weapon Perspective]]
