//! What the run is made of: the player, the enemies, the caption, the floor's marks, the shot, the Bulwark's strike,
//! its wounds and its brood, the beacon and the frag, each with logic.js's fields, and the names the reference gives
//! their states.

use crate::tables::{Gun, Kind};
use alloc::string::String;
use alloc::vec::Vec;

/// The player's settings the rules read: aim assistance, reduced damage, reduced motion.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Options {
    pub assist: bool,
    pub story: bool,
    pub steady: bool,
}

/// What the player's hands are doing.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Action {
    Idle,
    Fire,
    Reload,
    Equip,
    Throw,
    Frag,
    /// Filling an ordnance weapon's spares from the pack.
    Fill,
    /// The wrist is up, before a beacon is drawn.
    Orbitals,
}

impl Action {
    #[must_use]
    pub const fn name(self) -> &'static str {
        match self {
            Self::Idle => "idle",
            Self::Fire => "fire",
            Self::Reload => "reload",
            Self::Equip => "equip",
            Self::Throw => "throw",
            Self::Frag => "frag",
            Self::Fill => "fill",
            Self::Orbitals => "orbitals",
        }
    }
}

/// The beacon call: not yet offered, ready, on its way, or used.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Ordnance {
    Locked,
    Ready,
    Inbound,
    Spent,
}

impl Ordnance {
    #[must_use]
    pub const fn name(self) -> &'static str {
        match self {
            Self::Locked => "locked",
            Self::Ready => "ready",
            Self::Inbound => "inbound",
            Self::Spent => "spent",
        }
    }
}

/// What the last shot that landed did: nothing yet, a hit, a kill, or armour.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum HitKind {
    None,
    Hit,
    Kill,
    Guard,
}

impl HitKind {
    #[must_use]
    pub const fn name(self) -> &'static str {
        match self {
            Self::None => "",
            Self::Hit => "hit",
            Self::Kill => "kill",
            Self::Guard => "guard",
        }
    }
}

/// An enemy's state for its sprite.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Status {
    Walk,
    Idle,
    Attack,
    Death,
}

impl Status {
    #[must_use]
    pub const fn name(self) -> &'static str {
        match self {
            Self::Walk => "walk",
            Self::Idle => "idle",
            Self::Attack => "attack",
            Self::Death => "death",
        }
    }
}

/// The player `p`: where they stand and look, their health and its trail, their stamina and their momentum.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Player {
    pub x: f64,
    pub z: f64,
    pub y: f64,
    pub yaw: f64,
    pub pitch: f64,
    pub hp: f64,
    pub lag: f64,
    pub stam: f64,
    pub vx: f64,
    pub vz: f64,
    pub bob: f64,
    pub tired: bool,
    pub motion: crate::traversal::Motion,
}

/// A point on the ground.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Spot {
    pub x: f64,
    pub z: f64,
}

/// A Bulwark's locked strike: its lanes, its phase, how wide and hard it lands, and when it was locked and lands.
#[derive(Clone, Debug, PartialEq)]
pub struct Volley {
    pub tracks: Vec<[Spot; 2]>,
    pub phase: u32,
    pub radius: f64,
    pub power: f64,
    pub start: f64,
    pub finish: f64,
}

/// What an organ's meter showed when it was last hit, and when.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Echo {
    pub was: f64,
    pub born: f64,
}

/// The Bulwark's roar as its chest opens, from `born` until `end`.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Rage {
    pub born: f64,
    pub end: f64,
}

/// A broken shoulder, its shell thrown clear where it broke: the shoulder (`j`), where and facing which way, when, and
/// when and how many times it next bleeds.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Wound {
    pub j: usize,
    pub x: f64,
    pub y: f64,
    pub z: f64,
    pub yaw: f64,
    pub born: f64,
    pub next: f64,
    pub n: u32,
}

/// A drop from a wound in flight: where it left, how fast, when, whether it is amber, and how long it falls.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Drop {
    pub x: f64,
    pub y: f64,
    pub z: f64,
    pub vx: f64,
    pub vy: f64,
    pub vz: f64,
    pub born: f64,
    pub amber: bool,
    pub flight: f64,
}

