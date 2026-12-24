//! How a creature of an open mission gets about while it is not at a soldier: standing by its camp, on its band's
//! trail, or calling for more. What it is about is the mission's to say (`sortie/bands.rs`).

use super::siege::Quarry;
use super::{Enemy, Status};
use crate::maths::{hypot, max, min};
use crate::operation::Operation;
use crate::run::Run;
use crate::sortie::Lead;
use crate::tables::Kind;

impl Run {
    /// Whether it goes for a soldier this tick, as every creature elsewhere does. If not, it has made its move.
    pub(super) fn roused(&mut self, index: usize, foe: &mut Enemy, dt: f64) -> bool {
        let Some(mut roam) = foe.roam else { return true };
        let mut lead = Lead::Hunt;
        self.with_operation(|operation, run| {
            if let Operation::Sortie(sortie) = operation {
                lead = sortie.lead(run, foe, &mut roam, dt);
            }
        });
        let mut toward = None;
        match lead {
            Lead::Hunt => {
                (foe.after, foe.roam) = (Quarry::Player, Some(roam));
                return true;
            }
            Lead::Stand => {}
            Lead::Walk([x, z], haste) => {
                let (old_x, old_z) = (foe.x, foe.z);
                let span = max(0.001, hypot(&[x - foe.x, z - foe.z]));
                let pace = self.pace(foe, foe.kind == Kind::Skitter) * haste * dt;
                let step = min(span, pace) / span;
                toward = Some([(x - foe.x) / span, (z - foe.z) / span]);
                (foe.x, foe.z) = (foe.x + (x - foe.x) * step, foe.z + (z - foe.z) * step);
                self.apart(index, foe, dt);
                self.keep_clear(index, foe);
                let went = hypot(&[foe.x - old_x, foe.z - old_z]);
                roam.stuck = if went < min(span, pace) * 0.3 { roam.stuck + dt } else { 0. };
            }
        }
        let status = if toward.is_some() { Status::Walk } else { Status::Idle };
        if foe.status != status {
            (foe.status, foe.age) = (status, 0.);
        }
        if let Some(flicker) = &mut foe.flicker {
            flicker.stroll(toward);
        }
        (foe.after, foe.roam) = (Quarry::Band, Some(roam));
        false
    }
}
