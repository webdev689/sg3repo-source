//! Rank bonuses and field call limits. The vessel screen mirrors these values in `ordnance.ts`.

use super::{
    ARTILLERY, BARRAGE, BEAM, Limit, MASTIFF, MASTIFF_LAUNCHER, MEERKAT_AUTOCANNON, MEERKAT_LAUNCHER, PACK, PANTHER,
    PANTHER_SUPPLY, RAILCANNON, STRAFE, WALKING, limit,
};

/// Seconds between two calls of a weapon or the pack, the spare magazines a weapon brings and the refills a pack does.
pub const WEAPON_WAIT: [f64; 4] = [360., 315., 315., 315.];
pub const PACK_WAIT: [f64; 4] = [420., 375., 375., 375.];
pub const SPARES: [u32; 4] = [2, 2, 3, 4];
pub const REFILLS: [u32; 4] = [4, 4, 5, 6];
/// The ticks the Boost pack charges for after a boost, and the stamina one takes.
pub const BOOST_TICKS: [u32; 4] = [180, 150, 150, 135];
pub const BOOST_STAMINA: [f64; 4] = [14., 14., 12., 12.];
/// Seconds between two calls of a vehicle, and how many times its hull and its ammunition or supplies are.
pub const PANTHER_WAIT: [f64; 4] = [300., 300., 300., 240.];
pub const RACK_WAIT: [f64; 4] = [360., 360., 360., 270.];
pub const MASTIFF_WAIT: [f64; 4] = [360., 360., 360., 270.];
pub const MEERKAT_WAIT: [f64; 4] = [420., 420., 420., 330.];
pub const HULL: [f64; 4] = [1., 1.25, 1.25, 1.25];
pub const STOCK: [f64; 4] = [1., 1., 1.5, 1.5];
/// The Fletcher's bombs and gun runs before it rearms, the seconds between two, and the seconds it is away for each.
pub const BOMBS: [u32; 4] = [1, 1, 2, 2];
pub const BOMB_REARM: [f64; 4] = [150., 135., 135., 120.];
pub const RUNS: [u32; 4] = [3, 3, 4, 4];
pub const RUN_WAIT: [f64; 4] = [15., 15., 15., 12.];
pub const RUN_REARM: [f64; 4] = [150., 135., 135., 135.];
/// The vessel's beam, a mission's worth of them and the seconds between two.
pub const BEAMS: [u32; 4] = [3, 3, 4, 4];
pub const BEAM_WAIT: [f64; 4] = [270., 240., 240., 210.];
/// The vessel's guns: the seconds between two barrages, the salvos in one, and how wide each falls beside its first
/// rank's; and the railcannon's seconds and how far from the beacon it finds its mark.
pub const BARRAGE_WAIT: [f64; 4] = [240., 216., 216., 216.];
pub const WALKING_WAIT: [f64; 4] = [210., 189., 189., 189.];
pub const SALVOS: [u32; 4] = [5, 5, 6, 6];
pub const SPREAD: [f64; 4] = [1., 1., 1., 0.85];
pub const RAIL_WAIT: [f64; 4] = [150., 135., 135., 120.];
pub const RAIL_REACH: [f64; 4] = [30., 30., 40., 40.];

const BOMB_WAIT: f64 = 15.;
const VEHICLES: u32 = 3;

/// What a table has for a rank. A piece no commander has bought, brought to try it, is at its first.
pub(crate) const fn at<T: Copy>(table: [T; 4], rank: u32) -> T {
    table[if rank == 0 { 0 } else { rank as usize - 1 }]
}

/// Call limits on mission ground. The intro and the passive boost use their own clocks.
pub(super) const fn limits(piece: u32, rank: u32) -> Limit {
    match piece {
        ARTILLERY => Limit::Passes(at(BOMBS, rank), BOMB_WAIT),
        STRAFE => Limit::Passes(at(RUNS, rank), at(RUN_WAIT, rank)),
        BEAM => Limit::Uses(at(BEAMS, rank), at(BEAM_WAIT, rank)),
        BARRAGE => Limit::Wait(at(BARRAGE_WAIT, rank)),
        WALKING => Limit::Wait(at(WALKING_WAIT, rank)),
        RAILCANNON => Limit::Wait(at(RAIL_WAIT, rank)),
        PANTHER => Limit::Uses(VEHICLES, at(PANTHER_WAIT, rank)),
        PANTHER_SUPPLY => Limit::Uses(VEHICLES, at(RACK_WAIT, rank)),
        MEERKAT_AUTOCANNON..=MEERKAT_LAUNCHER => Limit::Uses(VEHICLES, at(MEERKAT_WAIT, rank)),
        MASTIFF..=MASTIFF_LAUNCHER => Limit::Uses(VEHICLES, at(MASTIFF_WAIT, rank)),
        PACK => Limit::Wait(at(PACK_WAIT, rank)),
        super::SUPPLY => Limit::Wait(at(crate::refit::SUPPLY_WAIT, rank)),
        _ => Limit::Wait(at(WEAPON_WAIT, rank)),
    }
}

/// The seconds the Fletcher is away to rearm for a strike it flies.
pub(super) const fn rearms(piece: u32, rank: u32) -> f64 {
    at(if piece == ARTILLERY { BOMB_REARM } else { RUN_REARM }, rank)
}

/// Whether the Fletcher flies it.
pub(super) const fn flown(piece: u32) -> bool {
    matches!(limit(piece, 1), Limit::Passes(..))
}
