//! logic.js's module-level data and what it reads from the other modules, copied exactly: the steps and their reels,
//! the checkpoints, the guns (`Arms.guns`), the hand release points (`Arms.release`, `Arms.fragRelease`), the
//! Bulwark's organs (`Hostiles.points`, `aspect`, `foot`), the look's bounds (`Crew.options`), the fallen team and the
//! stores. Each value is the reference's literal, so it reads to the same bits.

use crate::stage::Stage;

/// The intro's 35 steps, in the order they are played, and the one every other mission is at.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub enum Step {
    Title,
    Crossing,
    Account,
    Survey,
    Descent,
    Wake,
    Create,
    Eyes,
    History,
    Radio,
    Search,
    Throw,
    Inbound,
    Heavy,
    Breach,
    Survivors,
    Vault,
    Awaken,
    Boss,
    Exit,
    Emerge,
    Pad,
    Siege,
    Strafe,
    /// The ring is cut: a Repair Tool, a Panther to mend and recruits to help (`finale.rs`).
    Repair,
    /// The film of the crew driving the Panther out of the yard and down to the road.
    Depart,
    /// In the Panther's turret, with Dorset's behind.
    Chase,
    /// The same road, with a Meerkat on it.
    Tank,
    /// The film of the Axis arriving, and of what it leaves once the ring has taken the player.
    Axis,
    /// The film of the vessel overhead and of the commander aboard it. An expedition's forms follow: Create, History,
    /// then these three.
    Boarding,
    Commission,
    /// The film of the commander and the recruit talking the Foundries over.
    Foundries,
    /// The Foundry's own form.
    Pledge,
    Meeting,
    Orbit,
    /// A mission on its own ground, whose own script runs it (`hold.rs`). The intro never comes here.
    Operation,
}

impl Step {
    /// Every step, in order.
    pub const ALL: [Self; 36] = [
        Self::Title,
        Self::Crossing,
        Self::Account,
        Self::Survey,
        Self::Descent,
        Self::Wake,
        Self::Create,
        Self::Eyes,
        Self::History,
        Self::Radio,
        Self::Search,
        Self::Throw,
        Self::Inbound,
        Self::Heavy,
        Self::Breach,
        Self::Survivors,
        Self::Vault,
        Self::Awaken,
        Self::Boss,
        Self::Exit,
        Self::Emerge,
        Self::Pad,
        Self::Siege,
        Self::Strafe,
        Self::Repair,
        Self::Depart,
        Self::Chase,
        Self::Tank,
        Self::Axis,
        Self::Boarding,
        Self::Commission,
        Self::Foundries,
        Self::Pledge,
        Self::Meeting,
        Self::Orbit,
        Self::Operation,
    ];

