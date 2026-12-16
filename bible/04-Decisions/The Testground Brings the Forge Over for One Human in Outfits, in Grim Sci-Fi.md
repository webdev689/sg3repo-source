---
type: decision
date: 2026-12-13
status: replaced
---
# The Testground Brings the Forge Over for One Human in Outfits, in Grim Sci-Fi

Replaced by [[The Current Rendering Pipeline Goes Away]].

> "Alright next for Stargrim is setting up its testground.
>
> Stargrim is going to utilize a refined forge system. The mannaquin, animations, and everything carry over for 3rd
> and first person, including the shading.
>
> 1. We will need to select a new color pallate
> 2. Piece gear is gone in favor of outfits which also still reflect on the first person hands. The head gear can
> still be toggled on and off
> 3. One race, human. Felid and anole do not carry over.
> 4. New ranged weapons will utilize the animations for the current as reference. Melee weapons will do the same."

The owner then sent three pictures for the style: a white-and-grey armoured patrol suit worn over a dark under-suit;
a chunky rifle seen in first person, with the shots left on a small screen at its back; and two katana-like blades,
one white and one black with a red glowing edge. With them:

> "Grim sci fi is what im thinking.
>
> For the ranged weapon. Melee weapon, and outfit. I want to utilize free models online or if you feel like you can
> do it better, design it yourself,  to test and see if this will be a good fit to our workflow for this.
>
> 1. Our first melee weapon will utilize the sword stance/attack
> 2. Our ranged weapon will utilize the chainbell for stance/attack
>
> I will provide references for the style im hoping to achieve
>
> 1. Outfit: The standard USC (United Sol Colonies) patrol attire.
> 2. Ranged: The standard USC semi automatic photon rifle
> 3. Melee: A new type of melee weapon. This is akin to the lightsaber from star wars. The weapon itself is blade
> based but folds and retracts in out itself when being holstered and comes back out when holstered, activating its
> element which encompasses the blade itself.
>
> Note: Climbing will not be making a return in stargrim.
>
> I want you to develop everything in full, be as detailed as possible and really go above and beyond to get this
> right. Please take your time, ill let you decide on the color pallate and take some autonomy."

> "Note: mantling and vaulting will return, just not climbing"

Later, while it was being built:

> "Also make sure we implement all the weapon sway and feel from how no shores handles it. I want this to be perfect
> outta the gate"

Seeing the rifle's hands:

> "The hand holding the grip os holding it too far up and clipping into the gun, while also the finger isnt on
> the trigger. Its imperative we get the positioning of everything exact"

Asked whether the forge should refuse to draw a weapon whose hands fail the hand check:

> "Yes do that. Also this might be out of scope, but for the sword I plan on wanting to utilize different colors."

Seeing the rifle in first person:

> "Yeah, its a decent model, but it looks too low poly. Like something from Minecraft. The guns from no shores had
> much more fidelity"

Shown the sword, built the same way:

> "Yeah do a detail pass"

> "Yeah the shading from dfo is something I definitely dont want to go away from"

> "Sorry I meant no shores"

Told that third person's holds were being refitted to pass the hand check:

> "Dude"
>
> "3rd.person had 0 issues"

Asked whether to leave third person as it was, have the hand check cover first person only, and start again the work
on the figure's contrast and on drawing again only what changed:

> "Yes"

Shown the bare man standing beside No Shores':

> "In the prior images you showed me, why was the character standing with its arm out unlike no shores? How did you
> regress?"

Shown the stand, the walk and the flinch with the right arm as No Shores draws them, and asked whether to keep them:

> "yes"

## What it settles

- Stargrim's testground comes next.
- Stargrim uses a refined forge: the mannequin, its animations and the rest come over, in third and first person,
  shading included.
- The colours are a new palette, grim sci-fi, and the owner leaves the palette to Claude.
- There are no pieces of gear: a figure wears an outfit, and the outfit shows on the hands in first person. Head gear
  can still be turned on and off.
- There is one race, human. Felid and anole do not come over.
- New ranged and melee weapons take the current weapons' animations as their reference. The first melee weapon uses
  the sword's stance and attack; the first ranged weapon uses the chainbell's.
- The first outfit is the standard USC (United Sol Colonies) patrol attire; the first ranged weapon is the standard USC
  semi-automatic photon rifle; the first melee weapon is a blade that folds and retracts into itself when holstered,
  comes back out when drawn, and lights an element around the whole blade.
- The outfit and the two weapons come from free models online, or are designed by Claude where Claude can do better,
  to test whether that fits the workflow.
- Climbing does not come back. Mantling and vaulting do.
- All of No Shores' weapon sway and feel comes over with the weapons, done fully from the start.
- Everything is placed exactly: every hand sits on what it holds, nothing passes into a weapon, and the hand on
  a grip has its finger on the trigger.
- In first person, the forge draws a weapon only once its hands pass the hand check.
- Third person's holds stand as they are: the hand check does not stop them.
- The figure stands, walks and flinches as No Shores' figure does, the right arm as No Shores draws it.
- The sword's element is to come in different colours.
- Stargrim's guns are built with at least the fidelity of No Shores' guns.
- The sword gets the same detail pass.
- The forge's shading stays No Shores' own, for the weapons as for everything else: no new way of shading.

Links: [[The Forge]], [[First Person]], [[The Test Ground]], [[Movement]],
[[Weapons Are Baked for Inventory Slots, and the Interface Comes Over With Augment Slots]],
[[First Person Aims Down the Sights, as Starfield Does, With Optics on an Integrated Rail]],
[[Shooting Kicks, Slick and Crunchy, and Stargrim Leans on Ranged Combat]]

## Claude's calls

Each is the owner's to change.

| Call | Where |
|---|---|
| The palette: sixteen ramps of sixteen steps, from void and gunmetal through olive, ember and photon to three skins | `shared/palette.json`, [[Sprite Forge]] |
| The hair takes the umber ramp until the owner names one | [[Sprite Forge]] |
| The rifle, the blade and the patrol attire are Claude's own designs, made in the forge's code, not free models | [[Sprite Forge]], [[Outfits]] |
| The attire's colours: an olive belt, an indigo visor with a photon line, a hazard status light | [[Outfits]] |
| Both weapons are always carried: the blade folded on the hip, the rifle slung on the back | [[Testground]] |
| A draw's or a holster's frame shows a tenth of a second, a placeholder | [[Testground]] |
| Crouched, a body is 1 m tall and moves at half a walk, the pace a placeholder | [[The Walker]] |
| Third person aims over the shoulder, as No Shores does | [[Weapon Feel]] |
| The forge marks the sword's element so the page can recolour it without drawing it again | [[Sprite Forge]] |
| The figure's contrast comes back with a brightness curve set by hand to No Shores' look, since the curves No Shores fitted to another game's pictures stay behind | [[Sprite Forge]] |
