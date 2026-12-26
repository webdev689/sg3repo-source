//! Where the intro's map lets the player stand: the hull's half-width along the wreck, Raum's landing yard, the
//! Keel's deck, and the wreck's doors and the script's progress, which open the way a step at a time.

use crate::deck;
use crate::maths::clamp;
use crate::run::Run;
use crate::tables::Step;

pub(crate) const APRON_HALF_WIDTH: f64 = 44.;
pub(crate) const APRON_FAR: f64 = -141.;

/// The approach to the lock extends beyond the rest of the yard.
pub(crate) const fn apron_limit(x: f64) -> f64 {
    if x.abs() > 2.5 { -89. } else { -86.7 }
}

/// `half(z)`: the hull's half-width at `z`.
pub(crate) fn half(z: f64) -> f64 {
    if z < -79.74 {
        2.13
    } else if z < -52.4 {
        7.45
    } else if crate::route::bay(z).is_some() {
        29.0
    } else {
        2.70
    }
}

impl Run {
    /// Sets the player down at `(x, z)` as far as the bay, the yard or the deck lets them.
    pub(crate) fn bound(&mut self, x: f64, z: f64) {
        (self.player.x, self.player.z) = self.bounded(x, z);
    }

    /// Movement and a proposed grip must respect the same hull, doors and current progress limits.
    pub(crate) fn bounded(&self, x: f64, z: f64) -> (f64, f64) {
        if let Some(land) = &self.land {
            return land.walk([self.player.x, self.player.z], x, z, self.player.motion.height);
        }
        let in_bay = self.rescuing();
        let carrying = self.carrying();
        let outside = self.outside();
        let open = self.step == Step::Survivors && self.route_clear();
        let beacon = !self.profile.drill && matches!(self.step, Step::Throw | Step::Inbound | Step::Heavy);
        let me = &self.player;
        if self.step == Step::Orbit {
            deck::slide((me.x, me.z), x, z)
        } else if outside {
            let x = clamp(x, -APRON_HALF_WIDTH, APRON_HALF_WIDTH);
            (x, clamp(z, APRON_FAR, apron_limit(x)))
        } else {
            let end = match self.step {
                // The intake, the shear weld and the pressure lock each open independently.
                Step::Search if in_bay => 426.55,
                Step::Search if self.rack_closed() => crate::maze::SEAL.z + 0.55,
                Step::Search => 284.55,
                _ if beacon => -52.9,
                Step::Throw => -13.4,
                Step::Inbound | Step::Heavy => -16.9,
                Step::Breach => 190.0,
                Step::Survivors => {
                    if open {
                        -51.0
                    } else {
                        63.0
                    }
                }
                Step::Boss => -79.2,
                Step::Exit if self.door > 0.72 => -86.0,
                _ => -79.0,
            };
            let back = if carrying {
                431.75
            } else if beacon {
                -47.25
            } else if matches!(self.step, Step::Boss | Step::Exit) {
                -52.9
            } else {
                if self.profile.drill { 4.35 } else { 434.35 }
            };
            let mut z = clamp(z, end, back);
            if !self.profile.drill && !beacon && crate::passages::section(z).is_some() {
                let (left, right) = crate::passages::edges(z, 0.34);
                // Resolve motion in the wall's tangent plane. A forward step into a diagonal
                // guide slides along it rather than pushing the player across a bend.
                let (along, across) = crate::passages::slide(me.x, me.z, x, z, left, right);
                return (across, along);
            }
            if me.x.abs() > half(z) {
                z = me.z;
            }
            // The transfer seat backs onto the old hatch. Approach either rail from the aisle
            // without walking into its headrest or catching on it when leaving the wake position.
            let trapped = |lateral: f64, depth: f64| {
                (-0.84..0.99).contains(&lateral)
                    && (0.018..1.06).contains(&(depth - if self.profile.drill { 0. } else { 430. }))
            };
            if trapped(me.x, z) {
                z = me.z;
            }
            let width = if beacon { 2.65 } else { half(z) };
            let side = clamp(x, -width, width);
            (if trapped(side, z) { me.x } else { side }, z)
        }
    }
}
