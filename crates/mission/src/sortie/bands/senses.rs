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
    /// The hit still belongs to the soldier who fired it. A gunner can hit over
    /// cover without showing their body. In that case the shot still makes noise.
    pub(crate) fn alert_shooter(&mut self, index: usize) {
        let foe = &self.host[index];
        let Some(roam) = foe.roam else { return };
        if foe.hp <= 0. || foe.t < 0. {
            return;
        }
        self.with_operation(|operation, run| {
            let Operation::Sortie(sortie) = operation else { return };
            let band = &mut sortie.bands[roam.band];
            let foe = &run.host[index];
            // The return shot may come from a different soldier than the one under fire.
            let shooter = run.doer();
            if !band.sent
                && let Some((slot, body, ..)) = run.band_candidates(shooter).find(|&(slot, ..)| slot == shooter)
                && let Some(land) = run.land.as_deref()
                && land.sees(&run.damage, run.band_eye(foe), [body.x, body.y, body.z])
            {
                band.sight(sortie.t, slot, body);
            }
        });
    }

    fn band_eye(&self, foe: &Enemy) -> [f64; 3] {
        [foe.x, self.soles(foe) + foe.size() * 0.75, foe.z]
    }

    pub(crate) fn observe_band(&mut self, foe: &mut Enemy, dt: f64) {
        let Some(roam) = foe.roam.as_mut() else { return };
        if foe.hp <= 0. {
            if foe.age == 0.
                && let Some(Operation::Sortie(sortie)) = self.operation.as_deref_mut()
            {
                sortie.intelligence.casualty(roam.band, foe.id);
            }
            return;
        }
        if foe.t + dt < 0. || foe.kind == Kind::Nest || foe.intent.cast.is_some() {
            return;
        }
        roam.looks -= dt;
        if roam.looks > 0. {
            return;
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
        let Some(land) = run.land.as_deref() else { return };
        let reach = if band.wary(self.t) { HUNTS } else { SEES };
        let eye = run.band_eye(foe);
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
