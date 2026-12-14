//! Going over a lip: whether a body vaults it or mantles it, and where the way goes, judged as the body starts.

use crate::blocks::{Block, WallAhead, ground_at, larger, rising_over, roof_over, room_at, smaller};
use crate::body::{
    Body, HEIGHT, MANTLE_ONTO, Mode, OVER_SECONDS, OVER_SECONDS_A_METRE, Over, RADIUS, STEP, VAULT_CLEAR, VAULT_DEPTH,
    VAULT_HEIGHT,
};
use core::f64::consts::PI;
use rules::TICK_HZ;

/// The most points a vault's way is read at for a block standing on it: far more than the longest vault needs.
const MOST_READS: f64 = 64.0;

/// Whether a lip `rise` over the feet, on a block as deep as `ahead` runs, is vaulted rather than mantled.
pub(crate) fn vaults(rise: f64, ahead: &WallAhead) -> bool {
    rise <= VAULT_HEIGHT && ahead.depth <= VAULT_DEPTH
}

/// A number held from `low` to `high`, which never panics: a block turned inside out has its low past its high.
fn within(number: f64, low: f64, high: f64) -> f64 {
    smaller(larger(number, low), high)
}

/// Starts a mantle up onto the lip ahead, or a vault over it, along `bearing`: the body goes over it in time with its
/// rise. None where there is no room to stand over the lip, or where a vault lands; for a mantle, where what is over
/// the body leaves its head no room to rise to the lip, as under a stair; and for a vault, where a block higher than
/// the lip stands on the way.
pub(crate) fn go_over(body: &Body, ahead: &WallAhead, bearing: f64, vault: bool, blocks: &[Block]) -> Option<Body> {
    let lip = ahead.block.top;
    if !vault && roof_over(blocks, body.x, body.y, body.z) < lip + HEIGHT {
        return None;
    }
    let (east, south) = (libm::sin(bearing), -libm::cos(bearing));
    let onto = RADIUS + MANTLE_ONTO;
    let (onto_x, onto_y) = (body.x + east * onto, body.y + south * onto);
    let (onto_x, onto_y) = if vault { (onto_x, onto_y) } else { on_top(blocks, body, &ahead.block, onto_x, onto_y) };
    if !room_at(blocks, onto_x, onto_y, lip, HEIGHT) {
        return None;
    }
    let to = if vault {
        let reach = clearing(&ahead.block, body, east, south) + VAULT_CLEAR;
        let (x, y) = (body.x + east * reach, body.y + south * reach);
        if !room_at(blocks, x, y, body.z, HEIGHT) || walled_on_the_way(blocks, body, (east, south), reach, lip) {
            return None;
        }
        [x, y, body.z]
    } else {
        [onto_x, onto_y, lip]
    };
    let seconds = OVER_SECONDS + OVER_SECONDS_A_METRE * (lip - body.z);
    // Whole ticks, as every timer counts them: the last one reaches the way's end.
    let ticks = libm::ceil(seconds * f64::from(TICK_HZ)) as u32;
    Some(Body {
        mode: if vault { Mode::Vault } else { Mode::Mantle },
        over: Over { from: [body.x, body.y, body.z], to, lip, elapsed: 0, ticks },
        vx: 0.0,
        vy: 0.0,
        vz: 0.0,
        facing: bearing,
        crouched: false,
        ..*body
    })
}

/// Whether a block taller than the lip stands anywhere on a vault's way, read at steps no longer than the body's
/// radius: a thin wall behind the block vaulted, which neither the point over the lip nor the landing meets.
fn walled_on_the_way(blocks: &[Block], body: &Body, direction: (f64, f64), reach: f64, lip: f64) -> bool {
    let steps = within(libm::ceil(reach / RADIUS), 1.0, MOST_READS);
    (1..=steps as u32).any(|step| {
        let along = reach * f64::from(step) / steps;
        rising_over(blocks, body.x + direction.0 * along, body.y + direction.1 * along, body.z, HEIGHT, lip)
    })
}

/// Where a mantle over `lip` lands: at (`x`, `y`); or, where no top within a step of the lip lies under that point but
/// one does at the nearest point of the lip's run along its face, as past the lip's end for a hold taken slantwise
/// there, at that point; or else, as for a hold taken from as far back as the look ahead reaches, which sets the point
/// short of the lip, at the nearest point `MANTLE_ONTO` in from the lip's edges.
fn on_top(blocks: &[Block], body: &Body, lip: &Block, x: f64, y: f64) -> (f64, f64) {
    let on = |(x, y): (f64, f64)| ground_at(blocks, x, y, lip.top) >= lip.top - STEP;
    let square = square_into(lip, body);
    let along = if square == 0.0 || square == PI {
        (within(x, lip.min_x, lip.max_x), y)
    } else {
        (x, within(y, lip.min_y, lip.max_y))
    };
    if on((x, y)) {
        (x, y)
    } else if on(along) {
        along
    } else {
        let inset = |at: f64, low: f64, high: f64| within(at, low + MANTLE_ONTO, high - MANTLE_ONTO);
        (inset(x, lip.min_x, lip.max_x), inset(y, lip.min_y, lip.max_y))
    }
}

/// How far a body goes along (`east`, `south`) before its radius clears the block's far side, head on or slantwise.
/// A vault carries it that far and a little more, so it lands past the block wherever it met it from.
fn clearing(block: &Block, body: &Body, east: f64, south: f64) -> f64 {
    let out = |at: f64, direction: f64, low: f64, high: f64| {
        if direction > 0.0 {
            (high + RADIUS - at) / direction
        } else if direction < 0.0 {
            (low - RADIUS - at) / direction
        } else {
            f64::INFINITY
        }
    };
    smaller(out(body.x, east, block.min_x, block.max_x), out(body.y, south, block.min_y, block.max_y))
}

/// The bearing square into the side of `block` nearest a body standing outside it.
#[must_use]
pub fn square_into(block: &Block, body: &Body) -> f64 {
    let gap_x = larger(block.min_x - body.x, body.x - block.max_x);
    let gap_y = larger(block.min_y - body.y, body.y - block.max_y);
    if gap_y >= gap_x {
        if body.y > block.max_y { 0.0 } else { PI }
    } else if body.x > block.max_x {
        -PI / 2.0
    } else {
        PI / 2.0
    }
}
