//! Look before choosing a target. A nearby soldier in cover must neither mask an exposed
//! one nor be revealed just because the band spotted somebody else.
use super::{Band, Enemy, FEELS, HUNTS, Kind, LOOKS, RECALLS, Run, SEES, Sortie};
use crate::operation::Operation;

impl Band {
    pub(super) fn tracks(&self, t: f64, slot: u32) -> bool {
        self.sent
            || self.sightings.get(slot as usize).is_some_and(|&last| t - last < RECALLS && self.seen_at - last <= LOOKS)
    }
}

impl Run {
    pub(crate) fn observe_band(&mut self, foe: &mut Enemy, dt: f64) {
        let Some(roam) = foe.roam.as_mut() else { return };
        if foe.hp <= 0. || foe.t + dt < 0. {
            return;
        }
        // A hit names its source before the nearest-soldier choice can overwrite it.
        let hit = foe.hurt > 0. && foe.field_hit.is_none_or(|at| self.t - at > 0.2);
        if !hit {
            if foe.kind == Kind::Nest || foe.intent.cast.is_some() {
                return;
            }
            roam.looks -= dt;
            if roam.looks > 0. {
                return;
            }
        }
        roam.looks = LOOKS;
        let band = roam.band;
        self.with_operation(|operation, run| {
            if let Operation::Sortie(sortie) = operation {
                sortie.observe(run, foe, band);
            }
        });
    }
}

impl Sortie {
    pub(crate) fn remembers(&self, foe: &Enemy, slot: u32) -> bool {
        foe.roam.is_some_and(|roam| self.bands[roam.band].tracks(self.t, slot))
    }

    pub(in crate::sortie) fn observe(&mut self, run: &Run, foe: &Enemy, id: usize) {
        let band = &mut self.bands[id];
        if band.sent {
            return;
        }
        if foe.hurt > 0. && foe.field_hit.is_none_or(|at| run.t - at > 0.2) {
            if let Some((slot, body, _, _)) = run.band_candidates(foe.prey).find(|&(slot, ..)| slot == foe.prey) {
                band.sight(self.t, slot, body);
            }
            return;
        }
        let Some(land) = run.land.as_deref() else { return };
        let reach = if band.wary(self.t) { HUNTS } else { SEES };
        let eye = [foe.x, run.soles(foe) + foe.size() * 0.75, foe.z];
        let mut best = f64::INFINITY;
        let mut seen = None;
        let mut heard = None;
        let mut closest = FEELS * FEELS;
        for (slot, body, soldier, keep) in run.band_candidates(foe.prey) {
            let (dx, dy, dz) = (foe.x - body.x, foe.lift - body.motion.height, foe.z - body.z);
            let flat = dx * dx + dz * dz;
            let square = flat + dy * dy;
            let score = square * keep * keep;
            let range = if body.motion.low { reach * 0.5 } else { reach };
            // Reject by squared range and preference before any terrain trace.
            if square < range * range && score < best && land.sees(&run.damage, eye, [body.x, body.y, body.z]) {
                best = score;
                seen = Some((slot, body));
            } else if seen.is_none()
                && flat < closest
                && dy.abs() < 1.45
                && body.vx * body.vx + body.vz * body.vz > 0.16
            {
                let hears = if body.motion.low { FEELS * soldier.heard() } else { FEELS };
                if flat < hears * hears {
                    closest = flat;
                    heard = Some([body.x, body.motion.height, body.z]);
                }
            }
        }
        if let Some((slot, body)) = seen {
            band.sight(self.t, slot, body);
        } else if let Some(at) = heard {
            band.hear(self.t, at);
        }
    }
}