/// A brood pod: its number, where it rises and the root it grows from, when it was called and hatches, when it
/// hatched or was cancelled, and whether a shot cancelled it.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Pod {
    pub id: u32,
    pub x: f64,
    pub z: f64,
    pub from_x: f64,
    pub from_z: f64,
    pub born: f64,
    pub hatch: f64,
    pub hatched: Option<f64>,
    pub cancelled: Option<f64>,
    pub shot: bool,
}

/// Orientation and odometer of a recorder guardian. The heading points from +Z towards +X.
/// Each soldier sees these same values, including if another soldier drew the attack.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Gait {
    pub bearing: f64,
    /// Metres of equivalent forward walking. A side step is shorter.
    pub stride: f64,
    pub travel: f64,
}

/// An enemy, as `spawn` makes it and the rules later add to it.
#[derive(Clone, Debug, PartialEq)]
pub struct Enemy {
    pub(crate) intent: crate::assault::Intent,
    /// Expedition awareness. Other missions keep their original targeting rules.
    pub(crate) spoor: Option<crate::foes::spoor::Spoor>,
    /// The last concussive hit, for its interruption and immunity window.
    pub(crate) stagger: Option<f64>,
    /// Aim, cover and burst timing belong to the firing soldier, in both the room and the client.
    pub rifle: Option<crate::faction::Rifle>,
    /// A ranged Husk keeps the same target, loot and wound rules as its host.
    pub flicker: Option<crate::flicker::Flicker>,
    /// An airborne Lattice brood member shares a Skitterling's population and reward slot.
    pub(crate) shrike: Option<crate::shrike::Shrike>,
    pub fallout: crate::casualty::Aftermath,
    pub kind: Kind,
    pub rank: crate::rank::Rank,
    pub x: f64,
    pub z: f64,
    pub id: u32,
    pub t: f64,
    pub appearance: f64,
    /// Only while a scout, vent launch or shutter surge owns its entrance.
    pub(crate) contact: Option<crate::contact::Contact>,
    /// Feet above the deck while climbing or crossing a duct sill.
    pub lift: f64,
    /// While it pulls itself up on something or drops off it.
    pub(crate) climb: Option<crate::foes::climb::Climb>,
    pub hp: f64,
    pub full: f64,
    pub status: Status,
    pub age: f64,
    pub hurt: f64,
    pub(crate) field_hit: Option<f64>,
    pub(crate) scavenger: Option<u32>,
    /// The occupied hull this strike was committed to, independent of its riders.
    pub(crate) claw_hull: Option<u32>,
    /// A hull already bearing down on this creature, until it clears the contact.
    pub(crate) crushed_by: Option<u32>,
    pub cool: f64,
    /// What it goes for, and the seconds since it last saw a soldier, in a mission with more to go for than one.
    pub after: crate::foes::siege::Quarry,
    /// Which of the squad it goes for, by their pad.
    pub(crate) prey: u32,
    /// What it is about while it goes for nothing, in a mission over open country.
    pub(crate) roam: Option<crate::sortie::Roam>,
    /// Whose army it is of and what it does there, in a mission with two.
    pub(crate) march: Option<crate::conquest::March>,
    pub(crate) lost: f64,
    /// Its way over a mission's own ground, until it looks again.
    pub(crate) course: crate::foes::throng::Course,
    /// Lattice guardian on the common three-socket rig. Zero is the original Bulwark.
    pub form: u8,
    pub gait: Option<Gait>,
    pub mask: u32,
    pub parts: [f64; 3],
    pub round: u32,
    pub wind: bool,
    pub dealt: bool,
    pub volley: Option<Volley>,
    pub echo: Option<[Option<Echo>; 3]>,
    pub shattered: Option<f64>,
    pub last_break: Option<u32>,
    pub down_at: Option<f64>,
    pub kill_at: Option<f64>,
    /// The pod a hatchling came from.
    pub brood_id: Option<u32>,
    /// A hatchling the Bulwark's death took with it.
    pub severed: bool,
    /// Direction of a lethal Honorblade strike on a Husk or Skitterling.
    pub(crate) blade_cut: Option<&'static str>,
    /// The Bulwark's shoulder that broke first, which picks its death.
    pub first_break: Option<usize>,
    pub rage: Option<Rage>,
    pub wounds: Vec<Wound>,
    pub drops: Vec<Drop>,
    /// The bearing on impact fixes contacts on the deck after the camera turns.
    pub down_yaw: Option<f64>,
    /// What a piece of ordnance has done to it beside its harm.
    pub ordeal: crate::ordnance::body::Ordeal,
}

