//! The sight rotates above the middle of the vehicle. A low bridge can lower it but neither zooming nor
//! traversing pushes it out past the armour. The gun itself still turns about its own joint.
use super::{Frame, Vehicle};
use crate::maths::max;
use crate::run::Run;

impl Frame {
    /// Nominal height of the roof optic, the periscope or the visor above the gun bearing.
    pub(super) fn optic(self) -> f64 {
        self.mount().joint[1]
            + match self {
                Self::Panther => 0.16,
                // The sight head sits above the elevated launcher and the recoiling main tube.
                Self::Meerkat => 0.86,
                Self::Mastiff => 0.64,
            }
    }
}

impl Run {
    /// Cast upwards from inside the hull so a bridge deck cannot put the view on the floor above.
    pub(super) fn optic_height(&self, car: &Vehicle) -> f64 {
        const BASE: f64 = 0.55;
        const CLEAR: f64 = 0.22;
        let high = car.frame.optic();
        let up = [0., 1., 0.];
        let start = [car.x, car.y + BASE, car.z];
        self.met(start, up, high - BASE + CLEAR).map_or(high, |hit| BASE + max(0., hit.far - CLEAR))
    }
}
