//! The world the craft flies in, and one tick of it. Controls are held to their range where they enter, so the world
//! never takes a NaN or an infinity from them.

use crate::craft::{Controls, Craft, fly, parked};
use crate::lock::track;
use crate::targets::{HITS, Hit, HitKind, TARGETS, Target, homed, respawn};
use crate::weapons::{
    BOLTS, Bolt, MISSILES, Missile, fire_blasters, fire_missiles, fire_phaser, move_bolts, move_missiles,
};

/// Everything a tick changes: the craft, the bolts and missiles in flight, the drones, and the hits the tick left,
/// which are written for the page each tick and never read back.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct World {
    pub craft: Craft,
    pub bolts: [Bolt; BOLTS],
    pub missiles: [Missile; MISSILES],
    pub targets: [Target; TARGETS],
    pub hits: [Hit; HITS],
}

/// The world as a flight starts: the craft parked at the origin, level with its nose north and its gear down,
/// nothing in flight, and every drone whole at its home.
#[must_use]
pub const fn start() -> World {
    World {
        craft: parked(0.0, 0.0, 0.0),
        bolts: [Bolt { place: [0.0; 3], velocity: [0.0; 3], life: 0, lock: None }; BOLTS],
        missiles: [Missile { place: [0.0; 3], velocity: [0.0; 3], life: 0, lock: None }; MISSILES],
        targets: homed(),
        hits: [Hit { place: [0.0; 3], kind: HitKind::None }; HITS],
    }
}

/// The world one tick on under `controls`. The drones shot down count toward coming back; the craft flies; what is
/// in flight moves and strikes; the craft takes aim from where it now is, at the drones still up; then it fires, so a
/// bolt or a missile shows at its muzzle or tube on the tick it leaves, and the beam reaches from the lens.
#[must_use]
pub fn step(world: &World, controls: &Controls) -> World {
    let controls = controls.held();
    let mut next = World { hits: start().hits, ..*world };
    respawn(&mut next.targets);
    let craft = fly(&world.craft, &controls);
    move_bolts(&mut next.bolts, &mut next.targets, &mut next.hits);
    move_missiles(&mut next.missiles, &mut next.targets, &mut next.hits);
    let craft = track(&craft, &next.targets);
    let craft = fire_blasters(&craft, &controls, &mut next.bolts, &next.targets);
    let craft = fire_missiles(&craft, &controls, &mut next.missiles, &next.targets);
    next.craft = fire_phaser(&craft, &controls, &mut next.targets, &mut next.hits);
    next
}