    /// The step's name, as logic.js writes it.
    #[must_use]
    pub const fn name(self) -> &'static str {
        match self {
            Self::Title => "title",
            Self::Crossing => "crossing",
            Self::Account => "account",
            Self::Survey => "survey",
            Self::Descent => "descent",
            Self::Wake => "wake",
            Self::Create => "create",
            Self::Eyes => "eyes",
            Self::History => "history",
            Self::Radio => "radio",
            Self::Search => "search",
            Self::Throw => "throw",
            Self::Inbound => "inbound",
            Self::Heavy => "heavy",
            Self::Breach => "breach",
            Self::Survivors => "survivors",
            Self::Vault => "vault",
            Self::Awaken => "awaken",
            Self::Boss => "boss",
            Self::Exit => "exit",
            Self::Emerge => "emerge",
            Self::Pad => "pad",
            Self::Siege => "siege",
            Self::Strafe => "strafe",
            Self::Repair => "repair",
            Self::Depart => "depart",
            Self::Chase => "chase",
            Self::Tank => "tank",
            Self::Axis => "axis",
            Self::Boarding => "boarding",
            Self::Commission => "commission",
            Self::Foundries => "foundries",
            Self::Pledge => "pledge",
            Self::Meeting => "meeting",
            Self::Orbit => "orbit",
            Self::Operation => "operation",
        }
    }

    /// The step a name stands for.
    #[must_use]
    pub fn named(name: &str) -> Option<Self> {
        Self::ALL.into_iter().find(|step| step.name() == name)
    }

    /// `manual`: a step the player plays, rather than a film or a form.
    #[must_use]
    pub const fn manual(self) -> bool {
        matches!(
            self,
            Self::Search
                | Self::Throw
                | Self::Inbound
                | Self::Heavy
                | Self::Breach
                | Self::Survivors
                | Self::Vault
                | Self::Boss
                | Self::Exit
                | Self::Pad
                | Self::Siege
                | Self::Strafe
                | Self::Repair
                | Self::Chase
                | Self::Tank
                | Self::Orbit
                | Self::Operation
        )
    }

    /// A step that waits on a form, the title's own menu among them.
    #[must_use]
    pub const fn form(self) -> bool {
        matches!(self, Self::Title | Self::Account | Self::Create | Self::History | Self::Commission | Self::Pledge)
    }

    /// `reels`: how long a film plays before it moves on, seconds.
    #[must_use]
    pub const fn reel(self) -> Option<f64> {
        match self {
            Self::Awaken => Some(4.10),
            Self::Survey => Some(18.0),
            Self::Descent => Some(12.5),
            Self::Wake => Some(5.0),
            Self::Eyes => Some(1.9),
            Self::Radio => Some(13.0),
            Self::Emerge => Some(6.0),
            Self::Depart => Some(13.0),
            Self::Axis => Some(56.0),
            Self::Boarding => Some(42.0),
            Self::Foundries => Some(30.0),
            Self::Meeting => Some(8.5),
            _ => None,
        }
    }

    /// The step's place in `checkpoints`, if it is one.
    #[must_use]
    pub fn checkpoint(self) -> Option<usize> {
        CHECKPOINTS.iter().position(|step| *step == self)
    }

    /// `combatSteps`.
    #[must_use]
    pub const fn combat(self) -> bool {
        matches!(
            self,
            Self::Breach
                | Self::Survivors
                | Self::Vault
                | Self::Boss
                | Self::Exit
                | Self::Pad
                | Self::Siege
                | Self::Strafe
                | Self::Repair
                | Self::Chase
                | Self::Tank
                | Self::Operation
        )
    }

    /// `fragSteps`.
    #[must_use]
    pub const fn frag(self) -> bool {
        matches!(
            self,
            Self::Breach
                | Self::Survivors
                | Self::Vault
                | Self::Boss
                | Self::Pad
                | Self::Siege
                | Self::Repair
                | Self::Operation
        )
    }

    /// `outside()`: the steps on Raum's surface.
    #[must_use]
    pub const fn outside(self) -> bool {
        matches!(
            self,
            Self::Emerge
                | Self::Pad
                | Self::Siege
                | Self::Strafe
                | Self::Repair
                | Self::Depart
                | Self::Chase
                | Self::Tank
                | Self::Axis
                | Self::Operation
        )
    }

    /// What the step asks of the shared systems.
    #[must_use]
    pub const fn stage(self) -> Stage {
        Stage {
            play: self.manual(),
            combat: self.combat(),
            frags: self.frag(),
            outside: self.outside(),
            aboard: matches!(self, Self::Orbit),
            // The boss room's door is opening behind the player.
            spares_player: matches!(self, Self::Exit),
            // The first scouts of the breach each leave the item that teaches it.
            set_drops: if matches!(self, Self::Breach) { &[(0, 0), (4, 2)] } else { &[] },
            ammo_drops: if matches!(self, Self::Operation) { 4 } else { 8 },
            heavy: matches!(self, Self::Throw),
            heavy_inbound: matches!(self, Self::Inbound),
            heavy_landed: matches!(self, Self::Heavy),
            field_support: matches!(self, Self::Pad | Self::Siege | Self::Repair | Self::Operation),
            relay: matches!(self, Self::Breach),
            keep_ordnance: matches!(self, Self::Throw | Self::Breach),
            strafe: matches!(self, Self::Strafe),
            brisk: matches!(self, Self::Operation),
            lent: matches!(self, Self::Operation),
            stand_down: false,
            mounted: matches!(self, Self::Chase | Self::Tank),
            brood: matches!(self, Self::Boss),
            in_person: matches!(self, Self::Boarding | Self::Foundries | Self::Meeting),
            mission: if matches!(self, Self::Operation) { 1 } else { 0 },
        }
    }
}

const _: () = assert!(CHECKPOINTS.len() <= crate::haul::ENCOUNTERS, "the intro has more checkpoints than a save holds");

/// `checkpoints`: where a save resumes. A save keeps what it picked up by their places here, so each keeps its own.
pub const CHECKPOINTS: [Step; 16] = [
    Step::Survey,
    Step::Create,
    Step::History,
    Step::Search,
    Step::Breach,
    Step::Survivors,
    Step::Vault,
    Step::Exit,
    Step::Pad,
    Step::Repair,
    Step::Orbit,
    Step::Foundries,
    Step::Boarding,
    Step::Chase,
    Step::Tank,
    Step::Axis,
];

/// The guns, by `Arms.guns`'s keys: the first four are `factionKeys`, and the rest are ordnance.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub enum Gun {
    Crimson,
    Jovian,
    Saturnian,
    Dorset,
    Gatling,
    Flamethrower,
    Lobber,
}

