//! What a mission asks of the shared systems where the player is now: whether the player plays, fights or throws
//! frags here, which orbital support the wrist offers, whether a strafe or the extraction holds the enemies, and the
//! like. The mission's script sets it at each of its steps (the intro's in `tables.rs`), and the
//! systems read it, never which step the run is at, so each carries over to the next mission as it is.

/// The mission's settings where the player is now. The default asks nothing: a film, with every system idle.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Stage {
    /// The player plays here: moves, fights and uses, rather than watching a film or filling in a form.
    pub play: bool,
    /// Enemies fight here, and the field's caches can be used.
    pub combat: bool,
    /// A frag can be drawn and thrown here.
    pub frags: bool,
    /// The player is on a planet's surface, under the open sky.
    pub outside: bool,
    /// The player walks a ship's deck: no traversal, no weapons, only the deck's own walls.
    pub aboard: bool,
    /// The player's own frag spares them.
    pub spares_player: bool,
    /// Kills that drop a set kind of item, not a rolled one: by the kill's place in the checkpoint's order, the
    /// lane of what it drops (0 credits, 1 nothing, 2 a chance of a medkit).
    pub set_drops: &'static [(u32, usize)],
    /// Of a hundred kills that drop nothing else, how many leave ammo for the primary. On a mission, of all its kills.
    pub ammo_drops: u32,
    /// The wrist offers the heavy weapon's drop.
    pub heavy: bool,
    /// The heavy weapon's drop is on its way down.
    pub heavy_inbound: bool,
    /// The heavy weapon has landed, for the player to take.
    pub heavy_landed: bool,
    /// The wrist offers the field's support: supplies, the kinetic strike and the boost pack.
    pub field_support: bool,
    /// The ship's link reaches the wrist only through a ground relay here.
    pub relay: bool,
    /// A cancelled call leaves the wrist's ordnance locked for a later one, rather than spent.
    pub keep_ordnance: bool,
    /// A strafe sweeps the field: the enemies stop striking and run, slowed, for the edges.
    pub strafe: bool,
    /// Husks and skitterlings come at twice their pace, for open ground that a walking soldier would leave them on.
    pub brisk: bool,
    /// The kit is lent: supplies fill the soldier's Medpatches again, and nothing here is written to the player's file.
    pub lent: bool,
    /// The fight is over: the enemies hold their ground and stand down.
    pub stand_down: bool,
    /// The player is in a vehicle's turret: nothing on foot runs, and the camera is the vehicle's.
    pub mounted: bool,
    /// Let each close fighter show its basic tell before attempting a combination.
    pub teach_attacks: bool,
    /// The boss calls its brood.
    pub brood: bool,
    /// The speakers are in the room, not on the radio.
    pub in_person: bool,
    /// Which mission this is. Each numbers its drops on its own, and what was picked up in another never hides them.
    pub mission: u32,
}
