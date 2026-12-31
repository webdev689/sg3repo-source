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
- On 2026-12-29 the owner asked to see the vehicles beneath the sights, including the Mastiff's legs
  and arms. The Panther and Meerkat show the upper hull turning beneath the barrel. The Mastiff shows
  its hips and articulated legs through the lower glass only when looking down. Both arms hold the equipped gun.
  Its feed, action and recoiling barrel use the world model. The gun and its supports follow the canopy with
  limited traverse to keep the sight clear through zoom, recoil and changes in deck height.
  The reticle matches the machine gun, autocannon, siege gun or grenade launcher.
  Both stations are hands-free. The intro chase and army vehicles use the same gun stations as called vehicles.
- During a rollover or defeat the camera pulls outside. It also stays outside while a cabin is still loading.
  A spectator viewing a different vehicle sees its exterior and crew.

On 2026-12-30 the owner requested physical camera placement and scale. The room centres each sight on
the vehicle at the height of its gun station. On level ground this puts the Panther roof optic at 2.679 m,
the Meerkat periscope at 3.56 m and the Mastiff canopy at 4.04 m. A bridge can lower the eye.
Zoom changes magnification in place. The scripted chase uses the same roof optic. The road height
is sampled at the bearing. The first hit test begins 1.4 m ahead and the old range offset is retained
only for damage falloff. The outside view projects the same sight ray at the range supplied by the room.
The frame uses the existing mission renderer, field HUD, damage cues and steady camera setting.

On 2026-12-31 the owner asked to remove the moving second reticle. Both views keep the gunner's crosshair.
The tank and walker still use the predicted impact for range and short-round warnings.

At large bank angles the roof can reach the centre of the sight. The first-person pass keeps clearance
along the normal of the roof before applying its depression stop. It skips the exterior track and tyre
poses. A tucked Mastiff knee can enter the line of fire during a turn. The lower assembly moves together
only as far as the lower glass needs. These corrections leave the actual chassis, contacts, camera ray
and impact positions alone.

See [[Vehicles]], [[Called Vehicles]] and [[How a Gun Is Drawn in Code]].
