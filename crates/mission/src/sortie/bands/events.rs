//! Only the optional satellite can field a surface guardian. A roaming one replaces its
//! sentry, with deployment and route both decided before the first landing update.
use super::{Enemy, Kind, Run, Sortie, apart};
use crate::front::Front;
use crate::maths::Random;
use crate::sortie::Order;

type Point = [f64; 2];
const CLEAR: f64 = 2.4;

impl Sortie {
    /// Reaching the post turns a band home. Splinter groups still on the approach
    /// retain their own orders, even after the lead band turns back.
    pub(crate) fn assaulting(&self, foe: &Enemy, post: Point) -> bool {
        foe.roam.and_then(|roam| self.bands.get(roam.band)).is_some_and(|band| band.assault && band.bound == post)
    }

    /// The returned endpoints belong only to the roaming variant. Ordinary Axis sentries
    /// still use their live nest. Reserve Hunt's target even before the beacon is armed.
    pub(crate) fn satellite_guard(
        &mut self,
        run: &mut Run,
        camp: Point,
        region: usize,
        front: &Front,
    ) -> Option<(u32, [Point; 2])> {
        if self.level < 2
            || region < 2
            || self.order == Order::Hunt
            || self.room(run) <= self.rules().pack
            || self.available(camp) == 0
            || run.host.iter().any(|foe| foe.kind == Kind::Bulwark)
        {
            return None;
        }
        let mut dice = Random { state: self.survey.as_ref()?.seed ^ 0x24ab_f839 };
        dice.draw();
        let wandering = dice.draw() < [0., 0., 0.06, 0.10, 0.16][region];
        if !wandering && region != 4 {
            return None;
        }
        let land = run.land.as_deref()?;
        let valid = |at @ [x, z]: Point| {
            land.free(x, z, CLEAR)
                && land.ceiling(x, z, CLEAR, run.grade(x, z)) > run.grade(x, z) + Kind::Bulwark.size()
                && run.vacant(70., |a, b| apart(at, [a, b]))
                && run.host.iter().all(|foe| foe.hp <= 0. || apart(at, [foe.x, foe.z]) > 4.)
                && run.vehicles.iter().all(|car| car.gap(x, z) > 4.)
                && !front.occupied(x, z, 4.)
        };
        let at @ [x, z] = (0..16).find_map(|_| land.beside(&mut dice, camp, 9., 21.).filter(|&spot| valid(spot)))?;
        let leg = if wandering {
            (0..10).find_map(|_| {
                let to = land.beside(&mut dice, at, 43., 57.)?;
                // Never set a patrol through its own nest or through a covered passage.
                (apart(to, camp) > 42.
                    && valid(to)
                    && land.straight(at, to, CLEAR)
                    && (1..=8).all(|n| {
                        let share = f64::from(n) / 9.;
                        let mid = [x + (to[0] - x) * share, z + (to[1] - z) * share];
                        apart(mid, camp) > 6. && valid(mid)
                    }))
                .then_some(to)
            })
        } else {
            None
        };
        if leg.is_none() && region != 4 {
            return None;
        }
        let index = run.spawn(Kind::Bulwark, x, z, 0.75);
        self.spend(camp, 1);
        leg.map(|to| (run.host[index].id, [to, at]))
    }
}

#[cfg(test)]
#[path = "events_tests.rs"]
mod tests;