/// The planets on the galaxy map, as a commander's file names the one their vessel is at. A vessel warps to any.
pub const WORLDS: [&str; 36] = [
    "Raum", "Tern", "Juniper", "Aurum", "Rusk", "Nacre", "Thorn", "Kestrel", "Parch", "Sylva", "Cress", "Flint",
    "Anvil", "Brindle", "Ferro", "Vitria", "Suture", "Marl", "Castor", "Calyx", "Bastion", "Orra", "Spar", "Oxbow",
    "Cairn", "Vigil", "Eidolon", "Briar", "Ember", "Mire", "Moth", "Umbra", "Chime", "Lark", "Fallow", "Farwatch",
];

/// `factionKeys`: the starter guns, by path.
pub const FACTION_KEYS: [Gun; 4] = [Gun::Crimson, Gun::Jovian, Gun::Saturnian, Gun::Dorset];

/// What logic.js reads of a gun: rounds a magazine holds, seconds between shots, a reload's length and the moment in
/// it the rounds go in, the sound of a shot, and the sound of its reload (`'reload' + key`).
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Arms {
    pub mag: u32,
    pub interval: f64,
    pub reload: f64,
    pub commit: f64,
    pub fx: &'static str,
    pub reload_fx: &'static str,
}

impl Gun {
    /// The gun's key.
    #[must_use]
    pub const fn name(self) -> &'static str {
        match self {
            Self::Crimson => "Crimson",
            Self::Jovian => "Jovian",
            Self::Saturnian => "Saturnian",
            Self::Dorset => "Dorset",
            Self::Gatling => "Gatling",
            Self::Flamethrower => "Flamethrower",
            Self::Lobber => "Lobber",
        }
    }

    /// A starter gun by its key; ordnance is never one.
    #[must_use]
    pub fn starter(name: &str) -> Option<Self> {
        FACTION_KEYS.into_iter().find(|gun| gun.name() == name)
    }

    /// These guns sound `magout` at the start and `reload_fx` at commit. Vent and charge play once at the start.
    pub(crate) const fn split_reload_sound(self) -> bool {
        matches!(self, Self::Dorset | Self::Jovian | Self::Gatling)
    }

    /// `Arms.guns[key]`.
    #[must_use]
    pub const fn arms(self) -> Arms {
        match self {
            Self::Crimson => {
                Arms { mag: 24, interval: 0.32, reload: 1.52, commit: 1.12, fx: "plasma", reload_fx: "reloadCrimson" }
            }
            Self::Jovian => {
                Arms { mag: 24, interval: 0.32, reload: 1.41, commit: 0.93, fx: "gun", reload_fx: "reloadJovian" }
            }
            Self::Saturnian => {
                Arms { mag: 24, interval: 0.27, reload: 1.312, commit: 1.006, fx: "beam", reload_fx: "reloadSaturnian" }
            }
            Self::Dorset => {
                Arms { mag: 24, interval: 0.32, reload: 1.56, commit: 1.064, fx: "auto", reload_fx: "reloadDorset" }
            }
            Self::Gatling => {
                Arms { mag: 72, interval: 0.12, reload: 2.72, commit: 2.12, fx: "gatling", reload_fx: "reloadGatling" }
            }
            // It burns for as long as the trigger is held: its tank and its pressure are `ordnance/flamer.rs`'s.
            Self::Flamethrower => Arms {
                mag: crate::ordnance::flamer::TANK,
                interval: f64::INFINITY,
                reload: 2.72,
                commit: 1.92,
                fx: "flameStart",
                reload_fx: "flameLatch",
            },
            Self::Lobber => {
                Arms { mag: 6, interval: 0.56, reload: 2.72, commit: 1.92, fx: "lobFire", reload_fx: "lobLatch" }
            }
        }
    }
}

/// A hand's release point on the 768 by 432 overlay, and how far before the eye it lets go, metres.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Hand {
    pub x: f64,
    pub y: f64,
    pub depth: f64,
}

/// `Arms.release`: where the beacon leaves the hand.
pub const RELEASE: Hand = Hand { x: 328.0, y: 228.0, depth: 0.765 };
/// `Arms.fragRelease`: where a frag leaves the hand.
pub const FRAG_RELEASE: Hand = Hand { x: 490.0, y: 134.0, depth: 0.73 };

