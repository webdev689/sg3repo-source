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
    pub(crate) fn roused(&mut self, index: usize, foe: &mut Enemy, dt: f64) -> bool {
        let Some(mut roam) = foe.roam else { return true };
        let mut lead = Lead::Hunt;
        self.with_operation(|operation, run| {
            if let Operation::Sortie(sortie) = operation {
                lead = sortie.lead(run, foe, &mut roam);
            }
        });
        if foe.shrike.is_some() && !matches!(lead, Lead::Hunt) {
            let goal = match lead {
                Lead::Walk(at, haste) => Some((at, haste)),
                Lead::Inspect([x, _, z]) => Some(([x, z], 0.78)),
                _ => None,
            };
            let moved = self.shrike_patrol(foe, goal, dt);
            roam.stuck = if goal.is_some() && !moved { roam.stuck + dt } else { 0. };
            (foe.after, foe.roam) = (Quarry::Band, Some(roam));
            return false;
        }
        let mut toward = None;
        match lead {
            Lead::Hunt => {
                (foe.after, foe.roam) = (Quarry::Player, Some(roam));
                return true;
            }
            Lead::Stand => {}
            Lead::Inspect(goal) => {
                let from = [foe.x, foe.lift, foe.z];
                let pace = self.pace(foe, foe.kind == Kind::Skitter) * 0.78 * dt;
                let next = self
                    .land
                    .as_deref()
                    .and_then(|land| foe.course.guide.patrol(land, from, goal, super::navigation::RADIUS, pace, self.t))
                    .unwrap_or(from);
                let (dx, dz) = (next[0] - foe.x, next[2] - foe.z);
                let went = hypot(&[dx, dz]);
                roam.stuck = if went < pace * 0.25 { roam.stuck + dt } else { 0. };
                if went > 0.00001 {
                    toward = Some([dx / went, dz / went]);
                    [foe.x, foe.lift, foe.z] = next;
                }
            }
            Lead::Walk(goal, haste) => {
                let [x, z] = self.heads(foe, goal, &|_| None);
                let (old_x, old_z) = (foe.x, foe.z);
                let span = max(0.001, hypot(&[x - foe.x, z - foe.z]));
                let pace = self.pace(foe, foe.kind == Kind::Skitter) * haste * dt;
                let step = min(span, pace) / span;
                toward = Some([(x - foe.x) / span, (z - foe.z) / span]);
                let from = [foe.x, foe.lift, foe.z];
                let stair = self.land.as_deref().and_then(|land| {
                    let to = [x, land.height(x, z), z];
                    foe.course.guide.walk(land, from, to, u32::MAX, super::navigation::RADIUS, pace, self.t)
                });
                if let Some(next) = stair {
                    [foe.x, foe.lift, foe.z] = next;
                } else {
                    (foe.x, foe.z) = (foe.x + (x - foe.x) * step, foe.z + (z - foe.z) * step);
                    self.apart(index, foe, dt);
                    self.keep_clear(index, foe);
                }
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
