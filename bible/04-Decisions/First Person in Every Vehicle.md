---
type: decision
date: 2026-12-28
status: in force
---
# First Person in Every Vehicle

The owner restored first person as the default for every vehicle. This replaces [[Vehicles Are Only Seen From Outside]].

Asked on 2026-12-29 whether ChatGPT's build should go in, "including first person in every vehicle":

> "Yes"

On 2026-12-29 the owner requested a manual choice for all vehicles. Press V, press D-pad right or tap VIEW to
switch between the seat and the exterior camera. The choice lasts for the session, including seat changes and
the playable chase. It leaves on-foot actions and scripted camera moves alone. The exterior camera shortens its
reach near cover. If there is too little room behind the hull, it returns to the seat until the path clears.

- A driver looks from the Panther's left front seat, including in the Supply variant. The gun kit draws
  the hands around the turning rim. The active soldier supplies the skin tone or bionic finish.
- The other occupants look from their own seats. The Panther's front seat operates the roof sight when
  fitted. The roof sight shows the Panther’s own barrel and vented jacket in the lower right. The
  tracer leaves the visible muzzle and joins the field trajectory, including in the playable chase.
  The Supply passenger has a clear view from the right side of the cabin.
- The Meerkat’s periscope shows the fitted cannon, autocannon or grenade launcher. The mantlet stays
  on its pivot and the sleeve recoils with the tube. The periscope and Panther roof sight fit the gun
  below the reticle at both magnifications. Lowering the optic under a bridge keeps the barrel visible.
  The outside gun, light source, flight time and hit point stay in world space.
- The Mastiff uses a canopy with instruments for its legs and booster. The pilot sees the equipped gun
  beyond the glass. Its feed, action and recoiling barrel use the world model. The canopy hides the
  walker's hull and legs. The right arm joins the elbow pin to the lower sill. The gun and its support follow
  the canopy with limited traverse to keep the sight clear through zoom, recoil and changes in deck height.
  The reticle matches the machine gun, autocannon, siege gun or grenade launcher.
  Both stations are hands-free. The intro chase and army vehicles use the same gun stations as called vehicles.
- During a rollover or defeat the camera pulls outside. It also stays outside while a cabin is still loading.
  A spectator viewing a different vehicle sees its exterior and crew.

In the field the room places the gun sight over its bearing, lowering it under a bridge when necessary.
Zoom changes magnification in place. In the scripted chase the room measures range from its original
reference point. The camera moves along that exact ray to the Panther’s roof, 1.4 metres before the
first hit test. The outside view projects the same sight ray at the range supplied by the room.
The impact mark still follows the actual barrel and the predicted flight of the round. The frame uses the existing
mission renderer, field HUD, damage cues and steady camera setting.

See [[Vehicles]], [[Called Vehicles]] and [[How a Gun Is Drawn in Code]].