/// `Hostiles.points`: the Bulwark's organs, `[u, v, radius]` on its sprite: the two shoulders, then the core.
pub const POINTS: [[f64; 3]; 3] = [
    [0.2692307692307692, 0.627906976744186, 0.07906976744186046],
    [0.7307692307692307, 0.627906976744186, 0.07906976744186046],
    [0.5, 0.36046511627906974, 0.07906976744186046],
];
/// `Hostiles.aspect.bulwark`: the sprite's width over its height.
pub const BULWARK_ASPECT: f64 = 1.2093023255813953;
/// `Hostiles.foot.bulwark`: where its feet stand on the sprite.
pub const BULWARK_FOOT: f64 = 0.046511627906976744;

/// The wreck's Lattice and the detachment at the relays.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Kind {
    Skitter,
    Husk,
    Bulwark,
    Soldier,
    /// What a camp's creatures hatch from. It stays where it is.
    Nest,
}

impl Kind {
    /// The kind's name.
    #[must_use]
    pub const fn name(self) -> &'static str {
        match self {
            Self::Skitter => "skitter",
            Self::Husk => "husk",
            Self::Soldier => "soldier",
            Self::Bulwark => "bulwark",
            Self::Nest => "nest",
        }
    }

    /// `enemySize`: the kind's height, metres.
    #[must_use]
    pub const fn size(self) -> f64 {
        match self {
            Self::Skitter => 1.20,
            Self::Husk => 2.35,
            Self::Soldier => 1.85,
            Self::Bulwark => 4.6,
            Self::Nest => 1.5,
        }
    }
}

/// `bulwarkTime`: the Bulwark's lock, windup, contact and recovery, and its death cues on its 20 Hz sprite clock.
pub const LOCK: f64 = 0.96;
pub const WINDUP: f64 = 0.8;
pub const CONTACT: f64 = 0.45;
pub const RECOVER: f64 = 1.22;
pub const RUPTURE: f64 = 17.0 / 20.0;
pub const BRACE: f64 = 32.0 / 20.0;
pub const SHOULDER: f64 = 44.0 / 20.0;
pub const SKULL: f64 = 58.0 / 20.0;

/// `fragClock`: a frag's release, the hand's recovery, its fuse from release, and its end.
pub const FRAG_RELEASE_AT: f64 = 0.62;
pub const FRAG_RECOVER: f64 = 1.12;
pub const FRAG_FUSE: f64 = 1.48;
pub const FRAG_END: f64 = 3.68;

/// One of `lostTeam`: where they fell, their number, and what their tag says.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Fallen {
    pub x: f64,
    pub z: f64,
    pub id: u32,
    pub name: &'static str,
    pub role: &'static str,
    pub line: &'static str,
}

/// `lostTeam`.
pub const LOST_TEAM: [Fallen; 3] = [
    Fallen {
        x: 10.1,
        z: 238.,
        id: 1,
        name: "N. ILES",
        role: "Scout",
        line: "I marked the way back in yellow. Keep the stripes on your left.",
    },
    Fallen {
        x: 10.8,
        z: 144.,
        id: 2,
        name: "S. OKAFOR",
        role: "Signals",
        line: "I took the headset off. I can still hear it in my teeth.",
    },
    Fallen {
        x: -17.,
        z: 9.,
        id: 3,
        name: "A. REYES",
        role: "Medic",
        line: "I left a charge in the ring outside. You’ll need both relays.",
    },
];

/// One of `stores`: a pressure cell or a medical kit, and whether it stands outside (`z < -85`).
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Store {
    pub x: f64,
    pub z: f64,
    pub id: usize,
    pub cell: bool,
    pub out: bool,
}

const fn store(x: f64, z: f64, id: usize, cell: bool) -> Store {
    Store { x, z, id, cell, out: z < -85.0 }
}

/// `stores`, by id.
pub const STORES: [Store; 11] = [
    store(-1.89, 200.0, 0, true),
    store(1.94, 74.0, 1, true),
    store(-5.88, -64.0, 2, true),
    store(5.73, -69.6, 3, true),
    store(-7.4, -107.85, 4, true),
    store(6.14, -106.5, 5, true),
    store(1.78, -49.4, 6, false),
    store(-5.05, -56.2, 7, false),
    store(5.3, -57.8, 8, false),
    store(-4.32, -98.75, 9, false),
    store(4.32, -98.75, 10, false),
];

/// `Crew.options`: how many choices each part of the look has, in `Crew.defaults`'s order.
pub const LOOK_OPTIONS: [(&str, u32); 7] =
    [("face", 4), ("skin", 6), ("hair", 6), ("beard", 6), ("color", 6), ("headset", 4), ("outfit", 5)];
/// `Crew.defaults`, in the same order.
pub const LOOK_DEFAULTS: [u32; 7] = [0, 2, 1, 1, 1, 0, 4];

/// The outfit a commander starts in: the officer's uniform, put on as the ring takes the soldier aboard.
pub const OFFICER: u32 = 0;
