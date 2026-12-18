//! Walking the Keel's command bay in orbit: `canWalk` from the reference's `assets/keel.js`, with the deck's blocks
//! as `Keel.walk` reads them.

use crate::deck_blocks::BLOCKS;
use crate::maths::max;

/// The player's radius on the deck, metres.
const RADIUS: f64 = 0.23;

/// Distances from a point to each interval are negative inside it: a hit is within the player's radius of the box.
fn hit(dx: f64, dz: f64) -> bool {
    if dx >= RADIUS || dz >= RADIUS {
        return false;
    }
    dx <= 0.0 || dz <= 0.0 || dx * dx + dz * dz < RADIUS * RADIUS
}

/// `Keel.walk(x, z)`: whether the player may stand at `(x, z)` on the deck.
#[must_use]
#[allow(clippy::manual_range_contains, reason = "the bounds as the reference writes them")]
pub fn walk(x: f64, z: f64) -> bool {
    let (ax, az) = (x.abs(), z.abs());
    if !(ax + az).is_finite()
        || z < -17.0 + RADIUS
        || z > 20.6065 - RADIUS
        || ax > (if z < 0.0 { 6.0 } else { 8.0 }) - RADIUS
    {
        return false;
    }
    if az < 5.55 {
        // The passage is 3.8 m wide; only the starboard console opens into the 1.35 m recess, between the returns.
        if az < 5.094 && (x < -1.9 + RADIUS || x > 3.25 - RADIUS || hit(1.9 - x, 2.2 - az)) {
            return false;
        }
        // The 188 mm bulkheads, their shoes and the narrower jamb trim, folded about z = 0 for both thresholds.
        let threshold = hit(1.5 - ax, max(4.906 - az, az - 5.094))
            || hit(max(1.508 - ax, ax - 1.7955), (az - 5.0).abs() - 0.3095)
            || hit(max(2.00 - ax, ax - if z < 0.0 { 5.113 } else { 7.113 }), (az - 5.144).abs() - 0.05);
        if threshold {
            return false;
        }
    }
    if z > 20.3 {
        // The railing's foremost edge is z = 20.6065; eight post feet and their marker housings reach a little past.
        let dx = (libm::fmod(ax, 1.921) - 0.9605).abs();
        if hit(dx - 0.1255, 20.565 - z) || hit(dx - 0.068, 20.538 - z) {
            return false;
        }
    }
    BLOCKS.iter().all(|[bx, bz, w, depth]| !hit((x - bx).abs() - w / 2.0, (z - bz).abs() - depth / 2.0))
}

#[cfg(test)]
mod tests {
    use super::walk;

    #[test]
    fn the_bay_is_walked_inside_its_walls_and_around_its_blocks() {
        assert!(walk(0.0, -6.15), "where orbit sets the player down");
        assert!(!walk(0.0, -17.0), "the aft wall");
        assert!(!walk(-1.9, 0.0), "the passage's port wall");
        assert!(!walk(-5.781, -8.66), "a block");
        assert!(!walk(f64::NAN, 0.0));
    }
}