/// A caption: who speaks, what, until when and since when.
#[derive(Clone, Debug, PartialEq)]
pub struct Note {
    pub who: String,
    pub text: String,
    pub end: f64,
    pub born: f64,
}

/// A floor decal's kind.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Stain {
    Ichor,
    Fracture,
    Scorch,
    Seep,
}

impl Stain {
    #[must_use]
    pub const fn name(self) -> &'static str {
        match self {
            Self::Ichor => "ichor",
            Self::Fracture => "fracture",
            Self::Scorch => "scorch",
            Self::Seep => "seep",
        }
    }
}

/// A floor decal.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Mark {
    pub x: f64,
    pub z: f64,
    pub kind: Stain,
    pub radius: f64,
    pub level: f64,
    pub seed: i32,
    pub born: f64,
}

/// The last shot: where it ended, when, whether it is the beam, which gun, whether it struck something, and flesh.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Trace {
    pub x: f64,
    pub y: f64,
    pub z: f64,
    pub born: f64,
    pub beam: bool,
    pub kind: Gun,
    pub impact: bool,
    pub organic: bool,
}

impl Trace {
    pub(crate) fn write(&self, out: &mut crate::json::Writer<'_>) {
        out.open("trace", "{");
        out.number("x", self.x);
        out.number("y", self.y);
        out.number("z", self.z);
        out.number("born", self.born);
        out.flag("beam", self.beam);
        out.text("kind", self.kind.name());
        out.flag("impact", self.impact);
        out.flag("organic", self.organic);
        out.close("}");
    }
}

/// The Bulwark's strike landing: the volley it locked, when it landed, where it stood, the look and its mask then,
/// and where its two middle claws met the deck.
#[derive(Clone, Debug, PartialEq)]
pub struct Shock {
    pub volley: Volley,
    pub born: f64,
    pub contact_x: f64,
    pub contact_z: f64,
    pub contact_yaw: f64,
    pub contact_mask: u32,
    pub claw_hits: [[f64; 2]; 2],
}

/// The Bulwark's rupture flash.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Discharge {
    pub x: f64,
    pub y: f64,
    pub z: f64,
    pub born: f64,
}

/// The beacon's flight: where it left the hand, where the player stood, where it lands, the look it left by, and how
/// far it reaches.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Thrown {
    pub origin: [f64; 3],
    pub from_x: f64,
    pub from_z: f64,
    pub x: f64,
    pub z: f64,
    pub yaw: f64,
    pub pitch: f64,
    pub reach: f64,
}

/// A look: its bearing and its tilt.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Look {
    pub yaw: f64,
    pub pitch: f64,
}

/// Where a frag struck something hard.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Hit {
    pub x: f64,
    pub y: f64,
    pub z: f64,
    pub age: f64,
    pub born: f64,
    pub impulse: f64,
}

/// What a thrown grenade does as it goes off.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum GrenadeKind {
    #[default]
    Frag,
    Inferno,
    Vortex,
}

impl GrenadeKind {
    pub const ALL: [Self; 3] = [Self::Frag, Self::Inferno, Self::Vortex];

    /// The name a pack, a soldier's file and the page have it under.
    #[must_use]
    pub const fn name(self) -> &'static str {
        match self {
            Self::Frag => "frag",
            Self::Inferno => "inferno",
            Self::Vortex => "vortex",
        }
    }
}

/// One to throw. Its grade is 0 Common, 1 Uncommon or 2 Rare.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Grenade {
    pub kind: GrenadeKind,
    pub grade: u32,
}

/// A frag in flight.
#[derive(Clone, Debug, PartialEq)]
pub struct Frag {
    pub grenade: Grenade,
    pub x: f64,
    pub y: f64,
    pub z: f64,
    pub vx: f64,
    pub vy: f64,
    pub vz: f64,
    pub origin: [f64; 3],
    pub yaw: f64,
    pub pitch: f64,
    pub age: f64,
    pub born: f64,
    pub hits: Vec<Hit>,
    pub ticks: u32,
    pub out: bool,
    pub seed: f64,
}
