//! The round Conquest bridge joins the Keel's original passage, operations deck and hangar rail.
//! A walk and a navigation bake both test this floor, with the caller's own clearance.

use crate::deck_blocks::BLOCKS;
use crate::maths::{clamp, max};

/// The player's radius on the deck, metres.
pub(crate) const RADIUS: f64 = 0.23;
// Conquest WebGPU 2.1, Bridge.advance: the commander's centre stays 1.91..5.48 m from the glass table.
// Subtract the pilot's clearance once to recover the physical boundaries for other bodies.
const CENTRE: f64 = -11.8;
const TABLE: f64 = 1.91 - RADIUS;
const RAIL: f64 = 5.48 + RADIUS;
const ENTRY: f64 = -6.6;
pub(crate) const AFT: f64 = CENTRE - RAIL;
pub(crate) const FORE: f64 = 20.6065;
pub(crate) const HALF_WIDTH: f64 = 8.;

/// `Keel.walk(x, z)`: whether the player may stand at `(x, z)` on the deck.
#[must_use]
pub fn walk(x: f64, z: f64) -> bool {
    clear(x, z, RADIUS)
}

/// Slide along the circular table and glazing, carrying the component tangent to the ring through the turn.
/// The narrow neck and the rest of the vessel still slide along the axes of their walls.
pub(crate) fn slide(from: (f64, f64), x: f64, z: f64) -> (f64, f64) {
    if z < ENTRY {
        let dz = z - CENTRE;
        let distance = roots::sqrt(x * x + dz * dz);
        if distance > 0. {
            let scale = clamp(distance, TABLE + RADIUS, RAIL - RADIUS) / distance;
            let proposed = if scale == 1. { (x, z) } else { (x * scale, CENTRE + dz * scale) };
            if walk(proposed.0, proposed.1) {
                return proposed;
            }
        }
    }
    let x = if walk(x, from.1) { x } else { from.0 };
    (x, if walk(x, z) { z } else { from.1 })
}

/// The same hull and fixtures at point clearance for a bake, at player clearance in play.
pub(crate) fn clear(x: f64, z: f64, radius: f64) -> bool {
    // Distances to each interval are negative inside it.
    let hit = |dx: f64, dz: f64| {
        if dx >= radius || dz >= radius {
            return false;
        }
        dx <= 0.0 || dz <= 0.0 || dx * dx + dz * dz < radius * radius
    };
    let (ax, az) = (x.abs(), z.abs());
    if !(ax + az).is_finite() || z > FORE - radius || ax > HALF_WIDTH - radius {
        return false;
    }
    if z < -5.094 {
        // The rear opening replaces the sealed airlock in the standalone bridge.
        if hit(1.5 - ax, ENTRY - z) {
            return false;
        }
        if z < ENTRY {
            let dz = z - CENTRE;
            let squared = x * x + dz * dz;
            let inner = TABLE + radius;
            let outer = RAIL - radius;
            // Rounding at either edge after a tangent slide is below a picometre.
            return squared >= inner * inner - 1e-12 && squared <= outer * outer + 1e-12;
        }
    }
    if az < 5.55 {
        // The passage is 3.8 m wide; only the starboard console opens into the 1.35 m recess, between the returns.
        if az < 5.094 && (x < -1.9 + radius || x > 3.25 - radius || hit(1.9 - x, 2.2 - az)) {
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
    // Keep the original passage jambs at z = -5.126, without the old command bay's table, pads or walls.
    BLOCKS
        .iter()
        .filter(|b| b[1] >= -5.5)
        .all(|[bx, bz, w, depth]| !hit((x - bx).abs() - w / 2.0, (z - bz).abs() - depth / 2.0))
}

#[cfg(test)]
mod tests {
    use super::{CENTRE, slide, walk};

    #[test]
    fn the_bay_is_walked_inside_its_walls_and_around_its_blocks() {
        assert!(walk(0.0, -6.15), "where orbit sets the player down");
        assert!(walk(0.0, -17.22), "the bow viewpoint");
        assert!(!walk(0.0, -17.29), "past the bow rail");
        assert!(!walk(-1.9, 0.0), "the passage's port wall");
        assert!(!walk(-5.781, -8.66), "outside the glazing");
        assert!(walk(0., -9.772), "former rectangular map console");
        assert!(!walk(1.90, CENTRE), "inside the new table");
        assert!(walk(1.91, CENTRE));
        assert!(walk(5.48, CENTRE));
        assert!(!walk(5.49, CENTRE));
        assert!(walk(1.26, -6.15));
        assert!(!walk(1.28, -6.15));
        assert!(!walk(f64::NAN, 0.0));
    }

    #[test]
    fn bridge_presets_and_all_four_transfer_wells_are_accessible() {
        for (x, z) in [(0., 3.54), (-5.14, -1.54), (0., -5.42), (5.14, -1.54)] {
            assert!(walk(x, CENTRE + z));
        }
        // The whole 0.70 m steel rim of each window pad stays inside the pilot's rail clearance.
        for degrees in [-72., -36., 36., 72.] {
            let angle = f64::to_radians(degrees);
            let x = 4.75 * libm::sin(angle);
            let z = CENTRE - 4.75 * libm::cos(angle);
            assert!(walk(x, z));
            for offset in (0..360).step_by(30) {
                let edge = angle + f64::from(offset).to_radians();
                assert!(walk(x + 0.70 * libm::sin(edge), z - 0.70 * libm::cos(edge)));
            }
        }
    }

    #[test]
    fn diagonal_steps_slide_round_the_table_and_the_rail() {
        for (radius, push) in [(1.91, -0.05), (5.48, 0.05)] {
            let (x, z) = slide((radius, CENTRE), radius + push, CENTRE + 0.05);
            assert!(walk(x, z) && z > CENTRE);
            assert!((libm::hypot(x, z - CENTRE) - radius).abs() < 1e-12);
        }
    }
}
